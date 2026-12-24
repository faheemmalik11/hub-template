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
