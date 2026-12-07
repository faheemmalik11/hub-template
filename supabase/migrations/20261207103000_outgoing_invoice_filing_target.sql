-- Corrects 20261207090000_outgoing_invoice_filing_folder.sql: a single typed-path column cannot
-- name a SharePoint document library, so it's replaced with a site id + a driveId!itemId binding
-- + the readable path, the same shape mayestate's own filing-target picker already proved out.
-- Nothing has ever been written to the column being dropped (the feature flag gating it has been
-- off since the column was added), so dropping it loses no data.

begin;

alter table public.companies
    drop column if exists outgoing_invoice_filing_folder_id;

alter table public.companies
    add column if not exists outgoing_invoice_filing_site_id text;

alter table public.companies
    add column if not exists outgoing_invoice_filing_binding text;

alter table public.companies
    add column if not exists outgoing_invoice_filing_path text;

commit;
