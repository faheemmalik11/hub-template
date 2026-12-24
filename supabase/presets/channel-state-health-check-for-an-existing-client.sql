begin;

do $$
begin
  if (select data_type from information_schema.columns
       where table_schema = 'public' and table_name = 'channel_state' and column_name = 'last_check') = 'timestamp with time zone' then
    alter table public.channel_state alter column last_check type jsonb
      using case when last_check is null then '{}'::jsonb else jsonb_build_object('at', last_check) end;
    alter table public.channel_state alter column last_check set default '{}'::jsonb;
    alter table public.channel_state alter column last_check set not null;
  end if;
end;
$$;

commit;
