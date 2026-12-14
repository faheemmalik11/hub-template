-- 0091_lexware_never_pushes_practice_data.sql taught lexoffice_invoice_push_now() to skip a
-- practice deal's invoice. 0098_outgoing_invoice_accounting_check.sql replaced the same function
-- to add the accounting-check gate, and its new body dropped that is_demo check entirely --
-- running the commission practice flow to its last step has been sending a real, undeletable
-- Lexware invoice since. Restoring the check here, alongside the accounting-check gate it should
-- have kept. See supabase/schema/0126_lexoffice_invoice_push_restores_demo_guard.sql.

begin;

create or replace function public.lexoffice_invoice_push_now() returns trigger
    language plpgsql security definer set search_path to 'public'
    as $$
declare
  v_key text;
  v_url text;
  v_require_check boolean;
  v_is_demo boolean;
begin
  select coalesce(p.is_demo, false) into v_is_demo
    from public.deals d
    join public.properties p on p.id = d.property_id
   where d.id = new.deal_id;
  if coalesce(v_is_demo, false) then
    return null;
  end if;

  select require_accounting_check into v_require_check from public.invoice_settings where id = true;
  if coalesce(v_require_check, false) and new.accounting_checked_at is null then
    return null;
  end if;

  v_key := public.deployment_secret('service_role_key');
  v_url := public.deployment_secret('project_url');
  if v_key is null or v_url is null then
    return null;
  end if;

  perform net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/lexoffice-invoice-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_key
    ),
    body := jsonb_build_object('outgoing_invoice_id', new.id),
    timeout_milliseconds := 30000
  );
  return null;
end;
$$;

commit;
