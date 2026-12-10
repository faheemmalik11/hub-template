begin;

do $$
begin
  if to_regclass('public.documents') is null then
    raise exception '0122_filing_failures preconditions failed: table public.documents is missing';
  end if;
end $$;

-- A copy that failed to file has no visible record anywhere today: book-keeping already calls
-- mark_sharepoint_filing_failed/mark_sharepoint_filing_resolved after every attempt, wrapped so a
-- tenant database missing them is a silent no-op -- a filing that keeps failing has looked
-- identical to one nobody has gotten to yet, on every invoice-shape tenant checked.
--
-- `target` is not assumed single-valued: book-keeping's own company_library filing-target strategy
-- can resolve one document to two independent targets (`filed_company`/`filed_property`,
-- filing_targets.py's own `purpose` values, matching document_files.role), either of which can fail
-- while the other succeeds -- a single column could not represent that. `filed` covers every
-- channel_root-family strategy, where there is only ever one target.
create table if not exists public.filing_failures (
    id uuid primary key default gen_random_uuid(),
    document_id uuid not null references public.documents(id) on delete cascade,
    target text not null check (target in ('filed', 'filed_company', 'filed_property')),
    reason text not null,
    failed_at timestamptz not null default now(),
    acknowledged_at timestamptz,
    acknowledged_by text
);

comment on table public.filing_failures is
    'Open filing failures per document and target. Written only through '
    'mark_sharepoint_filing_failed/mark_sharepoint_filing_resolved (the pipeline) and '
    'acknowledge_filing_failure (a person), never a direct insert/update.';
comment on column public.filing_failures.reason is
    'The pipeline''s own failure message, verbatim -- not summarised.';
comment on column public.filing_failures.target is
    'Which copy failed: filed (the single-target channel_root family), or filed_company/'
    'filed_property (the two-target company_library strategy), matching document_files.role.';

-- At most one OPEN failure per (document, target): a retry that fails again updates the same row
-- rather than piling up duplicates.
create unique index if not exists filing_failures_open_idx
    on public.filing_failures (document_id, target)
    where acknowledged_at is null;

create index if not exists filing_failures_open_list_idx
    on public.filing_failures (failed_at desc)
    where acknowledged_at is null;

alter table public.filing_failures enable row level security;

drop policy if exists "filing_failures_select" on public.filing_failures;
create policy "filing_failures_select" on public.filing_failures
    for select to authenticated using (public.has_permission('documents.read'));
-- No insert/update/delete policy for `authenticated` -- written only through the functions below.

-- ---------------------------------------------------------------------------
-- Marking a failure. Upserts the open row for (document, target) so a repeat failure on retry
-- refreshes the reason/timestamp instead of duplicating. Called by book-keeping directly (its own
-- Postgres connection, not through PostgREST), so granted to the role that connection actually
-- uses -- confirm this against a live tenant before relying on it, not assumed from the grant alone.
-- `p_`-prefixed parameters on purpose: a bare name matching a column of the same name is an
-- ambiguous reference inside the function body, not just a style choice.
-- ---------------------------------------------------------------------------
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

    -- postgres (book-keeping's own role) owns log_change_history too, so it bypasses its grant list.
    perform public.log_change_history(
        'documents', p_document_id, 'filing_failed',
        format('Ablage fehlgeschlagen (%s): %s', p_target, coalesce(p_reason, ''))
    );
end;
$$;

revoke all on function public.mark_sharepoint_filing_failed(uuid, text, text) from public;
grant execute on function public.mark_sharepoint_filing_failed(uuid, text, text)
    to service_role, authenticator, postgres;

-- ---------------------------------------------------------------------------
-- Marking a retry as fixed. The pipeline calls this the moment a target it previously failed
-- succeeds, so a transient failure clears itself without waiting for a person.
-- ---------------------------------------------------------------------------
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

revoke all on function public.mark_sharepoint_filing_resolved(uuid, text) from public;
grant execute on function public.mark_sharepoint_filing_resolved(uuid, text)
    to service_role, authenticator, postgres;

-- ---------------------------------------------------------------------------
-- Acknowledging one by hand: hides a failure from the screen deliberately, without deleting it.
-- ---------------------------------------------------------------------------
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

    -- v_reason carried along so the log entry still names the actual failure, not just its target.
    if v_document_id is not null then
        perform public.log_change_history(
            'documents', v_document_id, 'filing_resolved',
            format('Ablage-Fehler von Hand als erledigt markiert (%s): %s',
                   v_target, coalesce(v_reason, ''))
        );
    end if;
end;
$$;

revoke all on function public.acknowledge_filing_failure(uuid) from public;
grant execute on function public.acknowledge_filing_failure(uuid) to authenticated;

commit;

-- ---------------------------------------------------------------------------
-- Self-check
-- ---------------------------------------------------------------------------
do $$
declare
    v_missing text[] := '{}';
begin
    if to_regclass('public.filing_failures') is null then
        v_missing := v_missing || 'filing_failures table';
    end if;
    if to_regprocedure('public.mark_sharepoint_filing_failed(uuid, text, text)') is null then
        v_missing := v_missing || 'mark_sharepoint_filing_failed';
    end if;
    if to_regprocedure('public.mark_sharepoint_filing_resolved(uuid, text)') is null then
        v_missing := v_missing || 'mark_sharepoint_filing_resolved';
    end if;
    if to_regprocedure('public.acknowledge_filing_failure(uuid)') is null then
        v_missing := v_missing || 'acknowledge_filing_failure';
    end if;
    if array_length(v_missing, 1) is not null then
        raise exception '0122_filing_failures self-check FAILED, missing: %', array_to_string(v_missing, ', ');
    end if;
    raise notice '0122_filing_failures ok: table and all three functions in place';
end $$;
