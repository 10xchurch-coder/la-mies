-- Más pantallas de "Ayudas de estudio" (función biblia_ayudas).
insert into public.feature_routes (route, feature) values
  ('/estudio/reyes', 'biblia_ayudas'),
  ('/estudio/tabernaculo', 'biblia_ayudas'),
  ('/estudio/fiestas', 'biblia_ayudas'),
  ('/estudio/milagros', 'biblia_ayudas'),
  ('/estudio/profecia', 'biblia_ayudas')
on conflict (route) do update set feature = excluded.feature;
