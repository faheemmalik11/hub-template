begin;

create table if not exists public.lexoffice_company_settings (
    company_id uuid primary key references public.companies(id) on delete cascade,
    is_enabled boolean not null default false,
    note text,
    key_saved_at timestamptz,
    updated_by text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.lexoffice_sync_log (
    id uuid primary key default gen_random_uuid(),
    company_id uuid references public.companies(id) on delete cascade,
    status text not null check (status in ('success', 'error')),
    invoices_synced integer not null default 0,
    customers_synced integer not null default 0,
    error_message text,
    triggered_by text not null check (triggered_by in ('user', 'cron')),
    created_at timestamptz not null default now()
);

create index if not exists lexoffice_sync_log_company_created
    on public.lexoffice_sync_log (company_id, created_at desc);

alter table public.lexoffice_company_settings enable row level security;
alter table public.lexoffice_sync_log enable row level security;

drop policy if exists lexoffice_company_settings_read on public.lexoffice_company_settings;
create policy lexoffice_company_settings_read on public.lexoffice_company_settings
    for select to authenticated using (public.has_company_access(company_id));

drop policy if exists lexoffice_sync_log_read on public.lexoffice_sync_log;
create policy lexoffice_sync_log_read on public.lexoffice_sync_log
    for select to authenticated using (public.has_company_access(company_id));

revoke all on public.lexoffice_company_settings from public, anon, authenticated;
revoke all on public.lexoffice_sync_log from public, anon, authenticated;
grant select on public.lexoffice_company_settings to authenticated;
grant select on public.lexoffice_sync_log to authenticated;
grant all on public.lexoffice_company_settings to service_role;
grant select, insert on public.lexoffice_sync_log to service_role;

create or replace function public.run_scheduled_job(p_key text) returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_job public.scheduled_jobs;
  v_url text;
  v_key text;
  v_sync_secret text;
  v_headers jsonb;
begin
  select * into v_job from public.scheduled_jobs where key = p_key and enabled;
  if not found then
    return;
  end if;

  if v_job.sql_function is not null then
    execute format('select %s()', v_job.sql_function);
    update public.scheduled_jobs
       set last_run_at = now(), last_status = 'ran', last_message = null
     where key = p_key;
    return;
  end if;

  v_url := public.deployment_secret('project_url');
  v_key := public.deployment_secret('service_role_key');
  if v_url is null or v_key is null then
    update public.scheduled_jobs
       set last_run_at = now(), last_status = 'skipped',
           last_message = 'project_url or service_role_key is missing from the vault'
     where key = p_key;
    return;
  end if;

  v_headers := jsonb_build_object('Content-Type', 'application/json',
                                  'Authorization', 'Bearer ' || v_key);

  if v_job.edge_function = 'lexoffice-company-sync' then
    v_sync_secret := public.deployment_secret('lexoffice_sync_secret');
    if v_sync_secret is null then
      update public.scheduled_jobs
         set last_run_at = now(), last_status = 'skipped',
             last_message = 'lexoffice_sync_secret is missing from the vault'
       where key = p_key;
      return;
    end if;
    v_headers := v_headers || jsonb_build_object('x-sync-secret', v_sync_secret);
  end if;

  perform net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/' || v_job.edge_function,
    headers := v_headers,
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);

  update public.scheduled_jobs
     set last_run_at = now(), last_status = 'sent', last_message = null
   where key = p_key;
end;
$$;

revoke execute on function public.run_scheduled_job(text) from public, anon, authenticated;


insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('outgoing_invoices.lexoffice_tab', 'section', 'page.outgoing_invoices', 'documents', 'Lexoffice-Reiter je Gesellschaft', 'Lexoffice tab for each company', false, 228),
  ('outgoing_invoices.create_draft', 'section', 'page.outgoing_invoices', 'documents', 'Rechnungsentwurf in Lexoffice anlegen', 'Create a draft invoice in Lexoffice', false, 229),
  ('lexoffice.company_keys', 'action', 'page.outgoing_invoices', 'documents', 'Lexoffice-Schlüssel je Gesellschaft verwalten', 'Manage Lexoffice keys for each company', false, 232)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
  from public.roles r
  cross join (values ('outgoing_invoices.lexoffice_tab'), ('outgoing_invoices.create_draft')) as p(key)
on conflict do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, 'lexoffice.company_keys' from public.roles r where r.administers
on conflict do nothing;

insert into public.scheduled_jobs (key, edge_function, schedule, enabled, description) values
  ('lexoffice_company_sync_daily', 'lexoffice-company-sync', '0 3 * * *', false,
   'Reads invoices and customers from Lexoffice for every company that has it switched on, and writes one log row per company. Daily at 3am.')
on conflict (key) do nothing;

create or replace function public.lexoffice_sync_secret_matches(p_secret text) returns boolean
    language sql stable security definer set search_path = public
as $$
  select coalesce(p_secret <> '' and p_secret = public.deployment_secret('lexoffice_sync_secret'), false);
$$;

revoke execute on function public.lexoffice_sync_secret_matches(text) from public, anon, authenticated;
grant execute on function public.lexoffice_sync_secret_matches(text) to service_role;

commit;
