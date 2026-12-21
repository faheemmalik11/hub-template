begin;

alter table public.assignment_rules drop constraint if exists assignment_rules_reference_pattern_not_too_long;
alter table public.assignment_rules add constraint assignment_rules_reference_pattern_not_too_long check (char_length(reference_pattern) <= 200);
alter table public.assignment_rules drop constraint if exists assignment_rules_target_not_too_long;
alter table public.assignment_rules add constraint assignment_rules_target_not_too_long check (char_length(target) <= 200);
alter table public.deal_costs drop constraint if exists deal_costs_description_not_too_long;
alter table public.deal_costs add constraint deal_costs_description_not_too_long check (char_length(description) <= 500);
alter table public.deal_donations drop constraint if exists deal_donations_contact_person_not_too_long;
alter table public.deal_donations add constraint deal_donations_contact_person_not_too_long check (char_length(contact_person) <= 200);
alter table public.deal_donations drop constraint if exists deal_donations_organisation_not_too_long;
alter table public.deal_donations add constraint deal_donations_organisation_not_too_long check (char_length(organisation) <= 200);
alter table public.deal_donations drop constraint if exists deal_donations_contact_reachability_not_too_long;
alter table public.deal_donations add constraint deal_donations_contact_reachability_not_too_long check (char_length(contact_reachability) <= 500);
alter table public.deals drop constraint if exists deals_note_not_too_long;
alter table public.deals add constraint deals_note_not_too_long check (char_length(note) <= 2000);
alter table public.deals drop constraint if exists deals_property_label_not_too_long;
alter table public.deals add constraint deals_property_label_not_too_long check (char_length(property_label) <= 300);
alter table public.handover_routes drop constraint if exists handover_routes_address_not_too_long;
alter table public.handover_routes add constraint handover_routes_address_not_too_long check (char_length(address) <= 254);
alter table public.handover_routes drop constraint if exists handover_routes_note_not_too_long;
alter table public.handover_routes add constraint handover_routes_note_not_too_long check (char_length(note) <= 2000);
alter table public.vat_rates drop constraint if exists vat_rates_note_not_too_long;
alter table public.vat_rates add constraint vat_rates_note_not_too_long check (char_length(note) <= 2000);
alter table public.review_score_rules drop constraint if exists review_score_rules_note_not_too_long;
alter table public.review_score_rules add constraint review_score_rules_note_not_too_long check (char_length(note) <= 2000);
alter table public.document_types drop constraint if exists document_types_description_not_too_long;
alter table public.document_types add constraint document_types_description_not_too_long check (char_length(description) <= 500);
alter table public.payment_settings drop constraint if exists payment_settings_label_not_too_long;
alter table public.payment_settings add constraint payment_settings_label_not_too_long check (char_length(label) <= 200);
alter table public.payment_settings drop constraint if exists payment_settings_payer_name_not_too_long;
alter table public.payment_settings add constraint payment_settings_payer_name_not_too_long check (char_length(payer_name) <= 200);
alter table public.filing_placements drop constraint if exists filing_placements_note_not_too_long;
alter table public.filing_placements add constraint filing_placements_note_not_too_long check (char_length(note) <= 2000);
alter table public.customers drop constraint if exists customers_email_not_too_long;
alter table public.customers add constraint customers_email_not_too_long check (char_length(email) <= 254);
alter table public.suppliers drop constraint if exists suppliers_email_not_too_long;
alter table public.suppliers add constraint suppliers_email_not_too_long check (char_length(email) <= 254);
alter table public.app_users drop constraint if exists app_users_email_not_too_long;
alter table public.app_users add constraint app_users_email_not_too_long check (char_length(email) <= 254);
alter table public.marketplace_platforms drop constraint if exists marketplace_platforms_collective_contact_name_not_too_long;
alter table public.marketplace_platforms add constraint marketplace_platforms_collective_contact_name_not_too_long check (char_length(collective_contact_name) <= 200);

drop trigger if exists assignment_rules_trim_text on public.assignment_rules;
create trigger assignment_rules_trim_text before insert or update on public.assignment_rules
    for each row execute function public.trim_text_columns('delete_reason', 'note', 'reference_pattern', 'target');
drop trigger if exists deal_costs_trim_text on public.deal_costs;
create trigger deal_costs_trim_text before insert or update on public.deal_costs
    for each row execute function public.trim_text_columns('description');
drop trigger if exists deal_donations_trim_text on public.deal_donations;
create trigger deal_donations_trim_text before insert or update on public.deal_donations
    for each row execute function public.trim_text_columns('contact_person', 'contact_reachability', 'organisation');
drop trigger if exists deals_trim_text on public.deals;
create trigger deals_trim_text before insert or update on public.deals
    for each row execute function public.trim_text_columns('note', 'property_label');
drop trigger if exists handover_routes_trim_text on public.handover_routes;
create trigger handover_routes_trim_text before insert or update on public.handover_routes
    for each row execute function public.trim_text_columns('address', 'note');
drop trigger if exists vat_rates_trim_text on public.vat_rates;
create trigger vat_rates_trim_text before insert or update on public.vat_rates
    for each row execute function public.trim_text_columns('note');
drop trigger if exists review_score_rules_trim_text on public.review_score_rules;
create trigger review_score_rules_trim_text before insert or update on public.review_score_rules
    for each row execute function public.trim_text_columns('note');
drop trigger if exists document_types_trim_text on public.document_types;
create trigger document_types_trim_text before insert or update on public.document_types
    for each row execute function public.trim_text_columns('description', 'label');
drop trigger if exists payment_settings_trim_text on public.payment_settings;
create trigger payment_settings_trim_text before insert or update on public.payment_settings
    for each row execute function public.trim_text_columns('label', 'payer_name');
drop trigger if exists filing_placements_trim_text on public.filing_placements;
create trigger filing_placements_trim_text before insert or update on public.filing_placements
    for each row execute function public.trim_text_columns('note');
drop trigger if exists customers_trim_text on public.customers;
create trigger customers_trim_text before insert or update on public.customers
    for each row execute function public.trim_text_columns('address_city', 'address_street', 'address_zip', 'contact_person', 'customer_number', 'delete_reason', 'email', 'name', 'normalized_name', 'phone', 'salutation', 'tax_number');
drop trigger if exists suppliers_trim_text on public.suppliers;
create trigger suppliers_trim_text before insert or update on public.suppliers
    for each row execute function public.trim_text_columns('address', 'bank_name', 'contact_person', 'delete_reason', 'email', 'fax', 'name', 'normalized_name', 'phone', 'trade', 'website');
drop trigger if exists app_users_trim_text on public.app_users;
create trigger app_users_trim_text before insert or update on public.app_users
    for each row execute function public.trim_text_columns('area', 'email', 'name');
drop trigger if exists marketplace_platforms_trim_text on public.marketplace_platforms;
create trigger marketplace_platforms_trim_text before insert or update on public.marketplace_platforms
    for each row execute function public.trim_text_columns('collective_contact_name', 'name');

commit;
