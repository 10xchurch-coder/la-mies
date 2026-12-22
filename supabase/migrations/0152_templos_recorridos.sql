-- 0152 · Ayudas de estudio: los templos en 3D y los recorridos por los Evangelios.
insert into public.feature_routes (route, feature) values
  ('/estudio/templos', 'biblia_ayudas'),
  ('/estudio/recorridos', 'biblia_ayudas')
on conflict (route) do update set feature = excluded.feature;
