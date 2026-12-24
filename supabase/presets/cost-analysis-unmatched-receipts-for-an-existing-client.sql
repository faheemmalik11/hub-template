begin;

create or replace function public.cost_analysis_unmatched_rows(
  p_company_codes text[],
  p_property_code text,
  p_category_id uuid,
  p_account_id uuid,
  p_from date,
  p_to date,
  p_basis text
)
returns table (
  document_id uuid,
  amount numeric,
  category_id uuid,
  issuer_or_customer text,
  invoice_number text,
  company_code text,
  invoice_date date
)
language sql
stable
as $$
  with document_matches as (
    select m.document_id, sum(abs(coalesce(m.amount_matched, 0))) as matched
      from public.document_transaction_matches m
     where m.status = 'confirmed'
     group by m.document_id
  ),
  live_category as (
    select c.id, coalesce(c.parent_id, c.id) as coarse_id
      from public.categories c
     where c.deleted_at is null
  )
  select d.id,
         case
           when p_basis = 'gross' then coalesce(d.amount_gross, 0)
           when d.amount_net is not null then d.amount_net + coalesce(d.vat_nondeductible_amount, 0)
           else coalesce(d.amount_gross, 0)
         end,
         d.category_id,
         d.issuer,
         d.invoice_number,
         d.company_code,
         coalesce(d.document_date, d.service_date)
    from public.documents d
    left join document_matches dm on dm.document_id = d.id
    left join live_category cat on cat.id = d.category_id
   where p_account_id is null
     and d.deleted_at is null
     and d.archived_at is null
     and d.not_relevant_at is null
     and d.status <> 'split'
     and not (
       abs(coalesce(d.amount_gross, 0)) > 0
       and round(case when d.paid_at is not null then abs(d.amount_gross) else coalesce(dm.matched, 0) end * 100)
           >= round(abs(d.amount_gross) * 100) - round(public.payment_tolerance(abs(d.amount_gross)) * 100)
     )
     and (p_company_codes is null or coalesce(d.company_code = any (p_company_codes), false))
     and (p_property_code is null or d.property_code = p_property_code)
     and (p_category_id is null or cat.coarse_id = p_category_id)
     and (
       case
         when coalesce(d.document_date, d.service_date) is null then p_from is null and p_to is null
         else (p_from is null or coalesce(d.document_date, d.service_date) >= p_from)
          and (p_to is null or coalesce(d.document_date, d.service_date) <= p_to)
       end
     )
$$;

create or replace function public.cost_analysis_unmatched_summary(
  p_company_codes text[],
  p_property_code text,
  p_category_id uuid,
  p_account_id uuid,
  p_from date,
  p_to date,
  p_basis text
)
returns table (item_count bigint, amount numeric)
language sql
stable
as $$
  select count(*), coalesce(sum(r.amount), 0)
    from public.cost_analysis_unmatched_rows(p_company_codes, p_property_code, p_category_id, p_account_id, p_from, p_to, p_basis) r;
$$;

create or replace function public.cost_analysis_unmatched_items(
  p_company_codes text[],
  p_property_code text,
  p_category_id uuid,
  p_account_id uuid,
  p_from date,
  p_to date,
  p_basis text,
  p_limit integer,
  p_offset integer
)
returns table (
  source text,
  document_id uuid,
  manual_booking_source_id text,
  outgoing_invoice_id uuid,
  accounting_external_id text,
  outgoing_status text,
  amount numeric,
  category_id uuid,
  issuer_or_customer text,
  invoice_number text,
  company_code text,
  note text,
  booking_date date,
  total_count bigint
)
language sql
stable
as $$
  select 'document'::text, r.document_id, null::text, null::uuid, null::text, null::text,
         r.amount, r.category_id, r.issuer_or_customer, r.invoice_number, r.company_code, null::text,
         r.invoice_date, count(*) over ()
    from public.cost_analysis_unmatched_rows(p_company_codes, p_property_code, p_category_id, p_account_id, p_from, p_to, p_basis) r
   order by abs(r.amount) desc, r.document_id::text
   limit least(greatest(coalesce(p_limit, 50), 0), 200)
   offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke execute on function public.cost_analysis_unmatched_rows(text[], text, uuid, uuid, date, date, text) from public, anon;
revoke execute on function public.cost_analysis_unmatched_summary(text[], text, uuid, uuid, date, date, text) from public, anon;
revoke execute on function public.cost_analysis_unmatched_items(text[], text, uuid, uuid, date, date, text, integer, integer) from public, anon;
grant execute on function public.cost_analysis_unmatched_rows(text[], text, uuid, uuid, date, date, text) to authenticated;
grant execute on function public.cost_analysis_unmatched_summary(text[], text, uuid, uuid, date, date, text) to authenticated;
grant execute on function public.cost_analysis_unmatched_items(text[], text, uuid, uuid, date, date, text, integer, integer) to authenticated;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('reports.unmatched_receipts_warning', 'section', 'page.reports', 'reports', 'Hinweis auf Belege ohne Zahlung', 'Warning for receipts without a payment', false, 716)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.role_permissions (role_id, permission_key)
select r.id, 'reports.unmatched_receipts_warning' from public.roles r
on conflict do nothing;

commit;
