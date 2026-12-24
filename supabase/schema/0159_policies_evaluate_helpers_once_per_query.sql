do $$
declare
  policy record;
  helper_call constant text := '(?<!select |SELECT )\m(practice_mode_active|current_app_user_id|current_crm_external_id|may_read|may_write|has_permission|is_admin)\(([^()]*)\)';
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
      and (pg_get_expr(p.polqual, p.polrelid) ~ helper_call
           or pg_get_expr(p.polwithcheck, p.polrelid) ~ helper_call)
  loop
    new_using := regexp_replace(policy.using_expression, helper_call, '(select \1(\2))', 'g');
    new_check := regexp_replace(policy.check_expression, helper_call, '(select \1(\2))', 'g');
    statement := format('alter policy %I on %s', policy.policy_name, policy.table_name);
    if new_using is not null then statement := statement || format(' using (%s)', new_using); end if;
    if new_check is not null then statement := statement || format(' with check (%s)', new_check); end if;
    execute statement;
  end loop;
end $$;
