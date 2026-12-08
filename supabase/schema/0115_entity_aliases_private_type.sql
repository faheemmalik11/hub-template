-- entity_aliases.entity_type never allowed 'private' -- the private-person alias type the
-- book-keeping pipeline's own resolver already looks for (assignment_resolver.py), to
-- automatically private_hold a document addressed to someone personally instead of the
-- company. Confirmed live: any insert with entity_type 'private' or 'privat' was rejected by
-- this constraint outright, so the automatic privacy check has never been configurable for a
-- client on this schema. Widened to allow it; nothing else about the constraint changes.

begin;

alter table public.entity_aliases
    drop constraint entity_aliases_type_known,
    add constraint entity_aliases_type_known
        check (entity_type in ('company', 'property', 'category', 'private'));

commit;
