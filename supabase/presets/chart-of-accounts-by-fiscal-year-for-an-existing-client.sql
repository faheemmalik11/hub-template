begin;

alter table public.category_account_mapping add column if not exists fiscal_year integer;
alter table public.category_account_mapping alter column fiscal_year drop not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'category_account_mapping_fiscal_year_known') then
    alter table public.category_account_mapping
      add constraint category_account_mapping_fiscal_year_known check (fiscal_year is null or fiscal_year between 2000 and 2100);
  end if;
end $$;

drop index if exists public.category_account_mapping_unique;
create unique index category_account_mapping_unique
    on public.category_account_mapping (coalesce(company_id, '00000000-0000-0000-0000-000000000000'::uuid), category_id, direction)
    where is_active and fiscal_year is null;

create unique index if not exists category_account_mapping_account_per_year
    on public.category_account_mapping (coalesce(company_id, '00000000-0000-0000-0000-000000000000'::uuid), fiscal_year, account_number, direction)
    where is_active and fiscal_year is not null;

create index if not exists category_account_mapping_company_year
    on public.category_account_mapping (company_id, fiscal_year);

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('categories.chart_of_accounts_tab', 'section', 'page.categories', 'menu', 'Kontenrahmen', 'Chart of accounts', false, 451)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.role_permissions (role_id, permission_key)
select r.id, 'categories.chart_of_accounts_tab' from public.roles r
on conflict do nothing;

commit;
