-- 0137 · El tablero de evangelismo y los informes cuentan lo mismo que el resto de la app
--
-- Qué estaba mal:
--  · Tablero (ranking): "vino a la iglesia" daba 10 puntos por CADA asistencia de CADA persona cuya ficha había cargado
--    uno. La secretaria, por haber cargado a los miembros, tenía 2.940 puntos; el que de verdad presentó el evangelio
--    quedaba en el puesto 13. Y cada hermano sumaba puntos por venir él mismo a la iglesia.
--  · Tablero y "Evangelismo en vivo": "Contactos" contaba todas las fichas nuevas (miembros y visitas cargados por
--    la secretaría, cuentas nuevas): 32 en diciembre, cuando se habló con 3 personas.
--  · Panel del pastor: "Visitaron la iglesia" mostraba un instante todas las asistencias (también las de los miembros).
--  · Informe semanal, "El camino de los contactos (por mes)": noviembre decía 171 contactos y 145 miembros nuevos
--    (era la carga inicial de la lista), cuando "Progreso de la iglesia" dice 6 y 6 para el mismo mes.
--
-- Cómo queda (una sola regla en toda la app):
--  · Contacto = una persona con la que alguien habló y la anotó (una visita en contact_visits).
--  · Vino a la iglesia (para uno) = una persona con la que YO hablé y que vino después de ese día. Cuenta una vez.
--  · Lo que se cargó al empezar a usar la app (baseline) no cuenta como nuevo.

create or replace function public.scoreboard(p_period text)
 returns table(user_id uuid, display_name text, group_id uuid, group_name text, presentations integer, promises integer, came integer, points integer)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with since as (select public.period_start(p_period) as t),
  tz as (select coalesce((select timezone from public.churches where id = public.current_church_id()), 'America/Argentina/Buenos_Aires') as z),
  visits as (
    select v.user_id,
           count(*) filter (where v.gospel_presented) as presentations,
           count(*) filter (where v.promise_day is not null) as promises
    from public.contact_visits v, since
    where v.church_id = public.current_church_id() and v.visited_at >= since.t
    group by v.user_id
  ),
  -- Con quién habló cada uno, y desde qué día (no cuenta su propia ficha).
  mine as (
    select v.user_id, v.contact_id, (min(v.visited_at) at time zone (select z from tz))::date as first_on
    from public.contact_visits v join public.contacts k on k.id = v.contact_id
    where v.church_id = public.current_church_id() and v.user_id is not null
      and k.merged_into is null and k.profile_id is distinct from v.user_id
    group by v.user_id, v.contact_id
  ),
  -- De esas personas, cuántas vinieron en este período (después del día en que les habló). Cada persona, una vez.
  came as (
    select m.user_id, count(*) as came
    from mine m, since
    where exists (select 1 from public.attendances a where a.contact_id = m.contact_id
                    and a.attended_on >= m.first_on and a.attended_on >= (since.t at time zone (select z from tz))::date)
    group by m.user_id
  )
  select p.id, p.display_name, p.group_id, g.name,
         coalesce(v.presentations, 0)::integer, coalesce(v.promises, 0)::integer, coalesce(k.came, 0)::integer,
         (coalesce(v.presentations, 0) * 1 + coalesce(v.promises, 0) * 3 + coalesce(k.came, 0) * 10)::integer as points
  from public.profiles p
  left join public.groups g on g.id = p.group_id
  left join visits v on v.user_id = p.id
  left join came k on k.user_id = p.id
  where p.church_id = public.current_church_id()
    and (coalesce(v.presentations, 0) + coalesce(v.promises, 0) + coalesce(k.came, 0)) > 0
  order by points desc, p.display_name
$function$;

create or replace function public.team_totals(p_period text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with since as (select public.period_start(p_period) as t),
  tz as (select coalesce((select timezone from public.churches where id = public.current_church_id()), 'America/Argentina/Buenos_Aires') as z),
  ss as (select s.* from public.sessions s, since where (s.ended_at is null or s.counts) and s.church_id = public.current_church_id() and s.started_at >= since.t)
  select jsonb_build_object(
    'sessions',      (select count(*) from ss),
    'members',       public.people_out_between(public.current_church_id(), (select t from since), now() + interval '1 day'),
    'minutes',       (select coalesce(sum(extract(epoch from (coalesce(ended_at, now()) - started_at)) / 60), 0)::integer from ss),
    'km',            (select round((coalesce(sum(distance_m), 0) / 1000)::numeric, 1) from ss),
    'blocks',        (select coalesce(sum(blocks), 0) from ss),
    'houses',        public.houses_for_sessions((select coalesce(array_agg(id), '{}') from ss)),
    'presentations', (select count(*) from public.contact_visits v, since where v.church_id = public.current_church_id() and v.visited_at >= since.t and v.gospel_presented),
    'promises',      (select count(*) from public.contact_visits v, since where v.church_id = public.current_church_id() and v.visited_at >= since.t and v.promise_day is not null),
    -- Personas con las que alguien habló (tienen una visita anotada) y que vinieron en este período, después de esa primera vez.
    'came',          (select count(*) from (
                        select v.contact_id, (min(v.visited_at) at time zone (select z from tz))::date as first_on
                        from public.contact_visits v join public.contacts k on k.id = v.contact_id
                        where v.church_id = public.current_church_id() and k.merged_into is null
                        group by v.contact_id) m, since
                      where exists (select 1 from public.attendances a where a.contact_id = m.contact_id
                                      and a.attended_on >= m.first_on and a.attended_on >= (since.t at time zone (select z from tz))::date)),
    'discipleship',  (select count(*) from public.contacts c, since where c.church_id = public.current_church_id() and c.discipleship_since >= (since.t)::date),
    'baptisms',      (select count(*) from public.contacts c, since where c.church_id = public.current_church_id() and c.baptized_on >= (since.t)::date),
    -- "Contactos": personas con las que se habló en este período (igual que en el informe semanal y en el progreso).
    'contacts',      (select count(distinct v.contact_id) from public.contact_visits v, since where v.church_id = public.current_church_id() and v.visited_at >= since.t)
  )
$function$;

create or replace function public.church_report(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when not public.is_captain_or_admin() then null else jsonb_build_object(
    'from', p_from, 'to', p_to,
    'totals', jsonb_build_object(
      'sessions',      (select count(*) from public.sessions s where (s.ended_at is null or s.counts) and s.church_id = public.current_church_id() and s.started_at >= p_from and s.started_at < p_to),
      'members',       public.people_out_between(public.current_church_id(), p_from, p_to),
      'minutes',       (select coalesce(sum(extract(epoch from (coalesce(s.ended_at, now()) - s.started_at)) / 60), 0)::integer from public.sessions s where (s.ended_at is null or s.counts) and s.church_id = public.current_church_id() and s.started_at >= p_from and s.started_at < p_to),
      'km',            (select round((coalesce(sum(s.distance_m), 0) / 1000)::numeric, 1) from public.sessions s where (s.ended_at is null or s.counts) and s.church_id = public.current_church_id() and s.started_at >= p_from and s.started_at < p_to),
      'blocks',        (select coalesce(sum(s.blocks), 0) from public.sessions s where (s.ended_at is null or s.counts) and s.church_id = public.current_church_id() and s.started_at >= p_from and s.started_at < p_to),
      'presentations', (select count(*) from public.contact_visits v where v.church_id = public.current_church_id() and v.visited_at >= p_from and v.visited_at < p_to and v.gospel_presented),
      'promises',      (select count(*) from public.contact_visits v where v.church_id = public.current_church_id() and v.visited_at >= p_from and v.visited_at < p_to and v.promise_day is not null),
      'came',          (select count(*) from public.attendances a join public.contacts c on c.id = a.contact_id
                         where a.church_id = public.current_church_id() and c.status <> 'member' and a.attended_on >= p_from::date and a.attended_on < p_to::date),
      'discipleship',  (select count(*) from public.contacts c where c.church_id = public.current_church_id() and c.discipleship_since >= p_from::date and c.discipleship_since < p_to::date),
      'baptisms',      (select count(*) from public.contacts c where c.church_id = public.current_church_id() and c.baptized_on >= p_from::date and c.baptized_on < p_to::date
                           and c.baptized_on >= coalesce((select tracking_since from public.churches where id = public.current_church_id()), date '-infinity')),
      'contacts',      (select count(distinct v.contact_id) from public.contact_visits v where v.church_id = public.current_church_id() and v.visited_at >= p_from and v.visited_at < p_to),
      'pending_pickups', (select count(*) from public.contacts c where c.church_id = public.current_church_id() and c.pickup and c.promise_day is not null and not c.archived
                           and not exists (select 1 from public.attendances a where a.contact_id = c.id))
    ),
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', p.id, 'display_name', p.display_name,
        'sessions', (select count(*) from public.sessions s where (s.ended_at is null or s.counts) and s.user_id = p.id and s.started_at >= p_from and s.started_at < p_to),
        'presentations', (select count(*) from public.contact_visits v where v.user_id = p.id and v.visited_at >= p_from and v.visited_at < p_to and v.gospel_presented),
        'promises', (select count(*) from public.contact_visits v where v.user_id = p.id and v.visited_at >= p_from and v.visited_at < p_to and v.promise_day is not null),
        'last_session', (select max(s.started_at) from public.sessions s where s.user_id = p.id and s.counts)
      ) order by p.display_name), '[]'::jsonb)
      from public.profiles p where p.church_id = public.current_church_id()
    ),
    'sessions', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'user_id', s.user_id, 'display_name', p.display_name,
        'started_at', s.started_at, 'ended_at', s.ended_at, 'distance_m', s.distance_m, 'blocks', s.blocks,
        'presentations', s.presentations, 'promises', s.promises, 'contacts', s.contacts,
        'auto_stopped', s.auto_stopped, 'trimmed_at', s.trimmed_at
      ) order by s.started_at desc), '[]'::jsonb)
      from public.sessions s join public.profiles p on p.id = s.user_id
      where (s.ended_at is null or s.counts) and s.church_id = public.current_church_id() and s.started_at >= p_from and s.started_at < p_to
    )
  ) end
$function$;

create or replace function public.pipeline_report(p_months integer default 6)
 returns table(month date, contacts integer, gospel integer, visited integer, came integer, saved integer, baptized integer, members integer)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with cfg as (
    select coalesce(timezone, 'America/Argentina/Buenos_Aires') as z, coalesce(tracking_since, date '-infinity') as ts
    from public.churches where id = public.current_church_id()
  ),
  m as (
    select g::date as m0, (g + interval '1 month')::date as m1
    from cfg, generate_series(date_trunc('month', (now() at time zone cfg.z)) - make_interval(months => greatest(1, least(p_months, 24)) - 1),
                              date_trunc('month', (now() at time zone cfg.z)), interval '1 month') g
  ),
  -- Cada visita con su día (en la hora de la iglesia) y el primer día en que se habló con esa persona.
  v as (
    select x.contact_id, x.gospel_presented, (x.visited_at at time zone cfg.z)::date as d,
           min((x.visited_at at time zone cfg.z)::date) over (partition by x.contact_id) as first_d
    from public.contact_visits x, cfg where x.church_id = public.current_church_id()
  ),
  firsts as (
    select a.contact_id, min(a.attended_on) as f
    from public.attendances a join public.contacts c on c.id = a.contact_id
    where a.church_id = public.current_church_id() and c.baseline is null group by a.contact_id
  )
  select m.m0,
    -- Contactos: personas con las que se habló en el mes.
    (select count(distinct v.contact_id)::int from v where v.d >= m.m0 and v.d < m.m1),
    (select count(distinct v.contact_id)::int from v where v.gospel_presented and v.d >= m.m0 and v.d < m.m1),
    -- Visitadas: personas a las que se volvió a ver otro día (una visita después del primer contacto).
    (select count(distinct v.contact_id)::int from v where v.d >= m.m0 and v.d < m.m1 and v.d > v.first_d),
    -- Vino: personas nuevas que vinieron por primera vez en el mes (no cuenta la lista cargada al empezar).
    (select count(*)::int from firsts, cfg where f >= m.m0 and f < m.m1 and f >= cfg.ts),
    (select count(*)::int from public.contacts c where c.church_id = public.current_church_id() and c.saved_on >= m.m0 and c.saved_on < m.m1),
    (select count(*)::int from public.contacts c, cfg where c.church_id = public.current_church_id() and c.baptized_on >= m.m0 and c.baptized_on < m.m1 and c.baptized_on >= cfg.ts),
    (select count(*)::int from public.contacts c, cfg where c.church_id = public.current_church_id() and c.member_since >= m.m0 and c.member_since < m.m1
       and c.member_since >= cfg.ts and c.baseline is distinct from 'member')
  from m where public.has_perm('inf.panel')
  order by m.m0 desc
$function$;
