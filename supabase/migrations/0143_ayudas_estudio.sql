-- Función nueva: 'biblia_ayudas' (mapas, viajes, línea de tiempo, árbol genealógico) depende de 'biblia'.
create or replace function public.feature_parent(p_key text) returns text
language sql immutable set search_path to 'public' as $$
  select case p_key
    when 'evang_zonas' then 'evangelismo'
    when 'evang_tablero' then 'evangelismo'
    when 'colectivo_paradas' then 'colectivo'
    when 'colectivo_vivo' then 'colectivo'
    when 'ausencias' then 'asistencia'
    when 'fidelidad' then 'asistencia'
    when 'asistencia_chips' then 'asistencia'
    when 'clase_lecciones' then 'clases'
    when 'clase_versiculos' then 'clases'
    when 'predica_notas' then 'predicas'
    when 'biblia_buscar' then 'biblia'
    when 'biblia_referencias' then 'biblia'
    when 'biblia_originales' then 'biblia'
    when 'biblia_marcas' then 'biblia'
    when 'biblia_imagen' then 'biblia'
    when 'biblia_audio' then 'biblia'
    when 'biblia_comentarios' then 'biblia'
    when 'biblia_ayudas' then 'biblia'
    when 'evento_plan' then 'eventos'
    when 'evento_puerta' then 'eventos'
    when 'evento_credenciales' then 'eventos'
    when 'evento_contador' then 'eventos'
    when 'oracion_respondidas' then 'oracion'
    when 'oracion_hoja' then 'oracion'
    when 'oracion_urgente' then 'oracion'
    when 'devocional_al_abrir' then 'devocional'
    else null end
$$;

insert into public.feature_routes (route, feature) values
  ('/estudio', 'biblia_ayudas'),
  ('/estudio/mapa', 'biblia_ayudas'),
  ('/estudio/viajes', 'biblia_ayudas'),
  ('/estudio/linea', 'biblia_ayudas'),
  ('/estudio/familia', 'biblia_ayudas')
on conflict (route) do update set feature = excluded.feature;
