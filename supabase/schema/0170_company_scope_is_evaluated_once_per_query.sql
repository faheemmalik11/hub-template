create or replace function public.signed_in_without_account() returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select auth.uid() is not null and public.current_app_user_id() is null;
$$;

create or replace function public.visible_company_ids() returns uuid[]
language sql stable security definer set search_path to 'public'
as $$
  select case
    when public.is_admin() then null
    when not exists (
      select 1 from public.user_company_access a
       where a.user_id = public.current_app_user_id() and a.can_view and a.deleted_at is null
    ) then null
    else (
      select coalesce(array_agg(visible.company_id), '{}'::uuid[]) from (
        select a.company_id
          from public.user_company_access a
         where a.user_id = public.current_app_user_id() and a.can_view and a.deleted_at is null
        union
        select c.id
          from public.companies c
         where c.is_demo and c.demo_owner_user_id = public.current_app_user_id()
      ) visible
    )
  end;
$$;

revoke execute on function public.signed_in_without_account() from public, anon;
grant execute on function public.signed_in_without_account() to authenticated;
revoke execute on function public.visible_company_ids() from public, anon;
grant execute on function public.visible_company_ids() to authenticated;

do $$
declare
  policy record;
  company_call constant text := 'has_company_access\(([^()]*)\)';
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
      and (pg_get_expr(p.polqual, p.polrelid) ~ company_call
           or pg_get_expr(p.polwithcheck, p.polrelid) ~ company_call)
  loop
    new_using := regexp_replace(policy.using_expression, company_call,
      '(not (select signed_in_without_account()) and (\1 is null or (select visible_company_ids()) is null or (select visible_company_ids()) @> array[\1]))', 'g');
    new_check := regexp_replace(policy.check_expression, company_call,
      '(not (select signed_in_without_account()) and (\1 is null or (select visible_company_ids()) is null or (select visible_company_ids()) @> array[\1]))', 'g');
    statement := format('alter policy %I on %s', policy.policy_name, policy.table_name);
    if new_using is not null then statement := statement || format(' using (%s)', new_using); end if;
    if new_check is not null then statement := statement || format(' with check (%s)', new_check); end if;
    execute statement;
  end loop;
end $$;
