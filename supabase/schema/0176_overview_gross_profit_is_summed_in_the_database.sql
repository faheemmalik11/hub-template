create or replace function public.overview_gross_profit(p_from date, p_to date)
returns numeric
language sql stable
as $$
  with category_code as (
    select c.id, coalesce(p.code, c.code) as coarse_code
      from public.categories c
      left join public.categories p on p.id = c.parent_id and p.deleted_at is null
     where c.deleted_at is null
  ),
  company_basis as (
    select id, coalesce(booking_basis, 'payment_date') as basis
      from public.companies
     where deleted_at is null
  ),
  document_paid as (
    select m.document_id, sum(abs(coalesce(m.amount_matched, 0))) as matched
      from public.document_transaction_matches m
     where m.status = 'confirmed'
     group by m.document_id
  ),
  document_items as (
    select cc.coarse_code,
           case
             when d.amount_net is not null then d.amount_net + coalesce(d.vat_nondeductible_amount, 0)
             else coalesce(d.amount_gross, 0)
           end as amount,
           case
             when coalesce(b.basis, 'payment_date') = 'invoice_date' then coalesce(d.document_date, d.service_date)
             else (d.paid_at at time zone 'UTC')::date
           end as booked_on
      from public.documents d
      left join document_paid dp on dp.document_id = d.id
      left join company_basis b on b.id = d.company_id
      left join category_code cc on cc.id = d.category_id
     where d.deleted_at is null
       and d.archived_at is null
       and d.not_relevant_at is null
       and d.status <> 'split'
       and abs(coalesce(d.amount_gross, 0)) > 0
       and round(case when d.paid_at is not null then abs(coalesce(d.amount_gross, 0)) else coalesce(dp.matched, 0) end * 100)
           >= round(abs(d.amount_gross) * 100) - round(public.payment_tolerance(abs(d.amount_gross)) * 100)
  ),
  outgoing_paid as (
    select m.outgoing_invoice_id,
           sum(abs(coalesce(m.amount_matched, 0))) as matched,
           max(m.confirmed_at) as confirmed_at
      from public.outgoing_invoice_transaction_matches m
     where m.status = 'confirmed'
     group by m.outgoing_invoice_id
  ),
  revenue_items as (
    select 'REVENUE'::text as coarse_code,
           coalesce(i.amount_net, i.amount_gross, 0) as amount,
           case
             when coalesce(b.basis, 'payment_date') = 'invoice_date' then i.invoice_date
             else (op.confirmed_at at time zone 'UTC')::date
           end as booked_on
      from public.outgoing_invoices i
      left join outgoing_paid op on op.outgoing_invoice_id = i.id
      left join company_basis b on b.id = i.company_id
     where i.deleted_at is null
       and abs(coalesce(i.amount_gross, 0)) > 0
       and round(case when i.status = 'paidoff' then abs(coalesce(i.amount_gross, 0)) else coalesce(op.matched, 0) end * 100)
           >= round(abs(i.amount_gross) * 100) - round(public.payment_tolerance(abs(i.amount_gross)) * 100)
  ),
  manual_items as (
    select cc.coarse_code, m.amount, m.period as booked_on
      from public.manual_bookings_expanded(
             null,
             make_date(extract(year from current_date)::int - 15, 1, 1),
             make_date(extract(year from current_date)::int + 5, 12, 31)
           ) m
      left join category_code cc on cc.id = m.category_id
  ),
  scoped as (
    select coarse_code, amount from document_items
     where booked_on is not null and (p_from is null or booked_on >= p_from) and (p_to is null or booked_on <= p_to)
    union all
    select coarse_code, amount from revenue_items
     where booked_on is not null and (p_from is null or booked_on >= p_from) and (p_to is null or booked_on <= p_to)
    union all
    select coarse_code, amount from manual_items
     where (p_from is null or booked_on >= p_from) and (p_to is null or booked_on <= p_to)
  )
  select coalesce(sum(amount) filter (where coarse_code = 'REVENUE'), 0)
       - coalesce(sum(amount) filter (where coarse_code = 'COGS_MATERIAL'), 0)
    from scoped;
$$;

revoke execute on function public.overview_gross_profit(date, date) from public, anon;
grant execute on function public.overview_gross_profit(date, date) to authenticated;
