-- 0120: el número del ícono cuenta solo lo NUEVO, como WhatsApp.
--  Antes sumaba todos los avisos sin leer de siempre (recordatorios de seguimiento de hace un mes, etc.) y
--  llegaba a 99 sin que hubiera nada nuevo. Ahora los avisos cuentan solo si llegaron después de la última vez
--  que la persona abrió la campanita (y como mucho de la última semana). Los mensajes de chat se cuentan igual.
--  Los avisos viejos siguen en la campanita como siempre.

alter table public.profiles add column if not exists notifs_seen_at timestamptz;

create or replace function public.mark_notifs_seen() returns void
language sql security definer set search_path = public as $$
  update public.profiles set notifs_seen_at = now() where id = auth.uid()
$$;
revoke all on function public.mark_notifs_seen() from public, anon;
grant execute on function public.mark_notifs_seen() to authenticated;

create or replace function public.badge_count_of(p_user uuid) returns integer
language sql stable security definer set search_path = public as $$
  with me as (select p.id, p.church_id, coalesce(p.notif_off, '{}') off,
                     greatest(coalesce(p.notifs_seen_at, now() - interval '2 days'), now() - interval '7 days') seen
              from public.profiles p where p.id = p_user)
  select case when (select 'sin_numero' = any(off) from me) then 0 else least(99,
    (select count(*) from public.notifications n, me where n.user_id = p_user and n.read_at is null and n.created_at > me.seen
       and n.kind not in ('church_chat', 'group', 'ministry_chat', 'dm', 'outing_chat')
       and public.notif_wanted(p_user, n.kind))
    + (select case when 'chat_iglesia' = any(off) or 'todo' = any(off) then 0 else (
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
    + (select case when 'privados' = any(off) or 'todo' = any(off) then 0 else (
         select count(*) from public.dm_messages d where d.recipient_id = p_user and d.read_at is null and d.church_id = me.church_id
           and d.created_at > now() - interval '30 days') end from me)
  )::int end
$$;
revoke all on function public.badge_count_of(uuid) from public, anon, authenticated;
