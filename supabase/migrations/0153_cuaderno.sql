-- 0153 · El cuaderno de la Biblia (escribir encima del texto): va con "Notas y resaltados".
insert into public.feature_routes (route, feature) values
  ('/biblia/cuaderno', 'biblia_marcas')
on conflict (route) do update set feature = excluded.feature;
