-- Grupos automáticos de cada iglesia, y pedir entrar a otros grupos.
--   · "Mujeres": hermanas de 15 años o más.   · "Varones": hermanos de 15 años o más.   · "Adolescentes": de 12 a 18 años.
--   Entra sola toda persona con la app y con su celular cargado (sin la edad cargada, entra en Mujeres/Varones si se sabe el sexo).
--   El que sale de un grupo automático no vuelve a entrar solo (queda anotado); puede volver cuando quiera.
--   Cuando alguien deja de corresponder (por ejemplo, cumple 19), sale solo de "Adolescentes".
-- Además, un administrador puede dejar su grupo "visible" para que otros pidan entrar; él acepta o no.

alter table public.chat_groups add column if not exists auto_kind text check (auto_kind in ('mujeres', 'varones', 'adolescentes'));
alter table public.chat_groups add column if not exists listed boolean not null default false;
create unique index if not exists chat_groups_auto_idx on public.chat_groups (church_id, auto_kind) where auto_kind is not null;

create table if not exists public.chat_group_optouts (
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (group_id, profile_id)
);
create table if not exists public.chat_group_requests (
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, profile_id)
);
alter table public.chat_group_optouts enable row level security;
alter table public.chat_group_requests enable row level security;

-- En los grupos automáticos, el pastor y la secretaría actúan como administradores aunque no estén adentro.
create or replace function public.is_chat_group_admin(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.chat_group_members m join public.chat_groups g on g.id = m.group_id
                 where m.group_id = p_group and m.profile_id = auth.uid() and m.admin and g.church_id = public.current_church_id())
      or exists (select 1 from public.chat_groups g where g.id = p_group and g.auto_kind is not null and g.church_id = public.current_church_id()
                 and coalesce(public.is_staff(), false))
$$;

-- ¿Esta cuenta corresponde a este grupo automático?
create or replace function public.chat_auto_fits(p_kind text, p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    join lateral (select c.* from public.contacts c where c.profile_id = p.id and c.church_id = p.church_id and not c.archived order by c.created_at limit 1) c on true
    where p.id = p_profile and p.disabled_at is null and p.role::text <> 'app_admin' and nullif(btrim(coalesce(c.phone, '')), '') is not null
      and case p_kind
        when 'mujeres' then c.sex = 'f' and coalesce(coalesce(extract(year from age(c.birthdate))::int, c.age) >= 15, true)
        when 'varones' then c.sex = 'm' and coalesce(coalesce(extract(year from age(c.birthdate))::int, c.age) >= 15, true)
        when 'adolescentes' then coalesce(extract(year from age(c.birthdate))::int, c.age) between 12 and 18
        else false end)
$$;

-- Arma (si falta) y pone al día los grupos automáticos de una iglesia.
create or replace function public.chat_auto_sync(p_church uuid) returns void
language plpgsql security definer set search_path = public as $$
declare k text; v_id uuid;
begin
  foreach k in array array['mujeres', 'varones', 'adolescentes'] loop
    select id into v_id from public.chat_groups where church_id = p_church and auto_kind = k;
    if v_id is null then
      insert into public.chat_groups (church_id, name, description, auto_kind)
      values (p_church, case k when 'mujeres' then 'Mujeres' when 'varones' then 'Varones' else 'Adolescentes' end,
              case k when 'mujeres' then 'Las hermanas de 15 años o más. Grupo automático de la iglesia.'
                     when 'varones' then 'Los hermanos de 15 años o más. Grupo automático de la iglesia.'
                     else 'Los chicos de 12 a 18 años. Grupo automático de la iglesia.' end, k)
      returning id into v_id;
    end if;
    insert into public.chat_group_members (group_id, profile_id)
    select v_id, p.id from public.profiles p
    where p.church_id = p_church and public.chat_auto_fits(k, p.id)
      and not exists (select 1 from public.chat_group_optouts o where o.group_id = v_id and o.profile_id = p.id)
    on conflict do nothing;
    delete from public.chat_group_members m where m.group_id = v_id and not m.admin and not public.chat_auto_fits(k, m.profile_id);
  end loop;
end $$;
revoke all on function public.chat_auto_sync(uuid), public.chat_auto_fits(text, uuid) from public, anon, authenticated;

-- Al abrir Mensajes: pone al día los grupos automáticos de mi iglesia (es rápido).
create or replace function public.chat_auto_sync_mine() returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.current_church_id() is null then return; end if;
  perform public.chat_auto_sync(public.current_church_id());
end $$;
revoke all on function public.chat_auto_sync_mine() from public, anon;
grant execute on function public.chat_auto_sync_mine() to authenticated;

-- Salir de un grupo: si es automático, queda anotado para no volver a entrar solo.
create or replace function public.group_remove(p_group uuid, p_person uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_person <> auth.uid() and not public.is_chat_group_admin(p_group) then raise exception 'Solo los administradores sacan personas del grupo'; end if;
  if p_person = auth.uid() and not public.is_chat_group_member(p_group) then raise exception 'No estás en este grupo'; end if;
  delete from public.chat_group_members where group_id = p_group and profile_id = p_person;
  if exists (select 1 from public.chat_groups g where g.id = p_group and g.auto_kind is not null) then
    insert into public.chat_group_optouts (group_id, profile_id) values (p_group, p_person) on conflict do nothing;
    return;
  end if;
  if not exists (select 1 from public.chat_group_members where group_id = p_group and admin) then
    update public.chat_group_members set admin = true
    where (group_id, profile_id) = (select group_id, profile_id from public.chat_group_members where group_id = p_group order by joined_at limit 1);
  end if;
  if not exists (select 1 from public.chat_group_members where group_id = p_group) then delete from public.chat_groups where id = p_group; end if;
end $$;

-- Grupos donde puedo pedir entrar: los visibles de mi iglesia y los automáticos de los que salí (si me corresponden).
create or replace function public.groups_to_join() returns table (id uuid, name text, description text, members int, auto boolean, requested boolean)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, g.description, (select count(*)::int from public.chat_group_members x where x.group_id = g.id), g.auto_kind is not null,
         exists (select 1 from public.chat_group_requests r where r.group_id = g.id and r.profile_id = auth.uid())
  from public.chat_groups g
  where g.church_id = public.current_church_id()
    and not exists (select 1 from public.chat_group_members m where m.group_id = g.id and m.profile_id = auth.uid())
    and (g.listed or (g.auto_kind is not null and public.chat_auto_fits(g.auto_kind, auth.uid())))
  order by g.auto_kind is null, g.name
$$;

-- Pedir entrar. A un grupo automático que me corresponde, entro de una. A los demás, les llega el pedido a los administradores.
create or replace function public.group_request_join(p_group uuid) returns text
language plpgsql security definer set search_path = public as $$
declare g public.chat_groups; v_name text;
begin
  select * into g from public.chat_groups where id = p_group and church_id = public.current_church_id();
  if g.id is null then raise exception 'No se encontró el grupo'; end if;
  if public.is_chat_group_member(p_group) then return 'ya'; end if;
  if g.auto_kind is not null and public.chat_auto_fits(g.auto_kind, auth.uid()) then
    delete from public.chat_group_optouts where group_id = p_group and profile_id = auth.uid();
    insert into public.chat_group_members (group_id, profile_id) values (p_group, auth.uid()) on conflict do nothing;
    return 'entro';
  end if;
  if not g.listed then raise exception 'Este grupo no recibe pedidos'; end if;
  insert into public.chat_group_requests (group_id, profile_id) values (p_group, auth.uid()) on conflict do nothing;
  select split_part(coalesce(display_name, 'Alguien'), ' ', 1) into v_name from public.profiles where id = auth.uid();
  insert into public.notifications (church_id, user_id, kind, title, body, link)
  select g.church_id, m.profile_id, 'group_request', g.name, v_name || ' pide entrar al grupo', '/mensajes/grupo-info?id=' || g.id
  from public.chat_group_members m where m.group_id = g.id and m.admin;
  return 'pedido';
end $$;

create or replace function public.group_requests(p_group uuid) returns table (profile_id uuid, name text, photo_path text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(p.display_name, 'Alguien'), (select k.photo_path from public.contacts k where k.profile_id = p.id limit 1), r.created_at
  from public.chat_group_requests r join public.profiles p on p.id = r.profile_id
  where r.group_id = p_group and public.is_chat_group_admin(p_group)
  order by r.created_at
$$;

create or replace function public.group_request_answer(p_group uuid, p_person uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_chat_group_admin(p_group) then raise exception 'Solo los administradores aceptan pedidos'; end if;
  delete from public.chat_group_requests where group_id = p_group and profile_id = p_person;
  if p_yes then
    insert into public.chat_group_members (group_id, profile_id) select p_group, p.id from public.profiles p
    where p.id = p_person and p.church_id = public.current_church_id() and p.disabled_at is null on conflict do nothing;
    perform public.notify(p_person, 'group', (select name from public.chat_groups where id = p_group), 'Te aceptaron en el grupo', '/mensajes/grupo/' || p_group);
  end if;
end $$;

create or replace function public.group_set_listed(p_group uuid, p_listed boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_chat_group_admin(p_group) then raise exception 'Solo los administradores cambian el grupo'; end if;
  update public.chat_groups set listed = p_listed where id = p_group;
end $$;

revoke all on function public.groups_to_join(), public.group_request_join(uuid), public.group_requests(uuid), public.group_request_answer(uuid, uuid, boolean),
  public.group_set_listed(uuid, boolean) from public, anon;
grant execute on function public.groups_to_join(), public.group_request_join(uuid), public.group_requests(uuid), public.group_request_answer(uuid, uuid, boolean),
  public.group_set_listed(uuid, boolean) to authenticated;

-- my_groups ahora dice si el grupo es automático y si es visible.
drop function if exists public.my_groups();
create or replace function public.my_groups() returns table (id uuid, name text, members int, admin boolean, muted boolean, only_admins boolean, description text,
  last_body text, last_kind text, last_name text, last_mine boolean, last_at timestamptz, unread int, auto boolean, listed boolean)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, (select count(*)::int from public.chat_group_members x where x.group_id = g.id), m.admin or public.is_chat_group_admin(g.id), m.muted, g.only_admins, g.description,
         l.body, l.kind, (select split_part(coalesce(p.display_name, 'Alguien'), ' ', 1) from public.profiles p where p.id = l.user_id), l.user_id = auth.uid(),
         coalesce(l.created_at, g.created_at),
         (select count(*)::int from public.group_messages gm where gm.group_id = g.id and gm.user_id <> auth.uid()
            and gm.created_at > coalesce((select r.read_at from public.chat_reads r where r.user_id = auth.uid() and r.room_key = 'group:' || g.id::text), m.joined_at)),
         g.auto_kind is not null, g.listed
  from public.chat_group_members m join public.chat_groups g on g.id = m.group_id and g.church_id = public.current_church_id()
  left join lateral (select gm.* from public.group_messages gm where gm.group_id = g.id order by gm.created_at desc limit 1) l on true
  where m.profile_id = auth.uid()
  order by coalesce(l.created_at, g.created_at) desc
$$;
revoke all on function public.my_groups() from public, anon;
grant execute on function public.my_groups() to authenticated;

-- Para que estén desde el primer día: se arman ya en todas las iglesias.
do $$ declare c uuid; begin for c in select id from public.churches loop perform public.chat_auto_sync(c); end loop; end $$;
