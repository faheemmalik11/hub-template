begin;

alter table public.properties
    add column if not exists referrer_contact_external_id text;

commit;
