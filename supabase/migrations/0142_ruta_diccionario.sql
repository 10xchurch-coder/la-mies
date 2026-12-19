-- La pantalla "Diccionario bíblico" va con la función de comentarios: si la iglesia la apaga, la pantalla también.
insert into public.feature_routes (route, feature) values
  ('/biblia/diccionario', 'biblia_comentarios')
on conflict (route) do update set feature = excluded.feature;
