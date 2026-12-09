-- v_trash never had a label column -- TrashRecord.label was undefined for every row, on every
-- client, since this screen was built. Also resolves a flagged duplicate's document_history
-- duplicate_of link to the original document's own facts, so the Trash screen can name which
-- document it matches instead of leaving the question unanswerable.

begin;

-- create or replace view cannot rename an existing output column (parts -> label here), only add
-- new ones at the end. Dropped and recreated instead; no explicit grant exists for v_trash
-- anywhere in this schema, so there is nothing to re-apply after.
drop view if exists public.v_trash;

create view public.v_trash with (security_invoker = true) as
select 'documents' as table_name, d.id,
       coalesce(d.issuer, '(' || d.id::text || ')')
           || case when d.amount_gross is not null
                   then ' - ' || d.amount_gross::text || ' ' || coalesce(nullif(d.currency, ''), 'EUR')
                   else '' end as label,
       jsonb_strip_nulls(jsonb_build_object(
           'issuer', nullif(btrim(d.issuer), ''),
           'reference', nullif(btrim(d.invoice_number), ''),
           'date', d.document_date,
           'amount', d.amount_gross,
           'currency', nullif(d.currency, ''),
           'duplicate_of', orig.id,
           'duplicate_of_issuer', orig.issuer,
           'duplicate_of_amount', orig.amount_gross,
           'duplicate_of_date', orig.document_date)) as parts,
       d.deleted_at, d.deleted_by, d.delete_reason
  from public.documents d
  left join lateral (
      select (h.data ->> 'duplicate_of')::uuid as dup_id
        from public.document_history h
       where h.document_id = d.id and h.type = 'loeschung' and h.data ? 'duplicate_of'
       order by h.created_at desc
       limit 1
  ) link on true
  left join public.documents orig on orig.id = link.dup_id
 where d.deleted_at is not null
union all
select 'suppliers', s.id, coalesce(nullif(btrim(s.name), ''), s.id::text),
       jsonb_strip_nulls(jsonb_build_object('name', nullif(btrim(s.name), ''))),
       s.deleted_at, s.deleted_by, s.delete_reason
  from public.suppliers s where s.deleted_at is not null
union all
select 'companies', c.id,
       coalesce(nullif(btrim(c.name), ''), c.id::text)
           || case when c.code is not null then ' (' || c.code || ')' else '' end,
       jsonb_strip_nulls(jsonb_build_object('name', nullif(btrim(c.name), ''), 'code', c.code)),
       c.deleted_at, c.deleted_by, c.delete_reason
  from public.companies c where c.deleted_at is not null
union all
select 'properties', p.id,
       coalesce(nullif(btrim(p.name), ''), p.id::text)
           || case when p.code is not null then ' (' || p.code || ')' else '' end,
       jsonb_strip_nulls(jsonb_build_object('name', nullif(btrim(p.name), ''), 'code', p.code)),
       p.deleted_at, p.deleted_by, p.delete_reason
  from public.properties p where p.deleted_at is not null
union all
select 'customers', cu.id, coalesce(nullif(btrim(cu.name), ''), cu.id::text),
       jsonb_strip_nulls(jsonb_build_object('name', nullif(btrim(cu.name), ''))),
       cu.deleted_at, cu.deleted_by, cu.delete_reason
  from public.customers cu where cu.deleted_at is not null;

commit;
