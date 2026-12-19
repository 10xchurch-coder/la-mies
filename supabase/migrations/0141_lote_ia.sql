-- Clave para los lotes de IA (traducción de comentarios y diccionarios). Solo la lee el servidor (sin políticas: la app no la ve).
create table if not exists public.ia_lote_token (token text primary key, created_at timestamptz not null default now());
alter table public.ia_lote_token enable row level security;
revoke all on public.ia_lote_token from anon, authenticated;
insert into public.ia_lote_token (token) select encode(extensions.gen_random_bytes(32), 'hex') where not exists (select 1 from public.ia_lote_token);
