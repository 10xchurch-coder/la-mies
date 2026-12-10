-- 0121: el número del ícono cuenta SOLO mensajes de chat sin leer (chat de la iglesia, grupos, ministerios
--       y mensajes privados). Los demás avisos (recordatorios, informes, cumpleaños…) no suman: quedan en la campanita.
create or replace function public.badge_count_of(p_user uuid) returns integer
language sql stable security definer set search_path = public as $$
  with me as (select p.id, p.church_id, coalesce(p.notif_off, '{}') off from public.profiles p where p.id = p_user)
  select case when (select 'sin_numero' = any(off) from me) then 0 else least(99,
    (select case when 'chat_iglesia' = any(off) or 'todo' = any(off) then 0 else (
         select count(*) from (select 1 from public.church_chat_messages m
           where m.church_id = me.church_id and m.user_id is distinct from p_user
             and m.created_at > coalesce((select r.read_at from public.chat_reads r where r.user_id = p_user and r.room_key = 'church'),
                                         now() - interval '2 days')
             and not exists (select 1 from public.user_blocks b where b.blocker_id = p_user and b.blocked_id = m.user_id)
           limit 100) t) end from me)
    + (select case when 'grupos' = any(off) or 'todo' = any(off) then 0 else (
         select count(*) from public.chat_group_members gm2 join public.group_messages g on g.group_id = gm2.group_id
         where gm2.profile_id = p_user and not gm2.muted and g.user_id <> p_user
           and g.created_at > greatest(gm2.joined_at, now() - interval '30 days',
                 coalesce((select r.read_at from public.chat_reads r where r.user_id = p_user and r.room_key = 'group:' || gm2.group_id::text), gm2.joined_at))) end from me)
    + (select case when 'ministerios' = any(off) or 'todo' = any(off) then 0 else (
         select count(*) from public.ministry_members mm join public.ministry_messages x on x.ministry_id = mm.ministry_id
         where mm.profile_id = p_user and x.user_id <> p_user and x.kind <> 'recommendation'
           and x.created_at > coalesce((select r.read_at from public.chat_reads r where r.user_id = p_user and r.room_key = 'ministry:' || mm.ministry_id::text),
                                       now() - interval '2 days')
           and x.created_at > now() - interval '30 days') end from me)
    + (select case when 'privados' = any(off) or 'todo' = any(off) then 0 else (
         select count(*) from public.dm_messages d where d.recipient_id = p_user and d.read_at is null and d.church_id = me.church_id
           and d.created_at > now() - interval '30 days') end from me)
  )::int end
$$;
revoke all on function public.badge_count_of(uuid) from public, anon, authenticated;
