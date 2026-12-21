-- A notification opens the records it is about and highlights them.

begin;

CREATE OR REPLACE FUNCTION public.notify_missing_payment_dates()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_ids uuid[];
  v_count integer;
  v_reminder_days integer;
begin
  select payment_due_date_reminder_days into v_reminder_days
    from public.invoice_settings where id = true;

  select array_agg(d.id) into v_ids
    from public.deals d
    join public.properties p on p.id = d.property_id
   where d.deleted_at is null
     and not p.is_demo
     and d.notarised_on < current_date - v_reminder_days
     and p.payment_due_date is null
     and p.payment_due_date_note is null
     and p.payment_due_date_notified_at is null;
  v_count := coalesce(cardinality(v_ids), 0);
  if v_count = 0 then
    return 0;
  end if;

  perform public.notify_administrators(
    'paymentDueOverdue',
    '/commission-deals?tab=sales&focus=rows&only=' || array_to_string(v_ids, ','), 'reminder',
    p_note_params => jsonb_build_object('count', v_count, 'days', v_reminder_days));

  update public.properties
     set payment_due_date_notified_at = now()
   where id in (select d.property_id from public.deals d where d.id = any (v_ids));

  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notify_overdue_payments()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_ids uuid[];
  v_count integer;
begin
  select array_agg(id) into v_ids
    from public.outgoing_invoices
   where deleted_at is null
     and status in ('sent', 'overdue')
     and due_date is null
     and expected_payment_on < current_date
     and overdue_notified_at is null
     and not exists (
       select 1 from public.deals d join public.properties p on p.id = d.property_id
        where d.id = outgoing_invoices.deal_id and p.is_demo);
  v_count := coalesce(cardinality(v_ids), 0);
  if v_count = 0 then
    return 0;
  end if;

  perform public.notify_administrators(
    'commissionInvoiceOverdue', '/outgoing-invoices?status=overdue&focus=rows', 'payment',
    p_note_params => jsonb_build_object('count', v_count));
  update public.outgoing_invoices set overdue_notified_at = now() where id = any (v_ids);
  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notify_bonus_submitted()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.notify_administrators(
    'bonusSubmitted', '/broker-bonuses?focus=rows&only=' || new.id, 'bonus', new.broker_user_id,
    coalesce((select coalesce(name, email) from public.app_users where id = new.broker_user_id), 'Hub'),
    jsonb_build_object('type', new.bonus_type, 'amount', new.amount));
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notify_bonus_suggested()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.broker_user_id is distinct from public.current_app_user_id() then
    perform public.send_system_ping(
      new.broker_user_id, 'Hub', 'bonusSuggested', '/broker-bonuses?focus=rows&only=' || new.id, 'bonus',
      jsonb_build_object('type', new.bonus_type, 'amount', new.amount));
  end if;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notify_bonus_decided()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_actor uuid := public.current_app_user_id();
  v_actor_name text;
  v_note_key text;
begin
  if new.broker_user_id is not distinct from v_actor then
    return null;
  end if;
  select coalesce(name, email) into v_actor_name from public.app_users where id = v_actor;

  v_note_key := case new.status
    when 'approved' then 'bonusDecidedApproved'
    when 'rejected' then 'bonusDecidedRejected'
    else 'bonusDecidedPaid' end;
  perform public.send_system_ping(
    new.broker_user_id,
    coalesce(v_actor_name, 'Hub'),
    v_note_key,
    '/broker-bonuses?focus=rows&only=' || new.id, 'bonus',
    jsonb_build_object(
      'type', new.bonus_type, 'amount', new.amount, 'note', nullif(btrim(new.review_note), '')));
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_deals_for_sold_properties(p_sold_statuses text[] DEFAULT ARRAY['Verkauft'::text, 'Abgeschlossen'::text])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      'dealSoldInCrm', '/commission-deals/' || v_deal.id || '?focus=facts', 'crm', v_deal.acquired_by,
      p_note_params => jsonb_build_object('label', coalesce(v_deal.property_label, 'Objekt')));
    if v_deal.acquired_by is not null then
      perform public.send_system_ping(
        v_deal.acquired_by, 'Hub', 'dealSoldInCrm',
        '/commission-deals/' || v_deal.id || '?focus=facts', 'crm',
        jsonb_build_object('label', coalesce(v_deal.property_label, 'Objekt')));
    end if;
  end loop;

  return v_created;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notify_deal_status_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_actor uuid := public.current_app_user_id();
  v_actor_name text;
  v_label text := coalesce(new.property_label, 'Verkauf');
  v_owner uuid := coalesce(new.acquired_by, new.handled_by);
begin
  select coalesce(name, email) into v_actor_name from public.app_users where id = v_actor;
  v_actor_name := coalesce(v_actor_name, 'Hub');

  if new.status = 'ready' then
    perform public.notify_administrators(
      'commissionReadyForApproval', '/commission-deals/' || new.id || '?focus=status', 'deal', v_actor, v_actor_name,
      jsonb_build_object('label', v_label));
  elsif new.status = 'approved' and v_owner is not null and v_owner is distinct from v_actor then
    perform public.send_system_ping(
      v_owner, v_actor_name, 'commissionApproved', '/commission-deals/' || new.id || '?focus=status', 'deal',
      jsonb_build_object('label', v_label));
  end if;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notify_donation_suggested()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.notify_administrators(
    'donationSuggested', '/commission-deals/' || new.deal_id || '?focus=donation', 'donation', new.created_by,
    coalesce((select coalesce(name, email) from public.app_users where id = new.created_by), 'Hub'),
    jsonb_build_object('organisation', new.organisation, 'amount', new.amount));
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notify_referrer_bonus_suggested()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_referrer_name text;
begin
  select name into v_referrer_name from public.customers where id = new.referrer_customer_id;
  perform public.notify_administrators(
    'referrerBonusSuggested', '/commission-deals/' || new.deal_id || '?focus=referrer-bonus', 'referrer_bonus', new.created_by,
    coalesce((select coalesce(name, email) from public.app_users where id = new.created_by), 'Hub'),
    jsonb_build_object('name', v_referrer_name, 'amount', new.amount));
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notify_unmaintained_crm_fields()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_ids uuid[];
  v_count integer;
begin
  select array_agg(d.id) into v_ids
    from public.deals d
   where d.deleted_at is null
     and not exists (select 1 from public.properties p where p.id = d.property_id and p.is_demo)
     and d.crm_fields_notified_at is null
     and cardinality(public.deal_unmaintained_fields(d.id)) > 0;
  v_count := coalesce(cardinality(v_ids), 0);
  if v_count = 0 then
    return 0;
  end if;

  perform public.notify_administrators(
    'unmaintainedCrmFields', '/unmaintained-fields?focus=rows', 'reminder',
    p_note_params => jsonb_build_object('count', v_count));

  update public.deals set crm_fields_notified_at = now() where id = any (v_ids);

  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.purge_stale_demo_data()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cutoff timestamptz := now() - interval '48 hours';
  v_demo_deal_ids uuid[];
  v_demo_customer_ids uuid[];
begin
  select array_agg(d.id) into v_demo_deal_ids
    from public.deals d join public.properties p on p.id = d.property_id
   where p.is_demo and p.created_at < v_cutoff;
  select array_agg(c.id) into v_demo_customer_ids
    from public.customers c join public.companies co on co.id = c.company_id
   where co.is_demo and co.created_at < v_cutoff;

  delete from public.outgoing_invoices
   where deal_id = any (v_demo_deal_ids) or customer_id = any (v_demo_customer_ids);
  delete from public.broker_bonuses where deal_id = any (v_demo_deal_ids);
  delete from public.deal_donations where deal_id = any (v_demo_deal_ids);
  delete from public.deal_referrer_bonuses
   where deal_id = any (v_demo_deal_ids) or referrer_customer_id = any (v_demo_customer_ids);
  delete from public.deal_parties where customer_id = any (v_demo_customer_ids);
  delete from public.deals where id = any (v_demo_deal_ids);
  delete from public.customers where id = any (v_demo_customer_ids);

  delete from public.notification_events
   where type = 'ping'
     and (payload -> 'target' ->> 'path') = any (
       select '/commission-deals/' || id::text from unnest(v_demo_deal_ids) as id
     );

  delete from public.manual_bookings mb
   where exists (select 1 from public.properties p where p.id = mb.property_id and p.is_demo and p.created_at < v_cutoff)
      or exists (select 1 from public.companies co where co.id = mb.company_id and co.is_demo and co.created_at < v_cutoff);

  alter table public.document_history disable trigger trg_guard_document_history_row;
  delete from public.document_history
   where document_id in (select id from public.documents where is_demo and created_at < v_cutoff);
  alter table public.document_history enable trigger trg_guard_document_history_row;

  delete from public.documents where is_demo and created_at < v_cutoff;
  delete from public.bank_transactions where is_demo and created_at < v_cutoff;

  alter table public.supplier_bank_accounts disable trigger trg_refuse_deleting_default_bank_account;
  delete from public.suppliers where is_demo and created_at < v_cutoff;
  alter table public.supplier_bank_accounts enable trigger trg_refuse_deleting_default_bank_account;

  delete from public.properties where is_demo and created_at < v_cutoff;
  delete from public.companies where is_demo and created_at < v_cutoff;
exception
  when others then
    perform public.notify_administrators(
      'demoCleanupFailed', '/notifications?tab=meldungen', 'purge_stale_demo_data',
      p_note_params => jsonb_build_object('error', sqlerrm));
end;
$function$;

update public.notification_events e
   set payload = jsonb_set(e.payload, '{target,path}', to_jsonb((e.payload->'target'->>'path') || fix.suffix))
  from (values
         ('commissionReadyForApproval', '^/commission-deals/[0-9a-f-]+$', '?focus=status'),
         ('commissionApproved', '^/commission-deals/[0-9a-f-]+$', '?focus=status'),
         ('dealSoldInCrm', '^/commission-deals/[0-9a-f-]+$', '?focus=facts'),
         ('paymentDueOverdue', '^/commission-deals$', '?tab=sales')
       ) as fix(note_key, old_path, suffix)
 where e.payload->>'note_key' = fix.note_key
   and e.payload->'target'->>'path' ~ fix.old_path;

commit;
