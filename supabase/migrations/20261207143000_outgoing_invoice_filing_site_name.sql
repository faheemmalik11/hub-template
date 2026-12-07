begin;

-- Same reason as outgoing_invoice_filing_path (20261207103000): the screen shows the connected
-- site's name and a link to it without resolving the id again on every read.
alter table public.companies
    add column if not exists outgoing_invoice_filing_site_name text;

alter table public.companies
    add column if not exists outgoing_invoice_filing_site_url text;

commit;
