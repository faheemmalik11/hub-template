begin;

-- The Dropbox filing-folder picker on the company edit form was shown unconditionally to every
-- client, including this one, which does not use Dropbox as a document source (its three real
-- channels are email/IMAP, manual upload, and GetMyInvoices). Gated the same way the SharePoint
-- filing picker already is, default off so no other client cloned from this template changes
-- under them when the template moves forward.
insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('sources.dropbox', 'section', 'page.document_sources', 'menu', 'Dropbox', 'Dropbox', false, 256)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

-- A new default-off permission is invisible in the admin panel to every role until explicitly
-- granted, same as sources.sharepoint's own grant. Granted to all roles so it stays off (the
-- default) but someone can switch it on later if this client ever adds a Dropbox source.
insert into public.role_permissions (role_id, permission_key)
select r.id, 'sources.dropbox' from public.roles r
on conflict do nothing;

commit;
