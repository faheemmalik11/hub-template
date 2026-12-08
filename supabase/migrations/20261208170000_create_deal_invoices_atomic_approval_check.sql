-- create_deal_invoices read the deal's status, inserted its invoices, then updated the status --
-- three separate steps with no lock between the read and the write. Two near-simultaneous calls
-- for the SAME deal (two tabs, or a client retry racing the original click) could both read
-- "approved" before either committed, both insert a full set of commission invoices, and both get
-- auto-pushed to Lexware: two real, valid duplicate invoices for one commission, nothing to catch
-- it after the fact. `for update` on the initial select locks that one row for the rest of this
-- transaction -- a second concurrent call blocks on the same select until the first call commits,
-- then re-reads the now-'invoiced' status and hits the existing "is not approved" check itself.
-- One extra clause, no restructuring, locks nothing beyond the single row actually at risk.

begin;

CREATE OR REPLACE FUNCTION public.create_deal_invoices(p_deal_id uuid, p_invoices jsonb)
    RETURNS SETOF public.outgoing_invoices
    LANGUAGE plpgsql SECURITY INVOKER
    SET search_path TO 'public'
    AS $$
declare
  v_deal public.deals;
  v_invoice_date date;
  v_property_due_date date;
  v_buyer_payment_term_days integer;
  v_item jsonb;
  v_side text;
  v_due_date date;
begin
  select * into v_deal from public.deals where id = p_deal_id and deleted_at is null for update;
  if not found then
    raise exception 'create_deal_invoices: deal % not found', p_deal_id;
  end if;
  if v_deal.status <> 'approved' then
    raise exception 'create_deal_invoices: deal % is not approved', p_deal_id
      using errcode = 'check_violation';
  end if;

  select p.payment_due_date into v_property_due_date
    from public.properties p where p.id = v_deal.property_id;

  select buyer_payment_term_days into v_buyer_payment_term_days
    from public.invoice_settings where id = true;

  v_invoice_date := coalesce(v_deal.notarised_on, current_date);

  for v_item in select * from jsonb_array_elements(p_invoices) loop
    select ds.side into v_side
      from public.deal_parties dp
      join public.deal_sides ds on ds.id = dp.deal_side_id
      where dp.id = (v_item ->> 'deal_party_id')::uuid;

    v_due_date := case
      when v_side = 'buyer' and v_buyer_payment_term_days is not null
        then v_invoice_date + v_buyer_payment_term_days
      else v_property_due_date
    end;

    insert into public.outgoing_invoices (
      company_id, customer_id, deal_party_id, kind, deal_id,
      status, invoice_date, due_date, amount_net, amount_gross
    ) values (
      v_deal.company_id,
      (v_item ->> 'customer_id')::uuid,
      (v_item ->> 'deal_party_id')::uuid,
      'commission',
      p_deal_id,
      'draft',
      v_invoice_date,
      v_due_date,
      (v_item ->> 'amount_net')::numeric,
      (v_item ->> 'amount_gross')::numeric
    );
  end loop;

  update public.deals set status = 'invoiced' where id = p_deal_id;

  return query select * from public.outgoing_invoices
    where deal_id = p_deal_id and kind = 'commission';
end;
$$;

REVOKE ALL ON FUNCTION public.create_deal_invoices(uuid, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_deal_invoices(uuid, jsonb) TO authenticated;

commit;
