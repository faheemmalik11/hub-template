-- A row looking filled in is not the same as a bookkeeper having actually agreed to it -- several
-- rows already carry a best-effort guess in `note` with nothing structured saying so, and the
-- commission-revenue mapping (4560) looked settled until the client flagged it was not. Null on
-- every existing row on purpose, including 4560: nothing in this table has actually been confirmed
-- yet, confirmed is not a synonym for exists.
alter table public.category_account_mapping
    add column if not exists confirmed_at timestamptz;

alter table public.category_account_mapping
    add column if not exists confirmed_by text;
