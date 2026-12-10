-- 0117: cuántos mensajes del chat de la iglesia todavía no leí (el numerito rojo en el botón "Chat" de abajo).
--       Cuenta los mensajes de otros que llegaron después de la última vez que abrí el chat de la iglesia
--       (chat_reads, lo marca chat_mark_read). Si nunca lo abrí, cuenta solo los de los últimos 7 días.
--       No cuenta los míos ni los de personas que bloqueé. Tope 100 (la app muestra "99+").

create or replace function public.chat_church_unread() returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from (
    select 1
    from public.church_chat_messages m
    where m.church_id = public.current_church_id()
      and m.user_id is distinct from auth.uid()
      and m.created_at > coalesce(
            (select r.read_at from public.chat_reads r
              where r.user_id = auth.uid() and r.room_key = public.chat_room_key('church', null)),
            now() - interval '7 days')
      and not public.is_blocked_by_me(m.user_id)
    limit 100
  ) t
$$;
revoke all on function public.chat_church_unread() from public, anon;
grant execute on function public.chat_church_unread() to authenticated;
