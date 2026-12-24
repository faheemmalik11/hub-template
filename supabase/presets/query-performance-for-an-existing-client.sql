begin;

create or replace function public.signed_in_without_account() returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select auth.uid() is not null and public.current_app_user_id() is null;
$$;

create or replace function public.visible_company_ids() returns uuid[]
language sql stable security definer set search_path to 'public'
as $$
  select case
    when public.is_admin() then null
    when not exists (
      select 1 from public.user_company_access a
       where a.user_id = public.current_app_user_id() and a.can_view and a.deleted_at is null
    ) then null
    else (
      select coalesce(array_agg(visible.company_id), '{}'::uuid[]) from (
        select a.company_id
          from public.user_company_access a
         where a.user_id = public.current_app_user_id() and a.can_view and a.deleted_at is null
        union
        select c.id
          from public.companies c
         where c.is_demo and c.demo_owner_user_id = public.current_app_user_id()
      ) visible
    )
  end;
$$;

revoke execute on function public.signed_in_without_account() from public, anon;
grant execute on function public.signed_in_without_account() to authenticated;
revoke execute on function public.visible_company_ids() from public, anon;
grant execute on function public.visible_company_ids() to authenticated;

do $$
declare
  policy record;
  company_call constant text := 'has_company_access\(([^()]*)\)';
  new_using text;
  new_check text;
  statement text;
begin
  for policy in
    select p.polrelid::regclass as table_name,
           p.polname as policy_name,
           pg_get_expr(p.polqual, p.polrelid) as using_expression,
           pg_get_expr(p.polwithcheck, p.polrelid) as check_expression
    from pg_policy p
    join pg_class c on c.oid = p.polrelid
    where c.relnamespace = 'public'::regnamespace
      and (pg_get_expr(p.polqual, p.polrelid) ~ company_call
           or pg_get_expr(p.polwithcheck, p.polrelid) ~ company_call)
  loop
    new_using := regexp_replace(policy.using_expression, company_call,
      '(not (select signed_in_without_account()) and (\1 is null or (select visible_company_ids()) is null or (select visible_company_ids()) @> array[\1]))', 'g');
    new_check := regexp_replace(policy.check_expression, company_call,
      '(not (select signed_in_without_account()) and (\1 is null or (select visible_company_ids()) is null or (select visible_company_ids()) @> array[\1]))', 'g');
    statement := format('alter policy %I on %s', policy.policy_name, policy.table_name);
    if new_using is not null then statement := statement || format(' using (%s)', new_using); end if;
    if new_check is not null then statement := statement || format(' with check (%s)', new_check); end if;
    execute statement;
  end loop;
end $$;

create or replace function public.demo_company_ids(p_owned_only boolean) returns uuid[]
language sql stable security definer set search_path to 'public'
as $$
  select coalesce(array_agg(c.id), '{}'::uuid[])
    from public.companies c
   where c.is_demo
     and (not p_owned_only or c.demo_owner_user_id = public.current_app_user_id());
$$;

create or replace function public.demo_property_ids(p_owned_only boolean) returns uuid[]
language sql stable security definer set search_path to 'public'
as $$
  select coalesce(array_agg(p.id), '{}'::uuid[])
    from public.properties p
   where p.is_demo
     and (not p_owned_only or p.demo_owner_user_id = public.current_app_user_id());
$$;

revoke execute on function public.demo_company_ids(boolean) from public, anon;
grant execute on function public.demo_company_ids(boolean) to authenticated;
revoke execute on function public.demo_property_ids(boolean) from public, anon;
grant execute on function public.demo_property_ids(boolean) to authenticated;

do $$
declare
  policy record;
  company_call constant text := '\m(company_demo_visible|customer_demo_visible)\(([^()]*)\)';
  property_call constant text := '\mdeal_demo_visible\(([^()]*)\)';
  company_form constant text := '(case when (select practice_mode_active()) then (select demo_company_ids(true)) @> array[\2] else not ((select demo_company_ids(false)) @> array[\2]) end)';
  property_form constant text := '(case when (select practice_mode_active()) then (select demo_property_ids(true)) @> array[\1] else not ((select demo_property_ids(false)) @> array[\1]) end)';
  new_using text;
  new_check text;
  statement text;
begin
  for policy in
    select p.polrelid::regclass as table_name,
           p.polname as policy_name,
           pg_get_expr(p.polqual, p.polrelid) as using_expression,
           pg_get_expr(p.polwithcheck, p.polrelid) as check_expression
    from pg_policy p
    join pg_class c on c.oid = p.polrelid
    where c.relnamespace = 'public'::regnamespace
      and (pg_get_expr(p.polqual, p.polrelid) ~ (company_call || '|' || property_call)
           or pg_get_expr(p.polwithcheck, p.polrelid) ~ (company_call || '|' || property_call))
  loop
    new_using := regexp_replace(regexp_replace(policy.using_expression, company_call, company_form, 'g'), property_call, property_form, 'g');
    new_check := regexp_replace(regexp_replace(policy.check_expression, company_call, company_form, 'g'), property_call, property_form, 'g');
    statement := format('alter policy %I on %s', policy.policy_name, policy.table_name);
    if new_using is not null then statement := statement || format(' using (%s)', new_using); end if;
    if new_check is not null then statement := statement || format(' with check (%s)', new_check); end if;
    execute statement;
  end loop;
end $$;

create index if not exists document_transaction_matches_transaction_idx
    on public.document_transaction_matches (transaction_id, status);

create index if not exists outgoing_invoice_matches_transaction_idx
    on public.outgoing_invoice_transaction_matches (transaction_id, status);

create or replace function public.overview_document_totals(p_from date, p_to date)
returns table (document_count bigint, amount_gross numeric)
language sql stable
as $$
  select count(*), coalesce(sum(d.amount_gross), 0)
    from public.documents d
   where d.deleted_at is null
     and d.archived_at is null
     and d.not_relevant_at is null
     and d.private_hold = false
     and d.status <> 'split'
     and (p_from is null or d.document_date >= p_from)
     and (p_to is null or d.document_date <= p_to);
$$;

create or replace function public.overview_document_totals_by_day(p_from date, p_to date)
returns table (day date, document_count bigint, amount_gross numeric)
language sql stable
as $$
  select d.document_date, count(*), coalesce(sum(d.amount_gross), 0)
    from public.documents d
   where d.deleted_at is null
     and d.archived_at is null
     and d.not_relevant_at is null
     and d.private_hold = false
     and d.status <> 'split'
     and d.document_date is not null
     and (p_from is null or d.document_date >= p_from)
     and (p_to is null or d.document_date <= p_to)
   group by d.document_date
   order by d.document_date;
$$;

create or replace function public.overview_outgoing_totals(p_from date, p_to date)
returns table (invoice_count bigint, amount_gross numeric)
language sql stable
as $$
  select count(*), coalesce(sum(o.amount_gross), 0)
    from public.outgoing_invoices o
   where o.deleted_at is null
     and coalesce(o.status, '') not in ('draft', 'voided')
     and ((p_from is null and p_to is null)
          or (o.invoice_date is not null
              and (p_from is null or o.invoice_date >= p_from)
              and (p_to is null or o.invoice_date <= p_to)));
$$;

create or replace function public.overview_outgoing_totals_by_day(p_from date, p_to date)
returns table (day date, invoice_count bigint, amount_gross numeric)
language sql stable
as $$
  select o.invoice_date, count(*), coalesce(sum(o.amount_gross), 0)
    from public.outgoing_invoices o
   where o.deleted_at is null
     and coalesce(o.status, '') not in ('draft', 'voided')
     and o.invoice_date is not null
     and (p_from is null or o.invoice_date >= p_from)
     and (p_to is null or o.invoice_date <= p_to)
   group by o.invoice_date
   order by o.invoice_date;
$$;

revoke execute on function public.overview_document_totals(date, date) from public, anon;
revoke execute on function public.overview_document_totals_by_day(date, date) from public, anon;
revoke execute on function public.overview_outgoing_totals(date, date) from public, anon;
revoke execute on function public.overview_outgoing_totals_by_day(date, date) from public, anon;
grant execute on function public.overview_document_totals(date, date) to authenticated;
grant execute on function public.overview_document_totals_by_day(date, date) to authenticated;
grant execute on function public.overview_outgoing_totals(date, date) to authenticated;
grant execute on function public.overview_outgoing_totals_by_day(date, date) to authenticated;

create or replace function public.overview_top_issuers(p_from date, p_to date, p_limit integer default 5)
returns table (issuer text, supplier_id uuid, amount_gross numeric, total_gross numeric, total_absolute numeric)
language sql stable
as $$
  with scoped as (
    select btrim(coalesce(d.issuer, '')) as issuer_key,
           d.supplier_id,
           coalesce(d.amount_gross, 0) as amount
      from public.documents d
     where d.deleted_at is null
       and d.archived_at is null
       and d.not_relevant_at is null
       and d.private_hold = false
       and d.status <> 'split'
       and (p_from is null or d.document_date >= p_from)
       and (p_to is null or d.document_date <= p_to)
  ),
  totals as (
    select coalesce(sum(amount), 0) as total_gross, coalesce(sum(abs(amount)), 0) as total_absolute from scoped
  ),
  ranked as (
    select issuer_key,
           min(supplier_id::text)::uuid as supplier_id,
           sum(amount) as amount_gross
      from scoped
     group by issuer_key
     order by sum(amount) desc, issuer_key
     limit greatest(p_limit, 0)
  )
  select r.issuer_key, r.supplier_id, r.amount_gross, t.total_gross, t.total_absolute
    from ranked r cross join totals t
   order by r.amount_gross desc, r.issuer_key;
$$;

create or replace function public.overview_top_companies(p_from date, p_to date, p_limit integer default 5)
returns table (company_code text, amount_gross numeric, total_gross numeric, total_absolute numeric)
language sql stable
as $$
  with scoped as (
    select case when btrim(coalesce(d.company_code, '')) = 'NZO' then '' else btrim(coalesce(d.company_code, '')) end as code_key,
           coalesce(d.amount_gross, 0) as amount
      from public.documents d
     where d.deleted_at is null
       and d.archived_at is null
       and d.not_relevant_at is null
       and d.private_hold = false
       and d.status <> 'split'
       and (p_from is null or d.document_date >= p_from)
       and (p_to is null or d.document_date <= p_to)
  ),
  totals as (
    select coalesce(sum(amount), 0) as total_gross, coalesce(sum(abs(amount)), 0) as total_absolute from scoped
  ),
  ranked as (
    select code_key, sum(amount) as amount_gross
      from scoped
     group by code_key
     order by sum(amount) desc, code_key
     limit greatest(p_limit, 0)
  )
  select r.code_key, r.amount_gross, t.total_gross, t.total_absolute
    from ranked r cross join totals t
   order by r.amount_gross desc, r.code_key;
$$;

create or replace function public.overview_workflow_counts(p_from date, p_to date)
returns table (workflow_status text, document_count bigint)
language sql stable
as $$
  select d.workflow_status, count(*)
    from public.documents d
   where d.deleted_at is null
     and coalesce(d.status, '') <> 'split'
     and d.archived_at is null
     and d.not_relevant_at is null
     and d.private_hold = false
     and (p_from is null or d.document_date >= p_from)
     and (p_to is null or d.document_date <= p_to)
   group by d.workflow_status;
$$;

revoke execute on function public.overview_top_issuers(date, date, integer) from public, anon;
revoke execute on function public.overview_top_companies(date, date, integer) from public, anon;
revoke execute on function public.overview_workflow_counts(date, date) from public, anon;
grant execute on function public.overview_top_issuers(date, date, integer) to authenticated;
grant execute on function public.overview_top_companies(date, date, integer) to authenticated;
grant execute on function public.overview_workflow_counts(date, date) to authenticated;

create or replace function public.overview_open_items(p_today date)
returns table (
  open_count bigint,
  rest_total numeric,
  overdue_count bigint,
  due_today_count bigint,
  due_within_3_days_count bigint,
  cash_discount_closing_count bigint,
  cash_discount_closing_total numeric,
  blocked_count bigint
)
language sql stable
as $$
  with discount as (
    select o.*,
           abs(coalesce(o.amount_gross, 0)) as gross_abs,
           (o.early_payment_deadline - p_today) as discount_days
      from public.v_open_items o
  )
  select
    count(*) filter (where is_open),
    coalesce(sum(greatest(coalesce(amount_gross, 0) - coalesce(matched_sum, 0), 0)) filter (where is_open), 0),
    count(*) filter (where is_open and due_date < p_today),
    count(*) filter (where is_open and due_date = p_today),
    count(*) filter (where is_open and due_date > p_today and due_date - p_today <= 3),
    count(*) filter (where is_open and early_payment_deadline is not null and discount_days between 0 and 3),
    coalesce(sum(
      case
        when early_payment_discount_amount is not null and gross_abs > 0
          then greatest(gross_abs - abs(early_payment_discount_amount), 0)
        when early_payment_discount_percent is not null and gross_abs > 0
          then gross_abs * early_payment_discount_percent / 100
        else 0
      end
    ) filter (where is_open and early_payment_deadline is not null and discount_days between 0 and 3), 0),
    count(*) filter (where open_blocker is not null)
  from discount;
$$;

create or replace function public.overview_document_breakdown(p_from date, p_to date)
returns table (status text, is_invoice boolean, intake_channel text, document_count bigint)
language sql stable
as $$
  select d.status, d.is_invoice, d.intake_channel, count(*)
    from public.documents d
   where d.deleted_at is null
     and d.archived_at is null
     and d.not_relevant_at is null
     and d.private_hold = false
     and d.status <> 'split'
     and (p_from is null or d.document_date >= p_from)
     and (p_to is null or d.document_date <= p_to)
   group by d.status, d.is_invoice, d.intake_channel;
$$;

create or replace function public.overview_processing_log_counts(p_from date, p_to date)
returns table (status text, entry_count bigint)
language sql stable
as $$
  select l.status, count(*)
    from public.processing_log l
   where l.status is not null
     and (p_from is null or l.processed_at >= p_from::timestamp)
     and (p_to is null or l.processed_at <= p_to::timestamp + interval '1 day' - interval '1 millisecond')
   group by l.status;
$$;

create or replace function public.overview_overdue_outgoing_count(p_today date)
returns bigint
language sql stable
as $$
  select count(*)
    from public.outgoing_invoices i
   where i.deleted_at is null
     and coalesce(i.status, '') not in ('draft', 'paidoff', 'voided', 'paid', 'cancelled')
     and coalesce(i.due_date, i.expected_payment_on) < p_today;
$$;

create or replace function public.overview_bank_counts()
returns table (total_count bigint, open_count bigint, suggestion_count bigint, matched_count bigint, ignored_count bigint)
language sql stable
as $$
  with suggestion as (
    select count(*) as n from public.v_bank_transactions_list where has_suggested_match
  )
  select
    count(*),
    greatest(count(*) filter (where t.matching_status = 'open') - (select n from suggestion), 0),
    (select n from suggestion),
    count(*) filter (where t.matching_status = 'matched'),
    count(*) filter (where t.matching_status = 'ignored')
  from public.bank_transactions t;
$$;

revoke execute on function public.overview_open_items(date) from public, anon;
revoke execute on function public.overview_document_breakdown(date, date) from public, anon;
revoke execute on function public.overview_processing_log_counts(date, date) from public, anon;
revoke execute on function public.overview_overdue_outgoing_count(date) from public, anon;
revoke execute on function public.overview_bank_counts() from public, anon;
grant execute on function public.overview_open_items(date) to authenticated;
grant execute on function public.overview_document_breakdown(date, date) to authenticated;
grant execute on function public.overview_processing_log_counts(date, date) to authenticated;
grant execute on function public.overview_overdue_outgoing_count(date) to authenticated;
grant execute on function public.overview_bank_counts() to authenticated;

create or replace function public.overview_gross_profit(p_from date, p_to date)
returns numeric
language sql stable
as $$
  with category_code as (
    select c.id, coalesce(p.code, c.code) as coarse_code
      from public.categories c
      left join public.categories p on p.id = c.parent_id and p.deleted_at is null
     where c.deleted_at is null
  ),
  company_basis as (
    select id, coalesce(booking_basis, 'payment_date') as basis
      from public.companies
     where deleted_at is null
  ),
  document_paid as (
    select m.document_id, sum(abs(coalesce(m.amount_matched, 0))) as matched
      from public.document_transaction_matches m
     where m.status = 'confirmed'
     group by m.document_id
  ),
  document_items as (
    select cc.coarse_code,
           case
             when d.amount_net is not null then d.amount_net + coalesce(d.vat_nondeductible_amount, 0)
             else coalesce(d.amount_gross, 0)
           end as amount,
           case
             when coalesce(b.basis, 'payment_date') = 'invoice_date' then coalesce(d.document_date, d.service_date)
             else (d.paid_at at time zone 'UTC')::date
           end as booked_on
      from public.documents d
      left join document_paid dp on dp.document_id = d.id
      left join company_basis b on b.id = d.company_id
      left join category_code cc on cc.id = d.category_id
     where d.deleted_at is null
       and d.archived_at is null
       and d.not_relevant_at is null
       and d.status <> 'split'
       and abs(coalesce(d.amount_gross, 0)) > 0
       and round(case when d.paid_at is not null then abs(coalesce(d.amount_gross, 0)) else coalesce(dp.matched, 0) end * 100)
           >= round(abs(d.amount_gross) * 100) - round(public.payment_tolerance(abs(d.amount_gross)) * 100)
  ),
  outgoing_paid as (
    select m.outgoing_invoice_id,
           sum(abs(coalesce(m.amount_matched, 0))) as matched,
           max(m.confirmed_at) as confirmed_at
      from public.outgoing_invoice_transaction_matches m
     where m.status = 'confirmed'
     group by m.outgoing_invoice_id
  ),
  revenue_items as (
    select 'REVENUE'::text as coarse_code,
           coalesce(i.amount_net, i.amount_gross, 0) as amount,
           case
             when coalesce(b.basis, 'payment_date') = 'invoice_date' then i.invoice_date
             else (op.confirmed_at at time zone 'UTC')::date
           end as booked_on
      from public.outgoing_invoices i
      left join outgoing_paid op on op.outgoing_invoice_id = i.id
      left join company_basis b on b.id = i.company_id
     where i.deleted_at is null
       and abs(coalesce(i.amount_gross, 0)) > 0
       and round(case when i.status = 'paidoff' then abs(coalesce(i.amount_gross, 0)) else coalesce(op.matched, 0) end * 100)
           >= round(abs(i.amount_gross) * 100) - round(public.payment_tolerance(abs(i.amount_gross)) * 100)
  ),
  manual_items as (
    select cc.coarse_code, m.amount, m.period as booked_on
      from public.manual_bookings_expanded(
             null,
             make_date(extract(year from current_date)::int - 15, 1, 1),
             make_date(extract(year from current_date)::int + 5, 12, 31)
           ) m
      left join category_code cc on cc.id = m.category_id
  ),
  scoped as (
    select coarse_code, amount from document_items
     where booked_on is not null and (p_from is null or booked_on >= p_from) and (p_to is null or booked_on <= p_to)
    union all
    select coarse_code, amount from revenue_items
     where booked_on is not null and (p_from is null or booked_on >= p_from) and (p_to is null or booked_on <= p_to)
    union all
    select coarse_code, amount from manual_items
     where (p_from is null or booked_on >= p_from) and (p_to is null or booked_on <= p_to)
  )
  select coalesce(sum(amount) filter (where coarse_code = 'REVENUE'), 0)
       - coalesce(sum(amount) filter (where coarse_code = 'COGS_MATERIAL'), 0)
    from scoped;
$$;

revoke execute on function public.overview_gross_profit(date, date) from public, anon;
grant execute on function public.overview_gross_profit(date, date) to authenticated;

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

create or replace function public.my_attention_rows(p_user uuid, p_name text)
returns table (
  bucket text,
  id uuid,
  supplier_id uuid,
  issuer text,
  invoice_number text,
  amount_gross numeric,
  created_at timestamptz,
  is_also_returned boolean
)
language sql stable
as $$
  with latest_return as (
    select distinct on (h.document_id, h.type)
           h.document_id, h.type, h.data
      from public.document_history h
     where h.type in ('query', 'rejection')
     order by h.document_id, h.type, h.created_at desc
  ),
  addressed as (
    select d.id, d.supplier_id, d.issuer, d.invoice_number, d.amount_gross, d.created_at,
           case d.workflow_status when 'query' then 'returned' else 'rejected' end as bucket
      from public.documents d
      join latest_return r
        on r.document_id = d.id
       and r.type = case d.workflow_status when 'query' then 'query' else 'rejection' end
     where d.deleted_at is null
       and d.workflow_status in ('query', 'rejected')
       and case
             when nullif(r.data ->> 'recipient_user_id', '') is not null
               then (r.data ->> 'recipient_user_id')::uuid is not distinct from p_user
             else coalesce(p_name, '') <> '' and lower(coalesce(r.data ->> 'returned_to', '')) = lower(p_name)
           end
  ),
  assigned as (
    select d.id, d.supplier_id, d.issuer, d.invoice_number, d.amount_gross, d.created_at
      from public.documents d
     where p_user is not null
       and d.assigned_user_id = p_user
       and d.deleted_at is null
       and coalesce(d.workflow_status, 'received') in ('received', 'in_review', 'query', 'approved_first', 'approved_final')
  )
  select a.bucket, a.id, a.supplier_id, a.issuer, a.invoice_number, a.amount_gross, a.created_at, false
    from addressed a
  union all
  select 'assigned', s.id, s.supplier_id, s.issuer, s.invoice_number, s.amount_gross, s.created_at,
         exists (select 1 from addressed a where a.id = s.id and a.bucket = 'returned')
    from assigned s;
$$;

create or replace function public.my_attention_counts(p_user uuid, p_name text)
returns table (returned_count bigint, rejected_count bigint, assigned_count bigint, assigned_only_count bigint)
language sql stable
as $$
  select count(*) filter (where bucket = 'returned'),
         count(*) filter (where bucket = 'rejected'),
         count(*) filter (where bucket = 'assigned'),
         count(*) filter (where bucket = 'assigned' and not is_also_returned)
    from public.my_attention_rows(p_user, p_name);
$$;

drop function if exists public.my_attention_items(uuid, text, integer, boolean);

create or replace function public.my_attention_items(
  p_user uuid, p_name text, p_limit integer, p_dedupe boolean, p_bucket text default null
)
returns table (
  bucket text,
  id uuid,
  supplier_id uuid,
  issuer text,
  invoice_number text,
  amount_gross numeric,
  created_at timestamptz
)
language sql stable
as $$
  select r.bucket, r.id, r.supplier_id, r.issuer, r.invoice_number, r.amount_gross, r.created_at
    from public.my_attention_rows(p_user, p_name) r
   where not (p_dedupe and r.bucket = 'assigned' and r.is_also_returned)
     and (p_bucket is null or r.bucket = p_bucket)
   order by r.created_at desc, r.id
   limit greatest(p_limit, 0);
$$;

revoke execute on function public.my_attention_rows(uuid, text) from public, anon;
revoke execute on function public.my_attention_counts(uuid, text) from public, anon;
revoke execute on function public.my_attention_items(uuid, text, integer, boolean, text) from public, anon;
grant execute on function public.my_attention_rows(uuid, text) to authenticated;
grant execute on function public.my_attention_counts(uuid, text) to authenticated;
grant execute on function public.my_attention_items(uuid, text, integer, boolean, text) to authenticated;

create or replace function public.outgoing_invoice_effective_status(
  p_status text, p_due date, p_expected date, p_today date
)
returns text
language sql immutable
as $$
  select case
    when p_status in ('paidoff', 'paid') then 'paid'
    when p_status in ('voided', 'cancelled') then 'voided'
    when p_status = 'draft' then 'draft'
    when coalesce(p_due, p_expected) is not null and coalesce(p_due, p_expected) < p_today then 'overdue'
    else 'open'
  end;
$$;

create or replace function public.outgoing_invoice_page(
  p_company uuid,
  p_search text,
  p_status text,
  p_sort text,
  p_dir text,
  p_limit integer,
  p_offset integer,
  p_today date
)
returns table (id uuid, total_count bigint)
language sql stable
as $$
  with term as (
    select '%' || replace(replace(replace(btrim(coalesce(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern,
           btrim(coalesce(p_search, '')) <> '' as active
  ),
  matched as (
    select i.id,
           coalesce(c.name, '') as customer_name,
           coalesce(i.invoice_date::text, '') as invoice_date_text,
           coalesce(coalesce(i.due_date, i.expected_payment_on)::text, '') as due_text,
           coalesce(i.amount_gross, 0) as amount
      from public.outgoing_invoices i
      left join public.customers c on c.id = i.customer_id
      cross join term
     where i.deleted_at is null
       and (p_company is null or i.company_id = p_company)
       and (not term.active or i.invoice_number ilike term.pattern or c.name ilike term.pattern)
       and (p_status is null
            or public.outgoing_invoice_effective_status(i.status, i.due_date, i.expected_payment_on, p_today) = p_status)
  )
  select m.id, count(*) over ()
    from matched m
   order by
     case when p_sort = 'customer' and p_dir = 'asc' then lower(m.customer_name) end asc,
     case when p_sort = 'customer' and p_dir = 'desc' then lower(m.customer_name) end desc,
     case when p_sort = 'amount' and p_dir = 'asc' then m.amount end asc,
     case when p_sort = 'amount' and p_dir = 'desc' then m.amount end desc,
     case when p_sort = 'due' and p_dir = 'asc' then m.due_text end asc,
     case when p_sort = 'due' and p_dir = 'desc' then m.due_text end desc,
     case when p_sort not in ('customer', 'amount', 'due') and p_dir = 'asc' then m.invoice_date_text end asc,
     case when p_sort not in ('customer', 'amount', 'due') and p_dir = 'desc' then m.invoice_date_text end desc,
     m.id
   limit greatest(p_limit, 0) offset greatest(p_offset, 0);
$$;

create or replace function public.outgoing_invoice_queue(p_company uuid, p_search text, p_today date)
returns table (effective_status text, invoice_count bigint, amount_gross numeric)
language sql stable
as $$
  with term as (
    select '%' || replace(replace(replace(btrim(coalesce(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern,
           btrim(coalesce(p_search, '')) <> '' as active
  )
  select public.outgoing_invoice_effective_status(i.status, i.due_date, i.expected_payment_on, p_today),
         count(*),
         coalesce(sum(coalesce(i.amount_gross, 0)), 0)
    from public.outgoing_invoices i
    left join public.customers c on c.id = i.customer_id
    cross join term
   where i.deleted_at is null
     and (p_company is null or i.company_id = p_company)
     and (not term.active or i.invoice_number ilike term.pattern or c.name ilike term.pattern)
   group by 1;
$$;

revoke execute on function public.outgoing_invoice_page(uuid, text, text, text, text, integer, integer, date) from public, anon;
revoke execute on function public.outgoing_invoice_queue(uuid, text, date) from public, anon;
grant execute on function public.outgoing_invoice_page(uuid, text, text, text, text, integer, integer, date) to authenticated;
grant execute on function public.outgoing_invoice_queue(uuid, text, date) to authenticated;

create or replace function public.open_invoice_page(
  p_company uuid,
  p_without_company boolean,
  p_type text,
  p_due text,
  p_from date,
  p_to date,
  p_search text,
  p_closing_discount boolean,
  p_blocked boolean,
  p_sort text,
  p_dir text,
  p_limit integer,
  p_offset integer,
  p_today date
)
returns table (
  row_type text,
  id uuid,
  company_id uuid,
  supplier_id uuid,
  counterparty text,
  invoice_number text,
  amount_gross numeric,
  matched numeric,
  created_at timestamptz,
  invoice_date date,
  due_date date,
  blocker text,
  early_payment_deadline date,
  early_payment_discount_percent numeric,
  early_payment_discount_amount numeric,
  total_count bigint
)
language sql stable
as $$
  with incoming as (
    select 'incoming'::text as row_type, o.id, o.company_id, o.supplier_id,
           coalesce(s.name, o.issuer, '') as counterparty,
           o.invoice_number, o.amount_gross, coalesce(o.matched_sum, 0) as matched,
           o.created_at, o.document_date as invoice_date, o.due_date, o.open_blocker::text as blocker,
           o.early_payment_deadline, o.early_payment_discount_percent, o.early_payment_discount_amount,
           concat_ws(' ', s.name, o.issuer, o.invoice_number, o.company_code, c.name, o.property_code,
                     o.cost_category) as search_text
      from public.v_open_items o
      left join public.suppliers s on s.id = o.supplier_id
      left join public.companies c on c.id = o.company_id
     where case when p_blocked then o.open_blocker is not null else o.is_open end
  ),
  outgoing as (
    select 'outgoing'::text, i.id, i.company_id, null::uuid,
           coalesce(cu.name, ''), i.invoice_number, i.amount_gross, coalesce(m.matched, 0),
           i.created_at, i.invoice_date, i.due_date, null::text,
           null::date, null::numeric, null::numeric,
           concat_ws(' ', cu.name, i.invoice_number, c.code, c.name)
      from public.outgoing_invoices i
      left join public.customers cu on cu.id = i.customer_id
      left join public.companies c on c.id = i.company_id
      left join lateral (
        select sum(abs(coalesce(t.amount_matched, 0))) as matched
          from public.outgoing_invoice_transaction_matches t
         where t.outgoing_invoice_id = i.id and t.status = 'confirmed'
      ) m on true
     where not p_blocked
       and i.deleted_at is null
       and i.status = 'open'
       and not (
         abs(coalesce(i.amount_gross, 0)) > 0
         and round(coalesce(m.matched, 0) * 100)
             >= round(abs(i.amount_gross) * 100) - round(public.payment_tolerance(abs(i.amount_gross)) * 100)
       )
  ),
  merged as (
    select * from incoming union all select * from outgoing
  ),
  terms as (
    select coalesce(array_agg(replace(replace(replace(regexp_replace(w, '\.(?=\d{3}\y)', '', 'g'), '\', '\\'), '%', '\%'), '_', '\_')), '{}') as list
      from regexp_split_to_table(lower(coalesce(p_search, '')), '\s+') as w
     where btrim(w) <> ''
  ),
  filtered as (
    select m.*,
           greatest(abs(coalesce(m.amount_gross, 0)) - m.matched, 0) as rest,
           coalesce(m.due_date, m.invoice_date, m.created_at::date) as urgency_date
      from merged m
      cross join terms
     where (p_type is null or p_type = 'all' or m.row_type = p_type or p_blocked)
       and (p_company is null or m.company_id = p_company)
       and (not p_without_company or m.company_id is null)
       and (p_from is null or coalesce(m.invoice_date, m.created_at::date) >= p_from)
       and (p_to is null or coalesce(m.invoice_date, m.created_at::date) <= p_to)
       and (p_due is null or p_due = 'all' or
            case
              when m.due_date is null then 'unknown'
              when m.due_date < p_today then 'overdue'
              when m.due_date = p_today then 'today'
              when m.due_date - p_today <= 3 then 'within_3_days'
              when m.due_date - p_today <= 7 then 'within_week'
              else 'later'
            end = p_due)
       and (not p_closing_discount
            or (m.early_payment_deadline is not null
                and m.early_payment_deadline - p_today between 0 and 3))
       and not exists (
         select 1 from unnest(terms.list) as term
          where lower(m.search_text) not like '%' || term || '%'
            and replace(to_char(abs(coalesce(m.amount_gross, 0)), 'FM9999999990.00'), '.', ',') not like '%' || term || '%'
            and to_char(abs(coalesce(m.amount_gross, 0)), 'FM9999999990.00') not like '%' || term || '%'
       )
  )
  select f.row_type, f.id, f.company_id, f.supplier_id, f.counterparty, f.invoice_number, f.amount_gross,
         f.matched, f.created_at, f.invoice_date, f.due_date, f.blocker, f.early_payment_deadline,
         f.early_payment_discount_percent, f.early_payment_discount_amount, count(*) over ()
    from filtered f
   order by
     case when p_sort = 'counterparty' and p_dir = 'asc' then lower(f.counterparty) end asc,
     case when p_sort = 'counterparty' and p_dir = 'desc' then lower(f.counterparty) end desc,
     case when p_sort = 'amount' and p_dir = 'asc' then f.rest end asc,
     case when p_sort = 'amount' and p_dir = 'desc' then f.rest end desc,
     case when p_sort = 'invoiceDate' and p_dir = 'asc' then f.invoice_date end asc nulls last,
     case when p_sort = 'invoiceDate' and p_dir = 'desc' then f.invoice_date end desc nulls last,
     case when p_sort = 'due' and p_dir = 'asc' then f.urgency_date end asc nulls last,
     case when p_sort = 'due' and p_dir = 'desc' then f.urgency_date end desc nulls last,
     case when p_sort not in ('counterparty', 'amount', 'invoiceDate', 'due') and p_dir = 'asc' then f.created_at end asc nulls last,
     case when p_sort not in ('counterparty', 'amount', 'invoiceDate', 'due') and p_dir = 'desc' then f.created_at end desc nulls last,
     f.id
   limit greatest(p_limit, 0) offset greatest(p_offset, 0);
$$;

create or replace function public.open_invoice_blocked_count()
returns bigint
language sql stable
as $$
  select count(*) from public.v_open_items where open_blocker is not null;
$$;

create or replace function public.confirmed_allocations_for_transactions(p_ids uuid[])
returns table (transaction_id uuid, incoming_allocated numeric, outgoing_allocated numeric)
language sql stable
as $$
  select t.id,
         coalesce((select sum(abs(coalesce(m.amount_matched, 0)))
                     from public.document_transaction_matches m
                    where m.transaction_id = t.id and m.status = 'confirmed'), 0),
         coalesce((select sum(abs(coalesce(m.amount_matched, 0)))
                     from public.outgoing_invoice_transaction_matches m
                    where m.transaction_id = t.id and m.status = 'confirmed'), 0)
    from unnest(p_ids) as t(id);
$$;

revoke execute on function public.open_invoice_page(uuid, boolean, text, text, date, date, text, boolean, boolean, text, text, integer, integer, date) from public, anon;
revoke execute on function public.open_invoice_blocked_count() from public, anon;
revoke execute on function public.confirmed_allocations_for_transactions(uuid[]) from public, anon;
grant execute on function public.open_invoice_page(uuid, boolean, text, text, date, date, text, boolean, boolean, text, text, integer, integer, date) to authenticated;
grant execute on function public.open_invoice_blocked_count() to authenticated;
grant execute on function public.confirmed_allocations_for_transactions(uuid[]) to authenticated;

create or replace function public.supplier_page(
  p_status text,
  p_search text,
  p_without_address boolean,
  p_sort text,
  p_dir text,
  p_limit integer,
  p_offset integer
)
returns table (
  id uuid,
  document_count bigint,
  document_total numeric,
  default_iban text,
  has_unconfirmed_account boolean,
  total_count bigint
)
language sql stable
as $$
  with term as (
    select lower(btrim(coalesce(p_search, ''))) as raw
  ),
  matched as (
    select s.id,
           coalesce(t.document_count, 0) as document_count,
           coalesce(t.document_total, 0) as document_total,
           (select a.iban from public.supplier_bank_accounts a
             where a.supplier_id = s.id and a.is_default and a.deleted_at is null
             order by a.first_seen_at limit 1) as default_iban,
           exists (select 1 from public.supplier_bank_accounts a
                    where a.supplier_id = s.id and a.is_active and a.confirmed_at is null
                      and a.deleted_at is null) as has_unconfirmed_account,
           lower(coalesce(s.name, '')) as sort_name,
           s.created_at,
           coalesce(s.updated_at, s.created_at) as changed_at
      from public.suppliers s
      left join public.v_supplier_document_totals t on t.supplier_id = s.id
      cross join term
     where (case coalesce(p_status, 'active')
              when 'deleted' then s.deleted_at is not null
              when 'all' then true
              else s.deleted_at is null
            end)
       and (not p_without_address or btrim(coalesce(s.address, '')) = '')
       and (term.raw = ''
            or lower(concat_ws(' ', s.name, s.address))
               like '%' || replace(replace(replace(term.raw, '\', '\\'), '%', '\%'), '_', '\_') || '%')
  )
  select m.id, m.document_count, m.document_total, m.default_iban, m.has_unconfirmed_account, count(*) over ()
    from matched m
   order by
     case when p_sort = 'total' and p_dir = 'asc' then m.document_total end asc,
     case when p_sort = 'total' and p_dir = 'desc' then m.document_total end desc,
     case when p_sort = 'createdAt' and p_dir = 'asc' then m.created_at end asc nulls last,
     case when p_sort = 'createdAt' and p_dir = 'desc' then m.created_at end desc nulls last,
     case when p_sort = 'updatedAt' and p_dir = 'asc' then m.changed_at end asc nulls last,
     case when p_sort = 'updatedAt' and p_dir = 'desc' then m.changed_at end desc nulls last,
     case when p_sort not in ('total', 'createdAt', 'updatedAt') and p_dir = 'desc' then m.sort_name end desc,
     m.sort_name asc,
     m.id
   limit greatest(p_limit, 0) offset greatest(p_offset, 0);
$$;

create or replace function public.supplier_without_address_count(p_status text)
returns bigint
language sql stable
as $$
  select count(*) from public.suppliers s
   where btrim(coalesce(s.address, '')) = ''
     and (case coalesce(p_status, 'active')
            when 'deleted' then s.deleted_at is not null
            when 'all' then true
            else s.deleted_at is null
          end);
$$;

revoke execute on function public.supplier_page(text, text, boolean, text, text, integer, integer) from public, anon;
revoke execute on function public.supplier_without_address_count(text) from public, anon;
grant execute on function public.supplier_page(text, text, boolean, text, text, integer, integer) to authenticated;
grant execute on function public.supplier_without_address_count(text) to authenticated;

create or replace function public.customer_page(
  p_company uuid,
  p_search text,
  p_only_overdue boolean,
  p_without_email boolean,
  p_sort text,
  p_dir text,
  p_limit integer,
  p_offset integer
)
returns table (
  id uuid,
  invoice_count bigint,
  invoice_total numeric,
  overdue_count bigint,
  total_count bigint
)
language sql stable
as $$
  with term as (
    select lower(btrim(coalesce(p_search, ''))) as raw
  ),
  matched as (
    select c.id,
           coalesce(t.invoice_count, 0) as invoice_count,
           coalesce(t.invoice_total, 0) as invoice_total,
           coalesce(t.overdue_count, 0) as overdue_count,
           lower(coalesce(c.name, '')) as sort_name,
           coalesce(co.code, '') as company_code
      from public.customers c
      left join public.companies co on co.id = c.company_id
      left join public.v_customer_invoice_totals t on t.customer_id = c.id
      cross join term
     where c.deleted_at is null
       and (p_company is null or c.company_id = p_company)
       and (not p_without_email or btrim(coalesce(c.email, '')) = '')
       and (not p_only_overdue or coalesce(t.overdue_count, 0) > 0)
       and (term.raw = ''
            or lower(concat_ws(' ', c.name, c.email, co.code))
               like '%' || replace(replace(replace(term.raw, '\', '\\'), '%', '\%'), '_', '\_') || '%')
  )
  select m.id, m.invoice_count, m.invoice_total, m.overdue_count, count(*) over ()
    from matched m
   order by
     case when p_sort = 'summe' and p_dir = 'asc' then m.invoice_total end asc,
     case when p_sort = 'summe' and p_dir = 'desc' then m.invoice_total end desc,
     case when p_sort = 'anzahl' and p_dir = 'asc' then m.invoice_count end asc,
     case when p_sort = 'anzahl' and p_dir = 'desc' then m.invoice_count end desc,
     case when p_sort = 'ueberfaellig' and p_dir = 'asc' then m.overdue_count end asc,
     case when p_sort = 'ueberfaellig' and p_dir = 'desc' then m.overdue_count end desc,
     case when p_sort = 'gesellschaft' and p_dir = 'asc' then lower(m.company_code) end asc,
     case when p_sort = 'gesellschaft' and p_dir = 'desc' then lower(m.company_code) end desc,
     case when p_sort not in ('summe', 'anzahl', 'ueberfaellig', 'gesellschaft') and p_dir = 'desc' then m.sort_name end desc,
     m.sort_name asc,
     m.id
   limit greatest(p_limit, 0) offset greatest(p_offset, 0);
$$;

create or replace function public.customer_list_facets()
returns table (company_code text, overdue_customers bigint, customers_without_email bigint)
language sql stable
as $$
  with base as (
    select c.id, c.email, co.code,
           coalesce(t.overdue_count, 0) as overdue_count
      from public.customers c
      left join public.companies co on co.id = c.company_id
      left join public.v_customer_invoice_totals t on t.customer_id = c.id
     where c.deleted_at is null
  )
  select null::text,
         count(*) filter (where overdue_count > 0),
         count(*) filter (where btrim(coalesce(email, '')) = '')
    from base
  union all
  select distinct code, null::bigint, null::bigint from base where code is not null;
$$;

revoke execute on function public.customer_page(uuid, text, boolean, boolean, text, text, integer, integer) from public, anon;
revoke execute on function public.customer_list_facets() from public, anon;
grant execute on function public.customer_page(uuid, text, boolean, boolean, text, text, integer, integer) to authenticated;
grant execute on function public.customer_list_facets() to authenticated;

create or replace function public.cost_analysis_scope_rows(
  p_company_codes text[],
  p_property_code text,
  p_category_id uuid,
  p_account_id uuid,
  p_from date,
  p_to date,
  p_basis text
)
returns table (
  source text,
  outcome text,
  document_id uuid,
  manual_booking_source_id text,
  outgoing_invoice_id uuid,
  accounting_external_id text,
  outgoing_status text,
  amount numeric,
  category_id uuid,
  issuer_or_customer text,
  invoice_number text,
  company_code text,
  note text,
  booking_date date,
  vat_amount numeric,
  vat_deductible numeric,
  vat_nondeductible numeric,
  vat_unresolved boolean,
  vat_unresolved_amount numeric,
  net_unknown boolean
)
language sql
stable
as $$
  with live_company as (
    select c.id, c.code, coalesce(c.booking_basis, 'payment_date') as basis
      from public.companies c
     where c.deleted_at is null
  ),
  live_category as (
    select c.id, coalesce(c.parent_id, c.id) as coarse_id
      from public.categories c
     where c.deleted_at is null
  ),
  revenue_category as (
    select c.id
      from public.categories c
     where c.deleted_at is null and c.code = 'REVENUE'
     order by c.sort_order, c.name
     limit 1
  ),
  document_matches as (
    select m.document_id, sum(abs(coalesce(m.amount_matched, 0))) as matched
      from public.document_transaction_matches m
     where m.status = 'confirmed'
     group by m.document_id
  ),
  document_gated as (
    select d.id,
           d.amount_gross,
           d.amount_net,
           d.vat_amount,
           d.vat_deductible_pct,
           d.vat_deductible_amount,
           d.vat_nondeductible_amount,
           d.category_id,
           d.issuer,
           d.invoice_number,
           d.company_code,
           case
             when coalesce(lc.basis, 'payment_date') = 'invoice_date' then coalesce(d.document_date, d.service_date)
             else (d.paid_at at time zone 'UTC')::date
           end as booked_on
      from public.documents d
      left join document_matches dm on dm.document_id = d.id
      left join live_company lc on lc.code = d.company_code
      left join live_category cat on cat.id = d.category_id
     where d.deleted_at is null
       and d.archived_at is null
       and d.not_relevant_at is null
       and d.status <> 'split'
       and abs(coalesce(d.amount_gross, 0)) > 0
       and round(case when d.paid_at is not null then abs(d.amount_gross) else coalesce(dm.matched, 0) end * 100)
           >= round(abs(d.amount_gross) * 100) - round(public.payment_tolerance(abs(d.amount_gross)) * 100)
       and (p_company_codes is null or coalesce(d.company_code = any (p_company_codes), false))
       and (p_property_code is null or d.property_code = p_property_code)
       and (p_category_id is null or cat.coarse_id = p_category_id)
       and (
         p_account_id is null
         or exists (
           select 1
             from public.document_transaction_matches m
             join public.bank_transactions t on t.id = m.transaction_id
            where m.document_id = d.id
              and m.status = 'confirmed'
              and t.account_id = p_account_id
         )
       )
  ),
  document_rows as (
    select 'document'::text as source,
           case when g.booked_on is null then 'not_bucketed' else 'included' end as outcome,
           g.id as document_id,
           null::text as manual_booking_source_id,
           null::uuid as outgoing_invoice_id,
           null::text as accounting_external_id,
           null::text as outgoing_status,
           case
             when p_basis = 'gross' then coalesce(g.amount_gross, 0)
             when g.amount_net is not null then g.amount_net + coalesce(g.vat_nondeductible_amount, 0)
             else coalesce(g.amount_gross, 0)
           end as amount,
           g.category_id,
           g.issuer as issuer_or_customer,
           g.invoice_number,
           g.company_code,
           null::text as note,
           g.booked_on as booking_date,
           coalesce(g.vat_amount, 0) as vat_amount,
           case
             when g.vat_deductible_pct is not null then coalesce(g.vat_deductible_amount, 0)
             when coalesce(g.vat_amount, 0) <> 0 then g.vat_amount
             else 0
           end as vat_deductible,
           case when g.vat_deductible_pct is not null then coalesce(g.vat_nondeductible_amount, 0) else 0 end as vat_nondeductible,
           (
             g.vat_deductible_pct is null
             and g.vat_amount is null
             and g.amount_net is not null
             and g.amount_gross is not null
             and g.amount_gross <> g.amount_net
           ) as vat_unresolved,
           case
             when g.vat_deductible_pct is null
              and g.vat_amount is null
              and g.amount_net is not null
              and g.amount_gross is not null
              and g.amount_gross <> g.amount_net
             then g.amount_gross - g.amount_net
             else 0
           end as vat_unresolved_amount,
           (g.amount_net is null) as net_unknown
      from document_gated g
     where g.booked_on is null
        or ((p_from is null or g.booked_on >= p_from) and (p_to is null or g.booked_on <= p_to))
  ),
  outgoing_matches as (
    select m.outgoing_invoice_id,
           sum(abs(coalesce(m.amount_matched, 0))) as matched,
           max(m.confirmed_at) as confirmed_at
      from public.outgoing_invoice_transaction_matches m
     where m.status = 'confirmed'
     group by m.outgoing_invoice_id
  ),
  outgoing_gated as (
    select i.id,
           i.accounting_external_id,
           i.status,
           i.amount_gross,
           i.amount_net,
           i.invoice_number,
           cu.name as customer_name,
           lc.code as company_code,
           case
             when coalesce(lc.basis, 'payment_date') = 'invoice_date' then i.invoice_date
             else (om.confirmed_at at time zone 'UTC')::date
           end as booked_on,
           (p_property_code is not null or p_account_id is not null) as excluded_by_dimension
      from public.outgoing_invoices i
      left join outgoing_matches om on om.outgoing_invoice_id = i.id
      left join live_company lc on lc.id = i.company_id
      left join public.customers cu on cu.id = i.customer_id
     where i.deleted_at is null
       and abs(coalesce(i.amount_gross, 0)) > 0
       and round(case when i.status = 'paidoff' then abs(i.amount_gross) else coalesce(om.matched, 0) end * 100)
           >= round(abs(i.amount_gross) * 100) - round(public.payment_tolerance(abs(i.amount_gross)) * 100)
       and (p_company_codes is null or coalesce(lc.code = any (p_company_codes), false))
       and (
         p_property_code is not null
         or p_account_id is not null
         or p_category_id is null
         or p_category_id = (select r.id from revenue_category r)
       )
  ),
  revenue_rows as (
    select 'revenue'::text as source,
           case
             when g.excluded_by_dimension then 'excluded'
             when g.booked_on is null then 'not_bucketed'
             else 'included'
           end as outcome,
           null::uuid as document_id,
           null::text as manual_booking_source_id,
           g.id as outgoing_invoice_id,
           g.accounting_external_id,
           g.status as outgoing_status,
           case
             when p_basis = 'gross' then coalesce(g.amount_gross, 0)
             else coalesce(g.amount_net, g.amount_gross, 0)
           end as amount,
           null::uuid as category_id,
           g.customer_name as issuer_or_customer,
           g.invoice_number,
           g.company_code,
           null::text as note,
           g.booked_on as booking_date,
           0::numeric as vat_amount,
           0::numeric as vat_deductible,
           0::numeric as vat_nondeductible,
           false as vat_unresolved,
           0::numeric as vat_unresolved_amount,
           (g.amount_net is null) as net_unknown
      from outgoing_gated g
     where g.excluded_by_dimension
        or g.booked_on is null
        or ((p_from is null or g.booked_on >= p_from) and (p_to is null or g.booked_on <= p_to))
  ),
  manual_gated as (
    select m.source_id,
           m.category_id,
           m.period,
           m.amount,
           m.note,
           lc.code as company_code,
           (p_account_id is not null) as excluded_by_account
      from public.manual_bookings_expanded(
             null,
             make_date(extract(year from current_date)::int - 15, 1, 1),
             make_date(extract(year from current_date)::int + 5, 12, 31)
           ) m
      left join live_company lc on lc.id = m.company_id
      left join live_category cat on cat.id = m.category_id
     where (p_company_codes is null or coalesce(lc.code = any (p_company_codes), false))
       and (
         p_property_code is null
         or m.property_id in (select p.id from public.properties p where p.code = p_property_code)
       )
       and (p_category_id is null or cat.coarse_id = p_category_id)
  ),
  manual_rows as (
    select 'manual'::text as source,
           case when g.excluded_by_account then 'excluded' else 'included' end as outcome,
           null::uuid as document_id,
           g.source_id::text as manual_booking_source_id,
           null::uuid as outgoing_invoice_id,
           null::text as accounting_external_id,
           null::text as outgoing_status,
           g.amount,
           g.category_id,
           null::text as issuer_or_customer,
           null::text as invoice_number,
           g.company_code,
           g.note,
           g.period as booking_date,
           0::numeric as vat_amount,
           0::numeric as vat_deductible,
           0::numeric as vat_nondeductible,
           false as vat_unresolved,
           0::numeric as vat_unresolved_amount,
           false as net_unknown
      from manual_gated g
     where g.excluded_by_account
        or ((p_from is null or g.period >= p_from) and (p_to is null or g.period <= p_to))
  )
  select * from document_rows
  union all
  select * from revenue_rows
  union all
  select * from manual_rows;
$$;

create or replace function public.cost_analysis_summary(
  p_company_codes text[],
  p_property_code text,
  p_category_id uuid,
  p_account_id uuid,
  p_from date,
  p_to date,
  p_basis text
)
returns table (source text, category_id uuid, item_count bigint, amount numeric)
language sql
stable
as $$
  select r.source, r.category_id, count(*), coalesce(sum(r.amount), 0)
    from public.cost_analysis_scope_rows(p_company_codes, p_property_code, p_category_id, p_account_id, p_from, p_to, p_basis) r
   where r.outcome = 'included'
   group by r.source, r.category_id;
$$;

create or replace function public.cost_analysis_flags(
  p_company_codes text[],
  p_property_code text,
  p_category_id uuid,
  p_account_id uuid,
  p_from date,
  p_to date,
  p_basis text
)
returns table (
  not_bucketed_count bigint,
  vat_unresolved_count bigint,
  vat_unresolved_amount numeric,
  cost_net_unknown_count bigint,
  vat_amount_total numeric,
  vat_deductible_total numeric,
  vat_nondeductible_total numeric,
  revenue_not_bucketed_count bigint,
  revenue_excluded_by_dimension_filter bigint,
  revenue_net_unknown_count bigint,
  manual_excluded_by_account_filter bigint,
  first_date date,
  last_date date
)
language sql
stable
as $$
  select count(*) filter (where r.source = 'document' and r.outcome = 'not_bucketed'),
         count(*) filter (where r.source = 'document' and r.outcome = 'included' and r.vat_unresolved),
         coalesce(sum(r.vat_unresolved_amount) filter (where r.source = 'document' and r.outcome = 'included'), 0),
         count(*) filter (where r.source = 'document' and r.outcome = 'included' and r.net_unknown),
         coalesce(sum(r.vat_amount) filter (where r.source = 'document' and r.outcome = 'included'), 0),
         coalesce(sum(r.vat_deductible) filter (where r.source = 'document' and r.outcome = 'included'), 0),
         coalesce(sum(r.vat_nondeductible) filter (where r.source = 'document' and r.outcome = 'included'), 0),
         count(*) filter (where r.source = 'revenue' and r.outcome = 'not_bucketed'),
         count(*) filter (where r.source = 'revenue' and r.outcome = 'excluded'),
         count(*) filter (where r.source = 'revenue' and r.outcome = 'included' and r.net_unknown),
         count(*) filter (where r.source = 'manual' and r.outcome = 'excluded'),
         min(r.booking_date) filter (where r.outcome = 'included'),
         max(r.booking_date) filter (where r.outcome = 'included')
    from public.cost_analysis_scope_rows(p_company_codes, p_property_code, p_category_id, p_account_id, p_from, p_to, p_basis) r;
$$;

create or replace function public.cost_analysis_history(
  p_company_codes text[],
  p_property_code text,
  p_category_id uuid,
  p_account_id uuid,
  p_from date,
  p_to date,
  p_basis text,
  p_granularity text
)
returns table (bucket text, source text, category_id uuid, amount numeric)
language sql
stable
as $$
  select to_char(r.booking_date, case when p_granularity = 'day' then 'YYYY-MM-DD' else 'YYYY-MM' end) as bucket,
         r.source,
         r.category_id,
         coalesce(sum(r.amount), 0)
    from public.cost_analysis_scope_rows(p_company_codes, p_property_code, p_category_id, p_account_id, p_from, p_to, p_basis) r
   where r.outcome = 'included'
     and r.booking_date is not null
   group by 1, r.source, r.category_id
   order by 1, r.source;
$$;

create or replace function public.cost_analysis_items(
  p_company_codes text[],
  p_property_code text,
  p_category_id uuid,
  p_account_id uuid,
  p_from date,
  p_to date,
  p_basis text,
  p_source text,
  p_category_ids uuid[],
  p_uncategorized boolean,
  p_vat_unresolved boolean,
  p_limit integer,
  p_offset integer
)
returns table (
  source text,
  document_id uuid,
  manual_booking_source_id text,
  outgoing_invoice_id uuid,
  accounting_external_id text,
  outgoing_status text,
  amount numeric,
  category_id uuid,
  issuer_or_customer text,
  invoice_number text,
  company_code text,
  note text,
  booking_date date,
  total_count bigint
)
language sql
stable
as $$
  with picked as (
    select r.*
      from public.cost_analysis_scope_rows(p_company_codes, p_property_code, p_category_id, p_account_id, p_from, p_to, p_basis) r
     where r.outcome = 'included'
       and (p_source is null or r.source = p_source)
       and (
         (p_category_ids is null and not coalesce(p_uncategorized, false))
         or r.category_id = any (p_category_ids)
         or (coalesce(p_uncategorized, false)
             and r.source <> 'revenue'
             and (r.category_id is null
                  or coalesce((select coalesce(parent.code, own.code)
                                 from public.categories own
                                 left join public.categories parent on parent.id = own.parent_id
                                where own.id = r.category_id and own.deleted_at is null), 'UNASSIGNED') = 'UNASSIGNED'))
       )
       and (not coalesce(p_vat_unresolved, false) or r.vat_unresolved)
  )
  select p.source, p.document_id, p.manual_booking_source_id, p.outgoing_invoice_id,
         p.accounting_external_id, p.outgoing_status, p.amount, p.category_id,
         p.issuer_or_customer, p.invoice_number, p.company_code, p.note, p.booking_date,
         count(*) over ()
    from picked p
   order by abs(p.amount) desc,
            coalesce(p.document_id::text, p.outgoing_invoice_id::text, p.manual_booking_source_id, ''),
            p.booking_date
   limit least(greatest(coalesce(p_limit, 50), 0), 200)
   offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke execute on function public.cost_analysis_scope_rows(text[], text, uuid, uuid, date, date, text) from public, anon;
revoke execute on function public.cost_analysis_summary(text[], text, uuid, uuid, date, date, text) from public, anon;
revoke execute on function public.cost_analysis_flags(text[], text, uuid, uuid, date, date, text) from public, anon;
revoke execute on function public.cost_analysis_history(text[], text, uuid, uuid, date, date, text, text) from public, anon;
revoke execute on function public.cost_analysis_items(text[], text, uuid, uuid, date, date, text, text, uuid[], boolean, boolean, integer, integer) from public, anon;
grant execute on function public.cost_analysis_scope_rows(text[], text, uuid, uuid, date, date, text) to authenticated;
grant execute on function public.cost_analysis_summary(text[], text, uuid, uuid, date, date, text) to authenticated;
grant execute on function public.cost_analysis_flags(text[], text, uuid, uuid, date, date, text) to authenticated;
grant execute on function public.cost_analysis_history(text[], text, uuid, uuid, date, date, text, text) to authenticated;
grant execute on function public.cost_analysis_items(text[], text, uuid, uuid, date, date, text, text, uuid[], boolean, boolean, integer, integer) to authenticated;

create or replace function public.property_detail_totals(
  p_property_id uuid,
  p_property_code text,
  p_from date,
  p_to date,
  p_assigned_company_codes text[]
)
returns table (
  all_time_count bigint,
  period_count bigint,
  period_total numeric,
  period_company_mismatch_count bigint
)
language sql
stable
as $$
  with property_documents as (
    select d.document_date, d.amount_gross, d.company_code
      from public.documents d
     where d.deleted_at is null
       and d.archived_at is null
       and d.not_relevant_at is null
       and d.status <> 'split'
       and (d.property_id = p_property_id or d.property_code = p_property_code)
  ),
  in_period as (
    select *
      from property_documents
     where (p_from is null and p_to is null)
        or (document_date is not null
            and (p_from is null or document_date >= p_from)
            and (p_to is null or document_date <= p_to))
  )
  select (select count(*) from property_documents),
         (select count(*) from in_period),
         (select coalesce(sum(coalesce(amount_gross, 0)), 0) from in_period),
         (select count(*)
            from in_period
           where coalesce(company_code, '') <> ''
             and coalesce(cardinality(p_assigned_company_codes), 0) > 0
             and not (company_code = any (p_assigned_company_codes)));
$$;

revoke execute on function public.property_detail_totals(uuid, text, date, date, text[]) from public, anon;
grant execute on function public.property_detail_totals(uuid, text, date, date, text[]) to authenticated;

create or replace function public.trash_matches(
  p_table text,
  p_search text,
  p_min_days integer
)
returns table (
  table_name text,
  id uuid,
  label text,
  parts jsonb,
  deleted_at timestamptz,
  deleted_by text,
  delete_reason text
)
language sql
stable
as $$
  with needle as (
    select case
             when nullif(btrim(p_search), '') is null then null
             else '%' || replace(replace(replace(lower(btrim(p_search)), '\', '\\'), '%', '\%'), '_', '\_') || '%'
           end as pattern
  )
  select t.table_name, t.id, t.label, t.parts, t.deleted_at, t.deleted_by, t.delete_reason
    from public.v_trash t, needle n
   where (p_table is null or t.table_name = p_table)
     and (coalesce(p_min_days, 0) <= 0
          or t.deleted_at <= now() - make_interval(days => p_min_days))
     and (n.pattern is null
          or lower(coalesce(t.label, '')) like n.pattern escape '\'
          or lower(coalesce(t.delete_reason, '')) like n.pattern escape '\'
          or lower(coalesce(t.deleted_by, '')) like n.pattern escape '\'
          or lower(t.table_name) like n.pattern escape '\');
$$;

create or replace function public.trash_page(
  p_table text,
  p_search text,
  p_min_days integer,
  p_sort text,
  p_dir text,
  p_limit integer,
  p_offset integer
)
returns table (
  table_name text,
  id uuid,
  label text,
  parts jsonb,
  deleted_at timestamptz,
  deleted_by text,
  delete_reason text,
  total_count bigint
)
language sql
stable
as $$
  select m.table_name, m.id, m.label, m.parts, m.deleted_at, m.deleted_by, m.delete_reason,
         count(*) over ()
    from public.trash_matches(p_table, p_search, p_min_days) m
   order by
     case when p_sort = 'type' and p_dir = 'asc' then m.table_name end asc,
     case when p_sort = 'type' and p_dir <> 'asc' then m.table_name end desc,
     case when p_sort = 'label' and p_dir = 'asc' then lower(coalesce(m.label, '')) end asc,
     case when p_sort = 'label' and p_dir <> 'asc' then lower(coalesce(m.label, '')) end desc,
     case when coalesce(p_sort, 'deletedAt') = 'deletedAt' and p_dir = 'asc' then m.deleted_at end asc,
     case when coalesce(p_sort, 'deletedAt') = 'deletedAt' and coalesce(p_dir, 'desc') <> 'asc' then m.deleted_at end desc,
     m.table_name, m.id
   limit least(greatest(coalesce(p_limit, 25), 0), 200)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.trash_keys(
  p_table text,
  p_search text,
  p_min_days integer
)
returns table (table_name text, id uuid)
language sql
stable
as $$
  select m.table_name, m.id
    from public.trash_matches(p_table, p_search, p_min_days) m
   order by m.deleted_at desc, m.table_name, m.id
   limit 5000;
$$;

revoke all on function public.trash_matches(text, text, integer) from public, anon;
revoke all on function public.trash_page(text, text, integer, text, text, integer, integer) from public, anon;
revoke all on function public.trash_keys(text, text, integer) from public, anon;
grant execute on function public.trash_matches(text, text, integer) to authenticated;
grant execute on function public.trash_page(text, text, integer, text, text, integer, integer) to authenticated;
grant execute on function public.trash_keys(text, text, integer) to authenticated;

commit;
