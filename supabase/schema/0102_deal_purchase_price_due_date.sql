-- Fabian's 23 November message lists the purchase-price due date as a fifth required field
-- alongside realised price, sale date and the two commission rates. Unlike those four, PropStack
-- has no field anywhere for this (checked live, every custom-field category) -- it is entered by
-- hand on the deal, the same way a deal's own note already is.

begin;

alter table public.deals
    add column if not exists purchase_price_due_date date;

comment on column public.deals.purchase_price_due_date is
    'When the buyer''s payment of the purchase price itself falls due (Kaufpreisfälligkeit), '
    'entered by hand. Null means no fixed date yet, not unknown.';

commit;
