begin;

alter table public.outgoing_invoice_files
    add column if not exists filing_requested_at timestamptz,
    add column if not exists filing_error text;

create or replace function public.outgoing_invoice_filing_push_now() returns trigger
    language plpgsql security definer set search_path to 'public'
    as $$
declare
  v_key text;
  v_url text;
begin
  v_key := public.deployment_secret('service_role_key');
  v_url := public.deployment_secret('project_url');
  if v_key is null or v_url is null then
    return null;
  end if;

  perform net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/outgoing-invoice-filing',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_key
    ),
    body := jsonb_build_object('outgoing_invoice_id', new.outgoing_invoice_id),
    timeout_milliseconds := 30000
  );
  return null;
end;
$$;

drop trigger if exists outgoing_invoice_files_filing_push on public.outgoing_invoice_files;
create trigger outgoing_invoice_files_filing_push after insert or update of storage_path
    on public.outgoing_invoice_files
    for each row
    when (new.external_id is null)
    execute function public.outgoing_invoice_filing_push_now();

commit;
