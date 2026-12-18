begin;

create or replace function public.next_referrer_credit_note_number()
    returns text
    language plpgsql security definer
    set search_path to 'public'
    as $$
declare
  v_year integer := extract(year from current_date)::integer;
  v_next integer;
begin
  perform public.require_write('documents.write', null);
  insert into public.referrer_credit_note_counters (year, last_number)
  values (v_year, 0)
  on conflict (year) do nothing;

  update public.referrer_credit_note_counters
     set last_number = last_number + 1
   where year = v_year
  returning last_number into v_next;

  return v_year::text || '-' || lpad(v_next::text, 2, '0');
end;
$$;

commit;
