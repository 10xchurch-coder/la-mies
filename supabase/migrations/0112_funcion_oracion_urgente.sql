-- "Oración urgente" se puede apagar por iglesia (es una parte de "Pedidos de oración").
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
    when 'evento_plan' then 'eventos'
    when 'evento_puerta' then 'eventos'
    when 'evento_credenciales' then 'eventos'
    when 'evento_contador' then 'eventos'
    when 'oracion_respondidas' then 'oracion'
    when 'oracion_hoja' then 'oracion'
    when 'oracion_urgente' then 'oracion'
    else null end
$$;

-- Si la iglesia la apagó, no se puede marcar un pedido como urgente.
create or replace function public.prayer_urgent_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.urgent_on is null then return new; end if;
  if tg_op = 'UPDATE' and old.urgent_on is not null then new.urgent_on := old.urgent_on; return new; end if;
  if not public.feature_on(new.church_id, 'oracion_urgente') then
    raise exception 'La oración urgente está apagada en esta iglesia.';
  end if;
  new.urgent_on := public.church_today();
  if not public.is_staff() and exists (select 1 from public.prayer_requests p
      where p.user_id = new.user_id and p.urgent_on = new.urgent_on and p.id <> new.id) then
    raise exception 'Ya pediste oración urgente hoy. Podés cargarlo como pedido normal.';
  end if;
  return new;
end $$;
