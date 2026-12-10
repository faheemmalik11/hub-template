begin;

create or replace function public.mark_sharepoint_filing_failed(
    p_document_id uuid,
    p_target text,
    p_reason text
)
returns void
language plpgsql security definer set search_path = public
as $$
begin
    if p_target not in ('filed', 'filed_company', 'filed_property') then
        raise exception 'mark_sharepoint_filing_failed: unknown target %', p_target;
    end if;

    update public.filing_failures
       set reason = nullif(btrim(coalesce(p_reason, '')), ''),
           failed_at = now()
     where document_id = p_document_id
       and target = p_target
       and acknowledged_at is null;

    if not found then
        insert into public.filing_failures (document_id, target, reason)
        values (p_document_id, p_target, nullif(btrim(coalesce(p_reason, '')), ''));
    end if;

    perform public.log_change_history(
        'documents', p_document_id, 'filing_failed',
        format('Ablage fehlgeschlagen (%s): %s', p_target, coalesce(p_reason, ''))
    );
end;
$$;

create or replace function public.mark_sharepoint_filing_resolved(
    p_document_id uuid,
    p_target text
)
returns void
language plpgsql security definer set search_path = public
as $$
begin
    update public.filing_failures
       set acknowledged_at = now(),
           acknowledged_by = 'pipeline (resolved on retry)'
     where document_id = p_document_id
       and target = p_target
       and acknowledged_at is null;

    if found then
        perform public.log_change_history(
            'documents', p_document_id, 'filing_resolved',
            format('Ablage erfolgreich nachgeholt (%s)', p_target)
        );
    end if;
end;
$$;

create or replace function public.acknowledge_filing_failure(
    p_failure_id uuid
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
    v_actor text := coalesce(nullif(auth.jwt() ->> 'email', ''), 'hub');
    v_document_id uuid;
    v_target text;
    v_reason text;
begin
    if not public.has_permission('documents.write') then
        raise exception 'acknowledge_filing_failure: permission denied';
    end if;

    update public.filing_failures
       set acknowledged_at = now(),
           acknowledged_by = v_actor
     where id = p_failure_id
       and acknowledged_at is null
    returning document_id, target, reason into v_document_id, v_target, v_reason;

    if v_document_id is not null then
        perform public.log_change_history(
            'documents', v_document_id, 'filing_resolved',
            format('Ablage-Fehler von Hand als erledigt markiert (%s): %s',
                   v_target, coalesce(v_reason, ''))
        );
    end if;
end;
$$;

commit;

do $$
begin
  if to_regprocedure('public.log_change_history(text, uuid, text, text, jsonb)') is null then
    raise exception '20261210130000 self-check FAILED: public.log_change_history is missing';
  end if;
  raise notice '20261210130000 ok: filing_failures functions now log to change_history';
end $$;
