-- 0036 and 0043 rewrote this function and both silently dropped the `not is_legacy_payout` filter 0032's live version has; restoring it here.

begin;

create or replace function public.referrer_bonus_tier(p_referrer_customer_id uuid, p_earned_on date)
returns integer
language plpgsql stable security definer set search_path to 'public'
as $$
declare
  v_settings public.bonus_settings;
  v_count integer;
begin
  select * into v_settings from public.bonus_settings;

  select count(*) into v_count
    from public.deal_referrer_bonuses b
   where (
     case v_settings.referrer_tier_scope
       when 'company_wide' then true
       else b.referrer_customer_id = p_referrer_customer_id
     end
   )
     and b.status <> 'cancelled'
     and not b.is_legacy_payout
     and public.deal_stage_reached(b.deal_id, v_settings.referrer_tier_counts_status)
     and (
       case v_settings.referrer_tier_reset
         when 'never' then true
         else extract(year from b.earned_on) = extract(year from p_earned_on)
       end
     );

  return v_count + 1;
end;
$$;

commit;
