-- Null disables the cut-off entirely -- every document is eligible for transfer, the behaviour
-- before this setting existed. The value itself is a client decision, set later from the admin
-- panel, never guessed here.

begin;

alter table public.invoice_settings
    add column if not exists lexware_transfer_cutoff_date date;

comment on column public.invoice_settings.lexware_transfer_cutoff_date is
    'Documents dated before this are never sent to Lexware. Null disables the cut-off entirely.';

commit;
