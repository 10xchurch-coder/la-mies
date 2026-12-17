-- El pastor (permiso admin.permisos) puede ver y responder en todos los grupos de chat de su iglesia,
-- aunque no esté adentro. Los demás siguen viendo solo sus grupos.

create or replace function public.is_chat_group_member(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.chat_group_members m join public.chat_groups g on g.id = m.group_id
                 where m.group_id = p_group and m.profile_id = auth.uid() and g.church_id = public.current_church_id())
      or (coalesce(public.is_admin(), false)
          and exists (select 1 from public.chat_groups g where g.id = p_group and g.church_id = public.current_church_id()))
$$;

-- Todos los grupos de la iglesia, solo para el pastor: nombre, cuántos son, el último mensaje y si él está adentro.
create or replace function public.church_all_groups() returns table (id uuid, name text, members int, description text,
  last_body text, last_kind text, last_name text, last_at timestamptz, inside boolean, auto boolean, only_admins boolean)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, (select count(*)::int from public.chat_group_members x where x.group_id = g.id), g.description,
         l.body, l.kind, (select split_part(coalesce(p.display_name, 'Alguien'), ' ', 1) from public.profiles p where p.id = l.user_id),
         coalesce(l.created_at, g.created_at),
         exists (select 1 from public.chat_group_members m where m.group_id = g.id and m.profile_id = auth.uid()),
         g.auto_kind is not null, g.only_admins
  from public.chat_groups g
  left join lateral (select gm.* from public.group_messages gm where gm.group_id = g.id order by gm.created_at desc limit 1) l on true
  where g.church_id = public.current_church_id() and coalesce(public.is_admin(), false)
  order by coalesce(l.created_at, g.created_at) desc
$$;
revoke all on function public.church_all_groups() from public, anon;
grant execute on function public.church_all_groups() to authenticated;
