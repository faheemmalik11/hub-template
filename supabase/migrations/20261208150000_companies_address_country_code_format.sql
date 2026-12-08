-- companies.address_country_code (added by 0109) was a free-text field with no shape check --
-- the company edit form now only offers a real ISO 3166-1 alpha-2 picker, so this constraint is
-- the backend half of that fix: nothing other than a 2-letter uppercase code can land here,
-- whichever path writes it. NOT VALID: must not retroactively break an existing row on any other
-- client's data this migration never saw.

begin;

alter table public.companies
    add constraint companies_address_country_code_format
        check (address_country_code is null or address_country_code ~ '^[A-Z]{2}$') not valid;

commit;
