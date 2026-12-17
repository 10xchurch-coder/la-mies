-- Los líderes de cada ministerio: el líder principal (leader_id) y los colíderes marcados en la lista de gente.
create or replace function public.ministry_leader_names() returns table (ministry_id uuid, names text)
language sql stable security definer set search_path = public as $$
  select m.id,
         string_agg(distinct split_part(coalesce(c.name, p.display_name), ' ', 1), ', ')
  from public.ministries m
  left join public.ministry_people mp on mp.ministry_id = m.id
  left join public.contacts c on c.id = mp.contact_id
  left join public.profiles p on p.id = c.profile_id
  where m.church_id = public.current_church_id()
    and (mp.is_leader or (m.leader_id is not null and c.profile_id = m.leader_id))
  group by m.id
  union all
  select m.id, split_part(p.display_name, ' ', 1)
  from public.ministries m join public.profiles p on p.id = m.leader_id
  where m.church_id = public.current_church_id()
    and not exists (select 1 from public.ministry_people mp join public.contacts c on c.id = mp.contact_id
                    where mp.ministry_id = m.id and c.profile_id = m.leader_id)
$$;
revoke all on function public.ministry_leader_names() from public, anon;
grant execute on function public.ministry_leader_names() to authenticated;
