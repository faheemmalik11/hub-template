create or replace function public.cost_analysis_scope_rows(
  p_company_codes text[],
  p_property_code text,
  p_category_id uuid,
  p_account_id uuid,
  p_from date,
  p_to date,
  p_basis text
)
returns table (
  source text,
  outcome text,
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
  vat_amount numeric,
  vat_deductible numeric,
  vat_nondeductible numeric,
  vat_unresolved boolean,
  vat_unresolved_amount numeric,
  net_unknown boolean
)
language sql
stable
as $$
  with live_company as (
    select c.id, c.code, coalesce(c.booking_basis, 'payment_date') as basis
      from public.companies c
     where c.deleted_at is null
  ),
  live_category as (
    select c.id, coalesce(c.parent_id, c.id) as coarse_id
      from public.categories c
     where c.deleted_at is null
  ),
  revenue_category as (
    select c.id
      from public.categories c
     where c.deleted_at is null and c.code = 'REVENUE'
     order by c.sort_order, c.name
     limit 1
  ),
  document_matches as (
    select m.document_id, sum(abs(coalesce(m.amount_matched, 0))) as matched
      from public.document_transaction_matches m
     where m.status = 'confirmed'
     group by m.document_id
  ),
  document_gated as (
    select d.id,
           d.amount_gross,
           d.amount_net,
           d.vat_amount,
           d.vat_deductible_pct,
           d.vat_deductible_amount,
           d.vat_nondeductible_amount,
           d.category_id,
           d.issuer,
           d.invoice_number,
           d.company_code,
           case
             when coalesce(lc.basis, 'payment_date') = 'invoice_date' then coalesce(d.document_date, d.service_date)
             else (d.paid_at at time zone 'UTC')::date
           end as booked_on
      from public.documents d
      left join document_matches dm on dm.document_id = d.id
      left join live_company lc on lc.code = d.company_code
      left join live_category cat on cat.id = d.category_id
     where d.deleted_at is null
       and d.archived_at is null
       and d.not_relevant_at is null
       and d.status <> 'split'
       and abs(coalesce(d.amount_gross, 0)) > 0
       and round(case when d.paid_at is not null then abs(d.amount_gross) else coalesce(dm.matched, 0) end * 100)
           >= round(abs(d.amount_gross) * 100) - round(public.payment_tolerance(abs(d.amount_gross)) * 100)
       and (p_company_codes is null or coalesce(d.company_code = any (p_company_codes), false))
       and (p_property_code is null or d.property_code = p_property_code)
       and (p_category_id is null or cat.coarse_id = p_category_id)
       and (
         p_account_id is null
         or exists (
           select 1
             from public.document_transaction_matches m
             join public.bank_transactions t on t.id = m.transaction_id
            where m.document_id = d.id
              and m.status = 'confirmed'
              and t.account_id = p_account_id
         )
       )
  ),
  document_rows as (
    select 'document'::text as source,
           case when g.booked_on is null then 'not_bucketed' else 'included' end as outcome,
           g.id as document_id,
           null::text as manual_booking_source_id,
           null::uuid as outgoing_invoice_id,
           null::text as accounting_external_id,
           null::text as outgoing_status,
           case
             when p_basis = 'gross' then coalesce(g.amount_gross, 0)
             when g.amount_net is not null then g.amount_net + coalesce(g.vat_nondeductible_amount, 0)
             else coalesce(g.amount_gross, 0)
           end as amount,
           g.category_id,
           g.issuer as issuer_or_customer,
           g.invoice_number,
           g.company_code,
           null::text as note,
           g.booked_on as booking_date,
           coalesce(g.vat_amount, 0) as vat_amount,
           case
             when g.vat_deductible_pct is not null then coalesce(g.vat_deductible_amount, 0)
             when coalesce(g.vat_amount, 0) <> 0 then g.vat_amount
             else 0
           end as vat_deductible,
           case when g.vat_deductible_pct is not null then coalesce(g.vat_nondeductible_amount, 0) else 0 end as vat_nondeductible,
           (
             g.vat_deductible_pct is null
             and g.vat_amount is null
             and g.amount_net is not null
             and g.amount_gross is not null
             and g.amount_gross <> g.amount_net
           ) as vat_unresolved,
           case
             when g.vat_deductible_pct is null
              and g.vat_amount is null
              and g.amount_net is not null
              and g.amount_gross is not null
              and g.amount_gross <> g.amount_net
             then g.amount_gross - g.amount_net
             else 0
           end as vat_unresolved_amount,
           (g.amount_net is null) as net_unknown
      from document_gated g
     where g.booked_on is null
        or ((p_from is null or g.booked_on >= p_from) and (p_to is null or g.booked_on <= p_to))
  ),
  outgoing_matches as (
    select m.outgoing_invoice_id,
           sum(abs(coalesce(m.amount_matched, 0))) as matched,
           max(m.confirmed_at) as confirmed_at
      from public.outgoing_invoice_transaction_matches m
     where m.status = 'confirmed'
     group by m.outgoing_invoice_id
  ),
  outgoing_gated as (
    select i.id,
           i.accounting_external_id,
           i.status,
           i.amount_gross,
           i.amount_net,
           i.invoice_number,
           cu.name as customer_name,
           lc.code as company_code,
           case
             when coalesce(lc.basis, 'payment_date') = 'invoice_date' then i.invoice_date
             else (om.confirmed_at at time zone 'UTC')::date
           end as booked_on,
           (p_property_code is not null or p_account_id is not null) as excluded_by_dimension
      from public.outgoing_invoices i
      left join outgoing_matches om on om.outgoing_invoice_id = i.id
      left join live_company lc on lc.id = i.company_id
      left join public.customers cu on cu.id = i.customer_id
     where i.deleted_at is null
       and abs(coalesce(i.amount_gross, 0)) > 0
       and round(case when i.status = 'paidoff' then abs(i.amount_gross) else coalesce(om.matched, 0) end * 100)
           >= round(abs(i.amount_gross) * 100) - round(public.payment_tolerance(abs(i.amount_gross)) * 100)
       and (p_company_codes is null or coalesce(lc.code = any (p_company_codes), false))
       and (
         p_property_code is not null
         or p_account_id is not null
         or p_category_id is null
         or p_category_id = (select r.id from revenue_category r)
       )
  ),
  revenue_rows as (
    select 'revenue'::text as source,
           case
             when g.excluded_by_dimension then 'excluded'
             when g.booked_on is null then 'not_bucketed'
             else 'included'
           end as outcome,
           null::uuid as document_id,
           null::text as manual_booking_source_id,
           g.id as outgoing_invoice_id,
           g.accounting_external_id,
           g.status as outgoing_status,
           case
             when p_basis = 'gross' then coalesce(g.amount_gross, 0)
             else coalesce(g.amount_net, g.amount_gross, 0)
           end as amount,
           null::uuid as category_id,
           g.customer_name as issuer_or_customer,
           g.invoice_number,
           g.company_code,
           null::text as note,
           g.booked_on as booking_date,
           0::numeric as vat_amount,
           0::numeric as vat_deductible,
           0::numeric as vat_nondeductible,
           false as vat_unresolved,
           0::numeric as vat_unresolved_amount,
           (g.amount_net is null) as net_unknown
      from outgoing_gated g
     where g.excluded_by_dimension
        or g.booked_on is null
        or ((p_from is null or g.booked_on >= p_from) and (p_to is null or g.booked_on <= p_to))
  ),
  manual_gated as (
    select m.source_id,
           m.category_id,
           m.period,
           m.amount,
           m.note,
           lc.code as company_code,
           (p_account_id is not null) as excluded_by_account
      from public.manual_bookings_expanded(
             null,
             make_date(extract(year from current_date)::int - 15, 1, 1),
             make_date(extract(year from current_date)::int + 5, 12, 31)
           ) m
      left join live_company lc on lc.id = m.company_id
      left join live_category cat on cat.id = m.category_id
     where (p_company_codes is null or coalesce(lc.code = any (p_company_codes), false))
       and (
         p_property_code is null
         or m.property_id in (select p.id from public.properties p where p.code = p_property_code)
       )
       and (p_category_id is null or cat.coarse_id = p_category_id)
  ),
  manual_rows as (
    select 'manual'::text as source,
           case when g.excluded_by_account then 'excluded' else 'included' end as outcome,
           null::uuid as document_id,
           g.source_id::text as manual_booking_source_id,
           null::uuid as outgoing_invoice_id,
           null::text as accounting_external_id,
           null::text as outgoing_status,
           g.amount,
           g.category_id,
           null::text as issuer_or_customer,
           null::text as invoice_number,
           g.company_code,
           g.note,
           g.period as booking_date,
           0::numeric as vat_amount,
           0::numeric as vat_deductible,
           0::numeric as vat_nondeductible,
           false as vat_unresolved,
           0::numeric as vat_unresolved_amount,
           false as net_unknown
      from manual_gated g
     where g.excluded_by_account
        or ((p_from is null or g.period >= p_from) and (p_to is null or g.period <= p_to))
  )
  select * from document_rows
  union all
  select * from revenue_rows
  union all
  select * from manual_rows;
$$;

create or replace function public.cost_analysis_summary(
  p_company_codes text[],
  p_property_code text,
  p_category_id uuid,
  p_account_id uuid,
  p_from date,
  p_to date,
  p_basis text
)
returns table (source text, category_id uuid, item_count bigint, amount numeric)
language sql
stable
as $$
  select r.source, r.category_id, count(*), coalesce(sum(r.amount), 0)
    from public.cost_analysis_scope_rows(p_company_codes, p_property_code, p_category_id, p_account_id, p_from, p_to, p_basis) r
   where r.outcome = 'included'
   group by r.source, r.category_id;
$$;

create or replace function public.cost_analysis_flags(
  p_company_codes text[],
  p_property_code text,
  p_category_id uuid,
  p_account_id uuid,
  p_from date,
  p_to date,
  p_basis text
)
returns table (
  not_bucketed_count bigint,
  vat_unresolved_count bigint,
  vat_unresolved_amount numeric,
  cost_net_unknown_count bigint,
  vat_amount_total numeric,
  vat_deductible_total numeric,
  vat_nondeductible_total numeric,
  revenue_not_bucketed_count bigint,
  revenue_excluded_by_dimension_filter bigint,
  revenue_net_unknown_count bigint,
  manual_excluded_by_account_filter bigint,
  first_date date,
  last_date date
)
language sql
stable
as $$
  select count(*) filter (where r.source = 'document' and r.outcome = 'not_bucketed'),
         count(*) filter (where r.source = 'document' and r.outcome = 'included' and r.vat_unresolved),
         coalesce(sum(r.vat_unresolved_amount) filter (where r.source = 'document' and r.outcome = 'included'), 0),
         count(*) filter (where r.source = 'document' and r.outcome = 'included' and r.net_unknown),
         coalesce(sum(r.vat_amount) filter (where r.source = 'document' and r.outcome = 'included'), 0),
         coalesce(sum(r.vat_deductible) filter (where r.source = 'document' and r.outcome = 'included'), 0),
         coalesce(sum(r.vat_nondeductible) filter (where r.source = 'document' and r.outcome = 'included'), 0),
         count(*) filter (where r.source = 'revenue' and r.outcome = 'not_bucketed'),
         count(*) filter (where r.source = 'revenue' and r.outcome = 'excluded'),
         count(*) filter (where r.source = 'revenue' and r.outcome = 'included' and r.net_unknown),
         count(*) filter (where r.source = 'manual' and r.outcome = 'excluded'),
         min(r.booking_date) filter (where r.outcome = 'included'),
         max(r.booking_date) filter (where r.outcome = 'included')
    from public.cost_analysis_scope_rows(p_company_codes, p_property_code, p_category_id, p_account_id, p_from, p_to, p_basis) r;
$$;

create or replace function public.cost_analysis_history(
  p_company_codes text[],
  p_property_code text,
  p_category_id uuid,
  p_account_id uuid,
  p_from date,
  p_to date,
  p_basis text,
  p_granularity text
)
returns table (bucket text, source text, category_id uuid, amount numeric)
language sql
stable
as $$
  select to_char(r.booking_date, case when p_granularity = 'day' then 'YYYY-MM-DD' else 'YYYY-MM' end) as bucket,
         r.source,
         r.category_id,
         coalesce(sum(r.amount), 0)
    from public.cost_analysis_scope_rows(p_company_codes, p_property_code, p_category_id, p_account_id, p_from, p_to, p_basis) r
   where r.outcome = 'included'
     and r.booking_date is not null
   group by 1, r.source, r.category_id
   order by 1, r.source;
$$;

create or replace function public.cost_analysis_items(
  p_company_codes text[],
  p_property_code text,
  p_category_id uuid,
  p_account_id uuid,
  p_from date,
  p_to date,
  p_basis text,
  p_source text,
  p_category_ids uuid[],
  p_uncategorized boolean,
  p_vat_unresolved boolean,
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
  with picked as (
    select r.*
      from public.cost_analysis_scope_rows(p_company_codes, p_property_code, p_category_id, p_account_id, p_from, p_to, p_basis) r
     where r.outcome = 'included'
       and (p_source is null or r.source = p_source)
       and (
         (p_category_ids is null and not coalesce(p_uncategorized, false))
         or r.category_id = any (p_category_ids)
         or (coalesce(p_uncategorized, false)
             and r.source <> 'revenue'
             and (r.category_id is null
                  or coalesce((select coalesce(parent.code, own.code)
                                 from public.categories own
                                 left join public.categories parent on parent.id = own.parent_id
                                where own.id = r.category_id and own.deleted_at is null), 'UNASSIGNED') = 'UNASSIGNED'))
       )
       and (not coalesce(p_vat_unresolved, false) or r.vat_unresolved)
  )
  select p.source, p.document_id, p.manual_booking_source_id, p.outgoing_invoice_id,
         p.accounting_external_id, p.outgoing_status, p.amount, p.category_id,
         p.issuer_or_customer, p.invoice_number, p.company_code, p.note, p.booking_date,
         count(*) over ()
    from picked p
   order by abs(p.amount) desc,
            coalesce(p.document_id::text, p.outgoing_invoice_id::text, p.manual_booking_source_id, ''),
            p.booking_date
   limit least(greatest(coalesce(p_limit, 50), 0), 200)
   offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke execute on function public.cost_analysis_scope_rows(text[], text, uuid, uuid, date, date, text) from public, anon;
revoke execute on function public.cost_analysis_summary(text[], text, uuid, uuid, date, date, text) from public, anon;
revoke execute on function public.cost_analysis_flags(text[], text, uuid, uuid, date, date, text) from public, anon;
revoke execute on function public.cost_analysis_history(text[], text, uuid, uuid, date, date, text, text) from public, anon;
revoke execute on function public.cost_analysis_items(text[], text, uuid, uuid, date, date, text, text, uuid[], boolean, boolean, integer, integer) from public, anon;
grant execute on function public.cost_analysis_scope_rows(text[], text, uuid, uuid, date, date, text) to authenticated;
grant execute on function public.cost_analysis_summary(text[], text, uuid, uuid, date, date, text) to authenticated;
grant execute on function public.cost_analysis_flags(text[], text, uuid, uuid, date, date, text) to authenticated;
grant execute on function public.cost_analysis_history(text[], text, uuid, uuid, date, date, text, text) to authenticated;
grant execute on function public.cost_analysis_items(text[], text, uuid, uuid, date, date, text, text, uuid[], boolean, boolean, integer, integer) to authenticated;
