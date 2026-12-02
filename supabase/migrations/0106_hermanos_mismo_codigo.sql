-- Hermanos en clases distintas: un solo código y una sola etiqueta del adulto para todos los chicos que trae la misma persona.
-- Antes solo se juntaban si estaban cargados como hijos en la ficha vieja (contact_children). Ahora también:
--   · si son de la misma familia (households), o
--   · si los trajo la misma persona hoy (el mismo nombre en "¿Quién lo trae?").
-- Y al entregar, "Entregar también a…" muestra solo a los hermanos de la MISMA sala (cada maestra entrega a los suyos).

create or replace function public.check_in_child(p_child uuid, p_room text, p_brought_by text default null)
returns text language plpgsql security definer set search_path to 'public' as $$
declare v_code text; c record; v_service uuid; v_by text := nullif(lower(btrim(coalesce(p_brought_by, ''))), '');
begin
  if not (public.can_take_attendance() or public.is_any_teacher()) then raise exception 'Solo quien recibe a los chicos'; end if;
  select * into c from public.contacts where id = p_child and church_id = public.current_church_id();
  if c.id is null then raise exception 'No existe ese chico'; end if;
  select code into v_code from public.child_checkins where child_id = p_child and on_date = public.church_today() and room = p_room;
  if v_code is not null then return v_code; end if;
  -- El mismo código para los hermanos que están adentro hoy (en cualquier sala).
  select k.code into v_code from public.child_checkins k
   where k.church_id = c.church_id and k.on_date = public.church_today() and k.out_at is null and k.child_id <> p_child
     and (
       exists (select 1 from public.contact_children a join public.contact_children b on b.contact_id = a.contact_id
               where a.child_contact_id = k.child_id and b.child_contact_id = p_child)
       or exists (select 1 from public.household_members a join public.household_members b on b.household_id = a.household_id
                  where a.contact_id = k.child_id and b.contact_id = p_child)
       or (v_by is not null and lower(btrim(coalesce(k.brought_by, ''))) = v_by)
     )
   order by k.in_at limit 1;
  if v_code is null then
    loop
      v_code := lpad((floor(random() * 10000))::int::text, 4, '0');
      exit when not exists (select 1 from public.child_checkins where church_id = c.church_id and on_date = public.church_today() and code = v_code and out_at is null);
    end loop;
  end if;
  insert into public.child_checkins (church_id, child_id, room, code, brought_by) values (c.church_id, p_child, p_room, v_code, nullif(trim(p_brought_by), ''));
  select id into v_service from public.church_services
   where church_id = c.church_id and dow = extract(dow from public.church_today())::int
   order by main desc, time limit 1;
  if v_service is not null and not exists (select 1 from public.attendances where contact_id = p_child and attended_on = public.church_today()) then
    insert into public.attendances (church_id, contact_id, attended_on, service, service_id, recorded_by)
    values (c.church_id, p_child, public.church_today(),
            case extract(dow from public.church_today())::int when 6 then 'sat' when 0 then 'sun' else 'other' end, v_service, auth.uid())
    on conflict do nothing;
  end if;
  return v_code;
end $$;

create or replace function public.child_pickup(p_child text, p_adult text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_church uuid := public.current_church_id(); k public.child_checkins; v_name text; v_child text := lower(btrim(coalesce(p_child, ''))); v_adult text := lower(btrim(coalesce(p_adult, '')));
begin
  if not (public.can_take_attendance() or public.is_any_teacher()) then raise exception 'Solo quien entrega a los chicos'; end if;
  select * into k from public.child_checkins x
    where x.church_id = v_church and x.on_date = public.church_today() and x.out_at is null and (x.id::text = v_child or x.child_tag = v_child)
    limit 1 for update;
  if k.id is null then raise exception 'Ese chico no está adentro ahora'; end if;
  select c.name into v_name from public.contacts c where c.id = k.child_id;
  if v_adult = '' or not (v_adult = k.code or v_adult = k.pickup_tag) then
    return jsonb_build_object('matched', false, 'name', v_name);
  end if;
  update public.child_checkins x set out_at = now(), out_by = auth.uid() where x.id = k.id;
  return jsonb_build_object('matched', true, 'child_id', k.child_id, 'name', v_name,
    'siblings', coalesce((select jsonb_agg(jsonb_build_object('checkin_id', x.id, 'name', c.name) order by c.name)
      from public.child_checkins x join public.contacts c on c.id = x.child_id
      where x.church_id = v_church and x.on_date = k.on_date and x.out_at is null and x.id <> k.id and x.room = k.room
        and (x.pickup_tag = k.pickup_tag or x.code = k.code)), '[]'::jsonb),
    -- los que siguen en OTRAS salas (para avisarle al adulto que los pase a buscar)
    'elsewhere', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'room', x.room) order by x.room, c.name)
      from public.child_checkins x join public.contacts c on c.id = x.child_id
      where x.church_id = v_church and x.on_date = k.on_date and x.out_at is null and x.id <> k.id and x.room <> k.room
        and (x.pickup_tag = k.pickup_tag or x.code = k.code)), '[]'::jsonb));
end $$;
