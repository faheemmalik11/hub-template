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
