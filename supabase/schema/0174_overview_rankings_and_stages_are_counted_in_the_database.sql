create or replace function public.overview_top_issuers(p_from date, p_to date, p_limit integer default 5)
returns table (issuer text, supplier_id uuid, amount_gross numeric, total_gross numeric, total_absolute numeric)
language sql stable
as $$
  with scoped as (
    select btrim(coalesce(d.issuer, '')) as issuer_key,
           d.supplier_id,
           coalesce(d.amount_gross, 0) as amount
      from public.documents d
     where d.deleted_at is null
       and d.archived_at is null
       and d.not_relevant_at is null
       and d.private_hold = false
       and d.status <> 'split'
       and (p_from is null or d.document_date >= p_from)
       and (p_to is null or d.document_date <= p_to)
  ),
  totals as (
    select coalesce(sum(amount), 0) as total_gross, coalesce(sum(abs(amount)), 0) as total_absolute from scoped
  ),
  ranked as (
    select issuer_key,
           min(supplier_id::text)::uuid as supplier_id,
           sum(amount) as amount_gross
      from scoped
     group by issuer_key
     order by sum(amount) desc, issuer_key
     limit greatest(p_limit, 0)
  )
  select r.issuer_key, r.supplier_id, r.amount_gross, t.total_gross, t.total_absolute
    from ranked r cross join totals t
   order by r.amount_gross desc, r.issuer_key;
$$;

create or replace function public.overview_top_companies(p_from date, p_to date, p_limit integer default 5)
returns table (company_code text, amount_gross numeric, total_gross numeric, total_absolute numeric)
language sql stable
as $$
  with scoped as (
    select case when btrim(coalesce(d.company_code, '')) = 'NZO' then '' else btrim(coalesce(d.company_code, '')) end as code_key,
           coalesce(d.amount_gross, 0) as amount
      from public.documents d
     where d.deleted_at is null
       and d.archived_at is null
       and d.not_relevant_at is null
       and d.private_hold = false
       and d.status <> 'split'
       and (p_from is null or d.document_date >= p_from)
       and (p_to is null or d.document_date <= p_to)
  ),
  totals as (
    select coalesce(sum(amount), 0) as total_gross, coalesce(sum(abs(amount)), 0) as total_absolute from scoped
  ),
  ranked as (
    select code_key, sum(amount) as amount_gross
      from scoped
     group by code_key
     order by sum(amount) desc, code_key
     limit greatest(p_limit, 0)
  )
  select r.code_key, r.amount_gross, t.total_gross, t.total_absolute
    from ranked r cross join totals t
   order by r.amount_gross desc, r.code_key;
$$;

create or replace function public.overview_workflow_counts(p_from date, p_to date)
returns table (workflow_status text, document_count bigint)
language sql stable
as $$
  select d.workflow_status, count(*)
    from public.documents d
   where d.deleted_at is null
     and coalesce(d.status, '') <> 'split'
     and d.archived_at is null
     and d.not_relevant_at is null
     and d.private_hold = false
     and (p_from is null or d.document_date >= p_from)
     and (p_to is null or d.document_date <= p_to)
   group by d.workflow_status;
$$;

revoke execute on function public.overview_top_issuers(date, date, integer) from public, anon;
revoke execute on function public.overview_top_companies(date, date, integer) from public, anon;
revoke execute on function public.overview_workflow_counts(date, date) from public, anon;
grant execute on function public.overview_top_issuers(date, date, integer) to authenticated;
grant execute on function public.overview_top_companies(date, date, integer) to authenticated;
grant execute on function public.overview_workflow_counts(date, date) to authenticated;
