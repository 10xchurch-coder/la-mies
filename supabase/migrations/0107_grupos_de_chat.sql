-- Grupos de chat, como en WhatsApp: cualquiera arma un grupo con las personas que elige.
-- El pastor, la secretaría y los líderes también pueden armarlo de una: "Mujeres", "Varones", "Jóvenes", "Equipo", "Maestros".
-- Los mensajes funcionan igual que los otros chats (fotos, documentos, ubicación, tildes, reacciones): sala 'group'.

create table if not exists public.chat_groups (
  id          uuid primary key default gen_random_uuid(),
  church_id   uuid not null default public.current_church_id() references public.churches(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 2 and 60),
  description text check (description is null or length(description) <= 300),
  only_admins boolean not null default false,          -- "solo los administradores mandan mensajes"
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create table if not exists public.chat_group_members (
  group_id   uuid not null references public.chat_groups(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  admin      boolean not null default false,
  muted      boolean not null default false,
  joined_at  timestamptz not null default now(),
  primary key (group_id, profile_id)
);
create index if not exists chat_group_members_profile_idx on public.chat_group_members (profile_id);
create table if not exists public.group_messages (
  id              uuid primary key default gen_random_uuid(),
  church_id       uuid not null default public.current_church_id() references public.churches(id) on delete cascade,
  group_id        uuid not null references public.chat_groups(id) on delete cascade,
  user_id         uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind            text not null default 'text',
  body            text not null default '',
  attachment_path text, attachment_name text, attachment_size integer,
  lat double precision, lng double precision, live_until timestamptz, live_updated_at timestamptz,
  created_at      timestamptz not null default now(),
  constraint group_messages_kind_check check (
    kind in ('text', 'image', 'file', 'location', 'live') and length(body) <= 4000
    and (kind in ('image', 'file', 'location', 'live') or length(btrim(body)) >= 1)
    and ((kind in ('image', 'file')) = (attachment_path is not null))
    and ((kind in ('location', 'live')) = (lat is not null and lng is not null)))
);
create index if not exists group_messages_time_idx on public.group_messages (group_id, created_at desc);

alter table public.chat_groups enable row level security;
alter table public.chat_group_members enable row level security;
alter table public.group_messages enable row level security;

create or replace function public.is_chat_group_member(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.chat_group_members m join public.chat_groups g on g.id = m.group_id
                 where m.group_id = p_group and m.profile_id = auth.uid() and g.church_id = public.current_church_id())
$$;
create or replace function public.is_chat_group_admin(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.chat_group_members m join public.chat_groups g on g.id = m.group_id
                 where m.group_id = p_group and m.profile_id = auth.uid() and m.admin and g.church_id = public.current_church_id())
$$;

drop policy if exists chat_groups_read on public.chat_groups;
create policy chat_groups_read on public.chat_groups for select to authenticated using (public.is_chat_group_member(id));
drop policy if exists chat_group_members_read on public.chat_group_members;
create policy chat_group_members_read on public.chat_group_members for select to authenticated using (public.is_chat_group_member(group_id));
grant select on public.chat_groups, public.chat_group_members to authenticated;

drop policy if exists group_messages_read on public.group_messages;
create policy group_messages_read on public.group_messages for select to authenticated
  using (church_id = public.current_church_id() and public.is_chat_group_member(group_id));
drop policy if exists group_messages_insert on public.group_messages;
create policy group_messages_insert on public.group_messages for insert to authenticated
  with check (church_id = public.current_church_id() and user_id = auth.uid() and public.is_chat_group_member(group_id)
              and (public.is_chat_group_admin(group_id) or not (select g.only_admins from public.chat_groups g where g.id = group_id))
              and exists (select 1 from public.profiles p where p.id = auth.uid() and p.disabled_at is null));
drop policy if exists group_messages_delete on public.group_messages;
create policy group_messages_delete on public.group_messages for delete to authenticated
  using (church_id = public.current_church_id() and (user_id = auth.uid() or public.is_chat_group_admin(group_id)));
grant select, insert, delete on public.group_messages to authenticated;
alter publication supabase_realtime add table public.group_messages;

-- ---------- Los grupos ----------
-- Las personas que entran en un grupo armado de una ("Mujeres", "Varones"…). Solo cuentas activas de la iglesia.
create or replace function public.group_template_people(p_kind text) returns table (profile_id uuid)
language sql stable security definer set search_path = public as $$
  select distinct p.id from public.profiles p
  left join lateral (select c.* from public.contacts c where c.profile_id = p.id and c.church_id = p.church_id and not c.archived order by c.created_at limit 1) c on true
  where p.church_id = public.current_church_id() and p.disabled_at is null and p.role::text <> 'app_admin'
    and case p_kind
      when 'mujeres' then c.sex = 'f'
      when 'varones' then c.sex = 'm'
      when 'jovenes' then coalesce(extract(year from age(c.birthdate))::int, c.age) between 13 and 30
      when 'equipo' then p.role::text in ('admin', 'secretary', 'assistant_pastor', 'deacon', 'captain', 'evangelism')
      when 'maestros' then exists (select 1 from public.class_teachers t join public.classes k on k.id = t.class_id
                                   where k.church_id = p.church_id and (t.profile_id = p.id or t.contact_id = c.id))
      else false end
$$;
revoke all on function public.group_template_people(text) from public, anon;
grant execute on function public.group_template_people(text) to authenticated;

-- Armar un grupo. Quien lo arma queda como administrador. p_template: 'mujeres', 'varones', 'jovenes', 'equipo', 'maestros'
-- (solo el pastor, la secretaría o los líderes) o null; p_people: las personas elegidas a mano (se suman a las del modelo).
create or replace function public.group_create(p_name text, p_people uuid[], p_template text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_church uuid := public.current_church_id(); v_id uuid;
begin
  if v_church is null or auth.uid() is null then raise exception 'Tenés que entrar a la app'; end if;
  if length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'Poné un nombre al grupo'; end if;
  if p_template is not null and not (coalesce(public.is_staff(), false) or coalesce(public.is_captain_or_admin(), false)) then
    raise exception 'Los grupos armados de una los hace el pastor, la secretaría o un líder';
  end if;
  insert into public.chat_groups (church_id, name, created_by) values (v_church, btrim(p_name), auth.uid()) returning id into v_id;
  insert into public.chat_group_members (group_id, profile_id, admin) values (v_id, auth.uid(), true);
  insert into public.chat_group_members (group_id, profile_id)
  select v_id, x.id from (
    select unnest(coalesce(p_people, '{}')) as id
    union select profile_id from public.group_template_people(p_template) where p_template is not null
  ) x join public.profiles p on p.id = x.id and p.church_id = v_church and p.disabled_at is null
  on conflict do nothing;
  return v_id;
end $$;

create or replace function public.group_add(p_group uuid, p_people uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_chat_group_admin(p_group) then raise exception 'Solo los administradores del grupo suman personas'; end if;
  insert into public.chat_group_members (group_id, profile_id)
  select p_group, p.id from public.profiles p where p.id = any (coalesce(p_people, '{}')) and p.church_id = public.current_church_id() and p.disabled_at is null
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Sacar a alguien (admin) o salir yo. Si se va el último administrador, el más antiguo pasa a serlo.
create or replace function public.group_remove(p_group uuid, p_person uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_person <> auth.uid() and not public.is_chat_group_admin(p_group) then raise exception 'Solo los administradores sacan personas del grupo'; end if;
  if not public.is_chat_group_member(p_group) then raise exception 'No estás en este grupo'; end if;
  delete from public.chat_group_members where group_id = p_group and profile_id = p_person;
  if not exists (select 1 from public.chat_group_members where group_id = p_group and admin) then
    update public.chat_group_members set admin = true
    where (group_id, profile_id) = (select group_id, profile_id from public.chat_group_members where group_id = p_group order by joined_at limit 1);
  end if;
  if not exists (select 1 from public.chat_group_members where group_id = p_group) then delete from public.chat_groups where id = p_group; end if;
end $$;

create or replace function public.group_update(p_group uuid, p_name text, p_description text, p_only_admins boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_chat_group_admin(p_group) then raise exception 'Solo los administradores cambian el grupo'; end if;
  if length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'Poné un nombre al grupo'; end if;
  update public.chat_groups set name = btrim(p_name), description = nullif(btrim(coalesce(p_description, '')), ''), only_admins = coalesce(p_only_admins, false) where id = p_group;
end $$;

create or replace function public.group_set_admin(p_group uuid, p_person uuid, p_admin boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_chat_group_admin(p_group) then raise exception 'Solo los administradores nombran administradores'; end if;
  update public.chat_group_members set admin = p_admin where group_id = p_group and profile_id = p_person;
  if not exists (select 1 from public.chat_group_members where group_id = p_group and admin)
     and not exists (select 1 from public.chat_groups where id = p_group and auto_kind is not null) then
    raise exception 'El grupo tiene que tener al menos un administrador';
  end if;
end $$;

create or replace function public.group_mute(p_group uuid, p_muted boolean) returns void
language sql security definer set search_path = public as $$
  update public.chat_group_members set muted = p_muted where group_id = p_group and profile_id = auth.uid()
$$;

-- Mis grupos con el último mensaje y cuántos no leí.
create or replace function public.my_groups() returns table (id uuid, name text, members int, admin boolean, muted boolean, only_admins boolean, description text,
  last_body text, last_kind text, last_name text, last_mine boolean, last_at timestamptz, unread int)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, (select count(*)::int from public.chat_group_members x where x.group_id = g.id), m.admin, m.muted, g.only_admins, g.description,
         l.body, l.kind, (select split_part(coalesce(p.display_name, 'Alguien'), ' ', 1) from public.profiles p where p.id = l.user_id), l.user_id = auth.uid(),
         coalesce(l.created_at, g.created_at),
         (select count(*)::int from public.group_messages gm where gm.group_id = g.id and gm.user_id <> auth.uid()
            and gm.created_at > coalesce((select r.read_at from public.chat_reads r where r.user_id = auth.uid() and r.room_key = 'group:' || g.id::text), m.joined_at))
  from public.chat_group_members m join public.chat_groups g on g.id = m.group_id and g.church_id = public.current_church_id()
  left join lateral (select gm.* from public.group_messages gm where gm.group_id = g.id order by gm.created_at desc limit 1) l on true
  where m.profile_id = auth.uid()
  order by coalesce(l.created_at, g.created_at) desc
$$;

create or replace function public.group_members(p_group uuid) returns table (profile_id uuid, name text, photo_path text, admin boolean, me boolean)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(p.display_name, 'Alguien'), (select k.photo_path from public.contacts k where k.profile_id = p.id limit 1), m.admin, p.id = auth.uid()
  from public.chat_group_members m join public.profiles p on p.id = m.profile_id
  where m.group_id = p_group and (public.is_chat_group_member(p_group) or public.is_chat_group_admin(p_group))
  order by m.admin desc, p.display_name
$$;

create or replace function public.group_chat_list(p_group uuid, p_before timestamptz default null, p_limit int default 60)
returns table (id uuid, user_id uuid, name text, photo_path text, body text, created_at timestamptz, mine boolean, kind text, attachment_path text, attachment_name text,
  attachment_size integer, lat double precision, lng double precision, live_until timestamptz, live_updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, m.user_id, coalesce(p.display_name, 'Alguien'), (select k.photo_path from public.contacts k where k.profile_id = m.user_id limit 1),
         m.body, m.created_at, m.user_id = auth.uid(), m.kind, m.attachment_path, m.attachment_name, m.attachment_size, m.lat, m.lng, m.live_until, m.live_updated_at
  from public.group_messages m left join public.profiles p on p.id = m.user_id
  where m.group_id = p_group and m.church_id = public.current_church_id() and public.is_chat_group_member(p_group)
    and not public.is_blocked_by_me(m.user_id) and (p_before is null or m.created_at < p_before)
  order by m.created_at desc
  limit least(greatest(coalesce(p_limit, 60), 1), 200)
$$;

revoke all on function public.group_create(text, uuid[], text), public.group_add(uuid, uuid[]), public.group_remove(uuid, uuid), public.group_update(uuid, text, text, boolean),
  public.group_set_admin(uuid, uuid, boolean), public.group_mute(uuid, boolean), public.my_groups(), public.group_members(uuid), public.group_chat_list(uuid, timestamptz, int) from public, anon;
grant execute on function public.group_create(text, uuid[], text), public.group_add(uuid, uuid[]), public.group_remove(uuid, uuid), public.group_update(uuid, text, text, boolean),
  public.group_set_admin(uuid, uuid, boolean), public.group_mute(uuid, boolean), public.my_groups(), public.group_members(uuid), public.group_chat_list(uuid, timestamptz, int) to authenticated;

-- Aviso al teléfono de los del grupo (no al que escribe ni a los que silenciaron el grupo). Uno por minuto por grupo, para no llenar.
create or replace function public.group_message_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_group text; v_name text; v_text text;
begin
  select name into v_group from public.chat_groups where id = new.group_id;
  select split_part(coalesce(display_name, 'Alguien'), ' ', 1) into v_name from public.profiles where id = new.user_id;
  v_text := v_name || ': ' || case new.kind when 'image' then '📷 Foto' when 'file' then '📄 Documento' when 'location' then '📍 Ubicación' when 'live' then '📍 Ubicación en vivo' else left(new.body, 150) end;
  insert into public.notifications (church_id, user_id, kind, title, body, link)
  select new.church_id, m.profile_id, 'group', v_group, v_text, '/mensajes/grupo/' || new.group_id
  from public.chat_group_members m
  where m.group_id = new.group_id and m.profile_id <> new.user_id and not m.muted
    and not exists (select 1 from public.notifications n where n.user_id = m.profile_id and n.kind = 'group'
                    and n.link = '/mensajes/grupo/' || new.group_id and n.created_at > now() - interval '1 minute');
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists group_messages_notify on public.group_messages;
create trigger group_messages_notify after insert on public.group_messages for each row execute function public.group_message_notify();

-- ---------- La sala 'group' en las funciones comunes de los chats (p_ministry lleva el id del grupo) ----------
create or replace function public.chat_room_key(p_room text, p_ministry uuid) returns text
language sql immutable as $$
  select case when p_room in ('ministry', 'group') then p_room || ':' || p_ministry::text else p_room end
$$;

create or replace function public.chat_can_access(p_room text, p_ministry uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is not null and public.current_church_id() is not null and case p_room
    when 'church' then true
    when 'outing' then public.in_outing_now() or public.has_perm('evang.ver_salidas')
    when 'ministry' then p_ministry is not null
      and exists (select 1 from public.ministries m where m.id = p_ministry and m.church_id = public.current_church_id())
      and (public.is_ministry_member(p_ministry) or public.is_ministry_leader(p_ministry))
    when 'group' then p_ministry is not null and public.is_chat_group_member(p_ministry)
    else false end
$$;

create or replace function public.chat_mark_delivered() returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_church uuid := public.current_church_id(); v_uid uuid := auth.uid();
begin
  if v_uid is null or v_church is null then return; end if;
  insert into public.chat_reads (user_id, room_key, church_id, delivered_at)
  select v_uid, k, v_church, now()
  from (select 'church'::text as k
        union all select 'outing' where public.in_outing_now()
        union all select 'ministry:' || mm.ministry_id::text from public.ministry_members mm
          join public.ministries m on m.id = mm.ministry_id and m.church_id = v_church
          where mm.profile_id = v_uid
        union all select 'group:' || gm.group_id::text from public.chat_group_members gm
          join public.chat_groups g on g.id = gm.group_id and g.church_id = v_church
          where gm.profile_id = v_uid) rooms
  on conflict (user_id, room_key) do update set delivered_at = now();
end $$;

create or replace function public.chat_receipts(p_room text, p_ministry uuid default null)
returns table (user_id uuid, name text, photo_path text, delivered_at timestamptz, read_at timestamptz)
language plpgsql stable security definer set search_path to 'public' as $$
#variable_conflict use_column
declare
  v_key text := public.chat_room_key(p_room, p_ministry);
  v_church uuid := public.current_church_id();
  v_me_receipts boolean := coalesce((select s.read_receipts from public.chat_settings s where s.user_id = auth.uid()), true);
begin
  if not public.chat_can_access(p_room, p_ministry) then return; end if;
  return query
  with people as (
    select r.user_id as uid from public.chat_reads r
    where r.church_id = v_church and r.room_key = v_key and p_room = 'church' and r.delivered_at > now() - interval '30 days'
    union
    select r.user_id from public.chat_reads r
    where r.church_id = v_church and r.room_key = v_key and p_room = 'outing' and r.delivered_at > now() - interval '12 hours'
    union
    select mm.profile_id from public.ministry_members mm where p_room = 'ministry' and mm.ministry_id = p_ministry
    union
    select m.leader_id from public.ministries m where p_room = 'ministry' and m.id = p_ministry and m.leader_id is not null
    union
    select gm.profile_id from public.chat_group_members gm where p_room = 'group' and gm.group_id = p_ministry
  )
  select p.id, coalesce(p.display_name, 'Alguien'),
         (select k.photo_path from public.contacts k where k.profile_id = p.id limit 1),
         r.delivered_at,
         case when v_me_receipts and coalesce(s.read_receipts, true) then r.read_at end
  from people x
  join public.profiles p on p.id = x.uid and p.church_id = v_church and p.disabled_at is null
  left join public.chat_reads r on r.user_id = p.id and r.room_key = v_key
  left join public.chat_settings s on s.user_id = p.id
  where p.id <> auth.uid() and not public.is_blocked_by_me(p.id)
  order by p.display_name;
end $$;

create or replace function public.chat_send_location(p_room text, p_ministry uuid, p_lat double precision, p_lng double precision, p_live_minutes integer default null, p_label text default '')
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare
  v_church uuid := public.current_church_id();
  v_kind text := case when p_live_minutes is null then 'location' else 'live' end;
  v_until timestamptz;
  v_body text := left(coalesce(btrim(p_label), ''), 200);
  v_id uuid;
begin
  if not public.chat_can_access(p_room, p_ministry) then raise exception 'No podés escribir en este chat.'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'Ubicación no válida.'; end if;
  if p_live_minutes is not null then
    if p_live_minutes not in (15, 30, 60) then raise exception 'Elegí 15, 30 o 60 minutos.'; end if;
    v_until := now() + make_interval(mins => p_live_minutes);
  end if;
  if exists (select 1 from public.profiles p where p.id = auth.uid() and p.disabled_at is not null) then raise exception 'Tu cuenta está desactivada.'; end if;
  if p_room = 'church' then
    insert into public.church_chat_messages (church_id, user_id, kind, body, lat, lng, live_until, live_updated_at)
    values (v_church, auth.uid(), v_kind, v_body, p_lat, p_lng, v_until, now()) returning id into v_id;
  elsif p_room = 'outing' then
    insert into public.outing_chat_messages (church_id, user_id, kind, body, lat, lng, live_until, live_updated_at)
    values (v_church, auth.uid(), v_kind, v_body, p_lat, p_lng, v_until, now()) returning id into v_id;
  elsif p_room = 'group' then
    if (select g.only_admins from public.chat_groups g where g.id = p_ministry) and not public.is_chat_group_admin(p_ministry) then
      raise exception 'En este grupo solo escriben los administradores.';
    end if;
    insert into public.group_messages (church_id, group_id, user_id, kind, body, lat, lng, live_until, live_updated_at)
    values (v_church, p_ministry, auth.uid(), v_kind, v_body, p_lat, p_lng, v_until, now()) returning id into v_id;
  else
    insert into public.ministry_messages (church_id, ministry_id, user_id, kind, body, lat, lng, live_until, live_updated_at)
    values (v_church, p_ministry, auth.uid(), v_kind, v_body, p_lat, p_lng, v_until, now()) returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.chat_live_update(p_room text, p_id uuid, p_lat double precision, p_lng double precision) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare n integer;
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then return true; end if;
  if p_room = 'church' then
    update public.church_chat_messages set lat = p_lat, lng = p_lng, live_updated_at = now() where id = p_id and user_id = auth.uid() and kind = 'live' and live_until > now();
  elsif p_room = 'outing' then
    update public.outing_chat_messages set lat = p_lat, lng = p_lng, live_updated_at = now() where id = p_id and user_id = auth.uid() and kind = 'live' and live_until > now();
  elsif p_room = 'ministry' then
    update public.ministry_messages set lat = p_lat, lng = p_lng, live_updated_at = now() where id = p_id and user_id = auth.uid() and kind = 'live' and live_until > now();
  elsif p_room = 'group' then
    update public.group_messages set lat = p_lat, lng = p_lng, live_updated_at = now() where id = p_id and user_id = auth.uid() and kind = 'live' and live_until > now();
  else
    return false;
  end if;
  get diagnostics n = row_count;
  return n > 0;
end $$;

create or replace function public.chat_live_stop(p_room text, p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if p_room = 'church' then
    update public.church_chat_messages set live_until = now() where id = p_id and user_id = auth.uid() and kind = 'live' and live_until > now();
  elsif p_room = 'outing' then
    update public.outing_chat_messages set live_until = now() where id = p_id and user_id = auth.uid() and kind = 'live' and live_until > now();
  elsif p_room = 'ministry' then
    update public.ministry_messages set live_until = now() where id = p_id and user_id = auth.uid() and kind = 'live' and live_until > now();
  elsif p_room = 'group' then
    update public.group_messages set live_until = now() where id = p_id and user_id = auth.uid() and kind = 'live' and live_until > now();
  end if;
end $$;

create or replace function public.chat_reaction_can(p_source text, p_message uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is not null and public.current_church_id() is not null and case p_source
    when 'church' then exists (select 1 from public.church_chat_messages m where m.id = p_message and m.church_id = public.current_church_id())
    when 'outing' then public.chat_can_access('outing', null)
      and exists (select 1 from public.outing_chat_messages m where m.id = p_message and m.church_id = public.current_church_id())
    when 'ministry' then exists (select 1 from public.ministry_messages m where m.id = p_message and m.church_id = public.current_church_id()
      and public.chat_can_access('ministry', m.ministry_id))
    when 'group' then exists (select 1 from public.group_messages m where m.id = p_message and m.church_id = public.current_church_id()
      and public.is_chat_group_member(m.group_id))
    when 'dm' then exists (select 1 from public.dm_messages m where m.id = p_message and m.church_id = public.current_church_id()
      and auth.uid() in (m.sender_id, m.recipient_id))
    when 'pastor' then exists (select 1 from public.pastor_messages m where m.id = p_message and m.church_id = public.current_church_id()
      and (m.member_id = auth.uid() or public.is_pastor()))
    else false end
$$;

-- Igual que los otros chats: la iglesia de ejemplo no guarda nada, las malas palabras no pasan y las reacciones se borran con el mensaje.
drop trigger if exists aaa_demo_guard on public.group_messages;
create trigger aaa_demo_guard before insert or delete or update on public.group_messages for each statement execute function public.demo_guard();
drop trigger if exists aaa_demo_guard on public.chat_groups;
create trigger aaa_demo_guard before insert or delete or update on public.chat_groups for each statement execute function public.demo_guard();
drop trigger if exists aaa_demo_guard on public.chat_group_members;
create trigger aaa_demo_guard before insert or delete or update on public.chat_group_members for each statement execute function public.demo_guard();
drop trigger if exists bad_words on public.group_messages;
create trigger bad_words before insert or update of body on public.group_messages for each row execute function public.reject_bad_words();
drop trigger if exists zz_reactions_cleanup on public.group_messages;
create trigger zz_reactions_cleanup after delete on public.group_messages for each row execute function public.chat_reactions_cleanup('group');
