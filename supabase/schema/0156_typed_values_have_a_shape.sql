begin;

create or replace function public.iban_is_valid(candidate text)
returns boolean
language plpgsql
immutable
as $$
declare
  rearranged text;
  expanded text := '';
  character text;
  remainder integer := 0;
begin
  if candidate is null or candidate !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$' then
    return false;
  end if;
  rearranged := substr(candidate, 5) || substr(candidate, 1, 4);
  foreach character in array regexp_split_to_array(rearranged, '') loop
    expanded := expanded || case when character ~ '[A-Z]' then (ascii(character) - 55)::text else character end;
  end loop;
  for position in 1..char_length(expanded) loop
    remainder := (remainder * 10 + substr(expanded, position, 1)::integer) % 97;
  end loop;
  return remainder = 1;
end;
$$;

create or replace function public.normalise_supplier_iban()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if new.source = 'human' and new.iban is not null then
    new.iban := upper(regexp_replace(new.iban, '\s', '', 'g'));
  end if;
  if new.source = 'human' and new.bic is not null then
    new.bic := upper(regexp_replace(new.bic, '\s', '', 'g'));
  end if;
  return new;
end;
$$;

drop trigger if exists supplier_bank_accounts_normalise_iban on public.supplier_bank_accounts;
create trigger supplier_bank_accounts_normalise_iban
    before insert or update on public.supplier_bank_accounts
    for each row execute function public.normalise_supplier_iban();

alter table public.supplier_bank_accounts drop constraint if exists supplier_bank_accounts_typed_iban_is_valid;
alter table public.supplier_bank_accounts
    add constraint supplier_bank_accounts_typed_iban_is_valid
    check (deleted_at is not null or source <> 'human' or public.iban_is_valid(iban));

alter table public.supplier_bank_accounts drop constraint if exists supplier_bank_accounts_typed_bic_has_a_shape;
alter table public.supplier_bank_accounts
    add constraint supplier_bank_accounts_typed_bic_has_a_shape
    check (source <> 'human' or bic is null or bic = '' or bic ~ '^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$');

alter table public.customers drop constraint if exists customers_typed_values_have_a_shape;
alter table public.customers
    add constraint customers_typed_values_have_a_shape check (
        source <> 'app' or (
            (address_zip is null or address_zip = '' or address_zip ~ '^[0-9A-Za-z -]{3,10}$')
            and (phone is null or phone = '' or phone ~ '^[0-9+()/. -]{5,30}$')
            and (tax_number is null or tax_number = '' or tax_number ~ '^[0-9A-Za-z /.-]{5,30}$')
        )
    );

alter table public.companies drop constraint if exists companies_address_zip_has_a_shape;
alter table public.companies
    add constraint companies_address_zip_has_a_shape
    check (address_zip is null or address_zip = '' or address_zip ~ '^[0-9A-Za-z -]{3,10}$');

alter table public.app_users drop constraint if exists app_users_name_not_empty;
alter table public.app_users add constraint app_users_name_not_empty check (btrim(name) <> '');
alter table public.approvers drop constraint if exists approvers_name_not_empty;
alter table public.approvers add constraint approvers_name_not_empty check (btrim(name) <> '');
alter table public.categories drop constraint if exists categories_name_not_empty;
alter table public.categories add constraint categories_name_not_empty check (btrim(name) <> '');
alter table public.companies drop constraint if exists companies_name_not_empty;
alter table public.companies add constraint companies_name_not_empty check (btrim(name) <> '');
alter table public.customers drop constraint if exists customers_name_not_empty;
alter table public.customers add constraint customers_name_not_empty check (btrim(name) <> '');
alter table public.marketplace_platforms drop constraint if exists marketplace_platforms_name_not_empty;
alter table public.marketplace_platforms add constraint marketplace_platforms_name_not_empty check (btrim(name) <> '');
alter table public.properties drop constraint if exists properties_name_not_empty;
alter table public.properties add constraint properties_name_not_empty check (btrim(name) <> '');
alter table public.roles drop constraint if exists roles_name_not_empty;
alter table public.roles add constraint roles_name_not_empty check (btrim(name) <> '');
alter table public.suppliers drop constraint if exists suppliers_name_not_empty;
alter table public.suppliers add constraint suppliers_name_not_empty check (btrim(name) <> '');

commit;
