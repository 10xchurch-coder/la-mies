-- Modo presentación: grupos de anuncios (como carpetas). Se arman una vez y se agregan a cualquier culto;
-- las diapositivas pasan solas cada tantos segundos. Los mismos que arman las listas (líderes) los ven y los editan.
create table if not exists public.present_groups (
  id          uuid primary key default gen_random_uuid(),
  church_id   uuid not null default public.current_church_id() references public.churches(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 80),
  secs        integer not null default 8 check (secs between 2 and 120),
  slides      jsonb not null default '[]'::jsonb check (jsonb_typeof(slides) = 'array' and pg_column_size(slides) <= 262144),
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists present_groups_church_idx on public.present_groups (church_id, name);
alter table public.present_groups enable row level security;
revoke all on table public.present_groups from anon, public;
grant select, insert, update, delete on table public.present_groups to authenticated;

drop policy if exists present_groups_select on public.present_groups;
create policy present_groups_select on public.present_groups for select to authenticated
  using (church_id = (select public.current_church_id()) and (select public.is_captain_or_admin()));
drop policy if exists present_groups_write on public.present_groups;
create policy present_groups_write on public.present_groups for all to authenticated
  using (church_id = (select public.current_church_id()) and (select public.is_captain_or_admin()))
  with check (church_id = (select public.current_church_id()) and (select public.is_captain_or_admin()));

drop trigger if exists present_groups_touch on public.present_groups;
create trigger present_groups_touch before update on public.present_groups
  for each row execute function public.touch_updated_at();
