-- The overview page's processing/pipeline cards order by started_at/processed_at with no index to
-- use, forcing a full sort on every load -- measured at 5-7s each against this project, 9 Dec 2026.

begin;

create index if not exists pipeline_runs_started_at on public.pipeline_runs (started_at desc);
create index if not exists processing_log_processed_at on public.processing_log (processed_at desc, id desc);

commit;
