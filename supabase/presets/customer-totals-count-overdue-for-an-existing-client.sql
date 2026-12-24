begin;

create or replace view public.v_customer_invoice_totals with (security_invoker = true) as
select customer_id,
       count(*) as invoice_count,
       coalesce(sum(amount_gross), 0) as invoice_total,
       count(*) filter (
         where status in ('open', 'sent', 'overdue')
           and due_date is not null
           and due_date < current_date
       ) as overdue_count
  from public.outgoing_invoices
 where customer_id is not null
   and deleted_at is null
   and status not in ('draft', 'cancelled', 'voided')
 group by customer_id;

commit;
