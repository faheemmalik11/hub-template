create or replace function public.property_detail_totals(
  p_property_id uuid,
  p_property_code text,
  p_from date,
  p_to date,
  p_assigned_company_codes text[]
)
returns table (
  all_time_count bigint,
  period_count bigint,
  period_total numeric,
  period_company_mismatch_count bigint
)
language sql
stable
as $$
  with property_documents as (
    select d.document_date, d.amount_gross, d.company_code
      from public.documents d
     where d.deleted_at is null
       and d.archived_at is null
       and d.not_relevant_at is null
       and d.status <> 'split'
       and (d.property_id = p_property_id or d.property_code = p_property_code)
  ),
  in_period as (
    select *
      from property_documents
     where (p_from is null and p_to is null)
        or (document_date is not null
            and (p_from is null or document_date >= p_from)
            and (p_to is null or document_date <= p_to))
  )
  select (select count(*) from property_documents),
         (select count(*) from in_period),
         (select coalesce(sum(coalesce(amount_gross, 0)), 0) from in_period),
         (select count(*)
            from in_period
           where coalesce(company_code, '') <> ''
             and coalesce(cardinality(p_assigned_company_codes), 0) > 0
             and not (company_code = any (p_assigned_company_codes)));
$$;

revoke execute on function public.property_detail_totals(uuid, text, date, date, text[]) from public, anon;
grant execute on function public.property_detail_totals(uuid, text, date, date, text[]) to authenticated;
