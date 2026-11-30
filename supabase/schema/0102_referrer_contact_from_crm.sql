begin;

-- referrer_contact, the fifth PropStack field from Fabian's 23 Nov message, needs no new custom
-- field in PropStack at all: it is a "partner" relationship ("Verknüpfte Kontakte") named
-- "Tippgeber", confirmed live 30 November 2026 (propstack-seven-fields.md, section 1). This
-- column only starts capturing real values once a property has one such relationship entered in
-- PropStack; nothing reads it back into bonus/payout logic yet, same as the other four columns in
-- 0099_propstack_commission_fields.sql -- resolving it into a Hub customers row is a later slice.
alter table public.properties
    add column if not exists referrer_contact_external_id text;

commit;
