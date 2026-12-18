-- 0138 · Informe semanal: "faltaron" en cada clase
--
-- En "Por clase" decía siempre "0 faltaron" (por ejemplo: Cuna, 11 anotados, 3 presentes, "0 faltaron").
-- Se contaban solo los marcados como ausentes, pero al tomar asistencia se guardan los presentes.
-- Ahora: anotados en la clase que no vinieron ningún día de esa semana.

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
    'absent', (select count(*) from public.contacts c where c.church_id = v_church and not c.archived and c.status = 'member' and coalesce((select tracking_since from public.churches where id = v_church), date '-infinity') <= v_mon - 1
               and not exists (select 1 from public.attendances a where a.contact_id = c.id and a.attended_on >= v_mon - 2 and a.attended_on < v_mon)),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object('name', s.name, 'dow', s.dow, 'count', x.n, 'visitors', x.v) order by s.dow, s.sort_order, s.time)
      from public.church_services s
      cross join lateral (
        select count(*)::int n, count(*) filter (where c.status <> 'member')::int v
        from public.attendances a join public.contacts c on c.id = a.contact_id
        where a.service_id = s.id and a.attended_on >= v_mon - 7 and a.attended_on < v_mon
      ) x
      where s.church_id = v_church and (s.active or x.n > 0)), '[]'::jsonb),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('name', k.name, 'present', x.p, 'absent', x.a, 'enrolled', x.e, 'days', x.d) order by k.sort_order, k.name)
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
