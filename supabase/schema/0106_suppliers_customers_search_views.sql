begin;

create or replace view public.v_suppliers_search
with (security_invoker = true) as
select s.*,
       lower(concat_ws(' ', s.name, s.address)) as search_text
  from public.suppliers s;

create or replace view public.v_customers_search
with (security_invoker = true) as
select c.*,
       lower(concat_ws(' ', c.name, c.email, co.code)) as search_text
  from public.customers c
  left join public.companies co on co.id = c.company_id;

commit;
