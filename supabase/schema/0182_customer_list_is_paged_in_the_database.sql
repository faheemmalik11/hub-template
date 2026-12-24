create or replace function public.customer_page(
  p_company uuid,
  p_search text,
  p_only_overdue boolean,
  p_without_email boolean,
  p_sort text,
  p_dir text,
  p_limit integer,
  p_offset integer
)
returns table (
  id uuid,
  invoice_count bigint,
  invoice_total numeric,
  overdue_count bigint,
  total_count bigint
)
language sql stable
as $$
  with term as (
    select lower(btrim(coalesce(p_search, ''))) as raw
  ),
  matched as (
    select c.id,
           coalesce(t.invoice_count, 0) as invoice_count,
           coalesce(t.invoice_total, 0) as invoice_total,
           coalesce(t.overdue_count, 0) as overdue_count,
           lower(coalesce(c.name, '')) as sort_name,
           coalesce(co.code, '') as company_code
      from public.customers c
      left join public.companies co on co.id = c.company_id
      left join public.v_customer_invoice_totals t on t.customer_id = c.id
      cross join term
     where c.deleted_at is null
       and (p_company is null or c.company_id = p_company)
       and (not p_without_email or btrim(coalesce(c.email, '')) = '')
       and (not p_only_overdue or coalesce(t.overdue_count, 0) > 0)
       and (term.raw = ''
            or lower(concat_ws(' ', c.name, c.email, co.code))
               like '%' || replace(replace(replace(term.raw, '\', '\\'), '%', '\%'), '_', '\_') || '%')
  )
  select m.id, m.invoice_count, m.invoice_total, m.overdue_count, count(*) over ()
    from matched m
   order by
     case when p_sort = 'summe' and p_dir = 'asc' then m.invoice_total end asc,
     case when p_sort = 'summe' and p_dir = 'desc' then m.invoice_total end desc,
     case when p_sort = 'anzahl' and p_dir = 'asc' then m.invoice_count end asc,
     case when p_sort = 'anzahl' and p_dir = 'desc' then m.invoice_count end desc,
     case when p_sort = 'ueberfaellig' and p_dir = 'asc' then m.overdue_count end asc,
     case when p_sort = 'ueberfaellig' and p_dir = 'desc' then m.overdue_count end desc,
     case when p_sort = 'gesellschaft' and p_dir = 'asc' then lower(m.company_code) end asc,
     case when p_sort = 'gesellschaft' and p_dir = 'desc' then lower(m.company_code) end desc,
     case when p_sort not in ('summe', 'anzahl', 'ueberfaellig', 'gesellschaft') and p_dir = 'desc' then m.sort_name end desc,
     m.sort_name asc,
     m.id
   limit greatest(p_limit, 0) offset greatest(p_offset, 0);
$$;

create or replace function public.customer_list_facets()
returns table (company_code text, overdue_customers bigint, customers_without_email bigint)
language sql stable
as $$
  with base as (
    select c.id, c.email, co.code,
           coalesce(t.overdue_count, 0) as overdue_count
      from public.customers c
      left join public.companies co on co.id = c.company_id
      left join public.v_customer_invoice_totals t on t.customer_id = c.id
     where c.deleted_at is null
  )
  select null::text,
         count(*) filter (where overdue_count > 0),
         count(*) filter (where btrim(coalesce(email, '')) = '')
    from base
  union all
  select distinct code, null::bigint, null::bigint from base where code is not null;
$$;

revoke execute on function public.customer_page(uuid, text, boolean, boolean, text, text, integer, integer) from public, anon;
revoke execute on function public.customer_list_facets() from public, anon;
grant execute on function public.customer_page(uuid, text, boolean, boolean, text, text, integer, integer) to authenticated;
grant execute on function public.customer_list_facets() to authenticated;
