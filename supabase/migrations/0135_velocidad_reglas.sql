-- 0135 · Velocidad: las reglas de seguridad se calculan UNA vez por consulta, no una vez por fila.
--
-- Cada tabla tiene reglas del tipo "church_id = current_church_id() and has_perm('…')". Escritas así, la base
-- vuelve a averiguar "¿de qué iglesia es?" y "¿qué permisos tiene?" en CADA fila que mira: la lista de Personas
-- del pastor tardaba unos 250 ms solo en eso (168 fichas), la asistencia 130 ms.
-- Con la misma pregunta entre paréntesis "(select …)" la base la contesta una sola vez y usa esa respuesta
-- para todas las filas. La regla dice exactamente lo mismo; solo cambia cuántas veces se calcula.
-- Medido antes de aplicar: Personas del pastor 243 ms -> 1,4 ms.
--
--   1. Todas las reglas de las tablas de la app: se envuelven las preguntas que no dependen de la fila.
--   2. Fichas (contacts): la regla de ver y la de editar pasan a preguntar primero lo barato.
--   3. Unos índices para búsquedas que hoy recorren la tabla entera.

-- ---------------------------------------------------------------------------------------------
-- 1. Todas las reglas: "funcion()" -> "(select funcion())" cuando la función no mira la fila
-- ---------------------------------------------------------------------------------------------
do $$
declare
  r record; q2 text; w2 text; stmt text; n int := 0;
  -- auth.uid(), las funciones sin argumentos de la lista y has_perm('…') / i_have_role('…'); nunca lo que ya está envuelto.
  rx constant text := '(?<!SELECT )(?<![\w.])(auth\.uid\(\)|(?:public\.)?(?:current_church_id|finance_level|is_captain_or_admin|can_take_attendance|is_staff|is_admin|presentar2_can_present|sees_absences|church_today|is_any_teacher|in_outing_now|prayer_sheet_can|is_network_admin|can_door|in_teaching_ministry|is_demo_user|current_group_id|is_teacher_anywhere|current_role_name|central_role|admin_is_net)\(\)|(?:public\.)?(?:has_perm|i_have_role)\(''[^'']*''(?:::text)?\))';
begin
  for r in
    select tablename t, policyname p, qual, with_check
    from pg_policies
    where schemaname = 'public' and (qual ~ rx or with_check ~ rx)
  loop
    q2 := regexp_replace(r.qual, rx, '( SELECT \1)', 'g');
    w2 := regexp_replace(r.with_check, rx, '( SELECT \1)', 'g');
    stmt := format('alter policy %I on public.%I', r.p, r.t);
    if q2 is not null then stmt := stmt || ' using (' || q2 || ')'; end if;
    if w2 is not null then stmt := stmt || ' with check (' || w2 || ')'; end if;
    execute stmt;
    n := n + 1;
  end loop;
  raise notice 'reglas actualizadas: %', n;
end $$;

-- ---------------------------------------------------------------------------------------------
-- 2. Fichas: primero lo barato (permiso, "es mía"), después lo que hay que ir a buscar
--    Dicen lo mismo que can_see_contact() y can_edit_contact(), que siguen existiendo para lo demás.
-- ---------------------------------------------------------------------------------------------
create or replace function public.contact_shared_with_me(p_contact uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.contact_shares s where s.contact_id = p_contact and s.user_id = auth.uid())
$$;
revoke all on function public.contact_shared_with_me(uuid) from public, anon;
grant execute on function public.contact_shared_with_me(uuid) to authenticated;

alter policy contacts_select on public.contacts using (
  church_id = (select public.current_church_id()) and (
    (select public.has_perm('personas.ver_todas'))
    or created_by = (select auth.uid())
    or follow_up_user_id = (select auth.uid())
    or profile_id = (select auth.uid())
    or (status in ('member', 'visitor') and not archived and (select public.can_take_attendance()))
    or ((select public.i_have_role('captain')) and public.can_see_contact(contacts.*))
    or public.contact_shared_with_me(id)
    or ((select public.is_teacher_anywhere()) and public.teaches_contact(id))));

alter policy contacts_update on public.contacts
  using (church_id = (select public.current_church_id()) and (
    (select public.has_perm('personas.editar'))
    or created_by = (select auth.uid())
    or follow_up_user_id = (select auth.uid())
    or profile_id = (select auth.uid())
    or ((select public.i_have_role('captain')) and public.can_edit_contact(contacts.*))))
  with check (church_id = (select public.current_church_id()) and (
    (select public.has_perm('personas.editar'))
    or created_by = (select auth.uid())
    or follow_up_user_id = (select auth.uid())
    or profile_id = (select auth.uid())
    or ((select public.i_have_role('captain')) and public.can_edit_contact(contacts.*))));

-- ---------------------------------------------------------------------------------------------
-- 3. Índices (las tablas son chicas hoy; es para que no se note cuando haya más iglesias)
-- ---------------------------------------------------------------------------------------------
create index if not exists class_students_contact_idx on public.class_students (contact_id);
create index if not exists class_schedule_teacher_idx on public.class_schedule (teacher_id) where teacher_id is not null;
create index if not exists class_schedule_helper_idx on public.class_schedule (helper_id) where helper_id is not null;
create index if not exists class_attendance_church_idx on public.class_attendance (church_id);
create index if not exists contacts_follow_up_idx on public.contacts (follow_up_user_id) where follow_up_user_id is not null;
create index if not exists contacts_session_idx on public.contacts (session_id) where session_id is not null;
create index if not exists contact_visits_session_idx on public.contact_visits (session_id) where session_id is not null;
create index if not exists attendances_service_idx on public.attendances (service_id, attended_on);
create index if not exists track_points_church_idx on public.track_points (church_id);
create index if not exists notifications_church_idx on public.notifications (church_id);
create index if not exists duties_profile_idx on public.duties (profile_id) where profile_id is not null;
create index if not exists duties_contact_idx on public.duties (contact_id) where contact_id is not null;
create index if not exists duties_ministry_idx on public.duties (ministry_id);
create index if not exists fin_entries_contact_idx on public.fin_entries (contact_id) where contact_id is not null;
create index if not exists admin_giving_contact_idx on public.admin_giving (contact_id) where contact_id is not null;
create index if not exists follow_up_tasks_assigned_idx on public.follow_up_tasks (assigned_to) where assigned_to is not null;
create index if not exists coverage_events_user_idx on public.coverage_events (user_id);
