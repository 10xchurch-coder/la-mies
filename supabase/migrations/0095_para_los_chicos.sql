-- "Para los chicos": los libros de Abi y Tito y su material gratis. Cada iglesia lo puede apagar.
insert into public.feature_routes (route, feature) values
  ('/chicos', 'chicos')
on conflict (route) do update set feature = excluded.feature;
