-- 0110/0114 numbered a compliant referrer credit note GS-<year>-<00000> off a single
-- never-resetting sequence -- never matching Fabian's 7 Dec answer ("no separate range, keep her
-- existing format"), caught only once he sent the bookkeeper's real Lexware numbers, 9 Dec 2026:
-- format YYYY-NN, two-digit zero-padded, and the counter resets every year (2025's last was
-- 2025-05, 2026's is 2026-13). Credit notes stay off until after go-live, so the Hub's first one
-- will almost certainly land in 2027 and must read 2027-01, not continue 2026's count and not
-- restart the old sequence at 14 -- a flat sequence can do one or the other, never both. Replaced
-- with a per-year counter table instead, seeded with both known years so a credit note switched on
-- before the year turns over still continues the bookkeeper's real range without a gap.

begin;

create table if not exists public.referrer_credit_note_counters (
    year integer primary key,
    last_number integer not null default 0
);

alter table public.referrer_credit_note_counters enable row level security;

insert into public.referrer_credit_note_counters (year, last_number) values
  (2025, 5),
  (2026, 13)
on conflict (year) do nothing;

-- Definer, because create_referrer_credit_note runs invoker and the counters table carries RLS
-- with no policy on purpose: nobody reaches the running number except through this one place, same
-- treatment as 0042's feature_settings_audit.
create or replace function public.next_referrer_credit_note_number()
    returns text
    language plpgsql security definer
    set search_path to 'public'
    as $$
declare
  v_year integer := extract(year from current_date)::integer;
  v_next integer;
begin
  insert into public.referrer_credit_note_counters (year, last_number)
  values (v_year, 0)
  on conflict (year) do nothing;

  update public.referrer_credit_note_counters
     set last_number = last_number + 1
   where year = v_year
  returning last_number into v_next;

  return v_year::text || '-' || lpad(v_next::text, 2, '0');
end;
$$;

revoke execute on function public.next_referrer_credit_note_number() from public, anon;
grant execute on function public.next_referrer_credit_note_number() to authenticated;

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
  v_invoice_number := public.next_referrer_credit_note_number();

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
