-- Responder a un mensaje (como WhatsApp): se desliza el mensaje y la respuesta lleva arriba la cita del original.
-- La cita (nombre y texto) la copia la base al guardar, desde el mensaje original del MISMO chat (no se puede inventar).

do $$
declare t text;
begin
  foreach t in array array['church_chat_messages','outing_chat_messages','ministry_messages','group_messages','dm_messages'] loop
    execute format('alter table public.%I add column if not exists reply_to uuid, add column if not exists reply_name text, add column if not exists reply_body text, add column if not exists reply_kind text', t);
  end loop;
end $$;

create or replace function public.chat_reply_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_body text; v_kind text; v_att text; v_ok boolean := false;
begin
  new.reply_name := null; new.reply_body := null; new.reply_kind := null;
  if new.reply_to is null then return new; end if;
  if tg_table_name = 'church_chat_messages' then
    select user_id, body, kind, attachment_name, true into v_user, v_body, v_kind, v_att, v_ok from public.church_chat_messages where id = new.reply_to and church_id = new.church_id;
  elsif tg_table_name = 'outing_chat_messages' then
    select user_id, body, kind, attachment_name, true into v_user, v_body, v_kind, v_att, v_ok from public.outing_chat_messages where id = new.reply_to and church_id = new.church_id;
  elsif tg_table_name = 'ministry_messages' then
    select user_id, body, kind, attachment_name, true into v_user, v_body, v_kind, v_att, v_ok from public.ministry_messages where id = new.reply_to and church_id = new.church_id and ministry_id = new.ministry_id and kind <> 'recommendation';
  elsif tg_table_name = 'group_messages' then
    select user_id, body, kind, attachment_name, true into v_user, v_body, v_kind, v_att, v_ok from public.group_messages where id = new.reply_to and church_id = new.church_id and group_id = new.group_id;
  end if;
  if not coalesce(v_ok, false) then new.reply_to := null; return new; end if;
  select coalesce(display_name, 'Alguien') into new.reply_name from public.profiles where id = v_user;
  new.reply_kind := case when v_kind = 'message' then 'text' else v_kind end;
  new.reply_body := left(coalesce(nullif(btrim(v_body), ''), v_att, ''), 200);
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['church_chat_messages','outing_chat_messages','ministry_messages','group_messages'] loop
    execute format('drop trigger if exists chat_reply_fill on public.%I', t);
    execute format('create trigger chat_reply_fill before insert on public.%I for each row execute function public.chat_reply_fill()', t);
  end loop;
end $$;

-- Las listas de cada chat devuelven también la cita.
drop function if exists public.church_chat_list(timestamptz, integer);
create function public.church_chat_list(p_before timestamptz default null, p_limit integer default 60)
returns table(id uuid, user_id uuid, name text, photo_path text, body text, created_at timestamptz, mine boolean, kind text, attachment_path text, attachment_name text, attachment_size integer, lat double precision, lng double precision, live_until timestamptz, live_updated_at timestamptz, reply_to uuid, reply_name text, reply_body text, reply_kind text)
language sql stable security definer set search_path to 'public' as $$
  select m.id, m.user_id, coalesce(p.display_name, 'Alguien'),
         (select k.photo_path from public.contacts k where k.profile_id = m.user_id limit 1),
         m.body, m.created_at, m.user_id = auth.uid(), m.kind, m.attachment_path, m.attachment_name, m.attachment_size,
         m.lat, m.lng, m.live_until, m.live_updated_at, m.reply_to, m.reply_name, m.reply_body, m.reply_kind
  from public.church_chat_messages m
  left join public.profiles p on p.id = m.user_id
  where m.church_id = public.current_church_id() and not public.is_blocked_by_me(m.user_id)
    and (p_before is null or m.created_at < p_before)
  order by m.created_at desc
  limit least(greatest(coalesce(p_limit, 60), 1), 200)
$$;

drop function if exists public.outing_chat_list(timestamptz, integer);
create function public.outing_chat_list(p_before timestamptz default null, p_limit integer default 80)
returns table(id uuid, user_id uuid, name text, photo_path text, body text, created_at timestamptz, mine boolean, kind text, attachment_path text, attachment_name text, attachment_size integer, lat double precision, lng double precision, live_until timestamptz, live_updated_at timestamptz, reply_to uuid, reply_name text, reply_body text, reply_kind text)
language sql stable security definer set search_path to 'public' as $$
  select m.id, m.user_id, coalesce(p.display_name, 'Alguien'),
         (select k.photo_path from public.contacts k where k.profile_id = m.user_id limit 1),
         m.body, m.created_at, m.user_id = auth.uid(), m.kind, m.attachment_path, m.attachment_name, m.attachment_size,
         m.lat, m.lng, m.live_until, m.live_updated_at, m.reply_to, m.reply_name, m.reply_body, m.reply_kind
  from public.outing_chat_messages m
  left join public.profiles p on p.id = m.user_id
  where m.church_id = public.current_church_id() and m.created_at > now() - interval '12 hours'
    and (public.in_outing_now() or public.has_perm('evang.ver_salidas'))
    and not public.is_blocked_by_me(m.user_id)
    and (p_before is null or m.created_at < p_before)
  order by m.created_at desc
  limit least(greatest(coalesce(p_limit, 80), 1), 200)
$$;

drop function if exists public.ministry_chat_list(uuid, timestamptz, integer);
create function public.ministry_chat_list(p_ministry uuid, p_before timestamptz default null, p_limit integer default 60)
returns table(id uuid, user_id uuid, name text, photo_path text, body text, created_at timestamptz, mine boolean, kind text, attachment_path text, attachment_name text, attachment_size integer, lat double precision, lng double precision, live_until timestamptz, live_updated_at timestamptz, reply_to uuid, reply_name text, reply_body text, reply_kind text)
language sql stable security definer set search_path to 'public' as $$
  select m.id, m.user_id, coalesce(p.display_name, 'Alguien'),
         (select k.photo_path from public.contacts k where k.profile_id = m.user_id limit 1),
         m.body, m.created_at, m.user_id = auth.uid(), case when m.kind = 'message' then 'text' else m.kind end,
         m.attachment_path, m.attachment_name, m.attachment_size, m.lat, m.lng, m.live_until, m.live_updated_at,
         m.reply_to, m.reply_name, m.reply_body, m.reply_kind
  from public.ministry_messages m
  left join public.profiles p on p.id = m.user_id
  where m.ministry_id = p_ministry and m.church_id = public.current_church_id() and m.kind <> 'recommendation'
    and public.chat_can_access('ministry', p_ministry)
    and not public.is_blocked_by_me(m.user_id)
    and (p_before is null or m.created_at < p_before)
  order by m.created_at desc
  limit least(greatest(coalesce(p_limit, 60), 1), 200)
$$;

drop function if exists public.group_chat_list(uuid, timestamptz, integer);
create function public.group_chat_list(p_group uuid, p_before timestamptz default null, p_limit integer default 60)
returns table(id uuid, user_id uuid, name text, photo_path text, body text, created_at timestamptz, mine boolean, kind text, attachment_path text, attachment_name text, attachment_size integer, lat double precision, lng double precision, live_until timestamptz, live_updated_at timestamptz, reply_to uuid, reply_name text, reply_body text, reply_kind text)
language sql stable security definer set search_path to 'public' as $$
  select m.id, m.user_id, coalesce(p.display_name, 'Alguien'), (select k.photo_path from public.contacts k where k.profile_id = m.user_id limit 1),
         m.body, m.created_at, m.user_id = auth.uid(), m.kind, m.attachment_path, m.attachment_name, m.attachment_size, m.lat, m.lng, m.live_until, m.live_updated_at,
         m.reply_to, m.reply_name, m.reply_body, m.reply_kind
  from public.group_messages m left join public.profiles p on p.id = m.user_id
  where m.group_id = p_group and m.church_id = public.current_church_id() and public.is_chat_group_member(p_group)
    and not public.is_blocked_by_me(m.user_id) and (p_before is null or m.created_at < p_before)
  order by m.created_at desc
  limit least(greatest(coalesce(p_limit, 60), 1), 200)
$$;

-- Mensajes privados: la respuesta solo puede citar un mensaje de la misma conversación.
drop function if exists public.dm_thread(uuid, timestamptz);
create function public.dm_thread(p_with uuid, p_before timestamptz default null)
returns table(id uuid, body text, kind text, attachment_path text, attachment_name text, attachment_size integer, created_at timestamptz, mine boolean, read_at timestamptz, reply_to uuid, reply_name text, reply_body text, reply_kind text)
language sql stable security definer set search_path to 'public' as $$
  select * from (
    select m.id, m.body, m.kind, m.attachment_path, m.attachment_name, m.attachment_size, m.created_at, m.sender_id = auth.uid(), m.read_at,
           m.reply_to, m.reply_name, m.reply_body, m.reply_kind
    from public.dm_messages m
    where m.church_id = public.current_church_id()
      and ((m.sender_id = auth.uid() and m.recipient_id = p_with) or (m.sender_id = p_with and m.recipient_id = auth.uid()))
      and (p_before is null or m.created_at < p_before)
    order by m.created_at desc limit 200) t
  order by t.created_at asc
$$;

drop function if exists public.dm_send(uuid, text, text, text, text, integer);
create function public.dm_send(p_to uuid, p_body text, p_kind text default 'text', p_path text default null, p_name text default null, p_size integer default null, p_reply uuid default null)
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
  if (select count(*) from public.dm_messages where sender_id = v_me and recipient_id = p_to and read_at is null) = 1 then
    perform public.notify(p_to, 'dm', 'Mensaje privado', coalesce(v_name, 'Un hermano') || ' te escribió', '/mensajes/' || v_me::text);
  end if;
  return v_id;
end $$;

do $$
declare f text;
begin
  foreach f in array array['church_chat_list(timestamptz, integer)','outing_chat_list(timestamptz, integer)','ministry_chat_list(uuid, timestamptz, integer)',
                           'group_chat_list(uuid, timestamptz, integer)','dm_thread(uuid, timestamptz)','dm_send(uuid, text, text, text, text, integer, uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
