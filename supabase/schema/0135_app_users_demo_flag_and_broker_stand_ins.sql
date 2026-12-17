-- "Handled by" and "Lead won by" on a commission deal (deals.handled_by/acquired_by, both
-- foreign keys to app_users, 0008_workspace.sql) are filled from useEmployees(), which lists
-- every real app_users row. During a practice run that showed real colleagues' names on a fake
-- sale, which contradicts practice mode's own promise that real data stays hidden.
--
-- `is_demo` marks an app_users row as a non-real stand-in, the same name this schema already uses
-- for demo rows on companies/properties/suppliers (0003_master_data.sql). useEmployees() excludes
-- is_demo rows by default, so every screen it already feeds (Team management, reports, any other
-- staff dropdown) keeps seeing only real employees without having to filter it out itself.
--
-- Two rows, not one: the practice task's "set 'Lead won by' to someone other than 'Handled by'"
-- step needs two genuinely different, selectable identities. Neither is a real person's name, and
-- neither has a Supabase Auth account, so neither can ever sign in.
begin;

alter table public.app_users
    add column if not exists is_demo boolean not null default false;

create index if not exists app_users_is_demo_idx on public.app_users (is_demo) where is_demo;

insert into public.app_users (email, name, is_active, is_demo)
values
    ('test.broker.a@practice.internal', 'TEST Broker A', true, true),
    ('test.broker.b@practice.internal', 'TEST Broker B', true, true)
on conflict ((lower(email))) do nothing;

commit;
