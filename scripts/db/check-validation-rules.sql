begin;

create temp table rule_results (name text, passed boolean) on commit drop;

create function pg_temp.expect_refused(rule_name text, statement text) returns void
language plpgsql as $$
begin
  begin
    execute statement;
    insert into rule_results values (rule_name, false);
  exception when check_violation or not_null_violation then
    insert into rule_results values (rule_name, true);
  end;
end;
$$;

create function pg_temp.expect_accepted(rule_name text, statement text) returns void
language plpgsql as $$
begin
  begin
    execute statement;
    insert into rule_results values (rule_name, true);
  exception when others then
    insert into rule_results values (rule_name, false);
  end;
end;
$$;

create function pg_temp.expect_value(rule_name text, query text, expected text) returns void
language plpgsql as $$
declare actual text;
begin
  execute query into actual;
  insert into rule_results values (rule_name, actual is not distinct from expected);
end;
$$;

select pg_temp.expect_value('iban checksum accepts a real iban', $q$select public.iban_is_valid('DE89370400440532013000')::text$q$, 'true');
select pg_temp.expect_value('iban checksum refuses a wrong digit', $q$select public.iban_is_valid('DE89370400440532013001')::text$q$, 'false');
select pg_temp.expect_value('iban checksum refuses lower case', $q$select public.iban_is_valid('de89370400440532013000')::text$q$, 'false');
select pg_temp.expect_value('iban checksum refuses null', $q$select coalesce(public.iban_is_valid(null)::text, 'false')$q$, 'false');

select pg_temp.expect_refused('invoice settings unit name only spaces', $q$update public.invoice_settings set invoice_unit_name = '   '$q$);
select pg_temp.expect_refused('invoice settings label over 100', $q$update public.invoice_settings set invoice_fallback_label = repeat('x', 101)$q$);
select pg_temp.expect_accepted('invoice settings label of exactly 100', $q$update public.invoice_settings set invoice_fallback_label = repeat('x', 100)$q$);
select pg_temp.expect_accepted('invoice settings padding is trimmed', $q$update public.invoice_settings set invoice_unit_name = '  Pauschal  '$q$);
select pg_temp.expect_value('invoice settings trimmed value', $q$select invoice_unit_name from public.invoice_settings$q$, 'Pauschal');

select pg_temp.expect_refused('mail template subject with line break', $q$update public.invoice_mail_templates set subject = E'a\nb' where id = (select id from public.invoice_mail_templates limit 1)$q$);
select pg_temp.expect_refused('mail template subject only spaces', $q$update public.invoice_mail_templates set subject = '   ' where id = (select id from public.invoice_mail_templates limit 1)$q$);
select pg_temp.expect_refused('mail template body over 10000', $q$update public.invoice_mail_templates set body = repeat('x', 10001) where id = (select id from public.invoice_mail_templates limit 1)$q$);
select pg_temp.expect_refused('kind label bad shape', $q$insert into public.invoice_kind_labels (kind, label) values ('Bad Kind', 'x')$q$);
select pg_temp.expect_refused('kind label over 100', $q$insert into public.invoice_kind_labels (kind, label) values ('long_kind', repeat('x', 101))$q$);

select pg_temp.expect_refused('supplier name only spaces', $q$update public.suppliers set name = '   ' where id = (select id from public.suppliers limit 1)$q$);
select pg_temp.expect_refused('supplier name over 200', $q$update public.suppliers set name = repeat('x', 201) where id = (select id from public.suppliers limit 1)$q$);
select pg_temp.expect_accepted('supplier name padded past 200 is trimmed first', $q$update public.suppliers set name = repeat(' ', 50) || repeat('x', 200) where id = (select id from public.suppliers limit 1)$q$);
select pg_temp.expect_refused('supplier phone over 50', $q$update public.suppliers set phone = repeat('1', 51) where id = (select id from public.suppliers limit 1)$q$);
select pg_temp.expect_accepted('supplier phone null stays null', $q$update public.suppliers set phone = null where id = (select id from public.suppliers limit 1)$q$);

select pg_temp.expect_refused('customer typed in the hub: bad postcode', $q$update public.customers set address_zip = '12' where id = (select id from public.customers where source = 'app' limit 1)$q$);
select pg_temp.expect_refused('customer typed in the hub: bad phone', $q$update public.customers set phone = 'abc' where id = (select id from public.customers where source = 'app' limit 1)$q$);
select pg_temp.expect_refused('customer typed in the hub: bad tax number', $q$update public.customers set tax_number = 'x' where id = (select id from public.customers where source = 'app' limit 1)$q$);
select pg_temp.expect_accepted('customer typed in the hub: good values', $q$update public.customers set address_zip = '20095', phone = '+49 40 123456', tax_number = '12/345/67890' where id = (select id from public.customers where source = 'app' limit 1)$q$);
select pg_temp.expect_accepted('customer from the crm is not held to the shape rule', $q$update public.customers set address_zip = 'x@y', phone = 'abc' where id = (select id from public.customers where source = 'crm' limit 1)$q$);
select pg_temp.expect_refused('customer name only spaces', $q$update public.customers set name = '  ' where id = (select id from public.customers limit 1)$q$);
select pg_temp.expect_refused('company bad postcode', $q$update public.companies set address_zip = 'ab' where id = (select id from public.companies limit 1)$q$);
select pg_temp.expect_refused('property name only spaces', $q$update public.properties set name = ' ' where id = (select id from public.properties limit 1)$q$);
select pg_temp.expect_refused('role name only spaces', $q$update public.roles set name = ' ' where id = (select id from public.roles limit 1)$q$);

select pg_temp.expect_accepted('typed iban with spaces and lower case is normalised', $q$insert into public.supplier_bank_accounts (supplier_id, iban, source, is_payable) values ((select id from public.suppliers limit 1), 'de89 3704 0044 0532 0130 00', 'human', true)$q$);
select pg_temp.expect_value('typed iban stored compact and upper case', $q$select iban from public.supplier_bank_accounts where source = 'human' and iban like 'DE893704%' order by created_at desc limit 1$q$, 'DE89370400440532013000');
select pg_temp.expect_refused('typed iban with a wrong checksum', $q$insert into public.supplier_bank_accounts (supplier_id, iban, source, is_payable) values ((select id from public.suppliers limit 1), 'DE89370400440532013001', 'human', true)$q$);
select pg_temp.expect_refused('typed bic with a wrong shape', $q$insert into public.supplier_bank_accounts (supplier_id, iban, bic, source, is_payable) values ((select id from public.suppliers limit 1), 'DE89370400440532013000', 'XYZ', 'human', true)$q$);
select pg_temp.expect_accepted('typed bic is normalised', $q$insert into public.supplier_bank_accounts (supplier_id, iban, bic, source, is_payable) values ((select id from public.suppliers limit 1), 'GB82WEST12345698765432', 'cobadeffxxx', 'human', true)$q$);
select pg_temp.expect_value('typed bic stored upper case', $q$select bic from public.supplier_bank_accounts where iban = 'GB82WEST12345698765432' and source = 'human'$q$, 'COBADEFFXXX');

select pg_temp.expect_refused('deal note over 2000', $q$update public.deals set note = repeat('x', 2001) where id = (select id from public.deals limit 1)$q$);
select pg_temp.expect_accepted('deal note padding is trimmed', $q$update public.deals set note = '  kept  ' where id = (select id from public.deals limit 1)$q$);
select pg_temp.expect_value('deal note trimmed value', $q$select note from public.deals where note = 'kept'$q$, 'kept');
select pg_temp.expect_refused('deal property label over 300', $q$update public.deals set property_label = repeat('x', 301) where id = (select id from public.deals limit 1)$q$);
select pg_temp.expect_refused('customer email over 254', $q$update public.customers set email = repeat('a', 250) || '@b.de' where id = (select id from public.customers limit 1)$q$);
select pg_temp.expect_refused('supplier email over 254', $q$update public.suppliers set email = repeat('a', 250) || '@b.de' where id = (select id from public.suppliers limit 1)$q$);
select pg_temp.expect_refused('vat rate note over 2000', $q$update public.vat_rates set note = repeat('x', 2001) where ctid = (select ctid from public.vat_rates limit 1)$q$);
select pg_temp.expect_refused('marketplace contact over 200', $q$update public.marketplace_platforms set collective_contact_name = repeat('x', 201) where id = (select id from public.marketplace_platforms limit 1)$q$);

do $$
declare
  failed text;
  total integer;
begin
  select count(*) into total from rule_results;
  select string_agg(name, '; ') into failed from rule_results where not passed;
  if failed is not null then
    raise exception 'validation rules failed (% of %): %', (select count(*) from rule_results where not passed), total, failed;
  end if;
  raise notice 'all % validation rules hold', total;
end;
$$;

rollback;
