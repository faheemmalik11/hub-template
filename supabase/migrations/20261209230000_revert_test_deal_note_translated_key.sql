-- Reverts 20261209220000_test_deal_note_translated_key.sql: restores this deal's original frozen
-- note exactly as it was before the one-time live verification of the translated-note_key render
-- path.

begin;

update public.deals
   set note = 'Provisionssätze aus dem CRM übernommen (Bruttosätze auf netto umgerechnet). Bitte prüfen.',
       note_key = null,
       note_params = '{}'::jsonb
 where id = '12b97ec2-5cae-4d28-a2f3-0e16876c12b6';

commit;
