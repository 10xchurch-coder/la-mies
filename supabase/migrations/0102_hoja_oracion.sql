-- Hoja de oración para imprimir: los pedidos que ya tienen una semana se juntan solos, por tema (salud, salvación, otros),
-- con los ministerios de la iglesia, los países de habla hispana y las provincias (o estados) del país de la iglesia.
-- La iglesia la puede cambiar toda: lo que se cambia queda en prayer_sheets.config.

alter table public.prayer_requests add column if not exists category text not null default 'otro';
alter table public.prayer_requests drop constraint if exists prayer_requests_category_check;
alter table public.prayer_requests add constraint prayer_requests_category_check check (category in ('salud', 'salvacion', 'otro'));
-- Los pedidos que ya estaban: se adivina el tema por las palabras.
update public.prayer_requests set category = 'salud'
 where category = 'otro' and body ~* '(salud|enferm|operaci|cirug|hospital|internad|c[aá]ncer|dolor|tratamiento|m[eé]dic|sanidad|sane|recuper)';
update public.prayer_requests set category = 'salvacion'
 where category = 'otro' and body ~* '(salv|conver|inconvers|conozca a (dios|cristo|jes[uú]s)|venga a cristo|acepte a cristo|perdid)';

create table if not exists public.prayer_sheets (
  church_id uuid primary key references public.churches(id) on delete cascade,
  config jsonb not null default '{}'::jsonb,
  token text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.prayer_sheets enable row level security;

create or replace function public.prayer_sheet_can() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.is_staff(), false) or coalesce(public.has_perm('com.moderar'), false)
$$;

drop policy if exists prayer_sheets_rw on public.prayer_sheets;
create policy prayer_sheets_rw on public.prayer_sheets for all to authenticated
  using (church_id = public.current_church_id() and public.prayer_sheet_can())
  with check (church_id = public.current_church_id() and public.prayer_sheet_can());
grant select, insert, update on public.prayer_sheets to authenticated;

-- La dirección de la bandera (miniatura de 120 px de Wikimedia Commons: solo sirven los tamaños estándar).
create or replace function public.commons_thumb(p_file text, p_width int default 120) returns text
language sql immutable as $$
  select case when p_file is null then null else
    'https://upload.wikimedia.org/wikipedia/commons/thumb/' || substr(md5(replace(p_file, ' ', '_')), 1, 1) || '/' ||
    substr(md5(replace(p_file, ' ', '_')), 1, 2) || '/' || replace(p_file, ' ', '_') || '/' || p_width || 'px-' || replace(p_file, ' ', '_') ||
    case when lower(p_file) like '%.svg' then '.png' else '' end end
$$;

-- Todo lo que lleva la hoja. Con p_token la puede abrir cualquiera que tenga el enlace (para imprimirla desde el navegador);
-- sin token, solo quien la arma en su iglesia.
create or replace function public.prayer_sheet_data(p_token text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_church uuid; s public.prayer_sheets; ch public.churches;
begin
  if p_token is not null then
    select * into s from public.prayer_sheets where token = p_token;
    v_church := s.church_id;
    if v_church is null then return null; end if;
  else
    v_church := public.current_church_id();
    if v_church is null or not public.prayer_sheet_can() then return null; end if;
    insert into public.prayer_sheets (church_id) values (v_church) on conflict do nothing;
    select * into s from public.prayer_sheets where church_id = v_church;
  end if;
  select * into ch from public.churches where id = v_church;
  return jsonb_build_object(
    'church', ch.name, 'logo_path', ch.logo_path, 'country', coalesce(ch.country, 'AR'), 'city', ch.city,
    'token', case when p_token is null then s.token end,
    'config', s.config, 'updated_at', s.updated_at,
    'requests', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'body', p.body, 'category', p.category,
        'author', case when p.anonymous then null else pr.display_name end, 'created_at', p.created_at) order by p.created_at)
      from public.prayer_requests p left join public.profiles pr on pr.id = p.user_id
      where p.church_id = v_church and p.visibility = 'church' and p.answered_at is null
        and p.created_at <= now() - interval '7 days' and p.created_at > now() - interval '180 days'), '[]'::jsonb),
    'ministries', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name) order by m.sort_order, m.name)
      from public.ministries m where m.church_id = v_church), '[]'::jsonb),
    'regions', coalesce((select jsonb_agg(jsonb_build_object('name', r.name, 'flag', public.commons_thumb(r.flag_file)) order by r.name)
      from public.regions r where r.country = coalesce(ch.country, 'AR')), '[]'::jsonb));
end $$;
revoke all on function public.prayer_sheet_data(text) from public;
grant execute on function public.prayer_sheet_data(text) to anon, authenticated;

-- Guardar los cambios de la hoja.
create or replace function public.prayer_sheet_save(p_config jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.prayer_sheet_can() then raise exception 'Solo el pastor, la secretaría o quien modera la oración arma la hoja'; end if;
  if length(p_config::text) > 60000 then raise exception 'La hoja es muy larga'; end if;
  insert into public.prayer_sheets (church_id, config, updated_at, updated_by) values (public.current_church_id(), p_config, now(), auth.uid())
  on conflict (church_id) do update set config = excluded.config, updated_at = now(), updated_by = auth.uid();
end $$;
revoke all on function public.prayer_sheet_save(jsonb) from public, anon;
grant execute on function public.prayer_sheet_save(jsonb) to authenticated;

-- Un enlace nuevo (el anterior deja de andar).
create or replace function public.prayer_sheet_new_link() returns text
language plpgsql security definer set search_path = public as $$
declare t text := encode(extensions.gen_random_bytes(12), 'hex');
begin
  if not public.prayer_sheet_can() then raise exception 'No tenés permiso'; end if;
  update public.prayer_sheets set token = t where church_id = public.current_church_id();
  return t;
end $$;
revoke all on function public.prayer_sheet_new_link() from public, anon;
grant execute on function public.prayer_sheet_new_link() to authenticated;
