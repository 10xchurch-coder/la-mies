-- Entrar a la iglesia más fácil, igual para todas las iglesias:
-- 1) El código perdona: no importan espacios, guiones, guiones bajos ni mayúsculas, y una letra de más, de menos o cambiada
--    también sirve si así se llega a una sola iglesia.
-- 2) church_preview(código): antes de crear la cuenta se ve el nombre de la iglesia ("Te vas a unir a …").
-- 3) altas_trabadas(): para la secretaría y el pastor, la gente que empezó a crear su cuenta con el código de su iglesia
--    y no terminó (no confirmó el correo, o lo confirmó y todavía no volvió a entrar).

create extension if not exists fuzzystrmatch with schema extensions;

create or replace function public.norm_join_code(p text) returns text
language sql immutable set search_path = public as $$
  select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

create or replace function public.church_for_code(p_code text) returns uuid
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v text := public.norm_join_code(p_code);
  v_id uuid;
  v_n integer;
begin
  if length(v) < 4 then return null; end if;
  select k.church_id into v_id from public.church_join_codes k where public.norm_join_code(k.code) = v limit 1;
  if v_id is not null then return v_id; end if;
  if length(v) < 8 then return null; end if;   -- códigos cortos: sin adivinar
  select count(distinct k.church_id), min(k.church_id::text)::uuid into v_n, v_id
  from public.church_join_codes k
  where extensions.levenshtein(public.norm_join_code(k.code), v) <= 1;
  if v_n = 1 then return v_id; end if;
  return null;
end $$;
revoke execute on function public.church_for_code(text) from public, anon, authenticated;

create or replace function public.church_preview(p_code text)
returns table (name text, city text)
language sql stable security definer set search_path = public as $$
  select c.name, c.city from public.churches c where c.id = public.church_for_code(p_code)
$$;
revoke execute on function public.church_preview(text) from public;
grant execute on function public.church_preview(text) to anon, authenticated;

create or replace function public.join_church(p_code text, p_display_name text)
returns public.profiles
language plpgsql security definer set search_path = public as $function$
declare
  v_uid uuid := auth.uid();
  v_church public.churches;
  v_profile public.profiles;
begin
  if v_uid is null then raise exception 'No hay sesión'; end if;
  if length(trim(coalesce(p_display_name, ''))) < 2 then raise exception 'Falta el nombre'; end if;

  select ch.* into v_church from public.churches ch where ch.id = public.church_for_code(p_code);
  if v_church.id is null then raise exception 'Código de iglesia incorrecto. Revisalo o pedile el enlace a tu iglesia.'; end if;

  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.id is not null and v_profile.church_id is not null and v_profile.church_id <> v_church.id then
    raise exception 'Ya pertenecés a otra iglesia. Pedile al administrador que te cambie.';
  end if;

  perform set_config('lamies.bypass_guard', 'on', true);
  insert into public.profiles (id, church_id, display_name)
  values (v_uid, v_church.id, trim(p_display_name))
  on conflict (id) do update
    set church_id = excluded.church_id,
        display_name = excluded.display_name
  returning * into v_profile;

  insert into public.audit_log (church_id, actor_id, action, target)
  values (v_church.id, v_uid, 'join_church', v_uid::text);
  return v_profile;
end $function$;

create or replace function public.altas_trabadas()
returns table (id uuid, display_name text, phone text, email text, created_at timestamptz, motivo text)
language sql stable security definer set search_path = public as $$
  select u.id,
         coalesce(nullif(trim(u.raw_user_meta_data->>'display_name'), ''), split_part(u.email::text, '@', 1)),
         nullif(u.raw_user_meta_data->>'phone', ''),
         u.email::text,
         u.created_at,
         case when u.email_confirmed_at is null then 'correo' else 'entrar' end
  from auth.users u
  left join public.profiles p on p.id = u.id
  where public.has_perm('personas.editar')
    and u.created_at > now() - interval '60 days'
    and (p.id is null or p.church_id is null)
    and nullif(u.raw_user_meta_data->>'join_code', '') is not null
    and public.church_for_code(u.raw_user_meta_data->>'join_code') = public.current_church_id()
    -- Si ya tiene otra cuenta en la iglesia con el mismo celular (la hizo de nuevo), no está trabado.
    and not exists (
      select 1 from public.profiles q
      where q.church_id = public.current_church_id()
        and length(regexp_replace(coalesce(q.phone, ''), '\D', '', 'g')) >= 8
        and right(regexp_replace(coalesce(q.phone, ''), '\D', '', 'g'), 8)
          = right(regexp_replace(coalesce(u.raw_user_meta_data->>'phone', ''), '\D', '', 'g'), 8))
  order by u.created_at desc
$$;
revoke execute on function public.altas_trabadas() from public, anon;
grant execute on function public.altas_trabadas() to authenticated;
