-- 0118: avisos del teléfono a elección de cada uno, y avisos de los chats con el mensaje escrito.
--  * profiles.notif_off: lo que la persona apagó en Ajustes. 'todo' = ningún aviso en el teléfono.
--    Los avisos igual quedan en la campanita de la app; lo que se apaga es que suene / aparezca en el teléfono.
--    El llamado de la guardería (nursery_call) nunca se apaga.
--  * Chat de la iglesia y chats de ministerios: aviso con "Nombre: mensaje" (como en los grupos).
--    Para no llenar el teléfono, como mucho un aviso por minuto de cada chat.
--  * Mensajes privados: el aviso muestra el mensaje (antes decía solo "te escribió").

alter table public.profiles add column if not exists notif_off text[] not null default '{}';

-- A qué grupo de Ajustes pertenece cada tipo de aviso.
create or replace function public.notif_category(p_kind text) returns text
language sql immutable as $$
  select case
    when p_kind = 'church_chat' then 'chat_iglesia'
    when p_kind = 'group' then 'grupos'
    when p_kind in ('ministry', 'ministry_chat') then 'ministerios'
    when p_kind in ('dm') then 'privados'
    when p_kind in ('outing_chat', 'outing', 'location', 'location_help', 'live', 'meetup') then 'salidas'
    when p_kind in ('prayer', 'prayer_urgent') then 'oracion'
    when p_kind in ('event', 'announcement') then 'eventos'
    when p_kind = 'birthday' then 'cumples'
    when p_kind in ('followup', 'promise', 'promise_missed', 'absences') then 'seguimiento'
    when p_kind in ('class', 'certificate') then 'clases'
    when p_kind in ('duty', 'bus') then 'servicio'
    else 'equipo' end
$$;

create or replace function public.notif_wanted(p_user uuid, p_kind text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_kind = 'nursery_call' or coalesce((
    select not ('todo' = any(p.notif_off) or public.notif_category(p_kind) = any(p.notif_off))
    from public.profiles p where p.id = p_user), true)
$$;

-- El envío al teléfono respeta lo que cada uno eligió.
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

create or replace function public.chat_preview(p_kind text, p_body text) returns text
language sql immutable as $$
  select case p_kind when 'image' then '📷 Foto' when 'file' then '📄 Documento' when 'location' then '📍 Ubicación'
    when 'live' then '📍 Ubicación en vivo' when 'audio' then '🎤 Audio' when 'poll' then '📊 Encuesta'
    else left(coalesce(p_body, ''), 150) end
$$;

-- Chat de la iglesia: aviso a todos los de la iglesia con la app en el teléfono, salvo quien lo apagó.
create or replace function public.church_chat_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if public.feature_on(new.church_id, 'chat') is not true then return null; end if;
  select split_part(coalesce(display_name, 'Alguien'), ' ', 1) into v_name from public.profiles where id = new.user_id;
  insert into public.notifications (church_id, user_id, kind, title, body, link)
  select new.church_id, p.id, 'church_chat', 'Chat de la iglesia', v_name || ': ' || public.chat_preview(new.kind, new.body), '/t-chat'
  from public.profiles p
  where p.church_id = new.church_id and p.disabled_at is null and p.id <> new.user_id
    and coalesce(p.push_token, '') <> ''
    and not ('todo' = any(p.notif_off) or 'chat_iglesia' = any(p.notif_off))
    and not exists (select 1 from public.user_blocks b where b.blocker_id = p.id and b.blocked_id = new.user_id)
    and not exists (select 1 from public.notifications n where n.user_id = p.id and n.kind = 'church_chat'
                    and n.created_at > now() - interval '1 minute');
  return null;
exception when others then
  return null;
end $$;
drop trigger if exists church_chat_notify on public.church_chat_messages;
create trigger church_chat_notify after insert on public.church_chat_messages for each row execute function public.church_chat_notify();

-- Chats de ministerios: además de los anuncios, los mensajes comunes (como mucho uno por minuto).
create or replace function public.ministry_chat_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_min text; v_name text;
begin
  if new.kind in ('announcement', 'recommendation') then return null; end if;
  select name into v_min from public.ministries where id = new.ministry_id;
  select split_part(coalesce(display_name, 'Alguien'), ' ', 1) into v_name from public.profiles where id = new.user_id;
  insert into public.notifications (church_id, user_id, kind, title, body, link)
  select new.church_id, mm.profile_id, 'ministry_chat', coalesce(v_min, 'Ministerio'), v_name || ': ' || public.chat_preview(new.kind, new.body),
         '/ministerio/' || new.ministry_id
  from public.ministry_members mm join public.profiles p on p.id = mm.profile_id
  where mm.ministry_id = new.ministry_id and mm.profile_id <> new.user_id and p.disabled_at is null
    and coalesce(p.push_token, '') <> ''
    and not ('todo' = any(p.notif_off) or 'ministerios' = any(p.notif_off))
    and not exists (select 1 from public.notifications n where n.user_id = mm.profile_id and n.kind = 'ministry_chat'
                    and n.link = '/ministerio/' || new.ministry_id and n.created_at > now() - interval '1 minute');
  return null;
exception when others then
  return null;
end $$;
drop trigger if exists ministry_chat_notify on public.ministry_messages;
create trigger ministry_chat_notify after insert on public.ministry_messages for each row execute function public.ministry_chat_notify();

-- Leer y guardar lo que cada uno eligió.
create or replace function public.my_notif_off() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(notif_off, '{}') from public.profiles where id = auth.uid()
$$;
create or replace function public.set_notif_off(p_off text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Iniciá sesión'; end if;
  update public.profiles set notif_off = (
    select coalesce(array_agg(distinct x), '{}') from unnest(coalesce(p_off, '{}')) x
    where x in ('todo','chat_iglesia','grupos','ministerios','privados','salidas','oracion','eventos','cumples','seguimiento','clases','servicio','equipo'))
  where id = auth.uid();
end $$;
revoke all on function public.my_notif_off(), public.set_notif_off(text[]), public.notif_wanted(uuid, text) from public, anon;
grant execute on function public.my_notif_off(), public.set_notif_off(text[]) to authenticated;

-- Mensajes privados: el aviso muestra el mensaje y llega en cada mensaje (como mucho uno por minuto de cada persona).
create or replace function public.dm_send(p_to uuid, p_body text, p_kind text default 'text', p_path text default null, p_name text default null, p_size integer default null, p_reply uuid default null)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_me uuid := auth.uid(); v_church uuid; v_name text; v_id uuid; v_kind text := coalesce(p_kind, 'text'); v_body text := btrim(coalesce(p_body, ''));
        v_ruser uuid; v_rbody text; v_rkind text; v_ratt text;
begin
  if v_me is null then raise exception 'Iniciá sesión'; end if;
  select church_id, display_name into v_church, v_name from public.profiles where id = v_me and disabled_at is null;
  if v_church is null then raise exception 'Primero entrá a tu iglesia'; end if;
  if p_to is null or p_to = v_me then raise exception 'Elegí a quién le escribís'; end if;
  if not exists (select 1 from public.profiles where id = p_to and church_id = v_church and disabled_at is null) then
    raise exception 'Esa persona no es de tu iglesia';
  end if;
  if public.dm_blocked_between(v_me, p_to) then raise exception 'No se le puede escribir a esta persona'; end if;
  if v_kind not in ('text', 'image', 'file') then raise exception 'Tipo de mensaje inválido'; end if;
  if v_kind = 'text' and length(v_body) < 1 then raise exception 'Escribí el mensaje'; end if;
  if length(v_body) > 4000 then raise exception 'El mensaje es muy largo'; end if;
  if v_kind <> 'text' then
    if p_path is null or split_part(p_path, '/', 1) <> v_church::text then raise exception 'Archivo inválido'; end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'chat' and o.name = p_path and coalesce(o.owner_id, '') = v_me::text) then
      raise exception 'Archivo inválido';
    end if;
  end if;
  if (select count(*) from public.dm_messages where sender_id = v_me and created_at > now() - interval '1 hour') >= 200 then
    raise exception 'Mandaste muchos mensajes seguidos. Probá de nuevo en un rato.';
  end if;
  if p_reply is not null then
    select m.sender_id, m.body, m.kind, m.attachment_name into v_ruser, v_rbody, v_rkind, v_ratt from public.dm_messages m
     where m.id = p_reply and m.church_id = v_church
       and ((m.sender_id = v_me and m.recipient_id = p_to) or (m.sender_id = p_to and m.recipient_id = v_me));
  end if;
  insert into public.dm_messages (church_id, sender_id, recipient_id, kind, body, attachment_path, attachment_name, attachment_size, reply_to, reply_name, reply_body, reply_kind)
  values (v_church, v_me, p_to, v_kind, v_body, case when v_kind = 'text' then null else p_path end,
          case when v_kind = 'text' then null else left(p_name, 200) end, case when v_kind = 'text' then null else p_size end,
          case when v_ruser is not null then p_reply end,
          case when v_ruser is not null then (select coalesce(display_name, 'Alguien') from public.profiles where id = v_ruser) end,
          case when v_ruser is not null then left(coalesce(nullif(btrim(v_rbody), ''), v_ratt, ''), 200) end,
          case when v_ruser is not null then v_rkind end)
  returning id into v_id;
  if not exists (select 1 from public.notifications n where n.user_id = p_to and n.kind = 'dm' and n.link = '/mensajes/' || v_me::text and n.created_at > now() - interval '1 minute') then
    perform public.notify(p_to, 'dm', coalesce(v_name, 'Un hermano'), public.chat_preview(v_kind, v_body), '/mensajes/' || v_me::text);
  end if;
  return v_id;
end $$;
