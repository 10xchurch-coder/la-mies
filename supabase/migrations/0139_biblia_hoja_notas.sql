-- Hoja de notas de cada capítulo (en tablets se ve al lado de la Biblia): texto escrito y trazos a mano (lápiz).
-- Una hoja por persona, libro y capítulo. Solo la ve y la cambia su dueño.
create table if not exists public.bible_pages (
  profile_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  book smallint not null check (book between 0 and 65),
  chapter smallint not null check (chapter between 1 and 150),
  body text not null default '' check (char_length(body) <= 20000),
  ink jsonb check (ink is null or octet_length(ink::text) <= 900000),
  updated_at timestamptz not null default now(),
  primary key (profile_id, book, chapter)
);
alter table public.bible_pages enable row level security;
drop policy if exists bible_pages_own on public.bible_pages;
create policy bible_pages_own on public.bible_pages for all to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
grant select, insert, update, delete on public.bible_pages to authenticated;
create index if not exists bible_pages_recent on public.bible_pages (profile_id, updated_at desc);
