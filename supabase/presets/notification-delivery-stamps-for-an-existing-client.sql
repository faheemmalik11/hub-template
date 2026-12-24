begin;

do $$
begin
  if (select data_type from information_schema.columns
       where table_schema = 'public' and table_name = 'notification_events' and column_name = 'delivered') = 'boolean' then
    alter table public.notification_events alter column delivered drop default;
    alter table public.notification_events alter column delivered type jsonb using
      case when delivered
        then coalesce((select jsonb_object_agg(c.key, to_jsonb(created_at)) from public.notification_channels c), '{}'::jsonb)
        else '{}'::jsonb end;
    alter table public.notification_events alter column delivered set default '{}'::jsonb;
  end if;

  if (select data_type from information_schema.columns
       where table_schema = 'public' and table_name = 'notification_dispatch_log' and column_name = 'events') = 'integer' then
    alter table public.notification_dispatch_log alter column events drop default;
    alter table public.notification_dispatch_log alter column events type jsonb using '{}'::jsonb;
    alter table public.notification_dispatch_log alter column events set default '{}'::jsonb;
  end if;
end;
$$;

commit;
