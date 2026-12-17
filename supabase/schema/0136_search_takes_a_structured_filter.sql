begin;

create or replace function public.search_filter_sql(p_filter jsonb, p_depth integer default 0)
    returns text
    language plpgsql stable
    set search_path to 'public'
as $fn$
declare
  v_key text;
  v_parts text[] := '{}';
  v_values text[] := '{}';
  v_node jsonb;
  v_column text;
  v_target text;
  v_op text;
begin
  if p_depth > 20 or jsonb_typeof(p_filter) is distinct from 'object' then
    raise exception 'invalid search filter';
  end if;

  if p_filter ?| array['and', 'or', 'not'] then
    if (select count(*) from jsonb_object_keys(p_filter)) <> 1 then
      raise exception 'invalid search filter';
    end if;
    select k into v_key from jsonb_object_keys(p_filter) as k;
    if v_key = 'not' then
      return '(not ' || public.search_filter_sql(p_filter -> 'not', p_depth + 1) || ')';
    end if;
    if jsonb_typeof(p_filter -> v_key) <> 'array'
       or jsonb_array_length(p_filter -> v_key) not between 1 and 200 then
      raise exception 'invalid search filter';
    end if;
    for v_node in select value from jsonb_array_elements(p_filter -> v_key) loop
      v_parts := v_parts || public.search_filter_sql(v_node, p_depth + 1);
    end loop;
    return '(' || array_to_string(v_parts, ' ' || v_key || ' ') || ')';
  end if;

  if exists (
    select 1 from jsonb_object_keys(p_filter) as k
     where k not in ('column', 'part', 'op', 'value', 'values')
  ) then
    raise exception 'invalid search filter';
  end if;

  select a.attname into v_column
    from pg_attribute a
   where a.attrelid = 'public.v_documents_search'::regclass
     and a.attname = p_filter ->> 'column'
     and a.attnum > 0
     and not a.attisdropped;
  if v_column is null then
    raise exception 'unknown search column';
  end if;
  v_target := format('%I', v_column);

  if p_filter ? 'part' then
    v_target := case p_filter ->> 'part'
                  when 'month' then format('extract(month from %I)', v_column)
                  when 'year' then format('extract(year from %I)', v_column)
                end;
    if v_target is null then
      raise exception 'invalid search filter';
    end if;
  end if;

  v_op := p_filter ->> 'op';

  if v_op in ('is_null', 'not_null') then
    return '(' || v_target || case v_op when 'is_null' then ' is null)' else ' is not null)' end;
  end if;

  if v_op in ('in', 'not_in', 'between') then
    if jsonb_typeof(p_filter -> 'values') is distinct from 'array'
       or jsonb_array_length(p_filter -> 'values') not between 1 and 500 then
      raise exception 'invalid search filter';
    end if;
    for v_node in select value from jsonb_array_elements(p_filter -> 'values') loop
      v_values := v_values || public.search_value_sql(v_node);
    end loop;
    if v_op = 'between' then
      if array_length(v_values, 1) <> 2 then
        raise exception 'invalid search filter';
      end if;
      return '(' || v_target || ' between ' || v_values[1] || ' and ' || v_values[2] || ')';
    end if;
    return '(' || v_target || case v_op when 'in' then ' in (' else ' not in (' end
           || array_to_string(v_values, ', ') || '))';
  end if;

  v_op := case v_op
            when '=' then '='
            when '<>' then '<>'
            when '>' then '>'
            when '>=' then '>='
            when '<' then '<'
            when '<=' then '<='
            when 'ilike' then 'ilike'
            when 'not_ilike' then 'not ilike'
          end;
  if v_op is null then
    raise exception 'unknown search operator';
  end if;
  return '(' || v_target || ' ' || v_op || ' ' || public.search_value_sql(p_filter -> 'value') || ')';
end;
$fn$;

create or replace function public.search_value_sql(p_value jsonb)
    returns text
    language plpgsql immutable
    set search_path to 'public'
as $fn$
begin
  case jsonb_typeof(p_value)
    when 'number', 'boolean' then
      return p_value #>> '{}';
    when 'string' then
      return quote_literal(p_value #>> '{}');
    else
      raise exception 'invalid search value';
  end case;
end;
$fn$;

create or replace function public.invoices_filter_ids(
    p_filter jsonb default null,
    p_archived boolean default false
)
    returns setof uuid
    language plpgsql stable
    set search_path to 'public'
    set statement_timeout to '8s'
as $fn$
declare
  v_scope text := case when p_archived then 'is not null' else 'is null' end;
begin
  return query execute
    'select id from public.v_documents_search where archived_at ' || v_scope ||
    ' and not_relevant_at is null' ||
    case when p_filter is not null then ' and ' || public.search_filter_sql(p_filter) else '' end;
end;
$fn$;

create or replace function public.invoices_filter_totals(
    p_filter jsonb default null,
    p_archived boolean default false
)
    returns table(invoice_count bigint, total_gross numeric, total_net numeric, total_vat numeric)
    language plpgsql stable
    set search_path to 'public'
    set statement_timeout to '8s'
as $fn$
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
    ' and not_relevant_at is null' ||
    case when p_filter is not null then ' and ' || public.search_filter_sql(p_filter) else '' end;
end;
$fn$;

create or replace function public.invoices_filter_breakdown(
    p_filter jsonb default null,
    p_archived boolean default false,
    p_group_by text default 'issuer'
)
    returns table(group_key text, invoice_count bigint, total_gross numeric)
    language plpgsql stable
    set search_path to 'public'
    set statement_timeout to '8s'
as $fn$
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
    ' and not_relevant_at is null' ||
    case when p_filter is not null then ' and ' || public.search_filter_sql(p_filter) else '' end ||
    ' group by 1 having ' || v_key || ' is not null
      order by 3 desc
      limit 5';
end;
$fn$;

revoke execute on function public.search_filter_sql(jsonb, integer) from public, anon;
revoke execute on function public.search_value_sql(jsonb) from public, anon;
revoke execute on function public.invoices_filter_ids(jsonb, boolean) from public, anon;
revoke execute on function public.invoices_filter_totals(jsonb, boolean) from public, anon;
revoke execute on function public.invoices_filter_breakdown(jsonb, boolean, text) from public, anon;
grant execute on function public.search_filter_sql(jsonb, integer) to authenticated;
grant execute on function public.search_value_sql(jsonb) to authenticated;
grant execute on function public.invoices_filter_ids(jsonb, boolean) to authenticated;
grant execute on function public.invoices_filter_totals(jsonb, boolean) to authenticated;
grant execute on function public.invoices_filter_breakdown(jsonb, boolean, text) to authenticated;

drop function if exists public.invoices_search_ids(text, boolean);
drop function if exists public.invoices_search_totals(text, boolean);
drop function if exists public.invoices_search_breakdown(text, boolean, text);

commit;
