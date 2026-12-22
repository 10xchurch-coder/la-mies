-- 0151 · Tamaño real (Ayudas de estudio): las medidas de la Biblia al lado de cosas de hoy.
insert into public.feature_routes (route, feature) values
  ('/estudio/tamanos', 'biblia_ayudas')
on conflict (route) do update set feature = excluded.feature;
