-- Entrar a una iglesia sin código: la persona busca su iglesia por nombre y manda un pedido.
-- La secretaría o el pastor lo aceptan (o no) desde Cuentas. Con el QR o el enlace de la iglesia se sigue entrando directo.

create or replace function public.church_search(p_q text)
returns table (id uuid, name text, city text)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.city
  from public.churches c
  where length(trim(coalesce(p_q, ''))) >= 3
    and c.id <> 'de300000-0000-4000-8000-000000000001'
    and (c.name ilike '%' || trim(p_q) || '%' or coalesce(c.city, '') ilike '%' || trim(p_q) || '%')
  order by (c.name ilike trim(p_q) || '%') desc, c.name
  limit 10
$$;
revoke execute on function public.church_search(text) from public;
grant execute on function public.church_search(text) to anon, authenticated;

create table if not exists public.church_join_requests (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null default '',
  phone text,
  status text not null default 'pendiente' check (status in ('pendiente', 'aceptado', 'rechazado')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  unique (user_id)
);
alter table public.church_join_requests enable row level security;
drop policy if exists join_requests_own on public.church_join_requests;
create policy join_requests_own on public.church_join_requests for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists join_requests_staff on public.church_join_requests;
create policy join_requests_staff on public.church_join_requests for select to authenticated
  using (church_id = (select public.current_church_id()) and (select public.has_perm('personas.editar')));

-- La persona (con su cuenta, todavía sin iglesia) pide entrar.
create or replace function public.request_join(p_church uuid, p_name text, p_phone text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_name text := trim(coalesce(p_name, ''));
begin
  if v_uid is null then raise exception 'No hay sesión'; end if;
  if length(v_name) < 2 then raise exception 'Falta el nombre'; end if;
  if p_church = 'de300000-0000-4000-8000-000000000001' or not exists (select 1 from churches where id = p_church) then
    raise exception 'No encontramos esa iglesia';
  end if;
  if exists (select 1 from profiles where id = v_uid and church_id is not null) then
    raise exception 'Ya pertenecés a una iglesia.';
  end if;
  insert into church_join_requests (church_id, user_id, display_name, phone, status)
  values (p_church, v_uid, v_name, nullif(p_phone, ''), 'pendiente')
  on conflict (user_id) do update set church_id = excluded.church_id, display_name = excluded.display_name,
    phone = excluded.phone, status = 'pendiente', created_at = now(), decided_at = null, decided_by = null;
  -- Aviso a la secretaría y al pastor.
  insert into notifications (church_id, user_id, kind, title, body, link)
  select p_church, p.id, 'link', 'Alguien pide entrar a la iglesia',
         v_name || ' creó su cuenta y pide entrar. Aceptalo en Cuentas.', '/admin/cuentas'
  from profiles p where p.church_id = p_church and p.role::text in ('admin', 'secretary');
end $$;
revoke all on function public.request_join(uuid, text, text) from public, anon;
grant execute on function public.request_join(uuid, text, text) to authenticated;

-- Para la pantalla de espera: a qué iglesia pidió y cómo va.
create or replace function public.my_join_request()
returns table (church_name text, status text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.name, r.status, r.created_at
  from church_join_requests r join churches c on c.id = r.church_id
  where r.user_id = auth.uid()
$$;
revoke all on function public.my_join_request() from public, anon;
grant execute on function public.my_join_request() to authenticated;

-- Para Cuentas: los pedidos que esperan.
create or replace function public.join_requests_pending()
returns table (id uuid, display_name text, phone text, email text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.display_name, r.phone, u.email::text, r.created_at
  from church_join_requests r join auth.users u on u.id = r.user_id
  where public.has_perm('personas.editar') and r.church_id = public.current_church_id() and r.status = 'pendiente'
  order by r.created_at
$$;
revoke all on function public.join_requests_pending() from public, anon;
grant execute on function public.join_requests_pending() to authenticated;

-- Aceptar o no un pedido. Al aceptar, la persona queda en la iglesia con su ficha (igual que al entrar con el código).
create or replace function public.decide_join_request(p_id uuid, p_ok boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r church_join_requests; v_church uuid := public.current_church_id();
begin
  if not public.has_perm('personas.editar') then raise exception 'No tenés permiso'; end if;
  select * into r from church_join_requests where id = p_id and church_id = v_church and status = 'pendiente';
  if r.id is null then raise exception 'Ese pedido ya no está'; end if;
  update church_join_requests set status = case when p_ok then 'aceptado' else 'rechazado' end, decided_at = now(), decided_by = auth.uid() where id = p_id;
  if not p_ok then return; end if;
  if exists (select 1 from profiles where id = r.user_id and church_id is not null and church_id <> v_church) then
    raise exception 'Esa persona ya está en otra iglesia';
  end if;
  perform set_config('lamies.bypass_guard', 'on', true);
  insert into profiles (id, church_id, display_name, phone)
  values (r.user_id, v_church, r.display_name, r.phone)
  on conflict (id) do update set church_id = v_church, display_name = excluded.display_name, phone = coalesce(excluded.phone, profiles.phone);
  insert into audit_log (church_id, actor_id, action, target) values (v_church, auth.uid(), 'accept_join_request', r.user_id::text);
  if not exists (select 1 from contacts where profile_id = r.user_id) then
    insert into contacts (church_id, created_by, name, phone, status, profile_id, auto_created, interest, share_mode)
    values (v_church, auth.uid(), r.display_name, r.phone, 'contact', r.user_id, true, 'very', 'group');
  end if;
end $$;
revoke all on function public.decide_join_request(uuid, boolean) from public, anon;
grant execute on function public.decide_join_request(uuid, boolean) to authenticated;
