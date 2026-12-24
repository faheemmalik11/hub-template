begin;

create or replace view public.v_trash with (security_invoker = true) as
 SELECT 'documents'::text AS table_name,
    d.id,
    concat_ws(' · ',
        COALESCE(NULLIF(btrim(d.issuer), ''::text), 'Unknown issuer'::text),
        NULLIF(btrim(d.invoice_number), ''::text),
        to_char(d.document_date, 'DD.MM.YYYY'::text)) ||
        CASE
            WHEN COALESCE(NULLIF(btrim(d.issuer), ''::text), NULLIF(btrim(d.invoice_number), ''::text)) IS NOT NULL OR d.document_date IS NOT NULL OR d.amount_gross IS NOT NULL THEN ''::text
            ELSE ' · Ref. '::text || left(d.id::text, 8)
        END AS label,
    jsonb_strip_nulls(jsonb_build_object('issuer', NULLIF(btrim(d.issuer), ''::text), 'reference', NULLIF(btrim(d.invoice_number), ''::text), 'date', d.document_date, 'amount', d.amount_gross, 'currency', NULLIF(d.currency, ''::text), 'duplicate_of', orig.id, 'duplicate_of_issuer', orig.issuer, 'duplicate_of_amount', orig.amount_gross, 'duplicate_of_date', orig.document_date)) AS parts,
    d.deleted_at,
    d.deleted_by,
    d.delete_reason
   FROM documents d
     LEFT JOIN LATERAL ( SELECT (h.data ->> 'duplicate_of'::text)::uuid AS dup_id
           FROM document_history h
          WHERE h.document_id = d.id AND h.type = 'loeschung'::text AND h.data ? 'duplicate_of'::text
          ORDER BY h.created_at DESC
         LIMIT 1) link ON true
     LEFT JOIN documents orig ON orig.id = link.dup_id
  WHERE d.deleted_at IS NOT NULL
UNION ALL
 SELECT 'suppliers'::text AS table_name,
    s.id,
    COALESCE(NULLIF(btrim(s.name), ''::text), 'Supplier without a name'::text || ' · Ref. '::text || left(s.id::text, 8)) AS label,
    jsonb_strip_nulls(jsonb_build_object('name', NULLIF(btrim(s.name), ''::text))) AS parts,
    s.deleted_at,
    s.deleted_by,
    s.delete_reason
   FROM suppliers s
  WHERE s.deleted_at IS NOT NULL
UNION ALL
 SELECT 'companies'::text AS table_name,
    c.id,
    COALESCE(NULLIF(btrim(c.name), ''::text), 'Company without a name'::text || ' · Ref. '::text || left(c.id::text, 8)) AS label,
    jsonb_strip_nulls(jsonb_build_object('name', NULLIF(btrim(c.name), ''::text), 'code', c.code)) AS parts,
    c.deleted_at,
    c.deleted_by,
    c.delete_reason
   FROM companies c
  WHERE c.deleted_at IS NOT NULL
UNION ALL
 SELECT 'properties'::text AS table_name,
    p.id,
    COALESCE(NULLIF(btrim(p.name), ''::text), NULLIF(btrim(p.code), ''::text), 'Property without a name'::text || ' · Ref. '::text || left(p.id::text, 8)) AS label,
    jsonb_strip_nulls(jsonb_build_object('name', NULLIF(btrim(p.name), ''::text), 'code', p.code)) AS parts,
    p.deleted_at,
    p.deleted_by,
    p.delete_reason
   FROM properties p
  WHERE p.deleted_at IS NOT NULL
UNION ALL
 SELECT 'customers'::text AS table_name,
    cu.id,
    COALESCE(NULLIF(btrim(cu.name), ''::text), 'Customer without a name'::text || ' · Ref. '::text || left(cu.id::text, 8)) AS label,
    jsonb_strip_nulls(jsonb_build_object('name', NULLIF(btrim(cu.name), ''::text))) AS parts,
    cu.deleted_at,
    cu.deleted_by,
    cu.delete_reason
   FROM customers cu
  WHERE cu.deleted_at IS NOT NULL
union all
 select 'outgoing_invoices'::text as table_name,
    o.id,
    concat_ws(' · ',
        coalesce(nullif(btrim(o.invoice_number), ''), 'Outgoing invoice without a number'),
        nullif(btrim(oc.name), ''),
        to_char(o.invoice_date, 'DD.MM.YYYY')) ||
        case
            when nullif(btrim(o.invoice_number), '') is not null or o.customer_id is not null or o.invoice_date is not null or o.amount_gross is not null then ''
            else ' · Ref. ' || left(o.id::text, 8)
        end as label,
    jsonb_strip_nulls(jsonb_build_object('reference', nullif(btrim(o.invoice_number), ''), 'customer', nullif(btrim(oc.name), ''), 'date', o.invoice_date, 'amount', o.amount_gross, 'currency', nullif(o.currency, ''))) as parts,
    o.deleted_at,
    o.deleted_by,
    o.delete_reason
   from public.outgoing_invoices o
     left join public.customers oc on oc.id = o.customer_id
  where o.deleted_at is not null
union all
 select 'business_line'::text as table_name,
    b.id,
    coalesce(nullif(btrim(b.name), ''), 'Business line without a name' || ' · Ref. ' || left(b.id::text, 8)) as label,
    jsonb_strip_nulls(jsonb_build_object('name', nullif(btrim(b.name), ''), 'code', b.code)) as parts,
    b.deleted_at,
    b.deleted_by,
    b.delete_reason
   from public.business_line b
  where b.deleted_at is not null;

commit;
