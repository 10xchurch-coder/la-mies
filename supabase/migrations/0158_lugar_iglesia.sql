-- Dónde queda la iglesia (para que el colectivo en vivo se apague solo al volver).
alter table public.churches add column if not exists lat double precision;
alter table public.churches add column if not exists lng double precision;

create or replace function public.church_location()
returns table (lat double precision, lng double precision)
language sql stable security definer set search_path = public as $$
  select c.lat, c.lng from churches c where c.id = public.current_church_id()
$$;
revoke all on function public.church_location() from public, anon;
grant execute on function public.church_location() to authenticated;

-- El pastor o el administrador (o quien maneja un colectivo) guarda el lugar estando en la iglesia.
create or replace function public.set_church_location(p_lat double precision, p_lng double precision)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.current_church_id() is null then raise exception 'No hay iglesia'; end if;
  if not (public.has_perm('admin.iglesia') or exists (select 1 from groups g where g.church_id = public.current_church_id() and public.can_drive_bus(g.id))) then
    raise exception 'Solo el pastor, el administrador o un chofer';
  end if;
  if p_lat is null or p_lng is null or abs(p_lat) > 90 or abs(p_lng) > 180 then raise exception 'Ubicación no válida'; end if;
  update churches set lat = p_lat, lng = p_lng where id = public.current_church_id();
end $$;
revoke all on function public.set_church_location(double precision, double precision) from public, anon;
grant execute on function public.set_church_location(double precision, double precision) to authenticated;
