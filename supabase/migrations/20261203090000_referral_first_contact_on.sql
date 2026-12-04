-- From 2027, the referrer-bonus tier year is anchored to the day of first contact with the
-- referred customer, not the notary date. PropStack already has this field live
-- ("Tippgeberbonus-Erstkontakt", key tippgeberbonus_erstkontakt) in the same custom-field group as
-- the other synced commission fields; this column is where the sync lands it. The cutover date is
-- a setting, not hardwired, since the switchover happens on a specific day the client chose.

begin;

alter table public.properties
    add column if not exists referral_first_contact_on date;

alter table public.bonus_settings
    add column if not exists referral_date_cutover date not null default '2027-01-01';

commit;
