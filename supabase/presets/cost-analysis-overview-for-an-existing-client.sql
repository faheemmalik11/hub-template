begin;

create or replace function public.cost_analysis_overview(
  p_company_codes text[],
  p_property_code text,
  p_category_id uuid,
  p_account_id uuid,
  p_from date,
  p_to date,
  p_basis text
)
returns jsonb
language sql
stable
as $$
  with scope as materialized (
    select * from public.cost_analysis_scope_rows(p_company_codes, p_property_code, p_category_id, p_account_id, p_from, p_to, p_basis)
  ),
  included as (
    select * from scope r where r.outcome = 'included'
  ),
  summary as (
    select coalesce(jsonb_agg(jsonb_build_object(
             'source', s.source, 'category_id', s.category_id, 'item_count', s.item_count, 'amount', s.amount)), '[]'::jsonb) as rows
      from (
        select i.source, i.category_id, count(*) as item_count, coalesce(sum(i.amount), 0) as amount
          from included i
         group by i.source, i.category_id
      ) s
  ),
  flags as (
    select count(*) filter (where r.source = 'document' and r.outcome = 'not_bucketed') as not_bucketed_count,
           count(*) filter (where r.source = 'document' and r.outcome = 'included' and r.vat_unresolved) as vat_unresolved_count,
           coalesce(sum(r.vat_unresolved_amount) filter (where r.source = 'document' and r.outcome = 'included'), 0) as vat_unresolved_amount,
           count(*) filter (where r.source = 'document' and r.outcome = 'included' and r.net_unknown) as cost_net_unknown_count,
           coalesce(sum(r.vat_amount) filter (where r.source = 'document' and r.outcome = 'included'), 0) as vat_amount_total,
           coalesce(sum(r.vat_deductible) filter (where r.source = 'document' and r.outcome = 'included'), 0) as vat_deductible_total,
           coalesce(sum(r.vat_nondeductible) filter (where r.source = 'document' and r.outcome = 'included'), 0) as vat_nondeductible_total,
           count(*) filter (where r.source = 'revenue' and r.outcome = 'not_bucketed') as revenue_not_bucketed_count,
           count(*) filter (where r.source = 'revenue' and r.outcome = 'excluded') as revenue_excluded_by_dimension_filter,
           count(*) filter (where r.source = 'revenue' and r.outcome = 'included' and r.net_unknown) as revenue_net_unknown_count,
           count(*) filter (where r.source = 'manual' and r.outcome = 'excluded') as manual_excluded_by_account_filter,
           min(r.booking_date) filter (where r.outcome = 'included') as first_date,
           max(r.booking_date) filter (where r.outcome = 'included') as last_date
      from scope r
  ),
  granularity as (
    select case when f.first_date is not null and f.last_date is not null and f.last_date - f.first_date <= 62
                then 'day' else 'month' end as value
      from flags f
  ),
  history as (
    select coalesce(jsonb_agg(jsonb_build_object(
             'bucket', h.bucket, 'source', h.source, 'category_id', h.category_id, 'amount', h.amount)
             order by h.bucket, h.source), '[]'::jsonb) as rows
      from (
        select to_char(i.booking_date, case when g.value = 'day' then 'YYYY-MM-DD' else 'YYYY-MM' end) as bucket,
               i.source,
               i.category_id,
               coalesce(sum(i.amount), 0) as amount
          from included i
         cross join granularity g
         where i.booking_date is not null
         group by 1, i.source, i.category_id
      ) h
  )
  select jsonb_build_object(
           'summary', (select rows from summary),
           'flags', (select to_jsonb(f) from flags f),
           'granularity', (select value from granularity),
           'history', (select rows from history))
$$;

revoke execute on function public.cost_analysis_overview(text[], text, uuid, uuid, date, date, text) from public, anon;
grant execute on function public.cost_analysis_overview(text[], text, uuid, uuid, date, date, text) to authenticated;

commit;
