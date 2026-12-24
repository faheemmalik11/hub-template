begin;

alter table public.deals drop constraint if exists deals_notarised_on_within_supported_years;
alter table public.deals add constraint deals_notarised_on_within_supported_years
    check (notarised_on is null or notarised_on between date '1990-01-01' and date '2099-12-31') not valid;

alter table public.deals drop constraint if exists deals_purchase_price_due_date_within_supported_years;
alter table public.deals add constraint deals_purchase_price_due_date_within_supported_years
    check (purchase_price_due_date is null or purchase_price_due_date between date '1990-01-01' and date '2099-12-31') not valid;

alter table public.deal_costs drop constraint if exists deal_costs_incurred_on_within_supported_years;
alter table public.deal_costs add constraint deal_costs_incurred_on_within_supported_years
    check (incurred_on is null or incurred_on between date '1990-01-01' and date '2099-12-31') not valid;

alter table public.deal_donations drop constraint if exists deal_donations_handover_date_within_supported_years;
alter table public.deal_donations add constraint deal_donations_handover_date_within_supported_years
    check (handover_date is null or handover_date between date '1990-01-01' and date '2099-12-31') not valid;

alter table public.broker_bonuses drop constraint if exists broker_bonuses_earned_on_within_supported_years;
alter table public.broker_bonuses add constraint broker_bonuses_earned_on_within_supported_years
    check (earned_on is null or earned_on between date '1990-01-01' and date '2099-12-31') not valid;

alter table public.deal_referrer_bonuses drop constraint if exists deal_referrer_bonuses_earned_on_within_supported_years;
alter table public.deal_referrer_bonuses add constraint deal_referrer_bonuses_earned_on_within_supported_years
    check (earned_on is null or earned_on between date '1990-01-01' and date '2099-12-31') not valid;

alter table public.manual_bookings drop constraint if exists manual_bookings_period_within_supported_years;
alter table public.manual_bookings add constraint manual_bookings_period_within_supported_years
    check (period is null or period between date '1990-01-01' and date '2099-12-31') not valid;

alter table public.manual_bookings drop constraint if exists manual_bookings_recurrence_until_within_supported_years;
alter table public.manual_bookings add constraint manual_bookings_recurrence_until_within_supported_years
    check (recurrence_until is null or recurrence_until between date '1990-01-01' and date '2099-12-31') not valid;

alter table public.invoice_settings drop constraint if exists invoice_settings_transfer_cutoff_within_supported_years;
alter table public.invoice_settings add constraint invoice_settings_transfer_cutoff_within_supported_years
    check (lexware_transfer_cutoff_date is null or lexware_transfer_cutoff_date between date '1990-01-01' and date '2099-12-31') not valid;

alter table public.bonus_settings drop constraint if exists bonus_settings_referral_date_cutover_within_supported_years;
alter table public.bonus_settings add constraint bonus_settings_referral_date_cutover_within_supported_years
    check (referral_date_cutover is null or referral_date_cutover between date '1990-01-01' and date '2099-12-31') not valid;

alter table public.manual_bookings drop constraint if exists manual_bookings_recurrence_ends_after_it_starts;
alter table public.manual_bookings add constraint manual_bookings_recurrence_ends_after_it_starts
    check (recurrence_until is null or recurrence_until >= period) not valid;

commit;
