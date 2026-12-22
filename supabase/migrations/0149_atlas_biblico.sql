-- 0149 · Atlas bíblico (Ayudas de estudio): los reinos e imperios de cada época en el mapa.
insert into public.feature_routes (route, feature) values
  ('/estudio/atlas', 'biblia_ayudas')
on conflict (route) do update set feature = excluded.feature;
