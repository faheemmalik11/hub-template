-- The CRM-import note (create_deals_for_sold_properties, 0062_became_sold_at_berlin_date.sql)
-- composed its one sentence in German at the SQL call site, the same bug already fixed for system
-- pings (0020_system_notifications.sql): an English-UI reader always saw German prose. Unlike a
-- ping, this note sits in deals.note, a field a person can also type their own text into, so the
-- fix has to tell "still the auto-generated hint" apart from "someone wrote their own note" --
-- note_key carries the hint only until the note is actually edited; save_deal (0103) clears it the
-- moment note itself is written.

begin;

alter table public.deals
    add column if not exists note_key text,
    add column if not exists note_params jsonb not null default '{}'::jsonb;

comment on column public.deals.note_key is
    'Set by an automated writer (e.g. the CRM import) instead of note, so the hint renders in the '
    'viewer''s own language. Cleared the moment a person edits the note field.';

commit;
