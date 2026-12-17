begin;

CREATE OR REPLACE FUNCTION public.has_company_access(p_company_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    when auth.uid() is not null and public.current_app_user_id() is null then false
    when p_company_id is null then true
    when public.is_admin() then true
    when not exists (
      select 1 from public.user_company_access a
       where a.user_id = public.current_app_user_id() and a.can_view and a.deleted_at is null
    ) then true
    else exists (
      select 1 from public.user_company_access a
       where a.user_id = public.current_app_user_id()
         and a.company_id = p_company_id
         and a.can_view
         and a.deleted_at is null
    )
  end;
$function$;

commit;
