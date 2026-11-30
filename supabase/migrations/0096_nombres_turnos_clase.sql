-- 0096: los maestros ven los nombres de quién enseña y ayuda en cada fecha, aunque no puedan abrir la ficha
-- de esa persona (antes a un maestro le salía "Sin maestro" y no veía a los ayudantes).
-- Solo nombres, y solo de clases que la persona ya puede ver.
create or replace function public.class_people_names(p_class uuid)
returns table (kind text, ref_date date, ref_id uuid, teacher_name text, helper_name text)
language sql stable security definer set search_path = public as $$
  select 'turno', s.on_date, s.id,
         coalesce(tc.name, tp.display_name),
         coalesce(hc.name, hp.display_name)
  from public.class_schedule s
  left join public.contacts tc on tc.id = s.teacher_contact_id
  left join public.profiles tp on tp.id = s.teacher_id
  left join public.contacts hc on hc.id = s.helper_contact_id
  left join public.profiles hp on hp.id = s.helper_id
  where s.class_id = p_class and public.can_see_class(p_class)
  union all
  select 'maestro', null, coalesce(t.profile_id, t.contact_id),
         coalesce(c.name, p.display_name), null
  from public.class_teachers t
  left join public.contacts c on c.id = t.contact_id
  left join public.profiles p on p.id = t.profile_id
  where t.class_id = p_class and public.can_see_class(p_class)
$$;
revoke all on function public.class_people_names(uuid) from public;
grant execute on function public.class_people_names(uuid) to authenticated;
