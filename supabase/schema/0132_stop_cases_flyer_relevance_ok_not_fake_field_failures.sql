-- 0130 reported the flyer document's review reasons as gross_present/invoice_number_present
-- failing, to literally match the task's own "no amount and no invoice number" copy. But neither
-- field has a Fix destination worth visiting (FIELD_JUMPTARGET has no entry for a document that
-- was never an invoice), so the review card dangled a "Fix ->" link to the Amounts section that
-- can never be satisfied -- there is nothing to type in, because this document never gets an
-- amount. relevance_ok is the gate the real pipeline already reports for exactly this case (a
-- document typed as something other than an invoice, checks.ts's own comment on relevance_ok);
-- it renders as plain text with no Fix link (FIELD_JUMPTARGET has no entry for it either, by the
-- same design), and its message is read straight off the pipeline rather than a canned sentence.

begin;

CREATE OR REPLACE FUNCTION public.seed_stop_cases_practice_data(p_reset boolean DEFAULT true) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_user_id uuid := public.current_app_user_id();
  v_supplier_id uuid;
  v_new_account_id uuid;
  v_confirmed_account_id uuid;
  v_iban_doc_id uuid;
  v_ai_doc_id uuid;
  v_flyer_doc_id uuid;
begin
  if v_user_id is null then
    raise exception 'seed_stop_cases_practice_data: no signed-in app user';
  end if;

  select id into v_supplier_id from public.suppliers
   where is_demo and demo_owner_user_id = v_user_id and name = 'Stadtwerke Nord GmbH';
  if v_supplier_id is not null then
    update public.suppliers set deleted_at = null where id = v_supplier_id and deleted_at is not null;
  else
    insert into public.suppliers (name, is_demo, demo_owner_user_id)
    values ('Stadtwerke Nord GmbH', true, v_user_id)
    returning id into v_supplier_id;
  end if;

  -- The account already on file. trg_supplier_default_account_sync copies this onto
  -- suppliers.iban/bic/bank_name, so nothing writes that column directly.
  select id into v_confirmed_account_id from public.supplier_bank_accounts
   where supplier_id = v_supplier_id and iban = 'DE89370400440532013000';
  if v_confirmed_account_id is not null then
    update public.supplier_bank_accounts
       set is_active = true, is_default = true, is_payable = true,
           confirmed_at = coalesce(confirmed_at, now()),
           deleted_at = null, deleted_by = null, delete_reason = null
     where id = v_confirmed_account_id;
  else
    insert into public.supplier_bank_accounts (
      supplier_id, iban, bic, bank_name, source, is_active, is_default, is_payable,
      confirmed_at, confirmed_by
    )
    values (
      v_supplier_id, 'DE89370400440532013000', 'COBADEFFXXX', 'Commerzbank',
      'human', true, true, true, now(), 'system'
    );
  end if;

  -- The account this one practice invoice names. Left unconfirmed on every (re)start: a previous
  -- run may have confirmed it, and the practice is meant to offer the same choice again.
  select id into v_new_account_id from public.supplier_bank_accounts
   where supplier_id = v_supplier_id and iban = 'DE12500105170648489890';
  if v_new_account_id is not null then
    update public.supplier_bank_accounts
       set is_active = true, is_payable = true, confirmed_at = null, confirmed_by = null,
           deleted_at = null, deleted_by = null, delete_reason = null
     where id = v_new_account_id;
  else
    insert into public.supplier_bank_accounts (
      supplier_id, iban, bic, bank_name, source, is_active, is_default, is_payable,
      confirmed_at, confirmed_by, first_seen_at
    )
    values (
      v_supplier_id, 'DE12500105170648489890', 'INGDDEFFXXX', 'ING-DiBa',
      'pipeline', true, false, true, null, null, now()
    )
    returning id into v_new_account_id;
  end if;

  -- 1) The changed-bank-account invoice. document_bank_accounts is what makes
  -- useInvoiceBankAccounts say this account came off the document rather than off the supplier.
  --
  -- intake_channel is 'upload', same as a real uploaded invoice, so `extracted` is written here
  -- directly: book-keeping's own reader skips every is_demo row on purpose, so nothing would ever
  -- fill it in otherwise, and the row would sit on "Beleg wird gelesen" forever (isDocumentBeingRead
  -- in document-reading.ts).
  select id into v_iban_doc_id from public.documents
   where is_demo and demo_owner_user_id = v_user_id and invoice_number = 'STOP-IBAN-1';
  if v_iban_doc_id is not null then
    update public.documents
       set deleted_at = null,
           extracted = jsonb_build_object(
             'dokumenttyp', 'rechnung', 'ist_rechnung', true,
             'rechnungssteller', 'Stadtwerke Nord GmbH', 'rechnungsnummer', 'STOP-IBAN-1',
             'betrag_netto', 150.00, 'ust_satz', 19, 'ust_betrag', 28.50, 'betrag_brutto', 178.50,
             'waehrung', 'EUR'
           )
     where id = v_iban_doc_id;
  else
    insert into public.documents (
      document_type, is_invoice, intake_channel, source, status, workflow_status,
      issuer, supplier_id, invoice_number, document_date, due_date,
      amount_net, vat_rate, vat_amount, amount_gross, currency,
      extracted, is_demo, demo_owner_user_id
    )
    values (
      'rechnung', true, 'upload', 'manual', 'needs_review', 'received',
      'Stadtwerke Nord GmbH', v_supplier_id, 'STOP-IBAN-1', current_date - 10, current_date + 20,
      150.00, 19, 28.50, 178.50, 'EUR',
      jsonb_build_object(
        'dokumenttyp', 'rechnung', 'ist_rechnung', true,
        'rechnungssteller', 'Stadtwerke Nord GmbH', 'rechnungsnummer', 'STOP-IBAN-1',
        'betrag_netto', 150.00, 'ust_satz', 19, 'ust_betrag', 28.50, 'betrag_brutto', 178.50,
        'waehrung', 'EUR'
      ),
      true, v_user_id
    )
    returning id into v_iban_doc_id;
  end if;

  insert into public.document_bank_accounts (document_id, supplier_bank_account_id, position, origin)
  values (v_iban_doc_id, v_new_account_id, 1, 'invoice')
  on conflict (document_id, supplier_bank_account_id) do nothing;
  -- Drop any other link a previous run left (e.g. the confirmed account, once this one has been
  -- confirmed too), so the practice invoice always names exactly the one account under test.
  delete from public.document_bank_accounts
   where document_id = v_iban_doc_id and supplier_bank_account_id <> v_new_account_id;

  -- 2) The AI-misread invoice. vat_amount and amount_gross already agree with the CORRECT net
  -- (STOP_CASES_CORRECT_NET_AMOUNT in practice-stop-cases-task.ts), so correcting amount_net is
  -- the one edit that makes documentUpdatedEventData's amounts_add_up true. validation_detail
  -- carries sum_matches: failed, expected/found the same shape reviewReasonNumbers() (review.ts)
  -- reads for every other summe_ok gate, so the review card's own "Expected X, document says Y"
  -- line shows the real numbers instead of nothing.
  select id into v_ai_doc_id from public.documents
   where is_demo and demo_owner_user_id = v_user_id and invoice_number = 'STOP-AI-1';
  if v_ai_doc_id is not null then
    update public.documents
       set deleted_at = null, amount_net = 1200.00, amount_gross = 1475.60,
           extracted = jsonb_build_object(
             'dokumenttyp', 'rechnung', 'ist_rechnung', true,
             'rechnungssteller', 'Gebäudereinigung Blitz GmbH', 'rechnungsnummer', 'STOP-AI-1',
             'betrag_netto', 1200.00, 'ust_satz', 19, 'ust_betrag', 235.60, 'betrag_brutto', 1475.60,
             'waehrung', 'EUR'
           ),
           validation_detail = jsonb_build_object(
             'sum_matches', jsonb_build_object(
               'status', 'failed',
               'values', jsonb_build_object('expected', 1435.60, 'found', 1475.60)
             )
           )
     where id = v_ai_doc_id;
  else
    insert into public.documents (
      document_type, is_invoice, intake_channel, source, status, workflow_status,
      issuer, invoice_number, document_date, due_date,
      amount_net, vat_rate, vat_amount, amount_gross, currency,
      extracted, validation_detail, is_demo, demo_owner_user_id
    )
    values (
      'rechnung', true, 'upload', 'manual', 'needs_review', 'received',
      'Gebäudereinigung Blitz GmbH', 'STOP-AI-1', current_date - 5, current_date + 25,
      1200.00, 19, 235.60, 1475.60, 'EUR',
      jsonb_build_object(
        'dokumenttyp', 'rechnung', 'ist_rechnung', true,
        'rechnungssteller', 'Gebäudereinigung Blitz GmbH', 'rechnungsnummer', 'STOP-AI-1',
        'betrag_netto', 1200.00, 'ust_satz', 19, 'ust_betrag', 235.60, 'betrag_brutto', 1475.60,
        'waehrung', 'EUR'
      ),
      jsonb_build_object(
        'sum_matches', jsonb_build_object(
          'status', 'failed',
          'values', jsonb_build_object('expected', 1435.60, 'found', 1475.60)
        )
      ),
      true, v_user_id
    )
    returning id into v_ai_doc_id;
  end if;

  -- 3) The not-an-invoice document. Reset back to relevant on every (re)start so "set aside" can
  -- be practiced again. validation_detail carries relevance_ok failing with the pipeline's own
  -- German sentence, the same gate and shape a real document typed as something other than an
  -- invoice gets -- not the fake gross/invoice-number failures 0130 used, which dangled a Fix
  -- link to an Amounts section this document never gets.
  select id into v_flyer_doc_id from public.documents
   where is_demo and demo_owner_user_id = v_user_id and invoice_number = 'STOP-FLYER-1';
  if v_flyer_doc_id is not null then
    update public.documents
       set deleted_at = null, not_relevant_at = null, not_relevant_by = null,
           not_relevant_note = null, workflow_status = 'received',
           extracted = jsonb_build_object(
             'dokumenttyp', 'werbung', 'ist_rechnung', false,
             'nicht_rechnung_grund', 'Werbematerial, keine Rechnung.'
           ),
           validation_detail = jsonb_build_object(
             'relevance_ok', jsonb_build_object(
               'status', 'failed',
               'message', 'Werbematerial, keine Rechnung.'
             )
           )
     where id = v_flyer_doc_id;
  else
    insert into public.documents (
      document_type, is_invoice, intake_channel, source, status, workflow_status,
      issuer, invoice_number, document_date,
      extracted, validation_detail, is_demo, demo_owner_user_id
    )
    values (
      'werbung', false, 'upload', 'manual', 'needs_review', 'received',
      'Büromöbel Profi Werbung', 'STOP-FLYER-1', current_date - 2,
      jsonb_build_object(
        'dokumenttyp', 'werbung', 'ist_rechnung', false,
        'nicht_rechnung_grund', 'Werbematerial, keine Rechnung.'
      ),
      jsonb_build_object(
        'relevance_ok', jsonb_build_object(
          'status', 'failed',
          'message', 'Werbematerial, keine Rechnung.'
        )
      ),
      true, v_user_id
    )
    returning id into v_flyer_doc_id;
  end if;

  return jsonb_build_object(
    'supplier_id', v_supplier_id,
    'iban_account_id', v_new_account_id,
    'iban_document_id', v_iban_doc_id,
    'ai_document_id', v_ai_doc_id,
    'flyer_document_id', v_flyer_doc_id
  );
end $$;

commit;
