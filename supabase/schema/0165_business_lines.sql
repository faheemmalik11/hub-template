begin;

create table if not exists public.business_line (
    id uuid primary key default gen_random_uuid(),
    code text not null,
    name text not null,
    name_en text,
    vat_treatment text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    deleted_at timestamptz,
    deleted_by text,
    delete_reason text,
    constraint business_line_code_key unique (code),
    constraint business_line_vat_treatment_known check (vat_treatment in ('taxable', 'exempt', 'mixed')),
    constraint business_line_delete_reason_not_too_long check (char_length(delete_reason) <= 2000)
);

create table if not exists public.property_assignment (
    id uuid primary key default gen_random_uuid(),
    property_id uuid not null references public.properties(id) on delete cascade,
    business_line_id uuid not null references public.business_line(id),
    company_id uuid not null references public.companies(id),
    note text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    deleted_at timestamptz,
    deleted_by text,
    delete_reason text,
    constraint property_assignment_note_not_too_long check (char_length(note) <= 2000),
    constraint property_assignment_delete_reason_not_too_long check (char_length(delete_reason) <= 2000)
);

create index if not exists property_assignment_business_line_idx on public.property_assignment (business_line_id);
create index if not exists property_assignment_company_idx on public.property_assignment (company_id);
create index if not exists property_assignment_property_idx on public.property_assignment (property_id);
create unique index if not exists property_assignment_live_pair
    on public.property_assignment (property_id, business_line_id) where deleted_at is null;

alter table public.assignment_rules
    add column if not exists business_line_id uuid references public.business_line(id) on delete cascade;
alter table public.approval_rules
    add column if not exists business_line_id uuid references public.business_line(id) on delete cascade;
alter table public.documents
    add column if not exists business_line_assignment_source text;

do $$
declare
    holder text;
begin
    foreach holder in array array['documents', 'assignment_rules', 'approval_rules'] loop
        if not exists (
            select 1 from pg_constraint c
            where c.conrelid = format('public.%I', holder)::regclass
              and c.contype = 'f'
              and c.confrelid = 'public.business_line'::regclass
        ) then
            execute format(
                'alter table public.%I add constraint %I foreign key (business_line_id) references public.business_line(id)%s',
                holder, holder || '_business_line_id_fkey',
                case when holder = 'documents' then '' else ' on delete cascade' end);
        end if;
    end loop;

    if not exists (
        select 1 from pg_constraint c
        where c.conrelid = 'public.documents'::regclass
          and c.contype = 'c'
          and pg_get_constraintdef(c.oid) like '%business_line_assignment_source%'
    ) then
        alter table public.documents
            add constraint documents_business_line_assignment_source_known
            check (business_line_assignment_source is null or business_line_assignment_source in ('ai', 'rule', 'human'));
    end if;
end;
$$;

do $$
declare
    stale record;
begin
    for stale in
        select policyname, tablename from pg_policies
        where schemaname = 'public'
          and tablename in ('business_line', 'property_assignment')
          and policyname not in ('business_line_read', 'business_line_write',
                                 'property_assignment_read', 'property_assignment_write')
    loop
        execute format('drop policy %I on public.%I', stale.policyname, stale.tablename);
    end loop;
end;
$$;

create index if not exists documents_business_line_idx on public.documents (business_line_id);

drop trigger if exists trash_require_delete_reason on public.business_line;
create trigger trash_require_delete_reason before update on public.business_line
    for each row
    when (new.deleted_at is not null and (old.deleted_at is null or new.delete_reason is distinct from old.delete_reason))
    execute function public.trash_require_delete_reason();

drop trigger if exists trash_require_delete_reason on public.property_assignment;
create trigger trash_require_delete_reason before update on public.property_assignment
    for each row
    when (new.deleted_at is not null and (old.deleted_at is null or new.delete_reason is distinct from old.delete_reason))
    execute function public.trash_require_delete_reason();

drop trigger if exists business_line_trim_text on public.business_line;
create trigger business_line_trim_text before insert or update on public.business_line
    for each row execute function public.trim_text_columns('code', 'delete_reason', 'name', 'name_en');

drop trigger if exists property_assignment_trim_text on public.property_assignment;
create trigger property_assignment_trim_text before insert or update on public.property_assignment
    for each row execute function public.trim_text_columns('delete_reason', 'note');

alter table public.business_line enable row level security;
alter table public.property_assignment enable row level security;

drop policy if exists business_line_read on public.business_line;
create policy business_line_read on public.business_line
    for select to authenticated using (public.may_read('master_data.read'));
drop policy if exists business_line_write on public.business_line;
create policy business_line_write on public.business_line
    for all to authenticated
    using (public.may_write('master_data.write')) with check (public.may_write('master_data.write'));

drop policy if exists property_assignment_read on public.property_assignment;
create policy property_assignment_read on public.property_assignment
    for select to authenticated using (public.may_read('master_data.read'));
drop policy if exists property_assignment_write on public.property_assignment;
create policy property_assignment_write on public.property_assignment
    for all to authenticated
    using (public.may_write('master_data.write')) with check (public.may_write('master_data.write'));

commit;
