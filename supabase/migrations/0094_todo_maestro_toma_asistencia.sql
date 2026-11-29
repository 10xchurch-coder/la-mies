-- 0094: todo maestro puede tomar la asistencia de cualquier clase de la escuela dominical,
-- le toque o no enseñar ese día y sea o no su clase. "Maestro" es quien figura como maestro o ayudante
-- de alguna clase, quien está en el ministerio de enseñanza, o quien tiene un turno en los últimos 60 días
-- o más adelante. Los grupos pequeños siguen igual (solo sus propios líderes).

create or replace function public.is_teacher_anywhere() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.class_teachers t where t.profile_id = auth.uid())
      or public.in_teaching_ministry()
      or exists (select 1 from public.class_schedule s
                 where auth.uid() in (s.teacher_id, s.helper_id) and s.on_date >= current_date - 60)
$$;
revoke all on function public.is_teacher_anywhere() from public;
grant execute on function public.is_teacher_anywhere() to authenticated;

create or replace function public.can_teach_class(p_class uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_teacher_of(p_class)
      or exists (select 1 from public.class_schedule s
                 where s.class_id = p_class and auth.uid() in (s.teacher_id, s.helper_id)
                   and s.on_date >= current_date - 60)
      or (public.is_teacher_anywhere()
          and exists (select 1 from public.classes k
                      where k.id = p_class and k.church_id = public.current_church_id() and coalesce(k.kind, 'escuela') = 'escuela'))
$$;

create or replace function public.can_see_class(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_perm('ens.ver') or public.is_teacher_of(p_class) or public.in_teaching_ministry()
      or exists (select 1 from public.class_schedule s where s.class_id = p_class and auth.uid() in (s.teacher_id, s.helper_id))
      or exists (select 1 from public.classes k where k.id = p_class and k.kind = 'grupo')
      or (public.is_teacher_anywhere()
          and exists (select 1 from public.classes k
                      where k.id = p_class and k.church_id = public.current_church_id() and coalesce(k.kind, 'escuela') = 'escuela'))
$$;

-- Para tomar asistencia hay que ver la ficha del alumno: el maestro ve a los alumnos de las clases donde puede tomarla.
create or replace function public.teaches_contact(p_contact uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.class_students s
                 where s.contact_id = p_contact and public.can_teach_class(s.class_id))
$$;
