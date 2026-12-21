-- 0148 · "¿Hubo o no hubo?"
--
-- Si una reunión (culto, jóvenes, oración), una clase o el evangelismo semanal pasó sin que nadie cargara nada
-- (ni asistencia ni salidas), la app le pregunta al pastor o a quien toma asistencia: ¿hubo o no hubo?
--  • "No hubo" → la fecha queda marcada como suspendida (tabla cancellations): no cuenta para la fidelidad,
--    ni para las ausencias, y el informe y el calendario dicen "no hubo".
--  • "Sí hubo" → no se vuelve a preguntar (tabla activity_held). Si falta la asistencia, se puede cargar.
-- Se pregunta hacia atrás desde que la iglesia empezó a usar la app, y el domingo a la tarde llega un aviso
-- si quedó algo sin responder de la semana.
-- También: las clases ahora se pueden marcar "no hubo", y el informe semanal vuelve a mostrar lo que no hubo
-- (la 0138 lo había perdido sin querer).

-- 1. Clases en "no hubo"
alter table public.cancellations add column if not exists class_id uuid references public.classes(id) on delete cascade;
alter table public.cancellations drop constraint if exists cancellations_check;
alter table public.cancellations drop constraint if exists cancellations_one_target;
alter table public.cancellations add constraint cancellations_one_target check (num_nonnulls(service_id, event_id, class_id) = 1);
create unique index if not exists cancellations_class_day on public.cancellations (class_id, on_date) where class_id is not null;

-- Si después se toma asistencia en una clase marcada "no hubo", la marca se borra sola (sí hubo).
create or replace function public.class_cancel_clear() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.present then
    delete from public.cancellations where class_id = new.class_id and on_date = new.on_date;
  end if;
  return null;
end $$;
revoke all on function public.class_cancel_clear() from public, anon, authenticated;
drop trigger if exists class_cancel_clear on public.class_attendance;
create trigger class_cancel_clear after insert or update of present on public.class_attendance
  for each row execute function public.class_cancel_clear();

-- 2. "Sí hubo" (para no volver a preguntar)
create table if not exists public.activity_held (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null default public.current_church_id() references public.churches(id) on delete cascade,
  on_date date not null,
  service_id uuid references public.church_services(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  class_id uuid references public.classes(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(service_id, event_id, class_id) = 1)
);
create unique index if not exists activity_held_service on public.activity_held (service_id, on_date) where service_id is not null;
create unique index if not exists activity_held_event on public.activity_held (event_id, on_date) where event_id is not null;
create unique index if not exists activity_held_class on public.activity_held (class_id, on_date) where class_id is not null;
create index if not exists activity_held_church on public.activity_held (church_id, on_date);
alter table public.activity_held enable row level security;
drop policy if exists activity_held_select on public.activity_held;
create policy activity_held_select on public.activity_held for select to authenticated
  using (church_id = (select public.current_church_id()));
revoke all on table public.activity_held from anon, public;
grant select on table public.activity_held to authenticated;

-- 3. Lo que quedó sin nada cargado, entre dos fechas
create or replace function public._activity_pending(p_church uuid, p_from date, p_to date)
returns table(kind text, item_id uuid, name text, on_date date)
language sql stable security definer set search_path to 'public' as $$
  with tz as (select coalesce(timezone, 'America/Argentina/Buenos_Aires') z from public.churches where id = p_church),
  days as (select g::date d from generate_series(p_from, p_to, interval '1 day') g),
  start_att as (select min(attended_on) d from public.attendances where church_id = p_church),
  start_cls as (select min(on_date) d from public.class_attendance where church_id = p_church),
  start_out as (select min((s.started_at at time zone (select z from tz))::date) d from public.sessions s where s.church_id = p_church)
  -- Reuniones (culto, jóvenes, oración…)
  select 'service', s.id, s.name, dd.d
  from public.church_services s join days dd on extract(dow from dd.d)::int = s.dow
  where s.church_id = p_church and s.active
    and dd.d >= (select d from start_att)
    and not exists (select 1 from public.attendances a where a.service_id = s.id and a.attended_on = dd.d)
    and not exists (select 1 from public.cancellations x where x.service_id = s.id and x.on_date = dd.d)
    and not exists (select 1 from public.activity_held h where h.service_id = s.id and h.on_date = dd.d)
  union all
  -- Clases (escuela dominical y grupos)
  select 'class', k.id, k.name, dd.d
  from public.classes k join days dd on (array['sun','mon','tue','wed','thu','fri','sat'])[extract(dow from dd.d)::int + 1] = any(k.days)
  where k.church_id = p_church and k.active
    and dd.d >= (select d from start_cls)
    and not exists (select 1 from public.class_attendance a where a.class_id = k.id and a.on_date = dd.d and a.present)
    and not exists (select 1 from public.cancellations x where x.class_id = k.id and x.on_date = dd.d)
    and not exists (select 1 from public.activity_held h where h.class_id = k.id and h.on_date = dd.d)
  union all
  -- Evangelismo semanal del calendario: si nadie salió ni anotó a nadie ese día
  select 'event', e.id, e.title, dd.d
  from public.events e join days dd on extract(dow from dd.d)::int = extract(dow from e.starts_at at time zone (select z from tz))::int
  where e.church_id = p_church and e.weekly and e.title ~* 'evangel|salida'
    and dd.d >= (e.starts_at at time zone (select z from tz))::date
    and dd.d >= (select d from start_out)
    and not exists (select 1 from public.sessions x where x.church_id = p_church and (x.started_at at time zone (select z from tz))::date = dd.d)
    and not exists (select 1 from public.contact_visits v where v.church_id = p_church and (v.visited_at at time zone (select z from tz))::date = dd.d)
    and not exists (select 1 from public.cancellations x where x.event_id = e.id and x.on_date = dd.d)
    and not exists (select 1 from public.activity_held h where h.event_id = e.id and h.on_date = dd.d)
$$;
revoke all on function public._activity_pending(uuid, date, date) from public, anon, authenticated;

create or replace function public.can_answer_activity() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.can_take_attendance() or public.has_perm('cal.editar')
$$;
grant execute on function public.can_answer_activity() to authenticated;

-- Lo que la app pregunta: hasta ayer, desde que la iglesia empezó a cargar (máximo un año atrás).
create or replace function public.activity_checks()
returns table(kind text, item_id uuid, name text, on_date date)
language plpgsql stable security definer set search_path to 'public' as $$
declare v_church uuid := public.current_church_id(); v_today date := public.church_today();
begin
  if v_church is null or not public.can_answer_activity() then return; end if;
  return query select * from public._activity_pending(v_church, v_today - 365, v_today - 1) p order by p.on_date desc, p.kind, p.name;
end $$;
revoke all on function public.activity_checks() from public, anon;
grant execute on function public.activity_checks() to authenticated;

-- Responder: p_held true = sí hubo, false = no hubo, null = borrar la respuesta.
create or replace function public.answer_activity(p_kind text, p_id uuid, p_date date, p_held boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_church uuid := public.current_church_id(); v_ok boolean; v_n int;
begin
  if p_kind not in ('service', 'event', 'class') then raise exception 'Tipo inválido'; end if;
  if p_date is null or p_date >= public.church_today() then raise exception 'Solo se responde por días que ya pasaron'; end if;
  if p_kind = 'service' then v_ok := exists (select 1 from public.church_services where id = p_id and church_id = v_church);
  elsif p_kind = 'event' then v_ok := exists (select 1 from public.events where id = p_id and church_id = v_church and weekly);
  else v_ok := exists (select 1 from public.classes where id = p_id and church_id = v_church); end if;
  if not v_ok then raise exception 'No se encontró esa actividad'; end if;
  if not (public.can_answer_activity() or (p_kind = 'class' and public.can_teach_class(p_id))) then
    raise exception 'No tenés permiso para marcar esto';
  end if;

  delete from public.cancellations where on_date = p_date
    and ((p_kind = 'service' and service_id = p_id) or (p_kind = 'event' and event_id = p_id) or (p_kind = 'class' and class_id = p_id));
  delete from public.activity_held where on_date = p_date
    and ((p_kind = 'service' and service_id = p_id) or (p_kind = 'event' and event_id = p_id) or (p_kind = 'class' and class_id = p_id));
  if p_held is null then return; end if;

  if p_held then
    insert into public.activity_held (church_id, on_date, service_id, event_id, class_id)
    values (v_church, p_date, case when p_kind = 'service' then p_id end, case when p_kind = 'event' then p_id end, case when p_kind = 'class' then p_id end);
  else
    if p_kind = 'service' then
      select count(*) into v_n from public.attendances where service_id = p_id and attended_on = p_date;
      if v_n > 0 then raise exception 'Ya hay % presentes cargados ese día. Si de verdad no hubo, sacalos primero.', v_n; end if;
    elsif p_kind = 'class' then
      select count(*) into v_n from public.class_attendance where class_id = p_id and on_date = p_date and present;
      if v_n > 0 then raise exception 'Ya hay % presentes cargados ese día. Si de verdad no hubo, sacalos primero.', v_n; end if;
    end if;
    insert into public.cancellations (church_id, on_date, service_id, event_id, class_id, note)
    values (v_church, p_date, case when p_kind = 'service' then p_id end, case when p_kind = 'event' then p_id end, case when p_kind = 'class' then p_id end, null);
  end if;
end $$;
revoke all on function public.answer_activity(text, uuid, date, boolean) from public, anon;
grant execute on function public.answer_activity(text, uuid, date, boolean) to authenticated;

-- 4. Aviso del domingo a la tarde (desde las 16): si de la semana quedó algo sin responder.
create or replace function public.activity_checks_remind() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare r record; v_now timestamp; v_today date; v_n int; u uuid; sent int := 0;
begin
  for r in select c.id, coalesce(c.timezone, 'America/Argentina/Buenos_Aires') z from public.churches c loop
    v_now := now() at time zone r.z; v_today := v_now::date;
    continue when extract(dow from v_now) <> 0 or extract(hour from v_now) < 16;
    continue when not public.feature_on(r.id, 'asistencia');
    select count(*) into v_n from public._activity_pending(r.id, v_today - 7, v_today - 1);
    continue when v_n = 0;
    continue when not public.job_once(r.id, 'activity_checks', v_today::text);
    for u in select distinct x from public.staff_ids(r.id) x loop
      perform public.notify(u, 'activity_check', '¿Hubo o no hubo?',
        case when v_n = 1 then 'Una actividad de esta semana quedó sin asistencia. Tocá para contar si hubo o no hubo.'
             else v_n || ' actividades de esta semana quedaron sin asistencia. Tocá para contar si hubo o no hubo.' end,
        '/hubo');
      sent := sent + 1;
    end loop;
  end loop;
  return sent;
end $$;
revoke all on function public.activity_checks_remind() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'lamies-hubo';
    perform cron.schedule('lamies-hubo', '41 * * * *', 'select public.activity_checks_remind()');
  end if;
end $$;

insert into public.feature_routes (route, feature) values
  ('/hubo', 'asistencia')
on conflict (route) do update set feature = excluded.feature;

-- 5. Informe semanal: vuelve a mostrar lo que no hubo (reuniones, actividades y clases)
create or replace function public.weekly_report(p_church uuid DEFAULT NULL::uuid, p_monday date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_church uuid := coalesce(p_church, public.current_church_id()); v_mon date; v_from timestamptz; v_to timestamptz; v_tz text; ss uuid[];
begin
  if auth.uid() is not null and (not public.is_staff() or (p_church is not null and p_church is distinct from public.current_church_id())) then raise exception 'Solo la secretaría o el pastor'; end if;
  if auth.uid() is null and p_church is null then raise exception 'Solo la secretaría o el pastor'; end if;
  select coalesce(timezone, 'America/Argentina/Buenos_Aires') into v_tz from public.churches where id = v_church;
  v_mon := coalesce(p_monday, date_trunc('week', (now() at time zone v_tz))::date);
  v_from := (v_mon - 7)::timestamp at time zone v_tz;
  v_to := v_mon::timestamp at time zone v_tz;
  select coalesce(array_agg(id), '{}') into ss from public.sessions where (ended_at is null or counts) and church_id = v_church and started_at >= v_from and started_at < v_to;
  return jsonb_build_object(
    'from', v_mon - 7, 'to', v_mon - 1,
    'outings', public.extra_outings_between(v_church, v_from, v_to) + (select count(*) from (
                  select s.started_at,
                         max(coalesce(s.ended_at, now())) over (order by s.started_at rows between unbounded preceding and 1 preceding) as prev_end
                  from public.sessions s where s.id = any(ss)) o
                where o.prev_end is null or o.started_at > o.prev_end + interval '1 hour'),
    'people_out', public.people_out_between(v_church, v_from, v_to),
    'minutes', (select coalesce(sum(extract(epoch from (coalesce(ended_at, started_at) - started_at)) / 60), 0)::int from public.sessions where id = any(ss)),
    'km', (select round((coalesce(sum(distance_m), 0) / 1000)::numeric, 1) from public.sessions where id = any(ss)),
    'houses', public.houses_for_sessions(ss),
    'contacts', (select count(distinct contact_id) from public.contact_visits where church_id = v_church and visited_at >= v_from and visited_at < v_to),
    'gospel', (select count(*) from public.contact_visits where church_id = v_church and gospel_presented and visited_at >= v_from and visited_at < v_to),
    'promises', (select count(*) from public.contact_visits where church_id = v_church and promise_day is not null and visited_at >= v_from and visited_at < v_to),
    'invited', (select count(*) from public.contact_visits where church_id = v_church and (invited or promise_day is not null) and visited_at >= v_from and visited_at < v_to),
    'visits', (select count(*) from public.contact_visits where church_id = v_church and session_id is null and visited_at >= v_from and visited_at < v_to),
    'attendance', (select count(distinct (contact_id, attended_on)) from public.attendances where church_id = v_church and attended_on >= v_mon - 7 and attended_on < v_mon),
    'first_time', (select count(*) from (select a.contact_id, min(a.attended_on) f from public.attendances a join public.contacts c on c.id = a.contact_id where a.church_id = v_church and c.baseline is null group by a.contact_id) x
                     where x.f >= v_mon - 7 and x.f < v_mon and x.f >= coalesce((select tracking_since from public.churches where id = v_church), date '-infinity')),
    'saved', (select count(*) from public.contacts where church_id = v_church and saved_on >= v_mon - 7 and saved_on < v_mon),
    'baptisms', (select count(*) from public.contacts where church_id = v_church and baptized_on >= v_mon - 7 and baptized_on < v_mon
                   and baptized_on >= coalesce((select tracking_since from public.churches where id = v_church), date '-infinity')),
    'new_members', (select count(*) from public.contacts where church_id = v_church and member_since >= v_mon - 7 and member_since < v_mon and baseline is distinct from 'member'
                      and member_since >= coalesce((select tracking_since from public.churches where id = v_church), date '-infinity')),
    'weekend_cancelled', public.weekend_cancelled(v_church, v_mon - 2),
    'absent', case when public.weekend_cancelled(v_church, v_mon - 2) then 0 else (select count(*) from public.contacts c where c.church_id = v_church and not c.archived and c.status = 'member' and coalesce((select tracking_since from public.churches where id = v_church), date '-infinity') <= v_mon - 1
               and not exists (select 1 from public.attendances a where a.contact_id = c.id and a.attended_on >= v_mon - 2 and a.attended_on < v_mon)) end,
    'services', coalesce((
      select jsonb_agg(jsonb_build_object('name', s.name, 'dow', s.dow, 'count', x.n, 'visitors', x.v, 'cancelled', x.cancelled) order by s.dow, s.sort_order, s.time)
      from public.church_services s
      cross join lateral (
        select count(*)::int n, count(*) filter (where c.status <> 'member')::int v,
               exists (select 1 from public.cancellations k where k.service_id = s.id and k.on_date >= v_mon - 7 and k.on_date < v_mon) cancelled
        from public.attendances a join public.contacts c on c.id = a.contact_id
        where a.service_id = s.id and a.attended_on >= v_mon - 7 and a.attended_on < v_mon
      ) x
      where s.church_id = v_church and (s.active or x.n > 0)), '[]'::jsonb),
    'cancelled', coalesce((
      select jsonb_agg(jsonb_build_object('name', coalesce(s.name, e.title, cl.name), 'date', k.on_date,
                         'kind', case when k.service_id is not null then 'service' when k.event_id is not null then 'event' else 'class' end, 'note', k.note)
                       order by k.on_date, coalesce(s.name, e.title, cl.name))
      from public.cancellations k
      left join public.church_services s on s.id = k.service_id
      left join public.events e on e.id = k.event_id
      left join public.classes cl on cl.id = k.class_id
      where k.church_id = v_church and k.on_date >= v_mon - 7 and k.on_date < v_mon), '[]'::jsonb),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('name', k.name, 'present', x.p, 'absent', case when x.d = 0 then 0 else x.a end, 'enrolled', x.e, 'days', x.d,
                                        'cancelled', x.d = 0 and exists (select 1 from public.cancellations z where z.class_id = k.id and z.on_date >= v_mon - 7 and z.on_date < v_mon)) order by k.sort_order, k.name)
      from public.classes k
      cross join lateral (
        select count(*) filter (where ca.present)::int p,
               -- "Faltaron": anotados en la clase que no vinieron ningún día de la semana. (Antes se contaban solo los
               -- marcados como ausentes, y como al tomar asistencia se guardan los presentes, siempre daba 0.)
               (select count(*)::int from public.class_students cs where cs.class_id = k.id
                  and not exists (select 1 from public.class_attendance z where z.class_id = k.id and z.contact_id = cs.contact_id
                                    and z.present and z.on_date >= v_mon - 7 and z.on_date < v_mon)) a,
               count(distinct ca.on_date)::int d,
               (select count(*)::int from public.class_students cs where cs.class_id = k.id) e
        from public.class_attendance ca
        where ca.class_id = k.id and ca.on_date >= v_mon - 7 and ca.on_date < v_mon
      ) x
      where k.church_id = v_church and (k.active or x.p > 0)), '[]'::jsonb)
  );
end $function$;


select public.demo_guard_install();
