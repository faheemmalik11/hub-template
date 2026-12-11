-- A bookkeeper who books every marketplace purchase (Amazon, eBay, ...) onto one collective
-- contact, regardless of which seller actually issued the invoice: the Lexware push otherwise
-- creates a new contact per seller, wrong for any client whose bookkeeper works this way, not only
-- one. A general rule rather than a name matched in code: a supplier points at the platform it
-- sells through, and the platform carries the one contact name (and, once resolved, id) every
-- supplier selling through it shares.

begin;

create table if not exists public.marketplace_platforms (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    collective_contact_name text not null,
    accounting_external_id text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

comment on table public.marketplace_platforms is
    'One row per marketplace a bookkeeper books under a single collective contact. Suppliers point here through marketplace_platform_id.';
comment on column public.marketplace_platforms.collective_contact_name is
    'The name searched for, and created with, in Lexware -- never any one supplier''s own name.';
comment on column public.marketplace_platforms.accounting_external_id is
    'The resolved Lexware contact id, cached the same way suppliers.accounting_external_id is.';

drop trigger if exists marketplace_platforms_touch on public.marketplace_platforms;
create trigger marketplace_platforms_touch before update on public.marketplace_platforms
    for each row execute function public.set_updated_at();

alter table public.suppliers
    add column if not exists marketplace_platform_id uuid references public.marketplace_platforms(id);

create index if not exists suppliers_marketplace_platform_idx
    on public.suppliers (marketplace_platform_id) where marketplace_platform_id is not null;

alter table public.marketplace_platforms enable row level security;

drop policy if exists marketplace_platforms_read on public.marketplace_platforms;
create policy marketplace_platforms_read on public.marketplace_platforms for select to authenticated
    using (public.may_read('master_data.read'));

drop policy if exists marketplace_platforms_write on public.marketplace_platforms;
create policy marketplace_platforms_write on public.marketplace_platforms for all to authenticated
    using (public.may_write('master_data.write'))
    with check (public.may_write('master_data.write'));

grant select, insert, update, delete on public.marketplace_platforms to authenticated;

commit;
