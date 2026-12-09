-- Same commission math as agent_commission_report (0049), parameterised by an arbitrary range
-- instead of its fixed year-to-date window.

begin;

create or replace function public.period_commission_total(p_from date, p_to date) returns numeric
language sql stable
set search_path to 'public'
as $$
  select coalesce(sum(
    case
      when s.fee_kind = 'percent' and s.fee_net_rate is not null and d.purchase_price is not null
        then d.purchase_price * s.fee_net_rate / 100
      when s.fee_kind = 'fixed' then s.fee_net_amount
      else 0
    end
  ), 0)
  from public.deals d
  join public.deal_sides s on s.deal_id = d.id
  where d.deleted_at is null
    and d.status not in ('cancelled', 'settled')
    and d.notarised_on between p_from and p_to;
$$;

revoke all on function public.period_commission_total(date, date) from public, anon;
grant execute on function public.period_commission_total(date, date) to authenticated;

commit;
