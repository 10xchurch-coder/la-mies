-- 0122: las tarjetas de arriba de Inicio se pueden manejar.
--  * home_cards: tarjetas propias (un aviso, una campaña…) con foto, fechas en que se muestran y, si se quiere,
--    a qué evento lleva al tocarla.
--  * churches.home_hidden: tarjetas automáticas que se ocultaron ('semana' = la de actividades de la semana,
--    'evento:<id>' = el anuncio automático de ese evento).
--  Las manejan quienes editan el calendario (cal.editar). Las ve toda la iglesia.

create table if not exists public.home_cards (
  id          uuid primary key default gen_random_uuid(),
  church_id   uuid not null default public.current_church_id() references public.churches(id) on delete cascade,
  title       text not null check (length(btrim(title)) between 1 and 80),
  body        text check (body is null or length(body) <= 160),
  image_key   text check (image_key is null or length(image_key) <= 40),
  photo_path  text check (photo_path is null or length(photo_path) <= 300),
  event_id    uuid references public.events(id) on delete set null,
  starts_on   date,
  ends_on     date,
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists home_cards_church_idx on public.home_cards (church_id, sort_order);
alter table public.home_cards enable row level security;
revoke all on table public.home_cards from anon, public;
grant select, insert, update, delete on table public.home_cards to authenticated;

drop policy if exists home_cards_select on public.home_cards;
create policy home_cards_select on public.home_cards for select to authenticated
  using (church_id = public.current_church_id());
drop policy if exists home_cards_write on public.home_cards;
create policy home_cards_write on public.home_cards for all to authenticated
  using (church_id = public.current_church_id() and public.has_perm('cal.editar'))
  with check (church_id = public.current_church_id() and public.has_perm('cal.editar'));

alter table public.churches add column if not exists home_hidden text[] not null default '{}';

create or replace function public.set_home_hidden(p_hidden text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_perm('cal.editar') then raise exception 'No tenés permiso para cambiar las tarjetas de Inicio'; end if;
  update public.churches set home_hidden = (
    select coalesce(array_agg(distinct x), '{}') from unnest(coalesce(p_hidden, '{}')) x where x ~ '^(semana|evento:[0-9a-f-]{36})$')
  where id = public.current_church_id();
end $$;
revoke all on function public.set_home_hidden(text[]) from public, anon;
grant execute on function public.set_home_hidden(text[]) to authenticated;

-- La pantalla para manejarlas es parte del calendario.
insert into public.feature_routes (route, feature) values
  ('/tarjetas-inicio', 'eventos')
on conflict (route) do update set feature = excluded.feature;
