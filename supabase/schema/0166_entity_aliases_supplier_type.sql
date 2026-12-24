begin;

alter table public.entity_aliases
    drop constraint if exists entity_aliases_type_known,
    add constraint entity_aliases_type_known
        check (entity_type in ('company', 'property', 'category', 'private', 'supplier'));

commit;
