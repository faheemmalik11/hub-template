begin;

create or replace function public.require_history_right(p_table_name text) returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_allowed boolean;
begin
  if auth.uid() is null then
    return;
  end if;
  v_allowed := case
    when p_table_name = 'documents' then public.may_write('documents.write')
    when p_table_name in ('manual_bookings', 'outgoing_invoices')
      then public.may_write('documents.write') or public.may_write('bank.write')
    when p_table_name = 'opos_whitelist_rules' then public.may_write('bank.write')
    when p_table_name = 'category_account_mapping' then public.may_write('rules.write')
    when p_table_name in ('channels', 'channel_folders', 'confidence_settings',
                          'filename_settings', 'invoice_settings')
      then public.may_write('settings.manage')
    when p_table_name in ('app_users', 'role_permissions') then public.is_admin()
    else false
  end;
  if not coalesce(v_allowed, false) then
    raise exception 'this account may not write history for ''%''', p_table_name
      using errcode = 'insufficient_privilege';
  end if;
end;
$$;
revoke execute on function public.require_history_right(text) from public, anon, authenticated;

alter table public.change_history
    add column if not exists actor_user_id uuid references public.app_users(id) on delete restrict,
    add column if not exists actor_kind text not null default 'system';

alter table public.change_history
    drop constraint if exists change_history_actor_kind_known,
    add constraint change_history_actor_kind_known
        check (actor_kind in ('user', 'system', 'pipeline', 'onboarding'));

create or replace function public.log_change_history(
    p_table_name text,
    p_record_id uuid,
    p_type text,
    p_text text,
    p_data jsonb default null
) returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_email text := nullif(auth.jwt() ->> 'email', '');
  v_actor text := coalesce(v_email, 'hub');
  v_actor_user_id uuid;
begin
  perform public.require_history_right(p_table_name);
  if v_email is not null then
    select id into v_actor_user_id from public.app_users where lower(email) = lower(v_email) limit 1;
  end if;

  insert into public.change_history (table_name, record_id, type, text, data, actor, actor_user_id, actor_kind, at)
  values (p_table_name, p_record_id, p_type, p_text, p_data, v_actor,
          v_actor_user_id, case when v_actor_user_id is not null then 'user' else 'system' end, now());
end;
$$;

CREATE OR REPLACE FUNCTION public.learn_assignment_rule_from_match(p_match uuid, p_actor text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_match   public.document_transaction_matches;
  v_inv     public.documents;
  v_txn     public.bank_transactions;
  v_pattern text;
  v_existing uuid;
  v_rule_id  uuid;
begin
  select * into v_match from public.document_transaction_matches where id = p_match;
  if not found then
    return null;
  end if;

  select * into v_inv from public.documents where id = v_match.document_id and deleted_at is null;
  if not found or v_inv.supplier_id is null then
    return null;
  end if;
  perform public.require_write('bank.write', v_inv.company_id);
  if auth.uid() is not null then
    p_actor := coalesce(nullif(auth.jwt() ->> 'email', ''), p_actor);
  end if;
  if v_inv.is_demo then
    return null;
  end if;

  if coalesce(v_inv.cost_category_source, 'ai') not in ('rule', 'human') then
    return null;
  end if;
  if v_inv.category_id is null and coalesce(v_inv.cost_category, '') = '' then
    return null;
  end if;

  select * into v_txn from public.bank_transactions where id = v_match.transaction_id;
  if found and v_txn.transaction_type = 'lastschrift' and coalesce(v_txn.payment_reference, '') <> '' then
    v_pattern := v_txn.payment_reference;
  else
    v_pattern := null;
  end if;

  select id into v_existing
    from public.assignment_rules
   where target = 'cost_category'
     and deleted_at is null
     and supplier_id = v_inv.supplier_id
     and business_line_id is null and property_id is null and company_id is null
     and coalesce(lower(btrim(reference_pattern)), '') = coalesce(lower(btrim(v_pattern)), '');

  if v_existing is not null then
    update public.assignment_rules
       set cost_category = v_inv.cost_category,
           category_id = v_inv.category_id,
           is_active = true,
           note = 'Learned from a confirmed bank match (last updated from document '
                  || v_inv.id || ').',
           updated_at = now()
     where id = v_existing
    returning id into v_rule_id;
    return v_rule_id;
  end if;

  insert into public.assignment_rules (
    target, cost_category, category_id, supplier_id, reference_pattern, created_by, note
  ) values (
    'cost_category', v_inv.cost_category, v_inv.category_id, v_inv.supplier_id, v_pattern, p_actor,
    'Learned from a confirmed bank match (document ' || v_inv.id || ').'
  )
  returning id into v_rule_id;
  return v_rule_id;
end $$;

revoke execute on function public.acknowledge_filing_failure(uuid) from anon;

commit;
