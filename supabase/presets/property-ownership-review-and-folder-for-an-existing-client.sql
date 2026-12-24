begin;

alter table public.properties add column if not exists ownership_type text not null default 'own';
alter table public.properties add column if not exists reviewed_at timestamptz not null default now();
alter table public.properties add column if not exists drive_folder_url text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'properties_ownership_type_chk') then
    alter table public.properties
      add constraint properties_ownership_type_chk check (ownership_type in ('own', 'client'));
  end if;
end $$;

commit;
