begin;

drop policy if exists scheduled_jobs_write on public.scheduled_jobs;
revoke insert, update, delete, truncate on public.scheduled_jobs from anon, authenticated;

commit;
