-- 0125: si se borra en la app una actividad que vino de un calendario vinculado, no vuelve a aparecer
-- en la próxima actualización (se anota en calendar_feed_ignored y la función la salta).
create table if not exists public.calendar_feed_ignored (
  feed_id    uuid not null references public.calendar_feeds(id) on delete cascade,
  source_id  text not null,
  created_at timestamptz not null default now(),
  primary key (feed_id, source_id)
);
alter table public.calendar_feed_ignored enable row level security;
revoke all on table public.calendar_feed_ignored from anon, authenticated, public;

create or replace function public.events_feed_forget() returns trigger
language plpgsql security definer set search_path = public as $$
declare f uuid;
begin
  if old.source_id like 'feed:%' then
    begin f := split_part(old.source_id, ':', 2)::uuid; exception when others then return old; end;
    insert into public.calendar_feed_ignored (feed_id, source_id)
      select f, old.source_id where exists (select 1 from public.calendar_feeds where id = f)
      on conflict do nothing;
  end if;
  return old;
end $$;
drop trigger if exists events_feed_forget on public.events;
create trigger events_feed_forget after delete on public.events for each row execute function public.events_feed_forget();
