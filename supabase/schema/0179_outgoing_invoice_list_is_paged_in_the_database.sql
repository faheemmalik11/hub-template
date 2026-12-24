create or replace function public.outgoing_invoice_effective_status(
  p_status text, p_due date, p_expected date, p_today date
)
returns text
language sql immutable
as $$
  select case
    when p_status in ('paidoff', 'paid') then 'paid'
    when p_status in ('voided', 'cancelled') then 'voided'
    when p_status = 'draft' then 'draft'
    when coalesce(p_due, p_expected) is not null and coalesce(p_due, p_expected) < p_today then 'overdue'
    else 'open'
  end;
$$;

create or replace function public.outgoing_invoice_page(
  p_company uuid,
  p_search text,
  p_status text,
  p_sort text,
  p_dir text,
  p_limit integer,
  p_offset integer,
  p_today date
)
returns table (id uuid, total_count bigint)
language sql stable
as $$
  with term as (
    select '%' || replace(replace(replace(btrim(coalesce(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern,
           btrim(coalesce(p_search, '')) <> '' as active
  ),
  matched as (
    select i.id,
           coalesce(c.name, '') as customer_name,
           coalesce(i.invoice_date::text, '') as invoice_date_text,
           coalesce(coalesce(i.due_date, i.expected_payment_on)::text, '') as due_text,
           coalesce(i.amount_gross, 0) as amount
      from public.outgoing_invoices i
      left join public.customers c on c.id = i.customer_id
      cross join term
     where i.deleted_at is null
       and (p_company is null or i.company_id = p_company)
       and (not term.active or i.invoice_number ilike term.pattern or c.name ilike term.pattern)
       and (p_status is null
            or public.outgoing_invoice_effective_status(i.status, i.due_date, i.expected_payment_on, p_today) = p_status)
  )
  select m.id, count(*) over ()
    from matched m
   order by
     case when p_sort = 'customer' and p_dir = 'asc' then lower(m.customer_name) end asc,
     case when p_sort = 'customer' and p_dir = 'desc' then lower(m.customer_name) end desc,
     case when p_sort = 'amount' and p_dir = 'asc' then m.amount end asc,
     case when p_sort = 'amount' and p_dir = 'desc' then m.amount end desc,
     case when p_sort = 'due' and p_dir = 'asc' then m.due_text end asc,
     case when p_sort = 'due' and p_dir = 'desc' then m.due_text end desc,
     case when p_sort not in ('customer', 'amount', 'due') and p_dir = 'asc' then m.invoice_date_text end asc,
     case when p_sort not in ('customer', 'amount', 'due') and p_dir = 'desc' then m.invoice_date_text end desc,
     m.id
   limit greatest(p_limit, 0) offset greatest(p_offset, 0);
$$;

create or replace function public.outgoing_invoice_queue(p_company uuid, p_search text, p_today date)
returns table (effective_status text, invoice_count bigint, amount_gross numeric)
language sql stable
as $$
  with term as (
    select '%' || replace(replace(replace(btrim(coalesce(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern,
           btrim(coalesce(p_search, '')) <> '' as active
  )
  select public.outgoing_invoice_effective_status(i.status, i.due_date, i.expected_payment_on, p_today),
         count(*),
         coalesce(sum(coalesce(i.amount_gross, 0)), 0)
    from public.outgoing_invoices i
    left join public.customers c on c.id = i.customer_id
    cross join term
   where i.deleted_at is null
     and (p_company is null or i.company_id = p_company)
     and (not term.active or i.invoice_number ilike term.pattern or c.name ilike term.pattern)
   group by 1;
$$;

revoke execute on function public.outgoing_invoice_page(uuid, text, text, text, text, integer, integer, date) from public, anon;
revoke execute on function public.outgoing_invoice_queue(uuid, text, date) from public, anon;
grant execute on function public.outgoing_invoice_page(uuid, text, text, text, text, integer, integer, date) to authenticated;
grant execute on function public.outgoing_invoice_queue(uuid, text, date) to authenticated;
