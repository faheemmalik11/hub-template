begin;

create or replace function public.assignment_rule_specificity(
    p_reference_pattern text, p_supplier_id uuid, p_business_line_id uuid, p_property_id uuid, p_company_id uuid)
returns integer
language sql
immutable
as $$
  select
    32 * (
        (case when p_reference_pattern is not null then 1 else 0 end)
      + (case when p_supplier_id       is not null then 1 else 0 end)
      + (case when p_business_line_id  is not null then 1 else 0 end)
      + (case when p_property_id       is not null then 1 else 0 end)
      + (case when p_company_id        is not null then 1 else 0 end)
    )
    + (case when p_reference_pattern is not null then 16 else 0 end)
    + (case when p_supplier_id       is not null then  8 else 0 end)
    + (case when p_business_line_id  is not null then  4 else 0 end)
    + (case when p_property_id       is not null then  2 else 0 end)
    + (case when p_company_id        is not null then  1 else 0 end);
$$;

create or replace function public.approval_rule_specificity(
    p_supplier_id uuid, p_business_line_id uuid, p_property_id uuid, p_company_id uuid)
returns integer
language sql
immutable
as $$
  select
    16 * (
        (case when p_supplier_id      is not null then 1 else 0 end)
      + (case when p_business_line_id is not null then 1 else 0 end)
      + (case when p_property_id      is not null then 1 else 0 end)
      + (case when p_company_id       is not null then 1 else 0 end)
    )
    + (case when p_supplier_id      is not null then 8 else 0 end)
    + (case when p_business_line_id is not null then 4 else 0 end)
    + (case when p_property_id      is not null then 2 else 0 end)
    + (case when p_company_id       is not null then 1 else 0 end);
$$;

do $$
begin
    if not exists (select 1 from pg_attribute a join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
                    where a.attrelid = 'public.assignment_rules'::regclass and a.attname = 'specificity'
                      and a.attgenerated = 's' and pg_get_expr(d.adbin, d.adrelid) like '%business_line_id%') then
        alter table public.assignment_rules drop column specificity;
        alter table public.assignment_rules add column specificity integer generated always as (
            public.assignment_rule_specificity(reference_pattern, supplier_id, business_line_id, property_id, company_id)
        ) stored;
    end if;
    if not exists (select 1 from pg_attribute a join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
                    where a.attrelid = 'public.approval_rules'::regclass and a.attname = 'specificity'
                      and a.attgenerated = 's' and pg_get_expr(d.adbin, d.adrelid) like '%business_line_id%') then
        alter table public.approval_rules drop column specificity;
        alter table public.approval_rules add column specificity integer generated always as (
            public.approval_rule_specificity(supplier_id, business_line_id, property_id, company_id)
        ) stored;
    end if;
end;
$$;

create index if not exists idx_assignment_rules_resolve
    on public.assignment_rules (target, specificity desc) where is_active and deleted_at is null;
create index if not exists idx_approval_rules_resolve
    on public.approval_rules (specificity desc) where is_active and deleted_at is null;

create or replace function public.resolve_assignment_rule(p_invoice uuid, p_target text)
returns uuid
language sql
stable
set search_path to 'public'
as $$
  select r.id
    from public.assignment_rules r
    join public.documents i on i.id = p_invoice
   where r.is_active
     and r.deleted_at is null
     and r.target = p_target
     and (r.supplier_id      is null or r.supplier_id      = i.supplier_id)
     and (r.business_line_id is null or r.business_line_id = i.business_line_id)
     and (r.property_id      is null or r.property_id      = i.property_id)
     and (r.company_id       is null or r.company_id       = i.company_id)
     and (
       r.reference_pattern is null
       or coalesce(i.payment_reference, '') ilike '%' || public.escape_ilike_pattern(r.reference_pattern) || '%'
     )
   order by r.specificity desc, r.created_at desc
   limit 1;
$$;

create or replace function public.resolve_assignment_rule_candidates(p_invoice uuid, p_target text)
returns table(rule_id uuid, specificity integer, is_winner boolean)
language sql
stable
set search_path to 'public'
as $$
  select r.id, r.specificity,
         row_number() over (order by r.specificity desc, r.created_at desc) = 1
    from public.assignment_rules r
    join public.documents i on i.id = p_invoice
   where r.is_active
     and r.deleted_at is null
     and r.target = p_target
     and (r.supplier_id      is null or r.supplier_id      = i.supplier_id)
     and (r.business_line_id is null or r.business_line_id = i.business_line_id)
     and (r.property_id      is null or r.property_id      = i.property_id)
     and (r.company_id       is null or r.company_id       = i.company_id)
     and (
       r.reference_pattern is null
       or coalesce(i.payment_reference, '') ilike '%' || public.escape_ilike_pattern(r.reference_pattern) || '%'
     )
   order by r.specificity desc, r.created_at desc;
$$;

create or replace function public.resolve_approval_rule(p_invoice_id uuid)
returns approval_rules
language plpgsql
stable
set search_path to 'public'
as $$
declare
  v_rule public.approval_rules;
  v_area text;
  v_area_user uuid;
begin
  select r.* into v_rule
    from public.approval_rules r
    join public.documents i on i.id = p_invoice_id
   where r.is_active
     and r.deleted_at is null
     and r.min_amount <= coalesce(i.amount_gross, 0)
     and (r.supplier_id      is null or r.supplier_id      = i.supplier_id)
     and (r.business_line_id is null or r.business_line_id = i.business_line_id)
     and (r.property_id      is null or r.property_id      = i.property_id)
     and (r.company_id       is null or r.company_id       = i.company_id)
   order by r.specificity desc, r.min_amount desc, r.created_at desc
   limit 1;

  if v_rule.id is null then
    return null;
  end if;

  if v_rule.step_2_user_id is null and not v_rule.skip_step_2 then
    select c.area into v_area
      from public.documents i
      join public.companies c on c.id = i.company_id
     where i.id = p_invoice_id;

    select ru.id into v_area_user from public.resolve_area_user(v_area) ru;

    v_rule.step_2_user_id := v_area_user;
  end if;

  return v_rule;
end;
$$;

create or replace function public.rename_business_line_code(p_id uuid, p_code text)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
    v_old text;
    v_new text := upper(btrim(coalesce(p_code, '')));
begin
    perform public.require_write('master_data.write', null);

    if v_new !~ '^[A-Z0-9_-]{1,8}$' then
        raise exception 'rename_business_line_code: a code is 1 to 8 characters, letters, digits, - or _'
            using errcode = 'check_violation';
    end if;

    select code into v_old from public.business_line where id = p_id;
    if v_old is null then
        raise exception 'rename_business_line_code: no business line %', p_id
            using errcode = 'no_data_found';
    end if;
    if v_old = v_new then
        return v_new;
    end if;

    if exists (select 1 from public.business_line where upper(code) = v_new and id <> p_id) then
        raise exception 'rename_business_line_code: % is already in use', v_new
            using errcode = 'unique_violation';
    end if;

    update public.business_line set code = v_new, updated_at = now() where id = p_id;
    update public.documents set business_line_code = v_new where business_line_code = v_old;

    return v_new;
end;
$$;

revoke all on function public.rename_business_line_code(uuid, text) from public, anon;
grant execute on function public.rename_business_line_code(uuid, text) to authenticated;

create or replace view public.v_trash with (security_invoker = true) as
 SELECT 'documents'::text AS table_name,
    d.id,
    COALESCE(d.issuer, ('('::text || d.id::text) || ')'::text) ||
        CASE
            WHEN d.amount_gross IS NOT NULL THEN ((' - '::text || d.amount_gross::text) || ' '::text) || COALESCE(NULLIF(d.currency, ''::text), 'EUR'::text)
            ELSE ''::text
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
    COALESCE(NULLIF(btrim(s.name), ''::text), s.id::text) AS label,
    jsonb_strip_nulls(jsonb_build_object('name', NULLIF(btrim(s.name), ''::text))) AS parts,
    s.deleted_at,
    s.deleted_by,
    s.delete_reason
   FROM suppliers s
  WHERE s.deleted_at IS NOT NULL
UNION ALL
 SELECT 'companies'::text AS table_name,
    c.id,
    COALESCE(NULLIF(btrim(c.name), ''::text), c.id::text) ||
        CASE
            WHEN c.code IS NOT NULL THEN (' ('::text || c.code) || ')'::text
            ELSE ''::text
        END AS label,
    jsonb_strip_nulls(jsonb_build_object('name', NULLIF(btrim(c.name), ''::text), 'code', c.code)) AS parts,
    c.deleted_at,
    c.deleted_by,
    c.delete_reason
   FROM companies c
  WHERE c.deleted_at IS NOT NULL
UNION ALL
 SELECT 'properties'::text AS table_name,
    p.id,
    COALESCE(NULLIF(btrim(p.name), ''::text), p.id::text) ||
        CASE
            WHEN p.code IS NOT NULL THEN (' ('::text || p.code) || ')'::text
            ELSE ''::text
        END AS label,
    jsonb_strip_nulls(jsonb_build_object('name', NULLIF(btrim(p.name), ''::text), 'code', p.code)) AS parts,
    p.deleted_at,
    p.deleted_by,
    p.delete_reason
   FROM properties p
  WHERE p.deleted_at IS NOT NULL
UNION ALL
 SELECT 'customers'::text AS table_name,
    cu.id,
    COALESCE(NULLIF(btrim(cu.name), ''::text), cu.id::text) AS label,
    jsonb_strip_nulls(jsonb_build_object('name', NULLIF(btrim(cu.name), ''::text))) AS parts,
    cu.deleted_at,
    cu.deleted_by,
    cu.delete_reason
   FROM customers cu
  WHERE cu.deleted_at IS NOT NULL
union all
 select 'business_line'::text as table_name,
    b.id,
    b.name || ' (' || b.code || ')' as label,
    jsonb_strip_nulls(jsonb_build_object('name', nullif(btrim(b.name), ''), 'code', b.code)) as parts,
    b.deleted_at,
    b.deleted_by,
    b.delete_reason
   from public.business_line b
  where b.deleted_at is not null;

commit;
