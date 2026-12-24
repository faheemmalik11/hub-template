begin;

insert into public.permissions (key, kind, parent_key, category, label_de, label_en, default_enabled, sort_order) values
  ('reports.materials_single_line', 'section', 'page.reports', 'reports', 'Material und Waren als eine Zeile', 'Materials and goods as one line', false, 718),
  ('reports.neutral_area_table', 'section', 'page.reports', 'reports', 'Tabelle für weitere Erträge, neutralen Bereich und Steuern', 'Table for other income, neutral area and taxes', false, 719)
on conflict (key) do update
   set kind = excluded.kind, parent_key = excluded.parent_key, category = excluded.category,
       label_de = excluded.label_de, label_en = excluded.label_en,
       default_enabled = excluded.default_enabled, sort_order = excluded.sort_order;

insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
  from public.roles r
  cross join (values ('reports.materials_single_line'), ('reports.neutral_area_table')) as p(key)
on conflict do nothing;

commit;
