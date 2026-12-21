begin;

create or replace function public.trim_text_columns()
returns trigger
language plpgsql
set search_path to 'public'
as $$
declare
  column_name text;
  row_values jsonb := to_jsonb(new);
  trimmed_values jsonb := '{}'::jsonb;
begin
  foreach column_name in array tg_argv loop
    if jsonb_typeof(row_values -> column_name) = 'string' then
      trimmed_values := trimmed_values || jsonb_build_object(column_name, btrim(row_values ->> column_name));
    end if;
  end loop;
  new := jsonb_populate_record(new, trimmed_values);
  return new;
end;
$$;

drop trigger if exists app_users_trim_text on public.app_users;
create trigger app_users_trim_text before insert or update on public.app_users
    for each row execute function public.trim_text_columns('area', 'name');
drop trigger if exists approval_rules_trim_text on public.approval_rules;
create trigger approval_rules_trim_text before insert or update on public.approval_rules
    for each row execute function public.trim_text_columns('delete_reason', 'note');
drop trigger if exists approvers_trim_text on public.approvers;
create trigger approvers_trim_text before insert or update on public.approvers
    for each row execute function public.trim_text_columns('area', 'delete_reason', 'deputy_name', 'name', 'step');
drop trigger if exists assignment_rules_trim_text on public.assignment_rules;
create trigger assignment_rules_trim_text before insert or update on public.assignment_rules
    for each row execute function public.trim_text_columns('delete_reason', 'note');
drop trigger if exists broker_bonuses_trim_text on public.broker_bonuses;
create trigger broker_bonuses_trim_text before insert or update on public.broker_bonuses
    for each row execute function public.trim_text_columns('note', 'review_note');
drop trigger if exists categories_trim_text on public.categories;
create trigger categories_trim_text before insert or update on public.categories
    for each row execute function public.trim_text_columns('delete_reason', 'name', 'name_en', 'note');
drop trigger if exists category_account_mapping_trim_text on public.category_account_mapping;
create trigger category_account_mapping_trim_text before insert or update on public.category_account_mapping
    for each row execute function public.trim_text_columns('account_name', 'note');
drop trigger if exists category_aliases_trim_text on public.category_aliases;
create trigger category_aliases_trim_text before insert or update on public.category_aliases
    for each row execute function public.trim_text_columns('alias', 'note');
drop trigger if exists companies_trim_text on public.companies;
create trigger companies_trim_text before insert or update on public.companies
    for each row execute function public.trim_text_columns('address_city', 'address_street', 'address_zip', 'area', 'delete_reason', 'name');
drop trigger if exists customers_trim_text on public.customers;
create trigger customers_trim_text before insert or update on public.customers
    for each row execute function public.trim_text_columns('address_city', 'address_street', 'address_zip', 'contact_person', 'customer_number', 'delete_reason', 'name', 'normalized_name', 'phone', 'salutation', 'tax_number');
drop trigger if exists deal_referrer_bonuses_trim_text on public.deal_referrer_bonuses;
create trigger deal_referrer_bonuses_trim_text before insert or update on public.deal_referrer_bonuses
    for each row execute function public.trim_text_columns('cancel_reason', 'note');
drop trigger if exists document_transaction_matches_trim_text on public.document_transaction_matches;
create trigger document_transaction_matches_trim_text before insert or update on public.document_transaction_matches
    for each row execute function public.trim_text_columns('difference_reason', 'reject_reason');
drop trigger if exists document_types_trim_text on public.document_types;
create trigger document_types_trim_text before insert or update on public.document_types
    for each row execute function public.trim_text_columns('label');
drop trigger if exists entity_aliases_trim_text on public.entity_aliases;
create trigger entity_aliases_trim_text before insert or update on public.entity_aliases
    for each row execute function public.trim_text_columns('alias', 'delete_reason', 'note');
drop trigger if exists ingest_exclusions_trim_text on public.ingest_exclusions;
create trigger ingest_exclusions_trim_text before insert or update on public.ingest_exclusions
    for each row execute function public.trim_text_columns('delete_reason', 'note', 'term');
drop trigger if exists manual_bookings_trim_text on public.manual_bookings;
create trigger manual_bookings_trim_text before insert or update on public.manual_bookings
    for each row execute function public.trim_text_columns('delete_reason', 'note');
drop trigger if exists marketplace_platforms_trim_text on public.marketplace_platforms;
create trigger marketplace_platforms_trim_text before insert or update on public.marketplace_platforms
    for each row execute function public.trim_text_columns('name');
drop trigger if exists open_item_whitelist_rules_trim_text on public.open_item_whitelist_rules;
create trigger open_item_whitelist_rules_trim_text before insert or update on public.open_item_whitelist_rules
    for each row execute function public.trim_text_columns('delete_reason', 'note', 'term');
drop trigger if exists outgoing_invoice_transaction_matches_trim_text on public.outgoing_invoice_transaction_matches;
create trigger outgoing_invoice_transaction_matches_trim_text before insert or update on public.outgoing_invoice_transaction_matches
    for each row execute function public.trim_text_columns('reject_reason');
drop trigger if exists outgoing_invoices_trim_text on public.outgoing_invoices;
create trigger outgoing_invoices_trim_text before insert or update on public.outgoing_invoices
    for each row execute function public.trim_text_columns('delete_reason');
drop trigger if exists properties_trim_text on public.properties;
create trigger properties_trim_text before insert or update on public.properties
    for each row execute function public.trim_text_columns('address', 'commission_note', 'delete_reason', 'name', 'payment_due_date_note');
drop trigger if exists property_companies_trim_text on public.property_companies;
create trigger property_companies_trim_text before insert or update on public.property_companies
    for each row execute function public.trim_text_columns('delete_reason');
drop trigger if exists roles_trim_text on public.roles;
create trigger roles_trim_text before insert or update on public.roles
    for each row execute function public.trim_text_columns('label', 'name');
drop trigger if exists supplier_bank_accounts_trim_text on public.supplier_bank_accounts;
create trigger supplier_bank_accounts_trim_text before insert or update on public.supplier_bank_accounts
    for each row execute function public.trim_text_columns('bank_name', 'delete_reason');
drop trigger if exists suppliers_trim_text on public.suppliers;
create trigger suppliers_trim_text before insert or update on public.suppliers
    for each row execute function public.trim_text_columns('address', 'bank_name', 'contact_person', 'delete_reason', 'fax', 'name', 'normalized_name', 'phone', 'trade', 'website');
drop trigger if exists user_company_access_trim_text on public.user_company_access;
create trigger user_company_access_trim_text before insert or update on public.user_company_access
    for each row execute function public.trim_text_columns('delete_reason');

commit;
