-- bell_ack was boolean while useNotificationAcks has always treated it as a row-key -> count/
-- timestamp object. Every mark-as-read action (bell, dashboard, notifications page) has failed
-- silently ever since; false becomes {} (nothing acknowledged), the only sensible reading of it.

begin;

alter table public.notification_settings
  alter column bell_ack drop default;

alter table public.notification_settings
  alter column bell_ack type jsonb using '{}'::jsonb;

alter table public.notification_settings
  alter column bell_ack set default '{}'::jsonb;

commit;
