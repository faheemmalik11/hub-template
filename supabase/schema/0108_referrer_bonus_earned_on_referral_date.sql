-- From the cutover date in bonus_settings.referral_date_cutover, a referred property's own
-- referral_first_contact_on becomes the tier-year anchor instead of the deal's notary date --
-- referrer_bonus_tier() windows on earned_on either way, so this is the only place that changes.
-- Bonus creation stays gated on notarisation in every case: a deal with no notary date still
-- cannot earn a referrer-bonus row, exactly as before this file.

begin;

create or replace function public.referrer_bonus_earned_on() returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_notarised_on date;
  v_referral_first_contact_on date;
  v_referral_date_cutover date;
begin
  select d.notarised_on, p.referral_first_contact_on
    into v_notarised_on, v_referral_first_contact_on
    from public.deals d
    left join public.properties p on p.id = d.property_id
    where d.id = new.deal_id;

  if v_notarised_on is null then
    raise exception 'referrer bonus: deal % has no notary date yet', new.deal_id
      using errcode = 'check_violation';
  end if;

  select referral_date_cutover into v_referral_date_cutover from public.bonus_settings;

  if v_referral_first_contact_on is not null and v_referral_first_contact_on >= v_referral_date_cutover then
    new.earned_on := v_referral_first_contact_on;
  else
    new.earned_on := v_notarised_on;
  end if;

  return new;
end;
$$;

drop trigger if exists referrer_bonus_earned_on on public.deal_referrer_bonuses;
create trigger referrer_bonus_earned_on before insert on public.deal_referrer_bonuses
    for each row execute function public.referrer_bonus_earned_on();

commit;
