-- Mi crecimiento: todo lo de una persona en un solo pedido, solo lo suyo.
-- Discipulado (uno a uno y curso), clase de miembros, fechas (salvo, bautismo, miembro),
-- asistencia por semana (últimas 26) y lectura del devocional por semana (últimas 12).
create or replace function public.my_growth() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_church uuid := public.current_church_id();
  v_tz text := coalesce((select timezone from public.churches where id = v_church), 'America/Argentina/Buenos_Aires');
  v_today date := (now() at time zone v_tz)::date;
  v_week date := date_trunc('week', v_today)::date;   -- lunes de esta semana
  c record;
  v_att jsonb; v_read jsonb; v_mc jsonb; v_ps record;
begin
  if auth.uid() is null or v_church is null then return null; end if;
  select k.id, k.saved_on, k.baptized_on, k.member_since, k.discipleship, k.discipleship_since
    into c from public.contacts k where k.profile_id = auth.uid() and k.church_id = v_church
    order by k.created_at limit 1;

  select jsonb_agg(jsonb_build_object('week', w::date, 'n',
           coalesce((select count(distinct a.attended_on) from public.attendances a
                     where c.id is not null and a.contact_id = c.id and a.attended_on >= w::date and a.attended_on < w::date + 7), 0)) order by w)
    into v_att
  from generate_series(v_week - 25 * 7, v_week, interval '7 days') w;

  select jsonb_agg(jsonb_build_object('week', w::date, 'n',
           (select count(*) from public.reading_log r where r.user_id = auth.uid() and r.on_date >= w::date and r.on_date < w::date + 7)) order by w)
    into v_read
  from generate_series(v_week - 11 * 7, v_week, interval '7 days') w;

  if c.id is not null then
    select jsonb_build_object('started_on', m.started_on, 'done', m.done, 'final_on', m.final_on) into v_mc
    from public.member_class m where m.contact_id = c.id;
  end if;
  select disc_course_name, coalesce(array_length(member_lessons, 1), 0) as member_n into v_ps
  from public.people_settings where church_id = v_church;

  return jsonb_build_object(
    'today', v_today,
    'contact', case when c.id is null then null else jsonb_build_object(
      'saved_on', c.saved_on, 'baptized_on', c.baptized_on, 'member_since', c.member_since,
      'discipleship', coalesce(c.discipleship, '{}'::jsonb), 'discipleship_since', c.discipleship_since) end,
    'member_class', v_mc,
    'course_name', v_ps.disc_course_name,
    'member_lessons', coalesce(v_ps.member_n, 0),
    'attendance', coalesce(v_att, '[]'::jsonb),
    'reading', coalesce(v_read, '[]'::jsonb));
end $$;
revoke all on function public.my_growth() from public, anon;
grant execute on function public.my_growth() to authenticated;
