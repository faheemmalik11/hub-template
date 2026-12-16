-- outgoing_invoices and manual_bookings carry no is_demo column of their own, and unlike
-- payment_settings/payment_files/payment_file_items/payment_file_documents (0024_payment_files.sql),
-- they were never actually given the company_demo_visible() policy that a comment in
-- 0046_purge_demo_data.sql already claimed they had. Without it, a person in practice mode reads
-- every real outgoing invoice and manual booking their company access allows, on the overview
-- dashboard and on both screens directly.

begin;

do $$
declare
    t text;
begin
    foreach t in array array['outgoing_invoices', 'manual_bookings'] loop
        execute format('drop policy if exists %I on public.%I', t || '_demo_owner', t);
        execute format(
            'create policy %I on public.%I as restrictive for all to authenticated '
            || 'using (public.company_demo_visible(company_id)) '
            || 'with check (public.company_demo_visible(company_id))',
            t || '_demo_owner', t);
    end loop;
end
$$;

commit;
