begin;

alter table public.supplier_bank_accounts drop constraint if exists supplier_bank_accounts_typed_iban_is_valid;
alter table public.supplier_bank_accounts
    add constraint supplier_bank_accounts_typed_iban_is_valid
    check (deleted_at is not null or source <> 'human' or public.iban_is_valid(iban));

commit;
