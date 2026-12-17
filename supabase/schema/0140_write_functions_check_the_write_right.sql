begin;

create or replace function public.require_write(p_capability text, p_company uuid) returns void
language plpgsql security definer set search_path to 'public'
as $$
begin
  if auth.uid() is null or pg_trigger_depth() > 0 then
    return;
  end if;
  if not public.may_write(p_capability) then
    raise exception 'this account does not have the ''%'' permission', p_capability
      using errcode = 'insufficient_privilege';
  end if;
  if not public.has_company_access(p_company) then
    raise exception 'no access to this company' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

revoke execute on function public.require_write(text, uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.set_uploaded_outgoing_invoice_status(p_id uuid, p_status text, p_actor text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_source text;
begin
  perform public.require_write('documents.write', (select company_id from public.outgoing_invoices where id = p_id));
  if pg_trigger_depth() = 0 then
    p_actor := coalesce(nullif(auth.jwt() ->> 'email', ''), p_actor);
  end if;
  if p_status not in ('draft', 'open', 'paidoff', 'voided') then
    raise exception 'set_uploaded_outgoing_invoice_status: invalid status %', p_status
      using errcode = 'check_violation';
  end if;

  select source into v_source from public.outgoing_invoices where id = p_id;
  if v_source is null then
    raise exception 'set_uploaded_outgoing_invoice_status: outgoing invoice % not found', p_id;
  end if;
  if v_source <> 'upload' then
    raise exception
      'set_uploaded_outgoing_invoice_status: invoice % is source=%, not upload -- LexOffice is the status authority for it, not this app',
      p_id, v_source using errcode = 'insufficient_privilege';
  end if;

  update public.outgoing_invoices
     set status = p_status, status_source = 'manual', updated_at = now()
   where id = p_id;

  insert into public.change_history (table_name, record_id, type, text, actor, data, at)
  values ('outgoing_invoices', p_id, 'statuswechsel',
          format('Status manuell auf "%s" gesetzt', p_status), p_actor,
          jsonb_build_object('status', p_status), now());
end;
$function$;

CREATE OR REPLACE FUNCTION public.opos_set_no_receipt(p_transaction_id uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.require_write('bank.write', (select company_id from public.bank_transactions where id = p_transaction_id));
  if p_reason is null or p_reason not in ('salary', 'tax_prepayment', 'private_withdrawal',
        'rebooking', 'loan_installment', 'fee_interest', 'atm_withdrawal', 'other') then
    raise exception 'opos_set_no_receipt: invalid reason %', p_reason;
  end if;

  update public.bank_transactions
     set matching_status   = 'ignored',
         no_receipt_reason = p_reason,
         whitelist_rule_id = null,           -- NULL = a human decided this
         no_receipt_set_by = coalesce(nullif(auth.jwt() ->> 'email', ''), 'hub'),
         no_receipt_set_at = now()
   where id = p_transaction_id
     and matching_status <> 'matched';    -- never un-reconcile a matched payment
end;
$function$;

CREATE OR REPLACE FUNCTION public.opos_clear_no_receipt(p_transaction_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.require_write('bank.write', (select company_id from public.bank_transactions where id = p_transaction_id));
  update public.bank_transactions
     set matching_status   = 'open',
         no_receipt_reason = null,
         whitelist_rule_id = null,
         no_receipt_set_by = null,
         no_receipt_set_at = null
   where id = p_transaction_id
     and matching_status = 'ignored';
end;
$function$;

CREATE OR REPLACE FUNCTION public.opos_set_category(p_transaction_id uuid, p_category_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.require_write('bank.write', (select company_id from public.bank_transactions where id = p_transaction_id));
  update public.bank_transactions
     set category_id     = p_category_id,
         category_source = case when p_category_id is null then null else 'human' end
   where id = p_transaction_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_transaction_fully_used(p_transaction_id uuid, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_actor text := coalesce(nullif(auth.jwt() ->> 'email', ''), 'hub');
  v_alloc numeric;
begin
  perform public.require_write('bank.write', (select company_id from public.bank_transactions where id = p_transaction_id));
  if p_transaction_id is null then
    raise exception 'set_transaction_fully_used: transaction is required';
  end if;

  v_alloc := public.transaction_allocated_sum(p_transaction_id)
           + public.outgoing_transaction_allocated_sum(p_transaction_id);
  if coalesce(v_alloc, 0) <= 0 then
    raise exception
      'set_transaction_fully_used: nothing is allocated to this transaction yet'
      using errcode = 'check_violation';
  end if;

  update public.bank_transactions
     set fully_used_at   = now(),
         fully_used_by   = v_actor,
         fully_used_note = p_note,
         matching_status = case when matching_status = 'ignored' then matching_status
                                else 'matched' end
   where id = p_transaction_id;
end $function$;

CREATE OR REPLACE FUNCTION public.clear_transaction_fully_used(p_transaction_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_total numeric;
  v_alloc numeric;
begin
  perform public.require_write('bank.write', (select company_id from public.bank_transactions where id = p_transaction_id));
  select abs(amount) into v_total from public.bank_transactions where id = p_transaction_id;
  v_alloc := public.transaction_allocated_sum(p_transaction_id)
           + public.outgoing_transaction_allocated_sum(p_transaction_id);

  update public.bank_transactions
     set fully_used_at   = null,
         fully_used_by   = null,
         fully_used_note = null,
         -- Back to what the amounts say, so undoing the stamp reopens the remainder.
         matching_status = case
           when matching_status = 'ignored' then matching_status
           when coalesce(v_alloc, 0) > 0 and v_alloc >= coalesce(v_total, 0) - 0.01 then 'matched'
           else 'open'
         end
   where id = p_transaction_id;
end $function$;

CREATE OR REPLACE FUNCTION public.link_invoice_transaction(p_invoice_id uuid, p_transaction_id uuid, p_score numeric DEFAULT NULL::numeric, p_reasons jsonb DEFAULT NULL::jsonb, p_amount numeric DEFAULT NULL::numeric, p_difference_reason text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_actor      text := coalesce(nullif(auth.jwt() ->> 'email', ''), 'hub');
  v_now        timestamptz := now();
  v_match_id   uuid;
  v_withdrawn  int := 0;
  v_batch      int;
  v_released   boolean := false;
  v_tx_total   numeric;
  v_tx_other   numeric;
  v_tx_rest    numeric;
  v_inv_gross  numeric;
  v_inv_other  numeric;
  v_inv_rest   numeric;
  v_amount     numeric;
begin
  perform public.require_write('bank.write', (select company_id from public.bank_transactions where id = p_transaction_id));
  if p_invoice_id is null or p_transaction_id is null then
    raise exception 'link_invoice_transaction: invoice and transaction are both required';
  end if;

  if not exists (select 1 from public.documents where id = p_invoice_id and deleted_at is null) then
    raise exception 'link_invoice_transaction: invoice % not found', p_invoice_id;
  end if;
  if not exists (select 1 from public.bank_transactions where id = p_transaction_id) then
    raise exception 'link_invoice_transaction: transaction % not found', p_transaction_id;
  end if;

  select abs(amount) into v_tx_total
    from public.bank_transactions where id = p_transaction_id;
  select abs(amount_gross) into v_inv_gross
    from public.documents where id = p_invoice_id and deleted_at is null;
  if v_inv_gross is null or v_inv_gross = 0 then
    raise exception 'link_invoice_transaction: invoice % has no gross amount to allocate against',
      p_invoice_id;
  end if;

  select coalesce(sum(amount_matched), 0) into v_tx_other
    from public.document_transaction_matches
   where transaction_id = p_transaction_id and status = 'confirmed' and document_id <> p_invoice_id;
  select coalesce(sum(amount_matched), 0) into v_inv_other
    from public.document_transaction_matches
   where document_id = p_invoice_id and status = 'confirmed' and transaction_id <> p_invoice_id;

  v_tx_rest  := v_tx_total  - v_tx_other;
  v_inv_rest := v_inv_gross - v_inv_other;

  v_amount := coalesce(p_amount, least(v_tx_rest, v_inv_rest));

  if v_amount is null or v_amount <= 0 then
    raise exception
      'link_invoice_transaction: nothing left to allocate (transaction free %, invoice open %)',
      v_tx_rest, v_inv_rest using errcode = 'check_violation';
  end if;
  if v_amount > v_tx_rest + 0.01 then
    raise exception 'link_invoice_transaction: amount % exceeds the transaction remainder %',
      v_amount, v_tx_rest using errcode = 'check_violation';
  end if;
  if v_amount > v_inv_rest + 0.01 then
    raise exception 'link_invoice_transaction: amount % exceeds the invoice remainder %',
      v_amount, v_inv_rest using errcode = 'check_violation';
  end if;

  update public.bank_transactions
     set matching_status   = 'open',
         no_receipt_reason = null,
         whitelist_rule_id = null,
         no_receipt_set_by = null,
         no_receipt_set_at = null
   where id = p_transaction_id
     and matching_status = 'ignored';
  v_released := found;

  insert into public.document_transaction_matches
         (document_id, transaction_id, status, score, match_reasons, amount_matched,
          difference_reason, matched_by, confirmed_by, confirmed_at, updated_at)
  values (p_invoice_id, p_transaction_id, 'confirmed', p_score,
          coalesce(p_reasons, jsonb_build_object('manual', true)), v_amount,
          p_difference_reason, v_actor, v_actor, v_now, v_now)
  on conflict (document_id, transaction_id) do update
     set status            = 'confirmed',
         amount_matched    = excluded.amount_matched,
         score             = coalesce(excluded.score, public.document_transaction_matches.score),
         match_reasons     = coalesce(excluded.match_reasons, public.document_transaction_matches.match_reasons),
         difference_reason = coalesce(excluded.difference_reason, public.document_transaction_matches.difference_reason),
         confirmed_by      = excluded.confirmed_by,
         confirmed_at      = excluded.confirmed_at,
         rejected_by       = null,
         rejected_at       = null,
         reject_reason     = null,
         updated_at        = v_now
  returning id into v_match_id;

  if public.transaction_allocated_sum(p_transaction_id) >= v_tx_total - 0.01 then
    update public.document_transaction_matches
       set status        = 'rejected',
           rejected_by   = v_actor,
           rejected_at   = v_now,
           reject_reason = 'superseded: transaction fully allocated',
           updated_at    = v_now
     where transaction_id = p_transaction_id and status in ('candidate', 'auto');
    get diagnostics v_batch = row_count;
    v_withdrawn := v_withdrawn + v_batch;
  end if;

  if public.invoice_matched_sum(p_invoice_id)
     >= v_inv_gross - public.payment_tolerance(v_inv_gross) then
    update public.document_transaction_matches
       set status        = 'rejected',
           rejected_by   = v_actor,
           rejected_at   = v_now,
           reject_reason = 'superseded: invoice fully allocated',
           updated_at    = v_now
     where document_id = p_invoice_id and status in ('candidate', 'auto');
    get diagnostics v_batch = row_count;
    v_withdrawn := v_withdrawn + v_batch;
  end if;

  insert into public.document_history (document_id, type, text, actor, data)
  values (p_invoice_id, 'zuordnung',
          'Banktransaktion manuell zugeordnet'
            || case when v_amount < v_tx_total - 0.01
                    then format(' (%s EUR von %s EUR)',
                                to_char(v_amount, 'FM999G999G990D00'),
                                to_char(v_tx_total, 'FM999G999G990D00'))
                    else format(' (%s EUR)', to_char(v_amount, 'FM999G999G990D00')) end
            || case when p_difference_reason is not null then format(', Differenzgrund: %s', p_difference_reason) else '' end
            || case when p_score is not null then format(', Konfidenz %s', p_score) else '' end
            || case when v_withdrawn > 0 then format(', %s suggestion(s) withdrawn', v_withdrawn) else '' end
            || case when v_released then ', the "no document expected" exception was lifted' else '' end,
          v_actor,
          jsonb_build_object('transaction_id', p_transaction_id, 'score', p_score,
                             'amount_matched', v_amount, 'transaction_amount', v_tx_total,
                             'difference_reason', p_difference_reason,
                             'withdrawn', v_withdrawn, 'whitelist_released', v_released));

  return v_match_id;
end $function$;

CREATE OR REPLACE FUNCTION public.link_outgoing_invoice_transaction(p_outgoing_invoice_id uuid, p_transaction_id uuid, p_score numeric DEFAULT NULL::numeric, p_reasons jsonb DEFAULT NULL::jsonb, p_amount numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_actor      text := coalesce(nullif(auth.jwt() ->> 'email', ''), 'hub');
  v_now        timestamptz := now();
  v_match_id   uuid;
  v_withdrawn  int := 0;
  v_batch      int;
  v_released   boolean := false;
  v_tx_total   numeric;
  v_tx_other   numeric;
  v_tx_rest    numeric;
  v_inv_gross  numeric;
  v_inv_other  numeric;
  v_inv_rest   numeric;
  v_amount     numeric;
begin
  perform public.require_write('documents.write', (select company_id from public.bank_transactions where id = p_transaction_id));
  if p_outgoing_invoice_id is null or p_transaction_id is null then
    raise exception 'link_outgoing_invoice_transaction: invoice and transaction are both required';
  end if;

  if not exists (select 1 from public.outgoing_invoices where id = p_outgoing_invoice_id) then
    raise exception 'link_outgoing_invoice_transaction: outgoing invoice % not found', p_outgoing_invoice_id;
  end if;
  if not exists (select 1 from public.bank_transactions where id = p_transaction_id) then
    raise exception 'link_outgoing_invoice_transaction: transaction % not found', p_transaction_id;
  end if;

  select abs(amount) into v_tx_total
    from public.bank_transactions where id = p_transaction_id;
  select abs(amount_gross) into v_inv_gross
    from public.outgoing_invoices where id = p_outgoing_invoice_id;
  if v_inv_gross is null or v_inv_gross = 0 then
    raise exception 'link_outgoing_invoice_transaction: invoice % has no gross amount to allocate against',
      p_outgoing_invoice_id;
  end if;

  select coalesce(sum(amount_matched), 0) into v_tx_other
    from public.outgoing_invoice_transaction_matches
   where transaction_id = p_transaction_id and status = 'confirmed'
     and outgoing_invoice_id <> p_outgoing_invoice_id;
  select coalesce(sum(amount_matched), 0) into v_inv_other
    from public.outgoing_invoice_transaction_matches
   where outgoing_invoice_id = p_outgoing_invoice_id and status = 'confirmed'
     and transaction_id <> p_transaction_id;

  v_tx_rest  := v_tx_total  - v_tx_other;
  v_inv_rest := v_inv_gross - v_inv_other;

  v_amount := coalesce(p_amount, least(v_tx_rest, v_inv_rest));

  if v_amount is null or v_amount <= 0 then
    raise exception
      'link_outgoing_invoice_transaction: nothing left to allocate (transaction free %, invoice open %)',
      v_tx_rest, v_inv_rest using errcode = 'check_violation';
  end if;
  if v_amount > v_tx_rest + 0.01 then
    raise exception 'link_outgoing_invoice_transaction: amount % exceeds the transaction remainder %',
      v_amount, v_tx_rest using errcode = 'check_violation';
  end if;
  if v_amount > v_inv_rest + 0.01 then
    raise exception 'link_outgoing_invoice_transaction: amount % exceeds the invoice remainder %',
      v_amount, v_inv_rest using errcode = 'check_violation';
  end if;

  -- A credit is being linked, so "no receipt expected" was wrong -- release the hide first, same
  -- as the incoming side.
  update public.bank_transactions
     set matching_status   = 'open',
         no_receipt_reason = null,
         whitelist_rule_id = null,
         no_receipt_set_by = null,
         no_receipt_set_at = null
   where id = p_transaction_id
     and matching_status = 'ignored';
  v_released := found;

  insert into public.outgoing_invoice_transaction_matches
         (outgoing_invoice_id, transaction_id, status, score, match_reasons, amount_matched,
          matched_by, confirmed_by, confirmed_at, updated_at)
  values (p_outgoing_invoice_id, p_transaction_id, 'confirmed', p_score,
          coalesce(p_reasons, jsonb_build_object('manual', true)), v_amount,
          v_actor, v_actor, v_now, v_now)
  on conflict (outgoing_invoice_id, transaction_id) do update
     set status         = 'confirmed',
         amount_matched = excluded.amount_matched,
         score          = coalesce(excluded.score, public.outgoing_invoice_transaction_matches.score),
         match_reasons  = coalesce(excluded.match_reasons, public.outgoing_invoice_transaction_matches.match_reasons),
         confirmed_by   = excluded.confirmed_by,
         confirmed_at   = excluded.confirmed_at,
         rejected_by    = null,
         rejected_at    = null,
         reject_reason  = null,
         updated_at     = v_now
  returning id into v_match_id;

  if public.outgoing_transaction_allocated_sum(p_transaction_id) >= v_tx_total - 0.01 then
    update public.outgoing_invoice_transaction_matches
       set status        = 'rejected',
           rejected_by   = v_actor,
           rejected_at   = v_now,
           reject_reason = 'superseded: transaction fully allocated',
           updated_at    = v_now
     where transaction_id = p_transaction_id and status in ('candidate', 'auto');
    get diagnostics v_batch = row_count;
    v_withdrawn := v_withdrawn + v_batch;
  end if;

  if public.outgoing_invoice_matched_sum(p_outgoing_invoice_id) >= v_inv_gross - 0.01 then
    update public.outgoing_invoice_transaction_matches
       set status        = 'rejected',
           rejected_by   = v_actor,
           rejected_at   = v_now,
           reject_reason = 'superseded: invoice fully allocated',
           updated_at    = v_now
     where outgoing_invoice_id = p_outgoing_invoice_id and status in ('candidate', 'auto');
    get diagnostics v_batch = row_count;
    v_withdrawn := v_withdrawn + v_batch;
  end if;

  insert into public.change_history (table_name, record_id, type, text, actor, data, at)
  values ('outgoing_invoices', p_outgoing_invoice_id, 'zuordnung',
          'Banktransaktion manuell zugeordnet'
            || case when v_amount < v_tx_total - 0.01
                    then format(' (%s EUR von %s EUR)',
                                to_char(v_amount, 'FM999G999G990D00'),
                                to_char(v_tx_total, 'FM999G999G990D00'))
                    else format(' (%s EUR)', to_char(v_amount, 'FM999G999G990D00')) end
            || case when p_score is not null then format(', Konfidenz %s', p_score) else '' end
            || case when v_withdrawn > 0 then format(', %s suggestion(s) withdrawn', v_withdrawn) else '' end
            || case when v_released then ', the "no document expected" exception was lifted' else '' end,
          v_actor,
          jsonb_build_object('transaction_id', p_transaction_id, 'score', p_score,
                             'amount_matched', v_amount, 'transaction_amount', v_tx_total,
                             'withdrawn', v_withdrawn, 'whitelist_released', v_released),
          v_now);

  return v_match_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.apply_assignment_rules(p_invoice uuid, p_actor text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_inv                 public.documents;
  v_rule                 public.assignment_rules;
  v_changed              jsonb := '[]'::jsonb;
  v_skipped               jsonb := '[]'::jsonb;
  v_log_lines             text[] := array[]::text[];
  v_new_amount            numeric;
  v_new_net               numeric;
  v_new_cat_name          text;
  v_cat_changed           boolean;
  v_new_deductible_pct    numeric;
  v_new_deductible_source text;
  v_new_special_case      text;
  v_had_prior_vat         boolean;
  v_old_no_vat            boolean;
  v_new_no_vat            boolean;
  v_conflict              boolean;
  v_catchall_id           uuid;
begin
  perform public.require_write('documents.write', (select company_id from public.documents where id = p_invoice));
  if pg_trigger_depth() = 0 then
    p_actor := coalesce(nullif(auth.jwt() ->> 'email', ''), p_actor);
  end if;
  select * into v_inv from public.documents where id = p_invoice and deleted_at is null;
  if not found then
    raise exception 'invoice % not found or deleted', p_invoice;
  end if;

  -- Company scope. A caller with no session at all (the ingestion pipeline's service role, a
  -- trigger firing on insert) is not company restricted and must keep working, so the check is
  -- gated on there being a logged-in person to check.
  if auth.uid() is not null and not public.has_company_access(v_inv.company_id) then
    raise exception 'no access to the company of invoice %', p_invoice
      using errcode = '42501';
  end if;

  -- Cost category (+ structured category_id).
  select * into v_rule
    from public.assignment_rules
   where id = public.resolve_assignment_rule(p_invoice, 'cost_category');
  if found then
    if coalesce(v_inv.cost_category_source, 'ai') = 'human' then
      v_skipped := v_skipped || jsonb_build_object(
        'field', 'cost_category', 'reason', 'human', 'rule_id', v_rule.id);
    else
      if v_rule.category_id is not null then
        select name into v_new_cat_name from public.categories where id = v_rule.category_id;
        v_cat_changed := v_inv.category_id is distinct from v_rule.category_id;
      else
        v_new_cat_name := v_rule.cost_category;
        v_cat_changed := coalesce(v_inv.cost_category, '') <> coalesce(v_rule.cost_category, '');
      end if;

      if v_cat_changed then
        update public.documents
           set category_id = v_rule.category_id,
               cost_category = coalesce(v_new_cat_name, v_rule.cost_category),
               cost_category_source = 'rule',
               updated_at = now()
         where id = p_invoice;
        v_changed := v_changed || jsonb_build_object(
          'field', 'cost_category', 'from', v_inv.cost_category,
          'to', coalesce(v_new_cat_name, v_rule.cost_category), 'rule_id', v_rule.id);
        v_log_lines := v_log_lines || format('Cost category: %s -> %s (rule)',
          coalesce(v_inv.cost_category, 'ohne'), coalesce(v_new_cat_name, v_rule.cost_category));
      end if;
    end if;
  elsif coalesce(v_inv.cost_category_source, 'ai') <> 'human' then
    select id, name into v_catchall_id, v_new_cat_name
      from public.categories
     where is_catchall and deleted_at is null
     limit 1;
    if found and v_inv.category_id is distinct from v_catchall_id then
      update public.documents
         set category_id = v_catchall_id,
             cost_category = v_new_cat_name,
             cost_category_source = 'catchall',
             updated_at = now()
       where id = p_invoice;
      v_changed := v_changed || jsonb_build_object(
        'field', 'cost_category', 'from', v_inv.cost_category, 'to', v_new_cat_name);
      v_log_lines := v_log_lines || format('Cost category: %s -> %s (no rule matched, catch-all)',
        coalesce(v_inv.cost_category, 'ohne'), v_new_cat_name);
    end if;
  end if;

  -- VAT rate + treatment + deductibility. Deductibility default now comes from the invoice's
  -- PROPERTY (properties.vat_status via resolve_default_vat_deductible_pct), not business_line
  -- (migration 0083).
  select * into v_rule
    from public.assignment_rules
   where id = public.resolve_assignment_rule(p_invoice, 'vat_rate');
  if found then
    if coalesce(v_inv.vat_source, 'ai') = 'human' then
      v_skipped := v_skipped || jsonb_build_object(
        'field', 'vat_rate', 'reason', 'human', 'rule_id', v_rule.id);
    else
      v_new_deductible_pct := coalesce(
        v_rule.vat_deductible_pct, public.resolve_default_vat_deductible_pct(v_inv.property_id)
      );
      v_new_deductible_source := case
        when v_rule.vat_deductible_pct is not null then 'rule'
        when v_new_deductible_pct is not null then 'ai'
        else null
      end;
      v_new_special_case := v_rule.vat_special_case;

      if coalesce(v_inv.vat_rate, -1) <> coalesce(v_rule.vat_rate, -1)
         or coalesce(v_inv.vat_treatment, '') <> coalesce(v_rule.vat_treatment, '')
         or coalesce(v_inv.vat_deductible_pct, -1) <> coalesce(v_new_deductible_pct, -1)
         or coalesce(v_inv.vat_special_case, '') <> coalesce(v_new_special_case, '')
      then
        v_had_prior_vat := v_inv.vat_rate is not null or v_inv.vat_treatment is not null;
        v_old_no_vat := coalesce(v_inv.vat_rate, 0) = 0 or v_inv.vat_treatment = 'small_business';
        v_new_no_vat := coalesce(v_rule.vat_rate, 0) = 0 or v_rule.vat_treatment = 'small_business';
        v_conflict := v_had_prior_vat and (v_old_no_vat is distinct from v_new_no_vat);

        if v_inv.amount_gross is not null and v_rule.vat_rate is not null then
          v_new_amount := round(v_inv.amount_gross * v_rule.vat_rate / (100 + v_rule.vat_rate), 2);
          v_new_net    := v_inv.amount_gross - v_new_amount;
        else
          v_new_net    := v_inv.amount_net;
          v_new_amount := case when v_rule.vat_rate is null then null
                               else round(coalesce(v_inv.amount_net, 0) * v_rule.vat_rate / 100, 2) end;
        end if;

        update public.documents
           set vat_rate = v_rule.vat_rate,
               vat_amount = v_new_amount,
               amount_net = v_new_net,
               vat_treatment = v_rule.vat_treatment,
               vat_source = 'rule',
               vat_deductible_pct = v_new_deductible_pct,
               vat_deductibility_source = v_new_deductible_source,
               vat_special_case = v_new_special_case,
               vat_conflict_at = case when v_conflict then now() else v_inv.vat_conflict_at end,
               vat_conflict_note = case when v_conflict then format(
                 'VAT treatment changed: %s -> %s (rule %s)',
                 case when v_old_no_vat then 'keine USt' else 'USt-pflichtig' end,
                 case when v_new_no_vat then 'keine USt' else 'USt-pflichtig' end,
                 v_rule.id
               ) else v_inv.vat_conflict_note end,
               updated_at = now()
         where id = p_invoice;

        v_changed := v_changed || jsonb_build_object(
          'field', 'vat_rate', 'from', v_inv.vat_rate, 'to', v_rule.vat_rate, 'rule_id', v_rule.id)
          || jsonb_build_object(
          'field', 'vat_amount', 'from', v_inv.vat_amount, 'to', v_new_amount, 'rule_id', v_rule.id);
        if coalesce(v_inv.vat_treatment, '') <> coalesce(v_rule.vat_treatment, '') then
          v_changed := v_changed || jsonb_build_object(
            'field', 'vat_treatment', 'from', v_inv.vat_treatment, 'to', v_rule.vat_treatment,
            'rule_id', v_rule.id);
        end if;
        if coalesce(v_inv.vat_deductible_pct, -1) <> coalesce(v_new_deductible_pct, -1) then
          v_changed := v_changed || jsonb_build_object(
            'field', 'vat_deductible_pct', 'from', v_inv.vat_deductible_pct,
            'to', v_new_deductible_pct, 'rule_id', v_rule.id);
        end if;
        if coalesce(v_inv.vat_special_case, '') <> coalesce(v_new_special_case, '') then
          v_changed := v_changed || jsonb_build_object(
            'field', 'vat_special_case', 'from', v_inv.vat_special_case,
            'to', v_new_special_case, 'rule_id', v_rule.id);
        end if;
        if v_conflict then
          v_changed := v_changed || jsonb_build_object(
            'field', 'vat_conflict', 'from', v_old_no_vat, 'to', v_new_no_vat, 'rule_id', v_rule.id);
        end if;

        v_log_lines := v_log_lines || format(
          'VAT rate: %s -> %s (rule, VAT amount adjusted: %s -> %s%s)',
          coalesce(v_inv.vat_rate::text, 'ohne'), v_rule.vat_rate::text,
          coalesce(v_inv.vat_amount::text, 'ohne'), coalesce(v_new_amount::text, 'ohne'),
          case when v_rule.vat_treatment is not null
               then ', Behandlung: ' || v_rule.vat_treatment else '' end);
        if coalesce(v_inv.vat_deductible_pct, -1) <> coalesce(v_new_deductible_pct, -1) then
          v_log_lines := v_log_lines || format('Deductibility: %s%% -> %s%% (rule)',
            coalesce(v_inv.vat_deductible_pct::text, 'unbestimmt'),
            coalesce(v_new_deductible_pct::text, 'unbestimmt'));
        end if;
        if v_conflict then
          v_log_lines := v_log_lines || format(
            'Careful, the VAT treatment changed: %s -> %s',
            case when v_old_no_vat then 'keine USt' else 'USt-pflichtig' end,
            case when v_new_no_vat then 'keine USt' else 'USt-pflichtig' end);
        end if;
      end if;
    end if;
  end if;

  if array_length(v_log_lines, 1) > 0 then
    insert into public.document_history (document_id, type, text, data, actor)
    values (
      p_invoice,
      'rule',
      array_to_string(v_log_lines, ' · '),
      jsonb_build_object('changed', v_changed, 'skipped', v_skipped),
      p_actor
    );
  end if;

  return jsonb_build_object('changed', v_changed, 'skipped', v_skipped);
end $function$;

CREATE OR REPLACE FUNCTION public.acknowledge_datev_batch(p_batch_id uuid, p_actor text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_company uuid;
begin
  perform public.require_write('page.handover', null);
  if pg_trigger_depth() = 0 then
    p_actor := coalesce(nullif(auth.jwt() ->> 'email', ''), p_actor);
  end if;
  if auth.uid() is null then
    raise exception 'acknowledge_datev_batch: authentication required'
      using errcode = 'insufficient_privilege';
  end if;

  select company_id into v_company
    from public.handover_batches
   where id = p_batch_id;

  if v_company is null then
    raise exception 'acknowledge_datev_batch: no batch %', p_batch_id;
  end if;

  if not public.has_company_access(v_company) then
    raise exception 'acknowledge_datev_batch: no access to this company'
      using errcode = 'insufficient_privilege';
  end if;

  update public.handover_batches
     set acknowledged_at = now(),
         acknowledged_by = nullif(btrim(coalesce(p_actor, '')), '')
   where id = p_batch_id
     and status = 'bounced'
     and acknowledged_at is null;
end;
$function$;

commit;
