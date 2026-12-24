begin;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('overview.run_now_button', 'section', 'page.overview', 'menu', 'Knopf Dokumentenabruf starten', 'Start document retrieval button', false, 115)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.role_permissions (role_id, permission_key)
select r.id, 'overview.run_now_button' from public.roles r
on conflict do nothing;

commit;
