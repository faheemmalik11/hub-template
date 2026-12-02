begin;

alter table public.change_history
    add column if not exists actor_user_id uuid references public.app_users(id) on delete restrict,
    add column if not exists actor_kind text not null default 'system';

alter table public.change_history
    drop constraint if exists change_history_actor_kind_known,
    add constraint change_history_actor_kind_known
        check (actor_kind in ('user', 'system', 'pipeline', 'onboarding'));

create or replace function public.log_change_history(
    p_table_name text,
    p_record_id uuid,
    p_type text,
    p_text text,
    p_data jsonb default null
) returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_email text := nullif(auth.jwt() ->> 'email', '');
  v_actor text := coalesce(v_email, 'hub');
  v_actor_user_id uuid;
begin
  if v_email is not null then
    select id into v_actor_user_id from public.app_users where lower(email) = lower(v_email) limit 1;
  end if;

  insert into public.change_history (table_name, record_id, type, text, data, actor, actor_user_id, actor_kind, at)
  values (p_table_name, p_record_id, p_type, p_text, p_data, v_actor,
          v_actor_user_id, case when v_actor_user_id is not null then 'user' else 'system' end, now());
end;
$$;

create or replace function public.app_user_delete_blockers(p_user_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;

  select jsonb_build_object(
    'approval_rules', (
      select count(*) from public.approval_rules
       where (step_1_user_id = p_user_id or step_2_user_id = p_user_id) and deleted_at is null
    ),
    'payments_initiated', (
      select count(*) from public.payment_orders where initiated_by = p_user_id
    ),
    'documents_assigned', (
      select count(*) from public.documents where assigned_user_id = p_user_id and deleted_at is null
    ),
    'documents_approved', (
      select count(*) from public.documents where approved_by = p_user_id and deleted_at is null
    ),
    'bank_connections', (
      select count(*) from public.bank_connections where connected_by = p_user_id
    ),
    'change_history_entries', (
      select count(*) from public.change_history where actor_user_id = p_user_id
    ),
    'company_access_rows', (
      select count(*) from public.user_company_access where user_id = p_user_id
    ),
    'approver_rows', (
      select count(*) from public.approvers where app_user_id = p_user_id
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.app_user_delete_blockers(uuid) from public, anon;
grant execute on function public.app_user_delete_blockers(uuid) to authenticated;

create or replace function public.delete_app_user(p_user_id uuid) returns void
language plpgsql security definer set search_path to 'public'
as $$
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;

  delete from public.app_users where id = p_user_id;
end;
$$;

revoke all on function public.delete_app_user(uuid) from public, anon;
grant execute on function public.delete_app_user(uuid) to authenticated;

commit;
