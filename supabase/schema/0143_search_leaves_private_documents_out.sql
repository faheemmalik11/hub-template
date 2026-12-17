begin;

CREATE OR REPLACE FUNCTION public.invoices_filter_ids(p_filter jsonb DEFAULT NULL::jsonb, p_archived boolean DEFAULT false)
 RETURNS SETOF uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
 SET statement_timeout TO '8s'
AS $function$
declare
  v_scope text := case when p_archived then 'is not null' else 'is null' end;
begin
  return query execute
    'select id from public.v_documents_search where archived_at ' || v_scope ||
    ' and not_relevant_at is null and not private_hold' ||
    case when p_filter is not null then ' and ' || public.search_filter_sql(p_filter) else '' end;
end;
$function$;

CREATE OR REPLACE FUNCTION public.invoices_filter_totals(p_filter jsonb DEFAULT NULL::jsonb, p_archived boolean DEFAULT false)
 RETURNS TABLE(invoice_count bigint, total_gross numeric, total_net numeric, total_vat numeric)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
 SET statement_timeout TO '8s'
AS $function$
declare
  v_scope text := case when p_archived then 'is not null' else 'is null' end;
begin
  return query execute
    'select count(*)::bigint,
            coalesce(sum(amount_gross), 0)::numeric,
            coalesce(sum(amount_net), 0)::numeric,
            coalesce(sum(vat_amount), 0)::numeric
       from public.v_documents_search
      where archived_at ' || v_scope ||
    ' and not_relevant_at is null and not private_hold' ||
    case when p_filter is not null then ' and ' || public.search_filter_sql(p_filter) else '' end;
end;
$function$;

CREATE OR REPLACE FUNCTION public.invoices_filter_breakdown(p_filter jsonb DEFAULT NULL::jsonb, p_archived boolean DEFAULT false, p_group_by text DEFAULT 'issuer'::text)
 RETURNS TABLE(group_key text, invoice_count bigint, total_gross numeric)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
 SET statement_timeout TO '8s'
AS $function$
declare
  v_scope text := case when p_archived then 'is not null' else 'is null' end;
  v_key text := case p_group_by
                  when 'company'  then 'coalesce(company_code, ''NZO'')'
                  when 'property' then 'property_code'
                  when 'category' then 'cost_category'
                  else 'issuer'
                end;
begin
  return query execute
    'select ' || v_key || '::text as group_key,
            count(*)::bigint,
            coalesce(sum(amount_gross), 0)::numeric
       from public.v_documents_search
      where archived_at ' || v_scope ||
    ' and not_relevant_at is null and not private_hold' ||
    case when p_filter is not null then ' and ' || public.search_filter_sql(p_filter) else '' end ||
    ' group by 1 having ' || v_key || ' is not null
      order by 3 desc
      limit 5';
end;
$function$;

commit;
