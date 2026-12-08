-- 0116 set this floor to 8, citing the pipeline's own min_text_alias_length -- the wrong config to
-- cite. That number only governs a separate, loose free-text property scan, not alias matching.
-- The matching path this UI actually feeds has no length risk worth a floor this high: an exact
-- whole-line match carries no risk at all, and the one path that does have a risk (an alias found
-- embedded inside a longer line) is already gated by the pipeline's own shortest_alias_worth_finding
-- at matching time, regardless of what is stored here. 3 is a sanity floor only. 200 is unchanged.
-- Already-applied, so this is a new constraint rather than an edit to 0116's.

begin;

alter table public.entity_aliases
    drop constraint entity_aliases_alias_length;

alter table public.entity_aliases
    add constraint entity_aliases_alias_length
        check (char_length(btrim(alias)) between 3 and 200) not valid;

commit;
