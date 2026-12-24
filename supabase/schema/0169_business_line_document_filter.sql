begin;

drop function if exists public.invoices_kpis(text, text, text, text, text, date, date, text, text, text, text, text, uuid[], date, date, boolean, boolean);

CREATE OR REPLACE FUNCTION public.invoices_kpis(p_q text DEFAULT NULL::text, p_gesellschaft text DEFAULT NULL::text, p_objekt text DEFAULT NULL::text, p_belegart text DEFAULT NULL::text, p_zahlung text DEFAULT NULL::text, p_von date DEFAULT NULL::date, p_bis date DEFAULT NULL::date, p_datev text DEFAULT NULL::text, p_workflow text DEFAULT NULL::text, p_bank_match text DEFAULT NULL::text, p_ampel text DEFAULT NULL::text, p_archiv text DEFAULT NULL::text, p_ids uuid[] DEFAULT NULL::uuid[], p_faellig_von date DEFAULT NULL::date, p_faellig_bis date DEFAULT NULL::date, p_faellig_unbekannt boolean DEFAULT false, p_direct_debit boolean DEFAULT NULL::boolean, p_business_line_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(total bigint, erkannt bigint, zu_pruefen bigint, volumen numeric, offen numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select
    count(*),
    count(*) filter (where status = 'recognised'),
    count(*) filter (where status = 'needs_review'),
    coalesce(sum(amount_gross), 0),
    coalesce(sum(amount_gross) filter (where paid_at is null), 0)
  from public.v_documents_search
  where (p_q is null or search_text like all (
      select '%' || replace(replace(replace(word, '\', '\\'), '%', '\%'), '_', '\_') || '%'
      from regexp_split_to_table(lower(p_q), '\s+') as word
      where word <> ''
    ))
    and (
      p_gesellschaft is null
      or company_code = p_gesellschaft
      or (p_gesellschaft = 'NZO' and company_code is null)
    )
    and (
      p_objekt is null
      or property_code = p_objekt
      or (p_objekt = '__ohne' and property_code is null)
    )
    and (p_belegart is null or document_type = p_belegart)
    and (
      p_zahlung is null
      or (p_zahlung = 'paid' and paid_at is not null)
      or (p_zahlung = 'open'   and paid_at is null)
    )
    and (
      p_datev is null
      or (p_datev = 'uebergeben' and handed_over_at is not null)
      or (p_datev = 'open'      and handed_over_at is null)
    )
    and (
      p_bank_match is null
      or (p_bank_match = 'vorschlag'  and has_suggested_bank_match and not has_confirmed_bank_match)
      or (p_bank_match = 'matched' and has_confirmed_bank_match)
      or (p_bank_match = 'open' and not has_suggested_bank_match and not has_confirmed_bank_match)
    )
    and (p_workflow is null or workflow_status = p_workflow)
    and (p_von is null or document_date >= p_von)
    and (p_bis is null or document_date <= p_bis)
    and (case when p_archiv = 'nur' then archived_at is not null else archived_at is null end)
    and (p_ids is null or id = any(p_ids))
    and (
      p_ampel is null
      or (p_ampel =  'auffaellig' and traffic_light in ('yellow', 'red'))
      or (p_ampel <> 'auffaellig' and traffic_light = p_ampel)
    )
    and (case when p_faellig_unbekannt then due_date is null else true end)
    and (p_faellig_von is null or due_date >= p_faellig_von)
    and (p_faellig_bis is null or due_date <= p_faellig_bis)
    and (p_direct_debit is null or public.is_direct_debit(payment_method) = p_direct_debit)
    and (p_business_line_id is null or business_line_id = p_business_line_id)
    and not_relevant_at is null;
$function$;

commit;
