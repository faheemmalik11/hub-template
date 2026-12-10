-- 8 is the pipeline's own free-text matching floor (book-keeping's own
-- NameMatching.min_text_alias_length) -- an alias shorter than that risks matching inside an
-- unrelated word on a real document, the same reason that config exists. 200 is an abuse/paste
-- guard only. NOT VALID: this only gates new rows -- an existing row on some other client's data
-- that happens to be shorter must never be broken by a template fix made here, on a database this
-- migration never saw.

begin;

alter table public.entity_aliases
    drop constraint entity_aliases_alias_length,
    add constraint entity_aliases_alias_length
        check (char_length(btrim(alias)) between 8 and 200) not valid;

commit;
