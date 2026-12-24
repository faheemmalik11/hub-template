create index if not exists document_transaction_matches_transaction_idx
    on public.document_transaction_matches (transaction_id, status);

create index if not exists outgoing_invoice_matches_transaction_idx
    on public.outgoing_invoice_transaction_matches (transaction_id, status);
