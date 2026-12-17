-- 0134 · Mi progreso y niveles: dos arreglos.
--   1. "self": si la persona todavía no tiene ficha, igual es SU página (antes le hablaba en tercera persona).
--   2. La Gran Comisión cuenta solo a las personas con las que hablaste vos (tenés una visita anotada con ellas).
--      Antes contaba toda ficha creada por vos, y a la secretaría o al pastor le sumaba los miembros que cargó a mano.
create or replace function public.growth_of(p_contact uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_church uuid := public.current_church_id();
  v_tz text := coalesce((select timezone from public.churches where id = v_church), 'America/Argentina/Buenos_Aires');
  v_today date := (now() at time zone v_tz)::date;
  v_week date := date_trunc('week', v_today)::date;
  v_one int;
  c public.contacts;
  v_uid uuid;
  v_streak int := 0; v_w date; v_has boolean;
  r record; v_prev date; v_run int := 0; v_best int := 0; v_cur int := 0; v_total int := 0;
begin
  if auth.uid() is null or v_church is null then return null; end if;
  if p_contact is null then
    select * into c from public.contacts k where k.profile_id = auth.uid() and k.church_id = v_church order by k.created_at limit 1;
    v_uid := auth.uid();
  else
    select * into c from public.contacts k where k.id = p_contact and k.church_id = v_church;
    if c.id is null then return null; end if;
    if c.profile_id is distinct from auth.uid() and not coalesce(public.is_staff(), false) then
      raise exception 'Solo el pastor o la secretaría ven el progreso de otra persona';
    end if;
    v_uid := c.profile_id;
  end if;
  v_one := public.followup_num(v_church, 'disc_one_classes', 4, 0, 20);

  -- Racha del devocional (días seguidos; sigue viva si leyó hoy o ayer).
  if v_uid is not null then
    for r in select on_date from public.reading_log where user_id = v_uid order by on_date loop
      v_total := v_total + 1;
      if v_prev is not null and r.on_date = v_prev + 1 then v_run := v_run + 1; else v_run := 1; end if;
      v_best := greatest(v_best, v_run); v_prev := r.on_date;
    end loop;
    if v_prev is not null and v_prev >= v_today - 1 then v_cur := v_run; end if;

    -- Racha de semanas saliendo a evangelizar.
    v_w := v_week;
    loop
      select exists (select 1 from public.sessions s where s.user_id = v_uid and s.counts
                     and date_trunc('week', (s.started_at at time zone v_tz))::date = v_w) into v_has;
      if not v_has then
        if v_streak = 0 and v_w = v_week then v_w := v_w - 7; continue; end if;
        exit;
      end if;
      v_streak := v_streak + 1; v_w := v_w - 7;
      exit when v_streak > 520;
    end loop;
  end if;

  return jsonb_build_object(
    'today', v_today,
    'self', p_contact is null or c.profile_id is not distinct from auth.uid(),
    'contact', case when c.id is null then null else jsonb_build_object(
      'id', c.id, 'name', c.name, 'has_account', c.profile_id is not null,
      'saved_on', c.saved_on, 'baptized', coalesce(c.baptized, false) or c.baptized_on is not null, 'baptized_on', c.baptized_on,
      'member_since', c.member_since, 'is_member', c.status = 'member',
      'discipleship', coalesce(c.discipleship, '{}'::jsonb), 'discipleship_since', c.discipleship_since) end,
    'course_name', (select disc_course_name from public.people_settings where church_id = v_church),
    'serving', c.id is not null and exists (select 1 from public.ministry_people mp where mp.contact_id = c.id),
    'reading', jsonb_build_object('current', v_cur, 'best', v_best, 'total', v_total,
       'weeks', (select jsonb_agg(jsonb_build_object('week', w::date, 'n',
                  (select count(*) from public.reading_log l where l.user_id = v_uid and l.on_date >= w::date and l.on_date < w::date + 7)) order by w)
                 from generate_series(v_week - 11 * 7, v_week, interval '7 days') w)),
    'plan', (select jsonb_build_object('plan', b.plan, 'started_on', b.started_on, 'done', b.done) from public.bible_plans b where v_uid is not null and b.profile_id = v_uid),
    'attendance', (select jsonb_agg(jsonb_build_object('week', w::date, 'n',
                     coalesce((select count(distinct a.attended_on) from public.attendances a
                               where c.id is not null and a.contact_id = c.id and a.attended_on >= w::date and a.attended_on < w::date + 7), 0)) order by w)
                   from generate_series(v_week - 51 * 7, v_week, interval '7 days') w),
    -- "Alcanzaste", "vinieron" y "se bautizaron": solo las personas con las que hablaste vos (una visita tuya en el mapa
    -- o en "Anotar a alguien que conocí"). No cuentan las fichas que cargaste a mano por ser secretaría o pastor.
    'evangelism', case when v_uid is null then null else (
      with mine as (
        select v.contact_id, (min(v.visited_at) at time zone v_tz)::date as first_on
        from public.contact_visits v join public.contacts k on k.id = v.contact_id
        where v.user_id = v_uid and k.church_id = v_church and k.merged_into is null and k.id is distinct from c.id
        group by v.contact_id)
      select jsonb_build_object(
        'sessions',      (select count(*) from public.sessions s where s.user_id = v_uid and s.counts),
        'streak_weeks',  v_streak,
        'presentations', (select count(*) from public.contact_visits v where v.user_id = v_uid and v.gospel_presented),
        'reached',       (select count(*) from mine),
        'came',          (select count(*) from mine m where exists (
                            select 1 from public.attendances a where a.contact_id = m.contact_id and a.attended_on >= m.first_on)),
        'baptized',      (select count(*) from mine m join public.contacts k on k.id = m.contact_id
                          where k.baptized_on is not null and k.baptized_on >= m.first_on),
        'reached_discipled', (select count(*) from mine m join public.contacts k on k.id = m.contact_id
                          where (select count(*) from jsonb_object_keys(coalesce(k.discipleship -> 'one', '{}'::jsonb))) >= greatest(v_one, 1))
      )) end,
    'disciples', case when c.id is null then null else (
      with mine as (
        select d.contact_id, (d.finished_on is not null or (select count(*) from jsonb_object_keys(coalesce(k.discipleship -> 'one', '{}'::jsonb))) >= greatest(v_one, 1)) as done
        from public.disciple_tracks d join public.contacts k on k.id = d.contact_id
        where d.teacher_contact_id = c.id and d.contact_id <> c.id),
      gen2 as (
        select distinct d.teacher_contact_id as who, d.contact_id
        from public.disciple_tracks d where d.teacher_contact_id in (select contact_id from mine) and d.contact_id <> c.id),
      gen3 as (
        select distinct d.teacher_contact_id as who
        from public.disciple_tracks d where d.teacher_contact_id in (select contact_id from gen2) and d.contact_id <> c.id)
      select jsonb_build_object(
        'started', (select count(*) from mine),
        'done', (select count(*) from mine where done),
        'multiplying', (select count(distinct who) from gen2),
        'gen2', (select count(*) from gen2),
        'gen3', (select count(*) from gen3))) end
  );
end $$;
revoke all on function public.growth_of(uuid) from public, anon;
grant execute on function public.growth_of(uuid) to authenticated;
