-- PROJECT DATA: what this Hub can do, and what each role may do by default.
--
-- This is the file a client replaces. The mechanism that reads it holds no keys at all and lives in
-- supabase/schema/0002_permissions.sql.
--
-- Four levels, and each one owns the level below: a module is a menu group, a page is a screen, a
-- section is a part of a screen, an action is something a person does. Switching a node off in
-- feature_settings takes its children with it.
--
-- Idempotent: every statement upserts, and none of them touches feature_settings, so re-running this
-- after adding a page never resets what a client switched off.
--
-- LABELS are what an admin reads while assigning rights. Written as plain actions, not as system
-- nouns, because the person reading them has never seen a permission model.

begin;

-- ---------------------------------------------------------------- the roles
--
-- `administers` decides who may manage people, rights and settings; `protected` marks the
-- break-glass account that cannot be assigned, deactivated or deleted. Neither is a name, so a
-- client can rename or add roles without a migration.
insert into public.roles (name, label, assignable, administers, protected, sort_order) values
  ('super_admin', 'Support',      false, true,  true,  10),
  ('admin',       'Geschäftsführung', true, true,  false, 20),
  ('supervisor',  'Freigabe',     true,  false, false, 30),
  ('assistant',   'Buchhaltung',  true,  false, false, 40)
on conflict (name) do update
   set label = excluded.label,
       assignable = excluded.assignable,
       administers = excluded.administers,
       protected = excluded.protected,
       sort_order = excluded.sort_order;

-- ------------------------------------------------------------- the modules
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, sort_order) values
  ('module.overview',   'module', null, 'menu', 'Übersicht',   'Overview',   10),
  ('module.invoices',   'module', null, 'menu', 'Rechnungen',  'Invoices',   20),
  ('module.payments',   'module', null, 'menu', 'Zahlungen',   'Payments',   30),
  ('module.master_data','module', null, 'menu', 'Stammdaten',  'Master data',40),
  ('module.rules',      'module', null, 'menu', 'Regeln',      'Rules',      50),
  ('module.taxes',      'module', null, 'menu', 'Steuern',     'Taxes',      60),
  ('module.reports',    'module', null, 'menu', 'Auswertungen','Reports',    70),
  ('module.admin',      'module', null, 'menu', 'Verwaltung',  'Administration', 80)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en, sort_order = excluded.sort_order;

-- ---------------------------------------------------------------- the pages
--
-- `locked` on the three a client must never lose: the overview they land on, their own profile, and
-- the screen where rights are administered, which is the one that could put everything else back.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, locked, sort_order) values
  ('page.overview',            'page', 'module.overview',    'menu', 'Übersicht sehen',            'See the overview',            true,  110),
  ('page.profile',             'page', 'module.overview',    'menu', 'Eigenes Profil',             'Own profile',                 true,  120),

  ('page.incoming_invoices',   'page', 'module.invoices',    'menu', 'Eingangsrechnungen sehen',   'See incoming invoices',       false, 210),
  ('page.outgoing_invoices',   'page', 'module.invoices',    'menu', 'Ausgangsrechnungen sehen',   'See outgoing invoices',       false, 220),
  ('page.manual_bookings',     'page', 'module.invoices',    'menu', 'Manuelle Buchungen',         'Manual bookings',             false, 230),
  ('page.file_naming',         'page', 'module.invoices',    'menu', 'Dateibenennung',             'File naming',                 false, 240),
  ('page.document_sources',    'page', 'module.invoices',    'menu', 'Belegquellen und Ablage',    'Document sources and filing', false, 250),

  ('page.open_items',          'page', 'module.payments',    'menu', 'Offene Posten',              'Open items',                  false, 310),
  ('page.bank_transactions',   'page', 'module.payments',    'menu', 'Banktransaktionen',          'Bank transactions',           false, 320),
  ('page.bank_accounts',       'page', 'module.payments',    'menu', 'Bankkonten',                 'Bank accounts',               false, 330),
  ('page.open_item_whitelist', 'page', 'module.payments',    'menu', 'Ausnahmen offene Posten',    'Open item exceptions',        false, 340),
  ('page.bank_settings',       'page', 'module.payments',    'menu', 'Bank-Einstellungen',         'Bank settings',               false, 350),

  ('page.suppliers',           'page', 'module.master_data', 'menu', 'Lieferanten',                'Suppliers',                   false, 410),
  ('page.customers',           'page', 'module.master_data', 'menu', 'Kunden',                     'Customers',                   false, 420),
  ('page.companies',           'page', 'module.master_data', 'menu', 'Gesellschaften',             'Companies',                   false, 430),
  ('page.properties',          'page', 'module.master_data', 'menu', 'Objekte',                    'Properties',                  false, 440),
  ('page.categories',          'page', 'module.master_data', 'menu', 'Kategorien',                 'Categories',                  false, 450),

  ('page.assignment_rules',    'page', 'module.rules',       'menu', 'Zuordnungsregeln',           'Assignment rules',            false, 510),
  ('page.approval_rules',      'page', 'module.rules',       'menu', 'Freigabe-Regeln',            'Approval rules',              false, 520),
  ('page.exclusion_rules',     'page', 'module.rules',       'menu', 'Ausschlussregeln',           'Exclusion rules',             false, 530),

  ('page.vat_rules',           'page', 'module.taxes',       'menu', 'USt-Regeln',                 'VAT rules',                   false, 610),
  ('page.tax_reserve',         'page', 'module.taxes',       'menu', 'Steuerrücklage',             'Tax reserve',                 false, 620),
  ('page.handover',            'page', 'module.taxes',       'menu', 'Übergabe an die Kanzlei',    'Handover to the accountant',  false, 630),

  ('page.reports',             'page', 'module.reports',     'menu', 'Auswertungen sehen',         'See reports',                 false, 710),

  ('page.team',                'page', 'module.admin',       'menu', 'Team und Rollen',            'Team and roles',              true,  810),
  ('page.onboarding',          'page', 'module.admin',       'menu', 'Einrichtung',                'Setup',                       false, 820),
  ('page.onboarding_tour',     'page', 'module.admin',       'menu', 'Erste Schritte',             'First steps',                 false, 825),
  ('page.notifications',       'page', 'module.admin',       'menu', 'Benachrichtigungen',         'Notifications',               false, 830),
  ('page.activity_log',        'page', 'module.admin',       'menu', 'Protokoll',                  'Activity log',                false, 840),
  ('page.trash',               'page', 'module.admin',       'menu', 'Papierkorb',                 'Trash',                       false, 850)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       locked = excluded.locked, sort_order = excluded.sort_order;

-- Pages that ship switched off, for a client whose business has them.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, locked, default_enabled, sort_order) values
  ('page.commission_deals',    'page', 'module.invoices',    'menu', 'Provisionen',                'Commissions',                 false, false, 225)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en, locked = excluded.locked,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

-- New behaviour ships off by default: a client already on this template does not gain a payments
-- screen it never asked for just because the template moved forward. Its own insert, since
-- default_enabled is not a column the block above sets for anything else.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('page.payment_file', 'page', 'module.payments', 'menu', 'Zahlungsdatei', 'Payment file', false, 360),
  ('page.account_mapping', 'page', 'module.master_data', 'menu', 'Kontenzuordnung', 'Account mapping', false, 455),
  ('page.business_lines', 'page', 'module.master_data', 'menu', 'Geschäftsbereiche', 'Business lines', false, 456)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('categories.chart_of_accounts_tab', 'section', 'page.categories', 'menu', 'Kontenrahmen', 'Chart of accounts', false, 451)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

-- ------------------------------------------------------------- the sections
--
-- Bank connections stopped being a screen when it merged into Bankkonten, but it still gates the
-- connection controls there, so it becomes a section of that page rather than a page of its own.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, sort_order) values
  ('page.bank_connections', 'section', 'page.bank_accounts', 'menu', 'Bankverbindungen', 'Bank connections', 335)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en, sort_order = excluded.sort_order;

-- Properties kept in a CRM: the list becomes the CRM's, with a sync and no manual create. Off until a
-- client has a CRM and its key in the credentials.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('properties.crm_sync', 'section', 'page.properties', 'menu', 'Objekte aus dem CRM', 'Properties from the CRM', false, 445)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

-- Broker bonuses: a broker enters the bonuses they earned and an administrator approves them. Off by
-- default; see supabase/presets/broker-role.sql.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, description_de, description_en, default_enabled, sort_order) values
  ('page.broker_bonuses', 'page', 'module.invoices', 'menu', 'Boni', 'Bonuses', null, null, false, 936),
  ('bonuses.submit', 'action', 'page.broker_bonuses', 'documents', 'Eigene Boni erfassen', 'Enter own bonuses',
   'Eigene Boni mit Datum, Art und Betrag erfassen, bis die Geschäftsführung sie prüft.',
   'Enter your own bonuses with date, type and amount until an administrator reviews them.', false, 937),
  ('bonuses.read', 'action', 'page.broker_bonuses', 'documents', 'Freigegebene Boni sehen', 'See approved bonuses',
   'Die freigegebenen und ausgezahlten Boni aller Makler lesen, zum Beispiel für die Gehaltsabrechnung. Ändern lässt sich damit nichts.',
   'Read every broker''s approved and paid bonuses, for example for payroll. It changes nothing.', false, 940),
  ('bonuses.review', 'action', 'page.broker_bonuses', 'documents', 'Boni prüfen', 'Review bonuses',
   'Die Boni aller Makler sehen, korrigieren, freigeben, ablehnen und als ausgezahlt markieren.',
   'See every broker''s bonuses, correct, approve, reject and mark them paid.', false, 938)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       description_de = excluded.description_de, description_en = excluded.description_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

-- Whether a document is assigned to a property. On everywhere; a client whose properties live in a CRM
-- and never carry costs switches it off.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('documents.property_assignment', 'section', 'page.incoming_invoices', 'documents', 'Belege Objekten zuordnen', 'Assign documents to properties', true, 215)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

-- Bonuses worked out from a sale, for an administrator to create and the broker to confirm. Off by default.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('bonuses.suggest', 'section', 'page.broker_bonuses', 'documents', 'Boni aus Verkäufen vorschlagen', 'Suggest bonuses from sales', false, 941)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

-- Referrer-tier suggestion and its credit note, on a switch of its own: a client can run the sale
-- bonuses above without this turning on too before the referrer figures and credit note form are
-- settled. Off by default.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, description_de, description_en, default_enabled, sort_order) values
  ('bonuses.suggest_referrer', 'section', 'page.broker_bonuses', 'documents',
   'Tippgeber-Boni aus Verkäufen vorschlagen', 'Suggest referrer bonuses from sales',
   'Automatische Stufen-Vorschläge und Gutschriften für Tippgeber. Erst einschalten, wenn die Werte vom Kunden bestätigt sind.',
   'Automatic tier suggestions and credit notes for referrers. Switch on only once the client has confirmed the values.',
   false, 945)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       description_de = excluded.description_de, description_en = excluded.description_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

-- A donation tied to a sale above a configured threshold. Off by default.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('donations.manage', 'section', 'page.commission_deals', 'documents', 'Spenden aus Verkäufen', 'Donations from sales', false, 942)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

-- A property the CRM marks as sold opens a deal by itself. Off by default.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('deals.from_crm', 'section', 'page.commission_deals', 'documents', 'Verkäufe aus dem CRM übernehmen', 'Open deals from CRM sales', false, 939)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('lexoffice.sync', 'section', 'page.outgoing_invoices', 'documents', 'Rechnungen an Lexoffice senden', 'Send invoices to Lexoffice', false, 221)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('lexoffice.document_sync', 'section', 'page.incoming_invoices', 'documents', 'Belege an Lexware senden', 'Send documents to Lexware', false, 216)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('lexoffice.invoice_file_fetch', 'section', 'page.outgoing_invoices', 'documents', 'PDF und Rechnungsnummer von Lexware abholen', 'Fetch PDF and invoice number from Lexware', false, 222)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('outgoing_invoices.upload', 'action', 'page.outgoing_invoices', 'documents', 'Rechnung manuell hochladen', 'Manually upload an invoice', true, 223)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('outgoing_invoices.accounting_check', 'action', 'page.outgoing_invoices', 'documents', 'Rechnung als geprüft markieren', 'Mark an invoice as checked', true, 224)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('outgoing_invoices.sharepoint_filing', 'section', 'page.outgoing_invoices', 'documents', 'Kopie in SharePoint ablegen', 'File a copy to SharePoint', false, 226)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('overview.run_now_button', 'section', 'page.overview', 'menu', 'Knopf Dokumentenabruf starten', 'Start document retrieval button', false, 115)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('outgoing_invoices.simple_list', 'section', 'page.outgoing_invoices', 'documents', 'Einfache Ausgangsrechnungs-Liste', 'Simple outgoing invoices list', false, 227)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('outgoing_invoices.lexoffice_tab', 'section', 'page.outgoing_invoices', 'documents', 'Lexoffice-Reiter je Gesellschaft', 'Lexoffice tab for each company', false, 228)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('outgoing_invoices.create_draft', 'section', 'page.outgoing_invoices', 'documents', 'Rechnungsentwurf in Lexoffice anlegen', 'Create a draft invoice in Lexoffice', false, 229)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('reports.unmatched_receipts_warning', 'section', 'page.reports', 'reports', 'Hinweis auf Belege ohne Zahlung', 'Warning for receipts without a payment', false, 716)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('reports.result_subtotal_cards', 'section', 'page.reports', 'reports', 'Weitere Ergebniskarten', 'More result cards', false, 717)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('reports.materials_single_line', 'section', 'page.reports', 'reports', 'Material und Waren als eine Zeile', 'Materials and goods as one line', false, 718),
  ('reports.neutral_area_table', 'section', 'page.reports', 'reports', 'Tabelle für weitere Erträge, neutralen Bereich und Steuern', 'Table for other income, neutral area and taxes', false, 719)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('lexoffice.company_keys', 'action', 'page.outgoing_invoices', 'documents', 'Lexoffice-Schlüssel je Gesellschaft verwalten', 'Manage Lexoffice keys for each company', false, 232)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('documents.sharepoint_filing', 'section', 'page.incoming_invoices', 'documents', 'Ablage erneut versuchen', 'Retry filing', false, 218)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('lexoffice.webhook', 'section', 'page.incoming_invoices', 'documents', 'Zahlungen sofort von Lexware übernehmen', 'Take payments from Lexware straight away', false, 217)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('propstack.payment_due_date_sync', 'section', 'page.commission_deals', 'documents', 'Zahlungsziel an PropStack zurückmelden', 'Send the payment due date back to PropStack', false, 940)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('propstack.deal_values_sync', 'section', 'page.commission_deals', 'documents', 'Kaufpreis, Notartermin und Courtage an PropStack zurückmelden', 'Send the purchase price, notary date and commission rates back to PropStack', false, 941),
  ('propstack.unmaintained_fields', 'section', 'page.commission_deals', 'documents', 'Auf nicht gepflegte PropStack-Felder hinweisen', 'Point at PropStack fields that are not maintained', false, 942),
  ('page.unmaintained_fields', 'page', 'module.invoices', 'menu', 'Nicht gepflegte Felder', 'Fields that are not maintained', false, 943)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

-- A broker entering their own commissions, for an administrator to review and approve. Held by no role
-- until a client gives it to one; see supabase/presets/broker-role.sql.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, description_de, description_en, default_enabled, sort_order) values
  ('deals.submit', 'action', 'page.commission_deals', 'documents', 'Eigene Provisionen erfassen', 'Enter own commissions',
   'Verkäufe auf den eigenen Objekten anlegen und bearbeiten, bis die Geschäftsführung sie freigibt. Freigeben lässt sich damit nichts.',
   'Create and edit deals on your own properties until an administrator approves them. It approves nothing.', false, 935)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       description_de = excluded.description_de, description_en = excluded.description_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

-- Per-agent closings, volume, commission and bonuses, this year vs. last. Off by default; the
-- section switch shows the tab at all, the action decides every agent vs. only the viewer's own.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, description_de, description_en, default_enabled, sort_order) values
  ('deals.report', 'section', 'page.commission_deals', 'documents', 'Auswertung', 'Reporting',
   'Eine Übersicht je Makler mit Abschlüssen, Volumen, Provision und Boni im Vorjahresvergleich.',
   'A per-agent overview of closings, volume, commission and bonuses, compared with the previous year.', false, 943),
  ('deals.report_all', 'action', 'page.commission_deals', 'documents', 'Auswertung aller Makler sehen', 'See every agent''s reporting',
   'In der Auswertung alle Makler im Vergleich sehen, nicht nur die eigenen Zahlen.',
   'See every agent compared in the reporting tab, not only your own figures.', false, 944)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       description_de = excluded.description_de, description_en = excluded.description_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

-- What a deal is worth, shown to a role that already opens deals but should not see what they earn
-- the agency or the agent. On wherever the page itself is, since it narrows an existing screen
-- rather than switching on a new one.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, description_de, description_en, sort_order) values
  ('deals.commission_read', 'action', 'page.commission_deals', 'documents', 'Provisionsbeträge sehen', 'See commission amounts',
   'Die Provisions- und Gewinnzahlen eines Verkaufs sehen, nicht nur die übrigen Angaben.',
   'See the commission and profit figures on a deal, not only its other details.', 936)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       description_de = excluded.description_de, description_en = excluded.description_en,
       sort_order = excluded.sort_order;

-- The company's own revenue and profit, on the reports screen and the overview cards, shown to a
-- role that already does the bookkeeping but should not see what the agency takes in or keeps.
-- Costs stay visible either way: that half is the bookkeeping itself.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, description_de, description_en, sort_order) values
  ('reports.revenue_read', 'action', 'page.reports', 'reports', 'Umsatz und Ergebnis sehen', 'See revenue and result',
   'Umsatz, Rohertrag und Betriebsergebnis in der Auswertung und auf der Übersicht sehen, nicht nur die Kosten.',
   'See revenue, gross profit and the operating result in reports and on the overview, not only the cost side.', 715)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       description_de = excluded.description_de, description_en = excluded.description_en,
       sort_order = excluded.sort_order;

-- -------------------------------------------------------------- the actions
--
-- The ten area capabilities the schema's own policies ask for are declared here, because a policy
-- that names a key nobody granted denies everyone. See the contract at the top of 0010_access.sql.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, description_de, description_en, sort_order) values
  ('users.read',        'action', 'page.team',              'access', 'Team sehen', 'See the team',
   'Die Personen und ihre Rollen ansehen, ohne sie zu ändern.',
   'See who is on the team and what they may do, without changing it.', 910),

  ('documents.read',    'action', 'page.incoming_invoices', 'documents', 'Belege sehen', 'See documents',
   'Alle erfassten Belege und alles, was daran hängt.',
   'Every captured document and everything attached to it.', 920),
  ('documents.write',   'action', 'page.incoming_invoices', 'documents', 'Belege bearbeiten', 'Edit documents',
   'Felder korrigieren, Notizen setzen, einen Beleg zuordnen.',
   'Correct fields, set notes, assign a document.', 930),
  ('invoices.approve',  'action', 'page.incoming_invoices', 'approval', 'Freigeben', 'Approve',
   'Einen Beleg zur Zahlung freigeben oder mit Rückfrage zurückgeben.',
   'Approve a document for payment, or send it back with a query.', 940),
  ('invoices.approve_final', 'action', 'page.incoming_invoices', 'approval', 'Endgültig freigeben', 'Give the final approval',
   'Den letzten Freigabeschritt. Erst danach kann gezahlt werden.',
   'The last approval step. Only after it can anything be paid.', 950),
  ('invoices.override_workflow', 'action', 'page.incoming_invoices', 'approval', 'Status von Hand setzen', 'Set a status by hand',
   'Jeden Schritt direkt setzen, an den Freigaberechten vorbei.',
   'Set any step directly, bypassing the approval rights.', 960),

  ('master_data.read',  'action', 'page.suppliers',         'master_data', 'Stammdaten sehen', 'See master data',
   'Lieferanten, Kunden, Gesellschaften, Objekte, Kategorien.',
   'Suppliers, customers, companies, properties, categories.', 970),
  ('master_data.write', 'action', 'page.suppliers',         'master_data', 'Stammdaten pflegen', 'Maintain master data',
   'Anlegen und ändern, eine Bankverbindung bestätigen.',
   'Create and change them, and confirm a bank account.', 980),

  ('bank.read',         'action', 'page.bank_transactions', 'bank', 'Bank sehen', 'See the bank',
   'Konten, Umsätze und ihren Abgleich.',
   'Accounts, transactions and how they are reconciled.', 990),
  ('bank.write',        'action', 'page.bank_transactions', 'bank', 'Abgleichen', 'Reconcile',
   'Umsätze zuordnen, ignorieren oder als belegfrei kennzeichnen.',
   'Match transactions, ignore them, or mark one as needing no document.', 1000),
  ('payments.write',    'action', 'page.open_items',        'bank', 'Zahlung auslösen', 'Raise a payment',
   'Eine Überweisung aus einem freigegebenen Beleg erzeugen.',
   'Create a transfer from an approved document.', 1010),

  ('rules.write',       'action', 'page.assignment_rules',  'rules', 'Regeln ändern', 'Change the rules',
   'Zuordnung, Freigabe und Übergabe: was automatisch passieren soll.',
   'Assignment, approval and handover: what should happen by itself.', 1020),
  ('settings.manage',   'action', 'page.onboarding',        'settings', 'Einrichtung ändern', 'Change the setup',
   'Belegquellen, Ablage, Dateinamen, Benachrichtigungen.',
   'Document sources, filing, file names, notifications.', 1030)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       description_de = excluded.description_de, description_en = excluded.description_en,
       sort_order = excluded.sort_order;

-- ------------------------------------------------------- what a role means
--
-- Presets, not laws: an admin edits these on the Rollen tab afterwards. `user_permissions` is what
-- deviates from them for one person, in either direction.

-- Everyone signed in sees the menu they can use, so every role gets every module, page and section
-- by default. What they may DO is the action rows below, and that is where the roles differ.
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
  from public.roles r
  cross join public.permissions p
 where p.kind in ('module', 'page', 'section')
   and not (p.key in ('page.team', 'page.bank_connections', 'page.activity_log', 'page.trash')
            and not r.administers)
on conflict do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, k
  from public.roles r
  cross join lateral (
    select unnest(
      case
        when r.administers then array[
          'users.read', 'documents.read', 'documents.write',
          'invoices.approve', 'invoices.approve_final', 'invoices.override_workflow',
          'master_data.read', 'master_data.write',
          'bank.read', 'bank.write', 'payments.write',
          'rules.write', 'settings.manage', 'lexoffice.company_keys', 'bonuses.review', 'bonuses.suggest',
          'deals.report_all', 'deals.commission_read', 'reports.revenue_read']
        when r.name = 'supervisor' then array[
          'documents.read', 'documents.write',
          'invoices.approve', 'invoices.approve_final',
          'master_data.read', 'bank.read', 'bank.write', 'payments.write']
        else array[
          'documents.read', 'documents.write', 'invoices.approve',
          'master_data.read', 'master_data.write', 'bank.read', 'bank.write']
      end
    )
  ) as caps(k)
 where exists (select 1 from public.permissions p where p.key = caps.k)
on conflict do nothing;

-- Every other role that already works deals directly keeps seeing what they are worth; a role built
-- to book the figures rather than earn or approve them does not get this by name.
insert into public.role_permissions (role_id, permission_key)
select r.id, 'deals.commission_read' from public.roles r
 where not r.administers
   and r.name in ('supervisor', 'broker', 'assistant', 'tax_advisor', 'managing_director')
on conflict do nothing;

-- Same split, for the company's own revenue and result: every role that already works deals or
-- approves money keeps seeing it, a role built to book the figures does not get it by name.
insert into public.role_permissions (role_id, permission_key)
select r.id, 'reports.revenue_read' from public.roles r
 where not r.administers
   and r.name in ('supervisor', 'broker', 'assistant', 'tax_advisor', 'managing_director')
on conflict do nothing;


-- ------------------------------------------------------- what runs on a timer
--
-- Project data, because every client runs a different set. All OFF: a clone that is not finished
-- being set up must not start calling out, and the vault has no keys yet anyway.
--
-- A client that needs a job the template does not list adds a row. It does not need a migration,
-- and the Edge Function it names is deployed like any other.
--
-- purge_stale_demo_data is the one exception, enabled here unlike every row around it: a
-- sql_function job calls a Postgres function directly (run_scheduled_job(), 0080), with no vault
-- credential to resolve and no external host to call out to, so the "all off" reasoning above does
-- not apply to it. There is no client who would want abandoned practice data kept forever -- see
-- 0046_purge_demo_data.sql.
insert into public.scheduled_jobs (key, sql_function, schedule, enabled, description) values
  ('overdue_payments', 'public.notify_overdue_payments', '0 6 * * *', false,
   'Tells administrators which commission invoices are past the moment the money was expected. Daily at 6am.'),
  ('purge_stale_demo_data', 'public.purge_stale_demo_data', '0 3 * * *', true,
   'Removes practice data nobody came back to. Daily at 3am.')
on conflict (key) do update
   set sql_function = excluded.sql_function, schedule = excluded.schedule,
       description = excluded.description;

insert into public.scheduled_jobs (key, edge_function, schedule, enabled, description) values
  ('ingest', 'ingest', '0 * * * *', false,
   'Reads the document sources and files what arrived. Hourly.'),
  ('bank_sync', 'bank-sync', '7 * * * *', false,
   'Fetches bank transactions. Seven minutes past the hour, so it does not collide with the ingest.'),
  ('notify_dispatch', 'notify-dispatch', '*/15 * * * *', false,
   'Sends the notifications that are waiting. Every fifteen minutes.'),
  ('propstack_sync', 'propstack-sync', '0 * * * *', false,
   'Pulls the properties from the CRM and links brokers to their accounts. Hourly.'),
  ('payment_due_date_reminder', 'payment-due-date-reminder', '0 6 * * *', false,
   'Reminds administrators about a deal whose property still has no payment due date, once the configured number of days after the notary date has passed. Daily at 6am.'),
  ('unmaintained_crm_fields_reminder', 'unmaintained-crm-fields-reminder', '0 7 * * 1', false,
   'Reminds administrators about sales whose property is missing the realised price, the sale date or either commission rate. Mondays at 7am.'),
  ('lexoffice_payment_sync', 'lexoffice-payment-sync', '*/15 * * * *', false,
   'Reads payment status back from Lexware and marks a document or commission invoice paid once it is settled there. Every fifteen minutes.'),
  ('lexoffice_company_sync_daily', 'lexoffice-company-sync', '0 3 * * *', false,
   'Reads invoices and customers from Lexoffice for every company that has it switched on, and writes one log row per company. Daily at 3am.')
on conflict (key) do update
   set edge_function = excluded.edge_function,
       description = excluded.description;


-- ------------------------------------------------ what needs what
--
-- Containment is already in parent_key. These are the dependencies that cross the tree, and they
-- are the ones a client trips over: switch banking off and open items becomes a list that can only
-- ever be empty, because an open item is a document the bank has not covered.
insert into public.feature_requirements (feature_key, requires_key) values
  ('page.open_items',        'module.payments'),
  ('page.open_items',        'page.incoming_invoices'),
  ('bank.write',             'bank.read'),
  ('payments.write',         'bank.read'),
  ('payments.write',         'invoices.approve_final'),
  ('page.handover',          'page.incoming_invoices'),
  ('page.manual_bookings',   'page.categories'),
  ('page.assignment_rules',  'page.categories'),
  ('page.account_mapping',   'page.categories'),
  ('documents.write',        'documents.read'),
  ('master_data.write',      'master_data.read'),
  ('invoices.approve_final', 'invoices.approve'),
  ('page.broker_bonuses',    'page.commission_deals')
on conflict do nothing;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('page.data_export', 'page', 'module.admin', 'menu', 'Datenexport', 'Data export', false, 845)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('page.confidence_thresholds', 'page', 'module.admin', 'menu', 'Erkennungsschwellen', 'Confidence thresholds', false, 860)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('page.document_types', 'page', 'module.master_data', 'menu', 'Belegarten', 'Document types', false, 455)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('page.document_intake_log', 'page', 'module.invoices', 'menu', 'Posteingangs-Protokoll', 'Document intake log', false, 215)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('sources.sharepoint', 'section', 'page.document_sources', 'menu', 'SharePoint', 'SharePoint', false, 255)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('sources.dropbox', 'section', 'page.document_sources', 'menu', 'Dropbox', 'Dropbox', false, 256)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('sources.filing_destination', 'section', 'page.document_sources', 'menu', 'Ablageziel', 'Filing destination', false, 257)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('documents.voice_dictation', 'section', 'page.incoming_invoices', 'menu', 'Dokument diktieren', 'Voice dictation', false, 215)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

-- On by default: the microphone already existed for every client before it had a key of its own,
-- so a client who never switches it keeps it. Needs ELEVENLABS_API_KEY in that client's
-- credentials; switch it off for a client who has none.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('documents.voice_search', 'section', 'page.incoming_invoices', 'menu', 'Frage diktieren', 'Voice question', true, 216)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('page.invoice_settings', 'page', 'module.invoices', 'menu', 'Rechnungsvorgaben', 'Invoice defaults', false, 245)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

update public.permissions
   set shown_in_admin_panel = false
 where kind = 'action';

-- Loud rather than silently empty: a project whose roles are named differently would insert nothing
-- above, and every screen would be locked for everyone with no clue why.
do $$
declare
    v_roles int;
    v_grants int;
begin
    select count(*) into v_roles from public.roles;
    select count(*) into v_grants from public.role_permissions;
    if v_roles = 0 or v_grants = 0 then
        raise exception 'catalogue seeded % roles and % grants; the app would be locked for everyone',
            v_roles, v_grants;
    end if;
end
$$;

commit;
