-- Encuesta para pastores: qué les cuesta hoy en la iglesia. Se contesta sin cuenta en lamies.app/encuesta.
-- Las respuestas solo las ve el equipo de La Mies (central_encuesta_lista).

create table if not exists public.encuesta_pastores (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  iglesia       text,
  ciudad        text,
  pais          text,
  nombre        text,
  rol           text,
  tamano        text,
  mayor_problema text,
  problemas     text[] not null default '{}',
  visitas_mes   text,
  seguimiento   text,
  asistencia    text,
  evangelismo   text,
  herramientas  text[] not null default '{}',
  ayudantes     text,
  inversion     text,
  un_deseo      text,
  contacto      boolean not null default false,
  whatsapp      text,
  email         text,
  origen        text
);
create index if not exists encuesta_pastores_creada on public.encuesta_pastores (created_at desc);
alter table public.encuesta_pastores enable row level security;
revoke all on table public.encuesta_pastores from public, anon, authenticated;

create or replace function public._enc_txt(p jsonb, k text, n int) returns text
language sql immutable as $$
  select case when t ~* '(https?://|www\.|<|>)' then null else t end
  from (select nullif(left(btrim(regexp_replace(coalesce(p->>k, ''), '\s+', ' ', 'g')), n), '') as t) x
$$;

create or replace function public._enc_lista(p jsonb, k text, permitidos text[]) returns text[]
language sql immutable as $$
  select coalesce(array_agg(distinct v) filter (where v = any(permitidos)), '{}')
  from jsonb_array_elements_text(case when jsonb_typeof(p->k) = 'array' then p->k else '[]'::jsonb end) v
$$;

create or replace function public._enc_una(p jsonb, k text, permitidos text[]) returns text
language sql immutable as $$
  select case when p->>k = any(permitidos) then p->>k end
$$;

create or replace function public.encuesta_responder(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_mayor text := public._enc_txt(p, 'mayor_problema', 1000);
  v_deseo text := public._enc_txt(p, 'un_deseo', 1000);
  v_probs text[] := public._enc_lista(p, 'problemas', array['visitas', 'faltan', 'evangelismo', 'discipulado', 'comunicacion',
    'voluntarios', 'ninos', 'finanzas', 'informes', 'biblia', 'eventos', 'oracion', 'tiempo', 'lideres']);
  v_herr text[] := public._enc_lista(p, 'herramientas', array['whatsapp', 'planilla', 'papel', 'app', 'facebook', 'ninguna']);
  v_contacto boolean := coalesce((p->>'contacto')::boolean, false);
  v_wa text := public._enc_txt(p, 'whatsapp', 40);
  v_iglesia text := public._enc_txt(p, 'iglesia', 120);
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Respuesta vacía.'; end if;
  if v_mayor is null and cardinality(v_probs) = 0 then
    raise exception 'Cuéntanos al menos qué es lo que más te cuesta.';
  end if;
  if v_contacto and length(regexp_replace(coalesce(v_wa, ''), '\D', '', 'g')) < 8 then
    raise exception 'Escribe tu WhatsApp completo para que podamos escribirte.';
  end if;

  perform pg_advisory_xact_lock(hashtext('encuesta_responder'));
  if (select count(*) from public.encuesta_pastores where created_at > now() - interval '24 hours') >= 500 then
    raise exception 'Hoy recibimos muchas respuestas. Prueba de nuevo mañana.';
  end if;

  insert into public.encuesta_pastores (iglesia, ciudad, pais, nombre, rol, tamano, mayor_problema, problemas, visitas_mes,
    seguimiento, asistencia, evangelismo, herramientas, ayudantes, inversion, un_deseo, contacto, whatsapp, email, origen)
  values (v_iglesia, public._enc_txt(p, 'ciudad', 80), public._enc_txt(p, 'pais', 60), public._enc_txt(p, 'nombre', 80),
    public._enc_una(p, 'rol', array['pastor', 'asociado', 'secretaria', 'lider', 'otro']),
    public._enc_una(p, 'tamano', array['1-30', '31-80', '81-200', '201-500', '500+']),
    v_mayor, v_probs,
    public._enc_una(p, 'visitas_mes', array['0', '1-3', '4-10', '11-25', '25+']),
    public._enc_una(p, 'seguimiento', array['nadie', 'pastor', 'papel', 'planilla', 'whatsapp', 'app']),
    public._enc_una(p, 'asistencia', array['no', 'papel', 'planilla', 'app', 'contamos']),
    public._enc_una(p, 'evangelismo', array['semanal', 'mensual', 'aveces', 'no']),
    v_herr,
    public._enc_una(p, 'ayudantes', array['solo', '1', '2-3', '4+']),
    public._enc_una(p, 'inversion', array['nada', 'hasta10', '10-30', '30-60', '60-100', '100+']),
    v_deseo, v_contacto, case when v_contacto then v_wa end,
    case when public._enc_txt(p, 'email', 120) ~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then lower(public._enc_txt(p, 'email', 120)) end,
    public._enc_txt(p, 'origen', 40));

  perform public.central_notify_team('Nueva respuesta a la encuesta',
    coalesce(v_iglesia, 'Un pastor') || ' contestó la encuesta.', '/central');
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.encuesta_responder(jsonb) from public;
grant execute on function public.encuesta_responder(jsonb) to anon, authenticated;

create or replace function public.central_encuesta_lista() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.central_role() is null then raise exception 'Solo el equipo de La Mies'; end if;
  return coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at desc) from public.encuesta_pastores e), '[]'::jsonb);
end $$;
revoke all on function public.central_encuesta_lista() from public, anon;
grant execute on function public.central_encuesta_lista() to authenticated;
