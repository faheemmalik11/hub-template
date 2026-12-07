-- Separate from companies.filing_folder, which is the pipeline's incoming-document destination.
--
-- A picked folder, not a typed path: the Graph upload call takes a driveId!itemId binding, and a
-- typed path cannot name the document library, which matters because a company may end up with a
-- SharePoint site of its own. The site is stored alongside the binding, since the folder list
-- cannot be loaded again to show the choice without it. The readable path is stored too, so the
-- screen can say where it points without resolving the id on every read.
alter table public.companies
    add column if not exists outgoing_invoice_filing_site_id text;

alter table public.companies
    add column if not exists outgoing_invoice_filing_binding text;

alter table public.companies
    add column if not exists outgoing_invoice_filing_path text;
