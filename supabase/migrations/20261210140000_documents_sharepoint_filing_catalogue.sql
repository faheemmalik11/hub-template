begin;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('documents.sharepoint_filing', 'section', 'page.incoming_invoices', 'documents', 'Ablage erneut versuchen', 'Retry filing', false, 218)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

commit;

do $$
begin
  if not exists (select 1 from public.permissions where key = 'documents.sharepoint_filing') then
    raise exception '20261210140000 self-check FAILED: documents.sharepoint_filing permission row is missing';
  end if;
  raise notice '20261210140000 ok: documents.sharepoint_filing permission row in place';
end $$;
