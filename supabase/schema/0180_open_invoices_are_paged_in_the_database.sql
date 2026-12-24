create or replace function public.open_invoice_page(
  p_company uuid,
  p_without_company boolean,
  p_type text,
  p_due text,
  p_from date,
  p_to date,
  p_search text,
  p_closing_discount boolean,
  p_blocked boolean,
  p_sort text,
  p_dir text,
  p_limit integer,
  p_offset integer,
  p_today date
)
returns table (
  row_type text,
  id uuid,
  company_id uuid,
  supplier_id uuid,
  counterparty text,
  invoice_number text,
  amount_gross numeric,
  matched numeric,
  created_at timestamptz,
  invoice_date date,
  due_date date,
  blocker text,
  early_payment_deadline date,
  early_payment_discount_percent numeric,
  early_payment_discount_amount numeric,
  total_count bigint
)
language sql stable
as $$
  with incoming as (
    select 'incoming'::text as row_type, o.id, o.company_id, o.supplier_id,
           coalesce(s.name, o.issuer, '') as counterparty,
           o.invoice_number, o.amount_gross, coalesce(o.matched_sum, 0) as matched,
           o.created_at, o.document_date as invoice_date, o.due_date, o.open_blocker::text as blocker,
           o.early_payment_deadline, o.early_payment_discount_percent, o.early_payment_discount_amount,
           concat_ws(' ', s.name, o.issuer, o.invoice_number, o.company_code, c.name, o.property_code,
                     o.cost_category) as search_text
      from public.v_open_items o
      left join public.suppliers s on s.id = o.supplier_id
      left join public.companies c on c.id = o.company_id
     where case when p_blocked then o.open_blocker is not null else o.is_open end
  ),
  outgoing as (
    select 'outgoing'::text, i.id, i.company_id, null::uuid,
           coalesce(cu.name, ''), i.invoice_number, i.amount_gross, coalesce(m.matched, 0),
           i.created_at, i.invoice_date, i.due_date, null::text,
           null::date, null::numeric, null::numeric,
           concat_ws(' ', cu.name, i.invoice_number, c.code, c.name)
      from public.outgoing_invoices i
      left join public.customers cu on cu.id = i.customer_id
      left join public.companies c on c.id = i.company_id
      left join lateral (
        select sum(abs(coalesce(t.amount_matched, 0))) as matched
          from public.outgoing_invoice_transaction_matches t
         where t.outgoing_invoice_id = i.id and t.status = 'confirmed'
      ) m on true
     where not p_blocked
       and i.deleted_at is null
       and i.status = 'open'
       and not (
         abs(coalesce(i.amount_gross, 0)) > 0
         and round(coalesce(m.matched, 0) * 100)
             >= round(abs(i.amount_gross) * 100) - round(public.payment_tolerance(abs(i.amount_gross)) * 100)
       )
  ),
  merged as (
    select * from incoming union all select * from outgoing
  ),
  terms as (
    select coalesce(array_agg(replace(replace(replace(regexp_replace(w, '\.(?=\d{3}\y)', '', 'g'), '\', '\\'), '%', '\%'), '_', '\_')), '{}') as list
      from regexp_split_to_table(lower(coalesce(p_search, '')), '\s+') as w
     where btrim(w) <> ''
  ),
  filtered as (
    select m.*,
           greatest(abs(coalesce(m.amount_gross, 0)) - m.matched, 0) as rest,
           coalesce(m.due_date, m.invoice_date, m.created_at::date) as urgency_date
      from merged m
      cross join terms
     where (p_type is null or p_type = 'all' or m.row_type = p_type or p_blocked)
       and (p_company is null or m.company_id = p_company)
       and (not p_without_company or m.company_id is null)
       and (p_from is null or coalesce(m.invoice_date, m.created_at::date) >= p_from)
       and (p_to is null or coalesce(m.invoice_date, m.created_at::date) <= p_to)
       and (p_due is null or p_due = 'all' or
            case
              when m.due_date is null then 'unknown'
              when m.due_date < p_today then 'overdue'
              when m.due_date = p_today then 'today'
              when m.due_date - p_today <= 3 then 'within_3_days'
              when m.due_date - p_today <= 7 then 'within_week'
              else 'later'
            end = p_due)
       and (not p_closing_discount
            or (m.early_payment_deadline is not null
                and m.early_payment_deadline - p_today between 0 and 3))
       and not exists (
         select 1 from unnest(terms.list) as term
          where lower(m.search_text) not like '%' || term || '%'
            and replace(to_char(abs(coalesce(m.amount_gross, 0)), 'FM9999999990.00'), '.', ',') not like '%' || term || '%'
            and to_char(abs(coalesce(m.amount_gross, 0)), 'FM9999999990.00') not like '%' || term || '%'
       )
  )
  select f.row_type, f.id, f.company_id, f.supplier_id, f.counterparty, f.invoice_number, f.amount_gross,
         f.matched, f.created_at, f.invoice_date, f.due_date, f.blocker, f.early_payment_deadline,
         f.early_payment_discount_percent, f.early_payment_discount_amount, count(*) over ()
    from filtered f
   order by
     case when p_sort = 'counterparty' and p_dir = 'asc' then lower(f.counterparty) end asc,
     case when p_sort = 'counterparty' and p_dir = 'desc' then lower(f.counterparty) end desc,
     case when p_sort = 'amount' and p_dir = 'asc' then f.rest end asc,
     case when p_sort = 'amount' and p_dir = 'desc' then f.rest end desc,
     case when p_sort = 'invoiceDate' and p_dir = 'asc' then f.invoice_date end asc nulls last,
     case when p_sort = 'invoiceDate' and p_dir = 'desc' then f.invoice_date end desc nulls last,
     case when p_sort = 'due' and p_dir = 'asc' then f.urgency_date end asc nulls last,
     case when p_sort = 'due' and p_dir = 'desc' then f.urgency_date end desc nulls last,
     case when p_sort not in ('counterparty', 'amount', 'invoiceDate', 'due') and p_dir = 'asc' then f.created_at end asc nulls last,
     case when p_sort not in ('counterparty', 'amount', 'invoiceDate', 'due') and p_dir = 'desc' then f.created_at end desc nulls last,
     f.id
   limit greatest(p_limit, 0) offset greatest(p_offset, 0);
$$;

create or replace function public.open_invoice_blocked_count()
returns bigint
language sql stable
as $$
  select count(*) from public.v_open_items where open_blocker is not null;
$$;

create or replace function public.confirmed_allocations_for_transactions(p_ids uuid[])
returns table (transaction_id uuid, incoming_allocated numeric, outgoing_allocated numeric)
language sql stable
as $$
  select t.id,
         coalesce((select sum(abs(coalesce(m.amount_matched, 0)))
                     from public.document_transaction_matches m
                    where m.transaction_id = t.id and m.status = 'confirmed'), 0),
         coalesce((select sum(abs(coalesce(m.amount_matched, 0)))
                     from public.outgoing_invoice_transaction_matches m
                    where m.transaction_id = t.id and m.status = 'confirmed'), 0)
    from unnest(p_ids) as t(id);
$$;

revoke execute on function public.open_invoice_page(uuid, boolean, text, text, date, date, text, boolean, boolean, text, text, integer, integer, date) from public, anon;
revoke execute on function public.open_invoice_blocked_count() from public, anon;
revoke execute on function public.confirmed_allocations_for_transactions(uuid[]) from public, anon;
grant execute on function public.open_invoice_page(uuid, boolean, text, text, date, date, text, boolean, boolean, text, text, integer, integer, date) to authenticated;
grant execute on function public.open_invoice_blocked_count() to authenticated;
grant execute on function public.confirmed_allocations_for_transactions(uuid[]) to authenticated;
