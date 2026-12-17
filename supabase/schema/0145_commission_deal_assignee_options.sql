-- useEmployees() (src/data/team/team.ts) reads app_users under RLS policy app_users_admin_read,
-- which only lets is_admin() or users.read holders see any row at all. The commission-deal
-- "Handled by"/"Lead won by" pickers (DealFactsCard, assignsBrokers gated on documents.write) call
-- that same hook, so every role with documents.write but not users.read -- assistant, bookkeeper,
-- broker, supervisor, tax_advisor -- gets an empty list there, on a real deal and in practice mode
-- alike. A narrower, purpose-built function instead of widening app_users_admin_read: that policy
-- also governs every other app_users column (role_id, user_company_access, user_permissions,
-- area, crm_external_id, ...), none of which this picker needs or should expose.
begin;

create or replace function public.commission_deal_assignees(p_include_demo boolean default false)
returns table (id uuid, name text, email text, is_demo boolean)
language plpgsql stable security definer
set search_path to 'public'
as $$
begin
  if not (public.is_admin() or public.has_permission('documents.write')) then
    raise exception 'commission_deal_assignees: missing the documents.write permission';
  end if;
  return query
    select au.id, au.name, au.email, au.is_demo
      from public.app_users au
     where au.is_active and au.is_demo = p_include_demo
     order by au.email;
end;
$$;

revoke all on function public.commission_deal_assignees(boolean) from public, anon;
grant execute on function public.commission_deal_assignees(boolean) to authenticated;

commit;
