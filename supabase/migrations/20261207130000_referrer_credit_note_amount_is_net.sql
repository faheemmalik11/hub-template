-- 0110 treated the configured bonus_settings tier amount as gross and backed the net amount out
-- of it, which silently cut a VAT-registered referrer's payout by the VAT rate versus a private
-- referrer paid the same tier for the same work -- nobody decided that. Fabian confirmed the
-- tier amount is net; VAT is added on top to reach the gross total, same convention as
-- grossFromNetCents in src/kit/lib/commission/calculate.ts. Only the compliant-document branch's
-- VAT math changes here; the flat "no other turnover" branch and every validation stay as they are.

begin;

create or replace function public.create_referrer_credit_note(p_bonus_id uuid)
    returns public.outgoing_invoices
    language plpgsql security invoker
    set search_path to 'public'
    as $$
declare
  v_bonus public.deal_referrer_bonuses;
  v_deal public.deals;
  v_referrer public.customers;
  v_company public.companies;
  v_vat_rate numeric(5, 2);
  v_amount_net numeric(14, 2);
  v_amount_gross numeric(14, 2);
  v_invoice_number text;
  v_line_items jsonb;
  v_invoice public.outgoing_invoices;
begin
  select * into v_bonus from public.deal_referrer_bonuses where id = p_bonus_id;
  if not found then
    raise exception 'create_referrer_credit_note: bonus % not found', p_bonus_id;
  end if;
  if v_bonus.status <> 'paid' then
    raise exception 'create_referrer_credit_note: bonus % is not paid', p_bonus_id
      using errcode = 'check_violation';
  end if;
  if v_bonus.has_other_business_turnover is null then
    raise exception 'create_referrer_credit_note: bonus % has not answered the turnover question yet',
      p_bonus_id using errcode = 'check_violation';
  end if;
  if exists (
    select 1 from public.outgoing_invoices
     where deal_id = v_bonus.deal_id and kind = 'referral_credit' and deleted_at is null
  ) then
    raise exception 'create_referrer_credit_note: a credit note already exists for deal %',
      v_bonus.deal_id using errcode = 'unique_violation';
  end if;

  select * into v_deal from public.deals where id = v_bonus.deal_id and deleted_at is null;
  if not found then
    raise exception 'create_referrer_credit_note: deal % not found', v_bonus.deal_id;
  end if;

  if not v_bonus.has_other_business_turnover then
    insert into public.outgoing_invoices (
      company_id, customer_id, kind, deal_id,
      status, invoice_date, amount_net, amount_gross
    ) values (
      v_deal.company_id, v_bonus.referrer_customer_id, 'referral_credit', v_bonus.deal_id,
      'draft', coalesce(v_bonus.paid_at::date, current_date), v_bonus.amount, v_bonus.amount
    )
    returning * into v_invoice;

    return v_invoice;
  end if;

  select * into v_referrer from public.customers where id = v_bonus.referrer_customer_id;
  if v_referrer.tax_number is null and v_referrer.vat_id is null then
    raise exception
      'create_referrer_credit_note: referrer % has no tax number or VAT ID on file, required for a compliant credit note',
      v_bonus.referrer_customer_id using errcode = 'check_violation';
  end if;

  select * into v_company from public.companies where id = v_deal.company_id;
  if v_company.address_street is null or v_company.address_zip is null
     or v_company.address_city is null then
    raise exception
      'create_referrer_credit_note: company % has no address on file, required for a compliant credit note',
      v_deal.company_id using errcode = 'check_violation';
  end if;

  select default_vat_rate into v_vat_rate from public.invoice_settings;
  v_amount_net := v_bonus.amount;
  v_amount_gross := round(v_amount_net * (1 + v_vat_rate / 100), 2);
  v_invoice_number := 'GS-' || to_char(current_date, 'YYYY') || '-'
    || lpad(nextval('public.referrer_credit_note_number_seq')::text, 5, '0');

  v_line_items := jsonb_build_array(jsonb_build_object(
    'description', 'Gutschrift: Tippgeber-Provision',
    'quantity', 1,
    'unit_name', 'Pauschal',
    'service_date', v_bonus.earned_on,
    'amount_net', v_amount_net,
    'vat_rate', v_vat_rate,
    'amount_gross', v_amount_gross
  ));

  insert into public.outgoing_invoices (
    company_id, customer_id, kind, deal_id,
    status, invoice_date, invoice_number, amount_net, amount_gross, line_items
  ) values (
    v_deal.company_id, v_bonus.referrer_customer_id, 'referral_credit', v_bonus.deal_id,
    'draft', coalesce(v_bonus.paid_at::date, current_date), v_invoice_number,
    v_amount_net, v_amount_gross, v_line_items
  )
  returning * into v_invoice;

  return v_invoice;
end;
$$;

revoke execute on function public.create_referrer_credit_note(uuid) from public, anon;
grant execute on function public.create_referrer_credit_note(uuid) to authenticated;

commit;
