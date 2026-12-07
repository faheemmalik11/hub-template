-- Separate from companies.filing_folder, which is the pipeline's incoming-document destination.

begin;

alter table public.companies
    add column if not exists outgoing_invoice_filing_folder_id text;

commit;
