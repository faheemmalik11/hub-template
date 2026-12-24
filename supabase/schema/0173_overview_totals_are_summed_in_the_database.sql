create or replace function public.overview_document_totals(p_from date, p_to date)
returns table (document_count bigint, amount_gross numeric)
language sql stable
as $$
  select count(*), coalesce(sum(d.amount_gross), 0)
    from public.documents d
   where d.deleted_at is null
     and d.archived_at is null
     and d.not_relevant_at is null
     and d.private_hold = false
     and d.status <> 'split'
     and (p_from is null or d.document_date >= p_from)
     and (p_to is null or d.document_date <= p_to);
$$;

create or replace function public.overview_document_totals_by_day(p_from date, p_to date)
returns table (day date, document_count bigint, amount_gross numeric)
language sql stable
as $$
  select d.document_date, count(*), coalesce(sum(d.amount_gross), 0)
    from public.documents d
   where d.deleted_at is null
     and d.archived_at is null
     and d.not_relevant_at is null
     and d.private_hold = false
     and d.status <> 'split'
     and d.document_date is not null
     and (p_from is null or d.document_date >= p_from)
     and (p_to is null or d.document_date <= p_to)
   group by d.document_date
   order by d.document_date;
$$;

create or replace function public.overview_outgoing_totals(p_from date, p_to date)
returns table (invoice_count bigint, amount_gross numeric)
language sql stable
as $$
  select count(*), coalesce(sum(o.amount_gross), 0)
    from public.outgoing_invoices o
   where o.deleted_at is null
     and coalesce(o.status, '') not in ('draft', 'voided')
     and ((p_from is null and p_to is null)
          or (o.invoice_date is not null
              and (p_from is null or o.invoice_date >= p_from)
              and (p_to is null or o.invoice_date <= p_to)));
$$;

create or replace function public.overview_outgoing_totals_by_day(p_from date, p_to date)
returns table (day date, invoice_count bigint, amount_gross numeric)
language sql stable
as $$
  select o.invoice_date, count(*), coalesce(sum(o.amount_gross), 0)
    from public.outgoing_invoices o
   where o.deleted_at is null
     and coalesce(o.status, '') not in ('draft', 'voided')
     and o.invoice_date is not null
     and (p_from is null or o.invoice_date >= p_from)
     and (p_to is null or o.invoice_date <= p_to)
   group by o.invoice_date
   order by o.invoice_date;
$$;

revoke execute on function public.overview_document_totals(date, date) from public, anon;
revoke execute on function public.overview_document_totals_by_day(date, date) from public, anon;
revoke execute on function public.overview_outgoing_totals(date, date) from public, anon;
revoke execute on function public.overview_outgoing_totals_by_day(date, date) from public, anon;
grant execute on function public.overview_document_totals(date, date) to authenticated;
grant execute on function public.overview_document_totals_by_day(date, date) to authenticated;
grant execute on function public.overview_outgoing_totals(date, date) to authenticated;
grant execute on function public.overview_outgoing_totals_by_day(date, date) to authenticated;
