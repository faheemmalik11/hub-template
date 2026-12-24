begin;

alter table public.outgoing_invoices drop constraint if exists outgoing_invoices_status_known;
alter table public.outgoing_invoices add constraint outgoing_invoices_status_known
    check (status in ('draft', 'open', 'sent', 'paid', 'paidoff', 'overdue', 'cancelled', 'voided'));

commit;
