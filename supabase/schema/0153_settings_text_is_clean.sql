begin;

alter table public.invoice_settings
    drop constraint if exists invoice_settings_text_not_too_long;
alter table public.invoice_kind_labels
    drop constraint if exists invoice_kind_labels_label_not_too_long;
alter table public.invoice_mail_templates
    drop constraint if exists invoice_mail_templates_text_is_usable;

create or replace function public.clean_invoice_settings_text()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  new.invoice_fallback_label := btrim(new.invoice_fallback_label);
  new.invoice_unit_name := btrim(new.invoice_unit_name);
  new.default_payment_method := btrim(new.default_payment_method);
  new.document_fallback_label := btrim(new.document_fallback_label);
  new.payment_term_label_buyer := btrim(new.payment_term_label_buyer);
  new.payment_term_label_seller := btrim(new.payment_term_label_seller);
  new.payment_term_label_template := btrim(new.payment_term_label_template);
  new.invoice_title_template := btrim(new.invoice_title_template);
  new.invoice_introduction_template := btrim(new.invoice_introduction_template);
  new.invoice_remark_template := btrim(new.invoice_remark_template);
  if public.is_person_editing() then
    new.updated_by := coalesce(nullif(auth.jwt() ->> 'email', ''), new.updated_by);
  end if;
  return new;
end;
$$;

create or replace function public.clean_invoice_kind_label_text()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  new.label := btrim(new.label);
  if public.is_person_editing() then
    new.updated_by := coalesce(nullif(auth.jwt() ->> 'email', ''), new.updated_by);
  end if;
  return new;
end;
$$;

create or replace function public.clean_invoice_mail_template_text()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  new.name := btrim(new.name);
  new.subject := btrim(new.subject);
  new.body := btrim(new.body);
  return new;
end;
$$;

drop trigger if exists invoice_settings_clean_text on public.invoice_settings;
create trigger invoice_settings_clean_text
    before insert or update on public.invoice_settings
    for each row execute function public.clean_invoice_settings_text();

drop trigger if exists invoice_kind_labels_clean_text on public.invoice_kind_labels;
create trigger invoice_kind_labels_clean_text
    before insert or update on public.invoice_kind_labels
    for each row execute function public.clean_invoice_kind_label_text();

drop trigger if exists invoice_mail_templates_clean_text on public.invoice_mail_templates;
create trigger invoice_mail_templates_clean_text
    before insert or update on public.invoice_mail_templates
    for each row execute function public.clean_invoice_mail_template_text();

alter table public.invoice_settings
    add constraint invoice_settings_text_not_too_long check (
        char_length(invoice_fallback_label) <= 100
        and char_length(invoice_unit_name) <= 50
        and char_length(default_payment_method) <= 100
        and char_length(document_fallback_label) <= 100
        and char_length(payment_term_label_buyer) <= 300
        and char_length(payment_term_label_seller) <= 300
        and char_length(payment_term_label_template) <= 300
        and char_length(invoice_title_template) <= 200
        and char_length(invoice_introduction_template) <= 2000
        and char_length(invoice_remark_template) <= 2000
    );

alter table public.invoice_kind_labels
    add constraint invoice_kind_labels_label_not_too_long check (char_length(label) <= 100);

alter table public.invoice_mail_templates
    add constraint invoice_mail_templates_text_is_usable check (
        name <> '' and char_length(name) <= 100
        and subject <> '' and char_length(subject) <= 200 and subject !~ E'[\\r\\n]'
        and body <> '' and char_length(body) <= 10000
    );

commit;
