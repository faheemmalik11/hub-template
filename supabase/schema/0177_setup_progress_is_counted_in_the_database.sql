create or replace function public.setup_progress()
returns table (
  bank_live_count bigint,
  bank_broken_count bigint,
  bank_has_working_connection boolean,
  company_count bigint,
  property_count bigint,
  handover_covered_company_count bigint,
  filing_missing_company_count bigint
)
language sql stable
as $$
  with bank as (
    select c.status,
           (c.status in ('error', 'expired')
            or (c.status = 'active' and c.last_sync_at is not null and c.last_sync_at < now() - interval '26 hours')) as is_broken
      from public.bank_connections c
     where c.deleted_at is null
  ),
  live_companies as (
    select id, outgoing_invoice_filing_binding from public.companies where deleted_at is null
  )
  select
    (select count(*) from bank),
    (select count(*) from bank where is_broken),
    exists (select 1 from bank where status = 'active' and not is_broken),
    (select count(*) from live_companies),
    (select count(*) from public.properties),
    (select count(*) from live_companies lc
      where exists (
        select 1 from public.handover_routes r
         where r.company_id = lc.id and r.direction = 'incoming' and r.is_enabled
      )),
    (select count(*) from live_companies where coalesce(outgoing_invoice_filing_binding, '') = '');
$$;

revoke execute on function public.setup_progress() from public, anon;
grant execute on function public.setup_progress() to authenticated;
