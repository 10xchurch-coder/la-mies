-- 0123: vincular el calendario de Google o de Apple (iCloud) con el de la app.
--  * calendar_feeds: el enlace (.ics / webcal) del calendario de la iglesia. Lo manejan quienes editan el calendario.
--  * Cada hora la función "sincronizar-calendario" lo lee: agrega lo nuevo, cambia lo que cambió y saca lo que se borró.
--    Las actividades que vienen de ahí tienen source_id = 'feed:<id del enlace>:<id de la actividad>'.
--  * Se saltan las que dicen alguna de las palabras de skip_words (por ejemplo "potencial").

create table if not exists public.calendar_feeds (
  id          uuid primary key default gen_random_uuid(),
  church_id   uuid not null default public.current_church_id() references public.churches(id) on delete cascade,
  name        text check (name is null or length(name) <= 60),
  url         text not null check (url ~* '^(https?|webcal)://' and length(url) <= 1000),
  skip_words  text not null default 'potencial, potential, tentativo, tentative' check (length(skip_words) <= 300),
  active      boolean not null default true,
  last_sync_at timestamptz,
  last_status text,
  last_count  integer,
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists calendar_feeds_church_idx on public.calendar_feeds (church_id);
alter table public.calendar_feeds enable row level security;
revoke all on table public.calendar_feeds from anon, public;
grant select, insert, update, delete on table public.calendar_feeds to authenticated;
drop policy if exists calendar_feeds_all on public.calendar_feeds;
create policy calendar_feeds_all on public.calendar_feeds for all to authenticated
  using (church_id = public.current_church_id() and public.has_perm('cal.editar'))
  with check (church_id = public.current_church_id() and public.has_perm('cal.editar'));

-- Clave que usa el reloj de la base para llamar a la función (nadie más la puede leer).
create table if not exists public.calendar_sync_key (id boolean primary key default true check (id), secret text not null);
alter table public.calendar_sync_key enable row level security;
revoke all on table public.calendar_sync_key from anon, authenticated, public;
insert into public.calendar_sync_key (secret) values (encode(gen_random_bytes(24), 'hex')) on conflict (id) do nothing;

create or replace function public.calendar_feeds_tick() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.calendar_feeds where active) then return; end if;
  perform net.http_post(
    url := 'https://kntylzdronpglqqgroqv.supabase.co/functions/v1/sincronizar-calendario',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', (select secret from public.calendar_sync_key)),
    body := '{"all":true}'::jsonb,
    timeout_milliseconds := 60000);
end $$;
revoke all on function public.calendar_feeds_tick() from public, anon, authenticated;

select cron.unschedule('lamies-calendarios') where exists (select 1 from cron.job where jobname = 'lamies-calendarios');
select cron.schedule('lamies-calendarios', '29 * * * *', 'select public.calendar_feeds_tick()');

insert into public.feature_routes (route, feature) values
  ('/calendario-vinculado', 'eventos')
on conflict (route) do update set feature = excluded.feature;
