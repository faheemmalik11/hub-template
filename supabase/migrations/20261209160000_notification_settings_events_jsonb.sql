-- bell_events/digest_events were text[] while every reader and writer (the settings form,
-- notify-dispatch) has always treated them as a plain object. The save has failed with a
-- Postgres type error ever since; the table has zero rows, so there is nothing to convert.

begin;

alter table public.notification_settings
  alter column bell_events drop default,
  alter column digest_events drop default;

alter table public.notification_settings
  alter column bell_events type jsonb using '{}'::jsonb,
  alter column digest_events type jsonb using '{}'::jsonb;

alter table public.notification_settings
  alter column bell_events set default '{}'::jsonb,
  alter column digest_events set default '{}'::jsonb;

commit;
