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
