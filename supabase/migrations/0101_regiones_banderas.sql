-- Provincias / estados / regiones de los países de habla hispana (y EE. UU.), con el archivo de su bandera en Wikimedia Commons.
-- Los datos se cargaron desde Wikidata (país → divisiones de primer nivel → bandera), el 2 de diciembre de 2026.
create table if not exists public.regions (
  country text not null, name text not null, flag_file text,
  primary key (country, name)
);
alter table public.regions enable row level security;
drop policy if exists regions_read on public.regions;
create policy regions_read on public.regions for select to anon, authenticated using (true);
grant select on public.regions to anon, authenticated;
