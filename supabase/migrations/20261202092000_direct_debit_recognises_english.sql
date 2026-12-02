begin;

CREATE OR REPLACE FUNCTION public.is_direct_debit(p_payment_method text) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'public'
    AS $$
  select p_payment_method is not null
     and (
       lower(p_payment_method) like '%lastschrift%'
       or lower(p_payment_method) like '%einzug%'
       or lower(p_payment_method) like '%abbuch%'
       or lower(p_payment_method) like '%direct debit%'
       or lower(p_payment_method) like '%directdebit%'
     );
$$;

commit;
