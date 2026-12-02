-- El "buzzer" dentro de la app: quien recibe a los chicos toca "Llamar" y a los papás (los de su familia marcados
-- "puede retirar" que tienen la app) les vibra el teléfono con un aviso. Ellos tocan "Voy para allá" y la maestra lo ve.
-- Si nadie tiene la app, la pantalla ofrece WhatsApp con el mensaje ya escrito. También se puede anotar el número del
-- buzzer físico que se le dio al adulto.

alter table public.child_checkins add column if not exists called_at timestamptz;
alter table public.child_checkins add column if not exists call_ack_at timestamptz;
alter table public.child_checkins add column if not exists call_ack_by text;
alter table public.child_checkins add column if not exists pager text check (pager is null or length(pager) <= 10);

-- Llamar a la familia de un chico que está adentro. Devuelve a quién le llegó el aviso y los celulares para WhatsApp.
create or replace function public.child_call(p_checkin uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k public.child_checkins; v_child text; v_sent int := 0; v_names text[] := '{}'; v_phones jsonb := '[]'::jsonb; r record;
begin
  if not (public.can_take_attendance() or public.is_any_teacher()) then raise exception 'Solo quien recibe a los chicos puede llamar a los papás'; end if;
  select * into k from public.child_checkins where id = p_checkin and church_id = public.current_church_id();
  if k.id is null then raise exception 'No se encontró la entrada'; end if;
  if k.out_at is not null then raise exception 'Este chico ya fue retirado'; end if;
  select split_part(name, ' ', 1) into v_child from public.contacts where id = k.child_id;
  for r in
    select distinct on (a.id) a.id, a.name, a.phone, p.id as profile_id, p.push_token
    from public.household_members kid
    join public.households h on h.id = kid.household_id and h.church_id = k.church_id
    join public.household_members m on m.household_id = kid.household_id and m.contact_id <> kid.contact_id
    join public.contacts a on a.id = m.contact_id and not a.archived
    left join public.profiles p on p.id = a.profile_id and p.church_id = k.church_id and p.disabled_at is null
    where kid.contact_id = k.child_id and m.can_pickup and m.role not in ('hijo', 'hija')
  loop
    if r.profile_id is not null then
      insert into public.notifications (church_id, user_id, kind, title, body, link)
      values (k.church_id, r.profile_id, 'nursery_call', '🔔 ' || k.room,
              v_child || ' te necesita. Acercate a ' || k.room || ', por favor.', '/llamado?c=' || k.id);
      v_sent := v_sent + 1;
      v_names := v_names || split_part(r.name, ' ', 1);
    end if;
    if r.phone is not null and r.phone <> '' then
      v_phones := v_phones || jsonb_build_object('name', r.name, 'phone', r.phone, 'app', r.profile_id is not null);
    end if;
  end loop;
  update public.child_checkins set called_at = now(), call_ack_at = null, call_ack_by = null where id = k.id;
  return jsonb_build_object('sent', v_sent, 'names', to_jsonb(v_names), 'phones', v_phones, 'child', v_child, 'room', k.room);
end $$;
revoke all on function public.child_call(uuid) from public, anon;
grant execute on function public.child_call(uuid) to authenticated;

-- Lo que ve el papá al abrir el aviso.
create or replace function public.child_call_info(p_checkin uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('child', c.name, 'room', k.room, 'called_at', k.called_at, 'ack_at', k.call_ack_at, 'out_at', k.out_at)
  from public.child_checkins k join public.contacts c on c.id = k.child_id
  where k.id = p_checkin and k.church_id = public.current_church_id()
    and (exists (select 1 from public.household_members kid
                 join public.household_members m on m.household_id = kid.household_id
                 join public.contacts a on a.id = m.contact_id and a.profile_id = auth.uid()
                 where kid.contact_id = k.child_id and m.can_pickup)
         or public.can_take_attendance() or public.is_any_teacher())
$$;
revoke all on function public.child_call_info(uuid) from public, anon;
grant execute on function public.child_call_info(uuid) to authenticated;

-- "Voy para allá".
create or replace function public.child_call_ack(p_checkin uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  select a.name into v_name
  from public.child_checkins k
  join public.household_members kid on kid.contact_id = k.child_id
  join public.household_members m on m.household_id = kid.household_id and m.can_pickup
  join public.contacts a on a.id = m.contact_id and a.profile_id = auth.uid()
  where k.id = p_checkin and k.church_id = public.current_church_id() limit 1;
  if v_name is null then raise exception 'Este aviso no es para vos'; end if;
  update public.child_checkins set call_ack_at = now(), call_ack_by = split_part(v_name, ' ', 1) where id = p_checkin;
end $$;
revoke all on function public.child_call_ack(uuid) from public, anon;
grant execute on function public.child_call_ack(uuid) to authenticated;

-- Anotar el número del buzzer que se le dio al adulto (opcional).
create or replace function public.child_set_pager(p_checkin uuid, p_pager text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.can_take_attendance() or public.is_any_teacher()) then raise exception 'No tenés permiso'; end if;
  update public.child_checkins set pager = nullif(btrim(coalesce(p_pager, '')), '') where id = p_checkin and church_id = public.current_church_id();
end $$;
revoke all on function public.child_set_pager(uuid, text) from public, anon;
grant execute on function public.child_set_pager(uuid, text) to authenticated;

-- El aviso del llamado sale con prioridad alta, por el canal que vibra fuerte en Android y "urgente" en iPhone.
create or replace function public.send_push() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_token text; v_body jsonb;
begin
  select push_token into v_token from public.profiles where id = new.user_id;
  if v_token is null or v_token = '' then return new; end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'net' and p.proname = 'http_post') then
    return new;
  end if;
  v_body := jsonb_build_object('to', v_token, 'title', new.title, 'body', new.body, 'sound', 'default',
                               'data', jsonb_build_object('link', new.link, 'id', new.id, 'kind', new.kind));
  if new.kind = 'nursery_call' then
    v_body := v_body || jsonb_build_object('priority', 'high', 'channelId', 'llamado', 'interruptionLevel', 'time-sensitive', 'ttl', 600);
  end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://exp.host/--/api/v2/push/send', v_body, '{"Content-Type": "application/json"}'::jsonb;
  update public.notifications set push_sent_at = now() where id = new.id;
  return new;
exception when others then
  return new;   -- un aviso nunca debe romper lo que lo generó
end $$;

insert into public.feature_routes (route, feature) values
  ('/llamado', 'ninos')
on conflict (route) do update set feature = excluded.feature;

-- Para la lista de hoy: a quién se llamó, si contestó "voy" y qué buzzer tiene.
create or replace function public.child_calls_today() returns table (id uuid, called_at timestamptz, call_ack_at timestamptz, call_ack_by text, pager text)
language sql stable security definer set search_path = public as $$
  select k.id, k.called_at, k.call_ack_at, k.call_ack_by, k.pager from public.child_checkins k
  where k.church_id = public.current_church_id() and k.on_date = public.church_today() and (public.can_take_attendance() or public.is_any_teacher())
$$;
revoke all on function public.child_calls_today() from public, anon;
grant execute on function public.child_calls_today() to authenticated;
