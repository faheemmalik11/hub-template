-- Lexware's invoice API accepts title/introduction/remark alongside the line items; the Hub's own
-- payload never set them, so a commission invoice carries no text beyond "Maklerprovision: <property>".
-- The wording a buyer or seller actually reads is a client's own call, not something to invent here, so
-- these three ship as empty templates: a client fills them in from the invoice settings screen, with
-- {{property}}, {{deal_side}} and {{notary_date}} filled in by lexoffice-invoice-push when the invoice
-- is built. An empty template sends nothing for that field, same as today.

begin;

alter table public.invoice_settings
    add column if not exists invoice_title_template text not null default '',
    add column if not exists invoice_introduction_template text not null default '',
    add column if not exists invoice_remark_template text not null default '';

comment on column public.invoice_settings.invoice_title_template is
    'Template for Lexware''s invoice title field. Placeholders: {{property}}, {{deal_side}}, '
    '{{notary_date}}. Empty means the field is left out of the invoice.';
comment on column public.invoice_settings.invoice_introduction_template is
    'Template for Lexware''s invoice introduction field (documented by Lexware, not yet proven '
    'against the live API). Same placeholders as invoice_title_template.';
comment on column public.invoice_settings.invoice_remark_template is
    'Template for Lexware''s invoice remark field (documented by Lexware, not yet proven against '
    'the live API). Same placeholders as invoice_title_template.';

commit;
