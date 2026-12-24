begin;

alter table public.deals drop constraint if exists deals_vat_rate_within_percent_range;
alter table public.deals add constraint deals_vat_rate_within_percent_range
    check (vat_rate >= 0 and vat_rate <= 100) not valid;

alter table public.assignment_rules drop constraint if exists assignment_rules_vat_rate_within_percent_range;
alter table public.assignment_rules add constraint assignment_rules_vat_rate_within_percent_range
    check (vat_rate is null or (vat_rate >= 0 and vat_rate <= 100)) not valid;

alter table public.assignment_rules drop constraint if exists assignment_rules_vat_deductible_pct_within_percent_range;
alter table public.assignment_rules add constraint assignment_rules_vat_deductible_pct_within_percent_range
    check (vat_deductible_pct is null or (vat_deductible_pct >= 0 and vat_deductible_pct <= 100)) not valid;

alter table public.bonus_settings drop constraint if exists bonus_settings_lead_shares_within_percent_range;
alter table public.bonus_settings add constraint bonus_settings_lead_shares_within_percent_range
    check (
        company_lead_share_percent >= 0 and company_lead_share_percent <= 100
        and own_lead_share_percent >= 0 and own_lead_share_percent <= 100
    ) not valid;

commit;
