-- 0116: fondos para el modo presentación. Las letras de las canciones y los pasajes pueden ir sobre una foto.
--       La iglesia arma su colección de fondos (fotos propias, en el depósito "present"); además están las fotos
--       que ya trae la app. La usan los mismos que manejan la presentación (public.presentar2_can_present()).

create table if not exists public.present_backgrounds (
  id          uuid primary key default gen_random_uuid(),
  church_id   uuid not null default public.current_church_id() references public.churches(id) on delete cascade,
  path        text not null check (length(path) between 3 and 300),
  name        text not null default 'Fondo' check (length(name) between 1 and 120),
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists present_backgrounds_church_idx on public.present_backgrounds (church_id, created_at desc);
alter table public.present_backgrounds enable row level security;
revoke all on table public.present_backgrounds from anon, public;
grant select, insert, delete on table public.present_backgrounds to authenticated;

drop policy if exists present_backgrounds_select on public.present_backgrounds;
create policy present_backgrounds_select on public.present_backgrounds for select to authenticated
  using (church_id = public.current_church_id() and public.presentar2_can_present());
drop policy if exists present_backgrounds_insert on public.present_backgrounds;
create policy present_backgrounds_insert on public.present_backgrounds for insert to authenticated
  with check (church_id = public.current_church_id() and public.presentar2_can_present()
              and split_part(path, '/', 1) = public.current_church_id()::text);
drop policy if exists present_backgrounds_delete on public.present_backgrounds;
create policy present_backgrounds_delete on public.present_backgrounds for delete to authenticated
  using (church_id = public.current_church_id() and public.presentar2_can_present());
