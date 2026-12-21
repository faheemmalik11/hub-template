begin;

alter table public.deals
    drop constraint if exists deals_notarised_on_in_range,
    drop constraint if exists deals_purchase_price_in_range,
    drop constraint if exists deals_vat_rate_in_range,
    drop constraint if exists deals_due_not_before_notary,
    drop constraint if exists deals_note_not_too_long;
alter table public.deal_sides
    drop constraint if exists deal_sides_rate_at_most_100,
    drop constraint if exists deal_sides_amount_in_range;
alter table public.deal_parties
    drop constraint if exists deal_parties_discount_in_range,
    drop constraint if exists deal_parties_reason_not_too_long;
alter table public.deal_costs
    drop constraint if exists deal_costs_amount_in_range,
    drop constraint if exists deal_costs_description_not_too_long,
    drop constraint if exists deal_costs_incurred_on_in_range;

create or replace function public.is_person_editing()
returns boolean
language sql stable
as $$ select current_user = 'authenticated' $$;

create or replace function public.reject_invalid_deal_values()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if not public.is_person_editing() then
    return new;
  end if;
  if new.notarised_on is distinct from old.notarised_on
     and new.notarised_on is not null
     and new.notarised_on not between date '2000-01-01' and date '2100-12-31' then
    raise exception 'The notary date must be between 2000 and 2100.' using errcode = 'check_violation';
  end if;
  if new.purchase_price is distinct from old.purchase_price
     and new.purchase_price is not null and new.purchase_price > 1000000000 then
    raise exception 'The purchase price must be at most 1,000,000,000.' using errcode = 'check_violation';
  end if;
  if new.vat_rate is distinct from old.vat_rate
     and new.vat_rate is not null and new.vat_rate not between 0 and 100 then
    raise exception 'The VAT rate must be between 0 and 100.' using errcode = 'check_violation';
  end if;
  if (new.purchase_price_due_date is distinct from old.purchase_price_due_date
      or new.notarised_on is distinct from old.notarised_on)
     and new.purchase_price_due_date is not null and new.notarised_on is not null
     and new.purchase_price_due_date < new.notarised_on then
    raise exception 'The purchase price due date cannot be before the notary date.' using errcode = 'check_violation';
  end if;
  if new.note is distinct from old.note and char_length(new.note) > 2000 then
    raise exception 'The note must be at most 2,000 characters.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists deals_reject_invalid_values on public.deals;
create trigger deals_reject_invalid_values before insert or update on public.deals
    for each row execute function public.reject_invalid_deal_values();

create or replace function public.reject_invalid_deal_side_values()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if not public.is_person_editing() then
    return new;
  end if;
  if new.fee_net_rate is distinct from old.fee_net_rate
     and new.fee_net_rate is not null and new.fee_net_rate > 100 then
    raise exception 'The commission rate must be at most 100.' using errcode = 'check_violation';
  end if;
  if new.fee_net_amount is distinct from old.fee_net_amount
     and new.fee_net_amount is not null and new.fee_net_amount > 1000000000 then
    raise exception 'The fixed commission must be at most 1,000,000,000.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists deal_sides_reject_invalid_values on public.deal_sides;
create trigger deal_sides_reject_invalid_values before insert or update on public.deal_sides
    for each row execute function public.reject_invalid_deal_side_values();

create or replace function public.reject_invalid_deal_party_values()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if not public.is_person_editing() then
    return new;
  end if;
  if new.discount_gross is distinct from old.discount_gross and new.discount_gross > 1000000000 then
    raise exception 'The discount must be at most 1,000,000,000.' using errcode = 'check_violation';
  end if;
  if new.discount_reason is distinct from old.discount_reason
     and char_length(new.discount_reason) > 500 then
    raise exception 'The discount reason must be at most 500 characters.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists deal_parties_reject_invalid_values on public.deal_parties;
create trigger deal_parties_reject_invalid_values before insert or update on public.deal_parties
    for each row execute function public.reject_invalid_deal_party_values();

create or replace function public.reject_invalid_deal_cost_values()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if not public.is_person_editing() then
    return new;
  end if;
  if new.amount is distinct from old.amount and new.amount > 1000000000 then
    raise exception 'The cost must be at most 1,000,000,000.' using errcode = 'check_violation';
  end if;
  if new.description is distinct from old.description and char_length(new.description) > 200 then
    raise exception 'The cost description must be at most 200 characters.' using errcode = 'check_violation';
  end if;
  if new.incurred_on is distinct from old.incurred_on
     and new.incurred_on is not null
     and new.incurred_on not between date '2000-01-01' and date '2100-12-31' then
    raise exception 'The cost date must be between 2000 and 2100.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists deal_costs_reject_invalid_values on public.deal_costs;
create trigger deal_costs_reject_invalid_values before insert or update on public.deal_costs
    for each row execute function public.reject_invalid_deal_cost_values();

commit;
