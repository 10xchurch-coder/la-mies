-- 0136 · El porcentaje de asistencia nunca pasa de 100
--
-- En Personas (escritorio), Fidelidad y la ficha, a 4 personas les salía 175 %, 200 % y hasta 250 % de asistencia.
-- Por qué: "las veces que pudo venir" se contaban desde el día en que se creó la ficha, pero "las veces que vino"
-- se contaban desde antes (cuando la asistencia se anotó con fecha anterior a la ficha). Con eso también quedaban
-- como "fiel" personas que no lo eran.
-- Arreglo: las veces posibles se cuentan desde la ficha O desde su primera asistencia, lo que haya pasado primero.

create or replace function public.people_engagement(p_weeks integer default 12)
 returns table(contact_id uuid, name text, photo_path text, status text, group_id uuid, attended integer, possible integer, pct numeric, category text, last_attended date, class_days integer)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with tz as (
    select coalesce((select timezone from public.churches where id = public.current_church_id()), 'America/Argentina/Buenos_Aires') as tz
  ),
  bounds as (
    select greatest((now() at time zone tz.tz)::date - (p_weeks * 7),
                    coalesce((select tracking_since - 1 from public.churches where id = public.current_church_id()), date '-infinity')) as d0,
           (now() at time zone tz.tz)::date as d1 from tz
  ),
  occ as (
    select g.d::date as d, s.id as service_id
    from bounds b, generate_series(b.d0 + 1, b.d1, interval '1 day') g(d)
    join public.church_services s on s.church_id = public.current_church_id() and s.main and s.active
                                 and s.dow = extract(dow from g.d)::int
    where not exists (select 1 from public.cancellations x where x.service_id = s.id and x.on_date = g.d::date)
  ),
  people as (
    select c.*,
           (select min(a.attended_on) from public.attendances a where a.contact_id = c.id) as first_attended,
           (select max(a.attended_on) from public.attendances a where a.contact_id = c.id) as last_attended
    from public.contacts c
    where c.church_id = public.current_church_id() and not c.archived
      and (c.status in ('member', 'visitor') or exists (select 1 from public.attendances a where a.contact_id = c.id))
  )
  select p.id, p.name, p.photo_path, p.status, p.group_id,
         x.attended, x.possible,
         case when x.possible = 0 then 0 else round(x.attended::numeric / x.possible, 2) end,
         case
           when x.possible = 0 then 'nuevo'
           when x.attended::numeric / x.possible >= 0.95 then 'fiel'
           when x.attended::numeric / x.possible >= 0.80 then 'constante'
           when x.attended::numeric / x.possible >= 0.45 then 'frecuente'
           when x.attended::numeric / x.possible >= 0.20 then 'ocasional'
           when x.attended > 0 then 'esporadico'
           when p.last_attended is not null then 'inactivo'
           else 'sin_asistencia'
         end,
         p.last_attended,
         (select count(*)::integer from public.class_attendance ca, bounds b where ca.contact_id = p.id and ca.present and ca.on_date > b.d0)
  from people p
  cross join lateral (
    select
      -- Desde la ficha o desde su primera asistencia, lo que haya pasado primero (y nunca antes del período).
      (select count(*)::integer from occ o
        where o.d >= greatest((select d0 from bounds) + 1,
                              least((p.created_at at time zone (select tz from tz))::date, coalesce(p.first_attended, date 'infinity')))) as possible,
      (select count(*)::integer from public.attendances a join occ o on o.d = a.attended_on and o.service_id = a.service_id
        where a.contact_id = p.id) as attended
  ) x
  where public.has_perm('inf.panel')
  order by x.attended desc, p.name
$function$;
