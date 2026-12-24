create or replace function public.demo_company_ids(p_owned_only boolean) returns uuid[]
language sql stable security definer set search_path to 'public'
as $$
  select coalesce(array_agg(c.id), '{}'::uuid[])
    from public.companies c
   where c.is_demo
     and (not p_owned_only or c.demo_owner_user_id = public.current_app_user_id());
$$;

create or replace function public.demo_property_ids(p_owned_only boolean) returns uuid[]
language sql stable security definer set search_path to 'public'
as $$
  select coalesce(array_agg(p.id), '{}'::uuid[])
    from public.properties p
   where p.is_demo
     and (not p_owned_only or p.demo_owner_user_id = public.current_app_user_id());
$$;

revoke execute on function public.demo_company_ids(boolean) from public, anon;
grant execute on function public.demo_company_ids(boolean) to authenticated;
revoke execute on function public.demo_property_ids(boolean) from public, anon;
grant execute on function public.demo_property_ids(boolean) to authenticated;

do $$
declare
  policy record;
  company_call constant text := '\m(company_demo_visible|customer_demo_visible)\(([^()]*)\)';
  property_call constant text := '\mdeal_demo_visible\(([^()]*)\)';
  company_form constant text := '(case when (select practice_mode_active()) then (select demo_company_ids(true)) @> array[\2] else not ((select demo_company_ids(false)) @> array[\2]) end)';
  property_form constant text := '(case when (select practice_mode_active()) then (select demo_property_ids(true)) @> array[\1] else not ((select demo_property_ids(false)) @> array[\1]) end)';
  new_using text;
  new_check text;
  statement text;
begin
  for policy in
    select p.polrelid::regclass as table_name,
           p.polname as policy_name,
           pg_get_expr(p.polqual, p.polrelid) as using_expression,
           pg_get_expr(p.polwithcheck, p.polrelid) as check_expression
    from pg_policy p
    join pg_class c on c.oid = p.polrelid
    where c.relnamespace = 'public'::regnamespace
      and (pg_get_expr(p.polqual, p.polrelid) ~ (company_call || '|' || property_call)
           or pg_get_expr(p.polwithcheck, p.polrelid) ~ (company_call || '|' || property_call))
  loop
    new_using := regexp_replace(regexp_replace(policy.using_expression, company_call, company_form, 'g'), property_call, property_form, 'g');
    new_check := regexp_replace(regexp_replace(policy.check_expression, company_call, company_form, 'g'), property_call, property_form, 'g');
    statement := format('alter policy %I on %s', policy.policy_name, policy.table_name);
    if new_using is not null then statement := statement || format(' using (%s)', new_using); end if;
    if new_check is not null then statement := statement || format(' with check (%s)', new_check); end if;
    execute statement;
  end loop;
end $$;
