-- One-time live verification of 20261209210000_deal_note_translated.sql: this deal predates the
-- fix and still carries its frozen plain note, so there was no existing row to observe the new
-- note_key render path on. Sets this one deal to the new shape to check it renders correctly in
-- both languages and that editing+saving the note freezes it back to plain text. Reverted by
-- 20261209230000_revert_test_deal_note_translated_key.sql immediately after.

begin;

update public.deals
   set note = null, note_key = 'crmRatesImported', note_params = '{}'::jsonb
 where id = '12b97ec2-5cae-4d28-a2f3-0e16876c12b6';

commit;
