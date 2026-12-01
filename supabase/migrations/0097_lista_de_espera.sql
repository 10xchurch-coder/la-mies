-- Lista de espera: las iglesias se anotan desde lamies.app (o desde /empezar en la app) y el equipo de La Mies las invita.
-- Solo una iglesia invitada puede crear su iglesia sola (alta_selfserve_create). El equipo ve la lista en La Mies Central.
-- Mientras "alta_abierta" esté en false (así arranca), anotarse sin invitación lleva a la lista de espera.

create table if not exists public.lista_espera (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  iglesia     text not null,
  ciudad      text not null,
  provincia   text,
  pais        text not null default 'AR',
  pastor      text not null,
  whatsapp    text not null,
  email       text not null,
  tamano      text,
  origen      text,
  mensaje     text,
  estado      text not null default 'nuevo' check (estado in ('nuevo', 'contactado', 'invitado', 'activa', 'descartado')),
  nota        text,
  veces       integer not null default 1,
  church_id   uuid references public.churches(id) on delete set null
);
create unique index if not exists lista_espera_email on public.lista_espera (lower(email));
create index if not exists lista_espera_creada on public.lista_espera (created_at desc);
alter table public.lista_espera enable row level security;
-- Cerrada: sin políticas. Se escribe y se lee solo con las funciones de abajo.
revoke all on table public.lista_espera from public, anon, authenticated;

create table if not exists public.lista_espera_config (
  id boolean primary key default true check (id),
  alta_abierta boolean not null default false
);
insert into public.lista_espera_config (id, alta_abierta) values (true, false) on conflict (id) do nothing;
alter table public.lista_espera_config enable row level security;
revoke all on table public.lista_espera_config from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Anotarse (abierto a cualquiera, sin cuenta). Si el correo ya está, se actualizan los datos.
-- ---------------------------------------------------------------------------
create or replace function public.lista_espera_unirse(
  p_iglesia text, p_ciudad text, p_provincia text, p_pais text, p_pastor text, p_whatsapp text, p_email text,
  p_tamano text default null, p_origen text default null, p_mensaje text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_iglesia text := btrim(regexp_replace(coalesce(p_iglesia, ''), '\s+', ' ', 'g'));
  v_pastor  text := btrim(regexp_replace(coalesce(p_pastor, ''), '\s+', ' ', 'g'));
  v_ciudad  text := btrim(coalesce(p_ciudad, ''));
  v_prov    text := nullif(btrim(coalesce(p_provincia, '')), '');
  v_pais    text := upper(btrim(coalesce(p_pais, 'AR')));
  v_wa      text := btrim(coalesce(p_whatsapp, ''));
  v_email   text := lower(btrim(coalesce(p_email, '')));
  v_tam     text := nullif(btrim(coalesce(p_tamano, '')), '');
  v_origen  text := left(nullif(btrim(coalesce(p_origen, '')), ''), 40);
  v_msj     text := left(nullif(btrim(coalesce(p_mensaje, '')), ''), 500);
  v_row     public.lista_espera;
  v_nuevo   boolean := false;
begin
  if length(v_iglesia) < 3 or length(v_iglesia) > 120 or v_iglesia !~ '[[:alpha:]]{3}' or v_iglesia ~* '(https?://|www\.|<|>)' then
    raise exception 'Escribe el nombre de la iglesia.';
  end if;
  if length(v_pastor) < 2 or length(v_pastor) > 80 or v_pastor ~* '(https?://|www\.|<|>)' then raise exception 'Escribe tu nombre.'; end if;
  if length(v_ciudad) < 2 or length(v_ciudad) > 80 or length(coalesce(v_prov, '')) > 80 then raise exception 'Escribe la ciudad.'; end if;
  if v_pais !~ '^[A-Z]{2}$' then v_pais := 'AR'; end if;
  if length(regexp_replace(v_wa, '\D', '', 'g')) < 8 or length(v_wa) > 40 then raise exception 'Escribe tu WhatsApp completo, con el código de área.'; end if;
  if v_email !~ '^[^@\s<>]+@[^@\s<>]+\.[a-z]{2,}$' or length(v_email) > 120 then raise exception 'Revisa tu correo.'; end if;
  if v_tam is not null and v_tam not in ('1-30', '31-80', '81-200', '201-500', '500+') then v_tam := null; end if;
  if v_msj ~* '(https?://|www\.)' then v_msj := null; end if;

  -- Freno contra abusos: de a uno, y un máximo por día.
  perform pg_advisory_xact_lock(hashtext('lista_espera_unirse'));
  if (select count(*) from public.lista_espera where updated_at > now() - interval '24 hours') >= 300 then
    raise exception 'Hoy se anotaron muchas iglesias. Prueba de nuevo mañana o escríbenos a info@lamies.app.';
  end if;

  select * into v_row from public.lista_espera where lower(email) = v_email;
  if v_row.id is null then
    insert into public.lista_espera (iglesia, ciudad, provincia, pais, pastor, whatsapp, email, tamano, origen, mensaje)
      values (v_iglesia, v_ciudad, v_prov, v_pais, v_pastor, v_wa, v_email, v_tam, v_origen, v_msj)
      returning * into v_row;
    v_nuevo := true;
  else
    if v_row.updated_at > now() - interval '1 minute' then
      return jsonb_build_object('ok', true, 'nuevo', false);
    end if;
    update public.lista_espera set
      iglesia = v_iglesia, ciudad = v_ciudad, provincia = coalesce(v_prov, provincia), pais = v_pais, pastor = v_pastor,
      whatsapp = v_wa, tamano = coalesce(v_tam, tamano), origen = coalesce(origen, v_origen),
      mensaje = coalesce(v_msj, mensaje), veces = veces + 1, updated_at = now()
    where id = v_row.id returning * into v_row;
  end if;

  if v_nuevo then
    perform public.central_notify_team('Nueva iglesia en la lista de espera',
      v_iglesia || ' (' || v_ciudad || '). Tocá para verla y escribirle.', '/central/espera');
  end if;
  return jsonb_build_object('ok', true, 'nuevo', v_nuevo);
end $$;
revoke all on function public.lista_espera_unirse(text, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.lista_espera_unirse(text, text, text, text, text, text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. El equipo de La Mies: ver la lista y cambiar el estado de cada iglesia
-- ---------------------------------------------------------------------------
create or replace function public.central_espera_lista() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.central_role() is null then raise exception 'Solo el equipo de La Mies'; end if;
  return jsonb_build_object(
    'abierta', (select alta_abierta from public.lista_espera_config),
    'filas', coalesce((select jsonb_agg(to_jsonb(l) order by l.created_at desc) from public.lista_espera l), '[]'::jsonb));
end $$;
revoke all on function public.central_espera_lista() from public, anon;
grant execute on function public.central_espera_lista() to authenticated;

create or replace function public.central_espera_cambiar(p_id uuid, p_estado text default null, p_nota text default null) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if public.central_role() is null then raise exception 'Solo el equipo de La Mies'; end if;
  if p_estado is not null and p_estado not in ('nuevo', 'contactado', 'invitado', 'activa', 'descartado') then raise exception 'Estado desconocido'; end if;
  update public.lista_espera set
    estado = coalesce(p_estado, estado),
    nota = case when p_nota is null then nota else nullif(left(btrim(p_nota), 500), '') end,
    updated_at = now()
  where id = p_id;
  return found;
end $$;
revoke all on function public.central_espera_cambiar(uuid, text, text) from public, anon;
grant execute on function public.central_espera_cambiar(uuid, text, text) to authenticated;

-- Abrir o cerrar el alta sin invitación (solo el dueño de la red).
create or replace function public.central_espera_abrir(p_abierta boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if public.central_role() is distinct from 'owner' then raise exception 'Solo el dueño de la red'; end if;
  update public.lista_espera_config set alta_abierta = coalesce(p_abierta, false) where id;
  return coalesce(p_abierta, false);
end $$;
revoke all on function public.central_espera_abrir(boolean) from public, anon;
grant execute on function public.central_espera_abrir(boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Crear la iglesia sola: solo si el correo de la cuenta está invitado (o si el alta está abierta).
--    La función de siempre pasa a llamarse alta_selfserve_create_core y queda cerrada; la de afuera revisa la invitación.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_proc where proname = 'alta_selfserve_create_core') then return; end if;
  alter function public.alta_selfserve_create(text, text, text, text, text, text, text, text) rename to alta_selfserve_create_core;
end $$;
revoke all on function public.alta_selfserve_create_core(text, text, text, text, text, text, text, text) from public, anon, authenticated;

create or replace function public.alta_selfserve_create(
  p_church text, p_city text, p_province text, p_country text, p_pastor text, p_whatsapp text, p_size text, p_timezone text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_res jsonb;
begin
  if v_uid is null then raise exception 'No hay sesión'; end if;
  select lower(u.email) into v_email from auth.users u where u.id = v_uid;
  if not coalesce((select alta_abierta from public.lista_espera_config), false)
     and not exists (select 1 from public.lista_espera l where lower(l.email) = v_email and l.estado in ('invitado', 'activa')) then
    raise exception 'Por ahora La Mies suma iglesias por invitación. Anótate en la lista de espera en lamies.app y te escribimos por WhatsApp cuando sea tu turno.';
  end if;
  v_res := public.alta_selfserve_create_core(p_church, p_city, p_province, p_country, p_pastor, p_whatsapp, p_size, p_timezone);
  update public.lista_espera set estado = 'activa', church_id = (v_res->>'church_id')::uuid, updated_at = now()
    where lower(email) = v_email;
  return v_res;
end $$;
revoke all on function public.alta_selfserve_create(text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.alta_selfserve_create(text, text, text, text, text, text, text, text) to authenticated;
