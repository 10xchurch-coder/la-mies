-- 0119: el número en el ícono de la app (en la pantalla de inicio del teléfono), como WhatsApp.
--  Suma lo pendiente: avisos sin leer (menos los de chats, que se cuentan por mensaje), mensajes sin leer del
--  chat de la iglesia, de los grupos (no silenciados) y los privados. Lo que la persona apagó en Ajustes no suma.
--  'sin_numero' en notif_off = no mostrar el número. Viaja en cada aviso al teléfono y la app lo actualiza al abrir.

create or replace function public.badge_count_of(p_user uuid) returns integer
language sql stable security definer set search_path = public as $$
  with me as (select p.id, p.church_id, coalesce(p.notif_off, '{}') off from public.profiles p where p.id = p_user)
  select case when (select 'sin_numero' = any(off) from me) then 0 else least(99,
    (select count(*) from public.notifications n where n.user_id = p_user and n.read_at is null
       and n.kind not in ('church_chat', 'group', 'ministry_chat', 'dm', 'outing_chat')
       and public.notif_wanted(p_user, n.kind))
    + (select case when 'chat_iglesia' = any(off) or 'todo' = any(off) then 0 else (
         select count(*) from (select 1 from public.church_chat_messages m
           where m.church_id = me.church_id and m.user_id is distinct from p_user
             and m.created_at > coalesce((select r.read_at from public.chat_reads r where r.user_id = p_user and r.room_key = 'church'),
                                         now() - interval '7 days')
             and not exists (select 1 from public.user_blocks b where b.blocker_id = p_user and b.blocked_id = m.user_id)
           limit 100) t) end from me)
    + (select case when 'grupos' = any(off) or 'todo' = any(off) then 0 else (
         select count(*) from public.chat_group_members gm2 join public.group_messages g on g.group_id = gm2.group_id
         where gm2.profile_id = p_user and not gm2.muted and g.user_id <> p_user
           and g.created_at > coalesce((select r.read_at from public.chat_reads r where r.user_id = p_user and r.room_key = 'group:' || gm2.group_id::text), gm2.joined_at)) end from me)
    + (select case when 'privados' = any(off) or 'todo' = any(off) then 0 else (
         select count(*) from public.dm_messages d where d.recipient_id = p_user and d.read_at is null and d.church_id = me.church_id) end from me)
  )::int end
$$;
revoke all on function public.badge_count_of(uuid) from public, anon, authenticated;

create or replace function public.my_badge() returns integer
language sql stable security definer set search_path = public as $$ select public.badge_count_of(auth.uid()) $$;
revoke all on function public.my_badge() from public, anon;
grant execute on function public.my_badge() to authenticated;

-- El aviso lleva el número para el ícono.
create or replace function public.send_push() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
declare v_token text; v_body jsonb;
begin
  select push_token into v_token from public.profiles where id = new.user_id;
  if v_token is null or v_token = '' then return new; end if;
  if not public.notif_wanted(new.user_id, new.kind) then return new; end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'net' and p.proname = 'http_post') then
    return new;
  end if;
  v_body := jsonb_build_object('to', v_token, 'title', new.title, 'body', new.body, 'sound', 'default',
                               'badge', public.badge_count_of(new.user_id),
                               'data', jsonb_build_object('link', new.link, 'id', new.id, 'kind', new.kind));
  if new.kind = 'nursery_call' then
    v_body := v_body || jsonb_build_object('priority', 'high', 'channelId', 'llamado', 'interruptionLevel', 'time-sensitive', 'ttl', 600);
  end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://exp.host/--/api/v2/push/send', v_body, '{"Content-Type": "application/json"}'::jsonb;
  update public.notifications set push_sent_at = now() where id = new.id;
  return new;
exception when others then
  return new;
end $function$;

create or replace function public.set_notif_off(p_off text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Iniciá sesión'; end if;
  update public.profiles set notif_off = (
    select coalesce(array_agg(distinct x), '{}') from unnest(coalesce(p_off, '{}')) x
    where x in ('todo','sin_numero','chat_iglesia','grupos','ministerios','privados','salidas','oracion','eventos','cumples','seguimiento','clases','servicio','equipo'))
  where id = auth.uid();
end $$;
