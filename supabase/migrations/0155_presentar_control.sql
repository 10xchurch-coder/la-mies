-- Modo presentación: solo 1 o 2 aparatos por iglesia manejan la pantalla ("aparatos de control").
-- Todos los demás que abren el modo presentación ven la letra como vista de escenario, sin poder cambiarla.
create table if not exists public.present_controllers (
  church_id uuid not null references public.churches(id) on delete cascade,
  device_id text not null check (length(device_id) between 8 and 80),
  device_name text not null default '',
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (church_id, device_id)
);
alter table public.present_controllers enable row level security;
drop policy if exists present_controllers_read on public.present_controllers;
create policy present_controllers_read on public.present_controllers for select to authenticated
  using (church_id = (select public.current_church_id()));
-- Se escribe solo con las funciones de abajo.

create or replace function public.present_control_take(p_device text, p_name text, p_replace text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_church uuid := public.current_church_id(); v_n int;
begin
  if v_church is null or not public.presentar2_can_present() then raise exception 'Necesitás el permiso del modo presentación'; end if;
  if exists (select 1 from present_controllers where church_id = v_church and device_id = p_device) then
    update present_controllers set device_name = left(coalesce(p_name, ''), 80), user_id = auth.uid() where church_id = v_church and device_id = p_device;
    return jsonb_build_object('ok', true);
  end if;
  if p_replace is not null then delete from present_controllers where church_id = v_church and device_id = p_replace; end if;
  select count(*) into v_n from present_controllers where church_id = v_church;
  if v_n >= 2 then
    return jsonb_build_object('ok', false, 'current', (select jsonb_agg(jsonb_build_object('device_id', device_id, 'device_name', device_name) order by created_at) from present_controllers where church_id = v_church));
  end if;
  insert into present_controllers (church_id, device_id, device_name, user_id) values (v_church, p_device, left(coalesce(p_name, ''), 80), auth.uid());
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.present_control_release(p_device text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.presentar2_can_present() then raise exception 'Necesitás el permiso del modo presentación'; end if;
  delete from present_controllers where church_id = public.current_church_id() and device_id = p_device;
end $$;

revoke all on function public.present_control_take(text, text, text) from public, anon;
revoke all on function public.present_control_release(text) from public, anon;
grant execute on function public.present_control_take(text, text, text) to authenticated;
grant execute on function public.present_control_release(text) to authenticated;
