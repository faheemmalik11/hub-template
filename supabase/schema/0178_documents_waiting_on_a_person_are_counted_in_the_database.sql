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
