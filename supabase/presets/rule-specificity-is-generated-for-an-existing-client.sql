-- The specificity of an assignment or approval rule decides which rule wins, but the column was a plain
-- number that nothing filled, so every rule ranked 0 and only the creation date counted. Makes both
-- columns generated from the rule's own scope. Run as the database owner, for example in the Supabase
-- SQL editor. Re-runnable, and safe to run before or after 0167.

begin;

do $$
begin
    if not exists (select 1 from pg_attribute where attrelid = 'public.assignment_rules'::regclass
                      and attname = 'specificity' and attgenerated = 's') then
        alter table public.assignment_rules drop column specificity;
        alter table public.assignment_rules add column specificity integer generated always as (
            public.assignment_rule_specificity(reference_pattern, supplier_id, property_id, company_id)
        ) stored;
    end if;
    if not exists (select 1 from pg_attribute where attrelid = 'public.approval_rules'::regclass
                      and attname = 'specificity' and attgenerated = 's') then
        alter table public.approval_rules drop column specificity;
        alter table public.approval_rules add column specificity integer generated always as (
            public.approval_rule_specificity(supplier_id, property_id, company_id)
        ) stored;
    end if;
end;
$$;

create index if not exists idx_assignment_rules_resolve
    on public.assignment_rules (target, specificity desc) where is_active and deleted_at is null;
create index if not exists idx_approval_rules_resolve
    on public.approval_rules (specificity desc) where is_active and deleted_at is null;

commit;
