begin;

create or replace function public.guard_protected_role_permissions() returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare
  belongs_to_protected_role boolean := exists (
    select 1 from public.app_users u join public.roles r on r.id = u.role_id
     where u.id = coalesce(new.user_id, old.user_id) and r.protected
  );
begin
  if tg_op = 'DELETE' then
    if belongs_to_protected_role
       and exists (select 1 from public.permissions p where p.key = old.permission_key) then
      return null;
    end if;
    return old;
  end if;

  if belongs_to_protected_role then
    new.granted := true;
  end if;
  return new;
end;
$$;

commit;
