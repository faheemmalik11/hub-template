-- German tax law makes the paperwork for a referrer payout depend on one fact: does that referrer
-- have other business turnover of their own above EUR 25,000/year, or have they waived the §19 UStG
-- small-business exemption? The answer can differ year to year for the same referrer, so it is
-- stored per bonus (deal_referrer_bonuses already carries earned_on, the year a bonus belongs to),
-- not as one frozen column on customers. See .dev/plans/features/referrer-turnover-question.md.
-- Re-runnable.

begin;

alter table public.customers
    add column if not exists tax_number text;

alter table public.companies
    add column if not exists address_street text,
    add column if not exists address_zip text,
    add column if not exists address_city text,
    add column if not exists address_country_code text;

alter table public.deal_referrer_bonuses
    add column if not exists has_other_business_turnover boolean,
    add column if not exists turnover_answered_by uuid references public.app_users(id),
    add column if not exists turnover_answered_at timestamptz;

create sequence if not exists public.referrer_credit_note_number_seq;

create or replace function public.set_referrer_bonus_turnover_answer(
    p_bonus_id uuid, p_has_other_business_turnover boolean
) returns void
language plpgsql security invoker set search_path to 'public'
as $$
begin
  if p_has_other_business_turnover is null then
    raise exception 'set_referrer_bonus_turnover_answer: the answer cannot be cleared back to unknown'
      using errcode = 'check_violation';
  end if;

  update public.deal_referrer_bonuses
     set has_other_business_turnover = p_has_other_business_turnover,
         turnover_answered_by = public.current_app_user_id(),
         turnover_answered_at = now()
   where id = p_bonus_id;

  if not found then
    raise exception 'set_referrer_bonus_turnover_answer: bonus % not found', p_bonus_id;
  end if;
end;
$$;

revoke execute on function public.set_referrer_bonus_turnover_answer(uuid, boolean) from public, anon;
grant execute on function public.set_referrer_bonus_turnover_answer(uuid, boolean) to authenticated;

create or replace function public.mark_referrer_bonus_paid(p_bonus_id uuid) returns void
language plpgsql security invoker set search_path to 'public'
as $$
declare
  v_bonus public.deal_referrer_bonuses;
  v_stage text;
begin
  select * into v_bonus from public.deal_referrer_bonuses where id = p_bonus_id;
  if not found then
    raise exception 'mark_referrer_bonus_paid: bonus % not found', p_bonus_id;
  end if;
  if v_bonus.status <> 'awaiting_bank_details' then
    raise exception 'mark_referrer_bonus_paid: bonus % is not awaiting bank details', p_bonus_id
      using errcode = 'check_violation';
  end if;
  if v_bonus.has_other_business_turnover is null then
    raise exception 'mark_referrer_bonus_paid: bonus % has not answered the turnover question yet',
      p_bonus_id using errcode = 'check_violation';
  end if;

  select referrer_payout_timing into v_stage from public.bonus_settings;
  if not public.deal_stage_reached(v_bonus.deal_id, v_stage) then
    raise exception 'mark_referrer_bonus_paid: deal % has not reached the % stage yet',
      v_bonus.deal_id, v_stage using errcode = 'check_violation';
  end if;

  update public.deal_referrer_bonuses set status = 'paid' where id = p_bonus_id;
end;
$$;

revoke execute on function public.mark_referrer_bonus_paid(uuid) from public, anon;
grant execute on function public.mark_referrer_bonus_paid(uuid) to authenticated;

commit;
