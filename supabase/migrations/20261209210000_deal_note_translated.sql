-- The CRM-import note (create_deals_for_sold_properties) composed its one sentence in German at
-- the SQL call site, the same bug already fixed for system pings: an English-UI reader always saw
-- German prose. Unlike a ping, this note sits in deals.note, a field a person can also type their
-- own text into, so the fix has to tell "still the auto-generated hint" apart from "someone wrote
-- their own note" -- note_key carries the hint only until the note is actually edited; save_deal
-- clears it the moment note itself is written.

begin;

alter table public.deals
    add column if not exists note_key text,
    add column if not exists note_params jsonb not null default '{}'::jsonb;

comment on column public.deals.note_key is
    'Set by an automated writer (e.g. the CRM import) instead of note, so the hint renders in the '
    'viewer''s own language. Cleared the moment a person edits the note field.';

create or replace function public.create_deals_for_sold_properties(
    p_sold_statuses text[] default array['Verkauft', 'Abgeschlossen']
)
returns integer
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_switched_on timestamptz;
  v_created integer := 0;
  v_deal record;
begin
  if not exists (select 1 from public.live_features() f where f.key = 'deals.from_crm') then
    return 0;
  end if;

  select updated_at into v_switched_on
    from public.feature_settings where feature_key = 'deals.from_crm' and enabled;
  if v_switched_on is null then
    return 0;
  end if;

  for v_deal in
    with opened as (
      insert into public.deals (
          company_id, property_id, property_label, source, external_id, status,
          notarised_on, purchase_price, acquired_by, handled_by, created_by)
      select (select c.id from public.companies c where c.deleted_at is null order by c.created_at limit 1),
             p.id,
             concat_ws(', ', coalesce(p.name, p.code), p.address),
             p.source, p.external_id, 'incomplete',
             coalesce(p.sold_on, (p.became_sold_at at time zone 'Europe/Berlin')::date),
             nullif(p.sold_price, 0),
             b.id, b.id, 'crm'
        from public.properties p
        left join public.app_users b
               on b.crm_external_id = p.broker_external_id and b.is_active
       where p.deleted_at is null
         and p.crm_status = any(p_sold_statuses)
         and p.became_sold_at >= v_switched_on
         and p.external_id is not null
      on conflict (source, external_id) where external_id is not null do nothing
      returning id, property_id, property_label, acquired_by
    )
    select * from opened
  loop
    v_created := v_created + 1;

    insert into public.deal_sides (deal_id, side, fee_kind, fee_net_rate, fee_net_amount)
    select v_deal.id, side.name,
           case when side.gross_rate is null and side.gross_amount is not null then 'fixed'
                else 'percent' end,
           case when side.gross_rate is not null or side.gross_amount is null
                then public.crm_net_rate(side.gross_rate, d.vat_rate) end,
           case when side.gross_rate is null and side.gross_amount is not null
                then public.crm_net_amount(side.gross_amount, d.vat_rate) end
      from public.deals d
      join public.properties p on p.id = v_deal.property_id
      cross join lateral (values
        ('buyer',
         public.crm_rate(p.crm_data ->> 'external_commission_percentage'),
         public.crm_rate(p.crm_data ->> 'external_commission')),
        ('seller',
         public.crm_rate(p.crm_data ->> 'internal_commission_percentage'),
         public.crm_rate(p.crm_data ->> 'internal_commission'))
      ) as side(name, gross_rate, gross_amount)
     where d.id = v_deal.id;

    update public.deals
       set note_key = 'crmRatesImported'
     where id = v_deal.id;

    perform public.notify_administrators(
      'dealSoldInCrm', '/commission-deals/' || v_deal.id, 'crm', v_deal.acquired_by,
      p_note_params => jsonb_build_object('label', coalesce(v_deal.property_label, 'Objekt')));
    if v_deal.acquired_by is not null then
      perform public.send_system_ping(
        v_deal.acquired_by, 'Hub', 'dealSoldInCrm',
        '/commission-deals/' || v_deal.id, 'crm',
        jsonb_build_object('label', coalesce(v_deal.property_label, 'Objekt')));
    end if;
  end loop;

  return v_created;
end;
$$;

CREATE OR REPLACE FUNCTION public.save_deal(p_deal_id uuid, p_deal jsonb, p_sides jsonb, p_status text, p_costs jsonb DEFAULT '[]'::jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY INVOKER
    SET search_path TO 'public'
    AS $$
declare
  v_side jsonb;
  v_side_id uuid;
  v_party jsonb;
  v_cost jsonb;
  v_position integer;
  v_current_status text;
begin
  if p_status not in ('incomplete', 'ready') then
    raise exception 'save_deal: a saved deal is incomplete or ready, not %', p_status
      using errcode = 'check_violation';
  end if;

  select status into v_current_status from public.deals where id = p_deal_id;
  if v_current_status not in ('incomplete', 'ready', 'approved', 'invoiced') then
    raise exception 'save_deal: deal % is % and can no longer be edited this way', p_deal_id, v_current_status
      using errcode = 'check_violation';
  end if;

  update public.deals
     set company_id = nullif(p_deal->>'company_id', '')::uuid,
         notarised_on = nullif(p_deal->>'notarised_on', '')::date,
         purchase_price = (p_deal->>'purchase_price')::numeric,
         purchase_price_due_date = nullif(p_deal->>'purchase_price_due_date', '')::date,
         vat_rate = coalesce((p_deal->>'vat_rate')::numeric, 19),
         note = nullif(p_deal->>'note', ''),
         note_key = nullif(p_deal->>'note_key', ''),
         note_params = coalesce(p_deal->'note_params', '{}'::jsonb),
         acquired_by = nullif(p_deal->>'acquired_by', '')::uuid,
         handled_by = nullif(p_deal->>'handled_by', '')::uuid,
         own_lead = coalesce((p_deal->>'own_lead')::boolean, false),
         from_viewing = coalesce((p_deal->>'from_viewing')::boolean, false),
         referrer_customer_id = nullif(p_deal->>'referrer_customer_id', '')::uuid,
         costs_closed_at = case when coalesce((p_deal->>'costs_closed')::boolean, false)
                                then coalesce(costs_closed_at, now()) end,
         ready_for_bookkeeping_at = case when coalesce((p_deal->>'ready_for_bookkeeping')::boolean, false)
                                         then coalesce(ready_for_bookkeeping_at, now()) end,
         status = case when v_current_status = 'invoiced' then status else p_status end,
         approved_by = case when v_current_status = 'invoiced' then approved_by else null end,
         approved_at = case when v_current_status = 'invoiced' then approved_at else null end
   where id = p_deal_id and deleted_at is null;
  if not found then
    raise exception 'save_deal: deal % not found', p_deal_id using errcode = 'no_data_found';
  end if;

  if v_current_status <> 'invoiced' then
    delete from public.deal_sides
     where deal_id = p_deal_id
       and side not in (select value->>'side' from jsonb_array_elements(p_sides));

    for v_side in select value from jsonb_array_elements(p_sides) loop
      insert into public.deal_sides (deal_id, side, fee_kind, fee_net_rate, fee_net_amount)
      values (p_deal_id, v_side->>'side', v_side->>'fee_kind', (v_side->>'fee_net_rate')::numeric,
              (v_side->>'fee_net_amount')::numeric)
      on conflict (deal_id, side) do update
         set fee_kind = excluded.fee_kind,
             fee_net_rate = excluded.fee_net_rate,
             fee_net_amount = excluded.fee_net_amount
      returning id into v_side_id;

      delete from public.deal_parties where deal_side_id = v_side_id;
      v_position := 0;
      for v_party in select value from jsonb_array_elements(coalesce(v_side->'parties', '[]'::jsonb)) loop
        insert into public.deal_parties
            (deal_side_id, customer_id, share_percent, discount_gross, discount_reason, position)
        values (v_side_id, (v_party->>'customer_id')::uuid, (v_party->>'share_percent')::numeric,
                coalesce((v_party->>'discount_gross')::numeric, 0),
                nullif(v_party->>'discount_reason', ''), v_position);
        v_position := v_position + 1;
      end loop;
    end loop;
  end if;

  delete from public.deal_costs where deal_id = p_deal_id;
  for v_cost in select value from jsonb_array_elements(coalesce(p_costs, '[]'::jsonb)) loop
    insert into public.deal_costs (deal_id, kind, description, amount, incurred_on)
    values (p_deal_id, v_cost->>'kind', nullif(v_cost->>'description', ''),
            (v_cost->>'amount')::numeric, nullif(v_cost->>'incurred_on', '')::date);
  end loop;
end;
$$;

commit;
