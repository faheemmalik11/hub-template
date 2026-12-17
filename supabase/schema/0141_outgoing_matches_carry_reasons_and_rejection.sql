begin;

alter table public.outgoing_invoice_transaction_matches
  add column if not exists match_reasons jsonb,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists rejected_by text,
  add column if not exists rejected_at timestamptz,
  add column if not exists reject_reason text;

CREATE OR REPLACE FUNCTION public.enforce_match_payment_permission()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_email          text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_was_confirmed  boolean := tg_op <> 'INSERT' and old.status = 'confirmed';
  v_is_confirmed   boolean := tg_op <> 'DELETE' and new.status = 'confirmed';
  v_amount_changed boolean := tg_op = 'UPDATE'
                              and old.status = 'confirmed'
                              and new.amount_matched is distinct from old.amount_matched;
  v_touches_payment boolean;
begin
  -- No caller identity: pipeline, cron or an Edge Function. See the header.
  if v_email = '' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  v_touches_payment := (v_was_confirmed is distinct from v_is_confirmed) or v_amount_changed;

  if v_touches_payment and not public.has_permission('payments.write') then
    raise exception
      'not permitted: a confirmed bank match settles the invoice, which requires the payment permission'
      using errcode = '42501';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$function$;

commit;
