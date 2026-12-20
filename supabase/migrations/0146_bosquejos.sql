-- Biblioteca de bosquejos (20 dic 2026): cada predicador guarda sus bosquejos (escritos en la app o subidos en Word o PDF),
-- con temas, serie, pasaje y las fechas en que los predicó. Búsqueda en todo el texto, sin acentos.
-- Son de cada uno; si los comparte, los ven los demás que predican en la iglesia (equipo o permiso "predicas.subir").

create or replace function public.fold_text(p text) returns text
language sql immutable set search_path to 'public' as $$
  select translate(lower(coalesce(p, '')), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio')
$$;

create or replace function public.can_preach() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_staff() or public.has_perm('predicas.subir')
$$;

create table if not exists public.sermon_outlines (
  id          uuid primary key default gen_random_uuid(),
  church_id   uuid not null default public.current_church_id() references public.churches(id) on delete cascade,
  owner_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title       text not null default '',
  passage     text,
  books       int[] not null default '{}',     -- libros de la Biblia que nombra (0 = Génesis), para la carpeta "Por libro"
  topics      text[] not null default '{}',
  series      text,
  summary     text,
  body        text,                             -- el bosquejo (escrito o leído del archivo)
  file_path   text,                             -- bucket "bosquejos": <iglesia>/<persona>/<archivo>
  file_name   text,
  file_type   text,
  preached    date[] not null default '{}',
  shared      boolean not null default false,
  ai_read     boolean not null default false,  -- la IA completó título, pasaje, temas o el texto
  doc         text not null default '',         -- todo junto, en minúsculas y sin acentos (para buscar)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists sermon_outlines_owner_idx on public.sermon_outlines (church_id, owner_id, updated_at desc);

create or replace function public.sermon_outlines_doc() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  new.doc := public.fold_text(concat_ws(' ', new.title, new.passage, array_to_string(new.topics, ' '), new.series, new.summary, new.body, new.file_name));
  new.topics := coalesce((select array_agg(distinct t order by t) from unnest(new.topics) t where btrim(t) <> ''), '{}');
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    new.church_id := old.church_id;
    new.owner_id := old.owner_id;
  end if;
  return new;
end $$;
drop trigger if exists sermon_outlines_doc on public.sermon_outlines;
create trigger sermon_outlines_doc before insert or update on public.sermon_outlines
  for each row execute function public.sermon_outlines_doc();

alter table public.sermon_outlines enable row level security;
drop policy if exists sermon_outlines_select on public.sermon_outlines;
create policy sermon_outlines_select on public.sermon_outlines for select to authenticated
  using (church_id = (select public.current_church_id())
         and (owner_id = (select auth.uid()) or (shared and (select public.can_preach()))));
drop policy if exists sermon_outlines_insert on public.sermon_outlines;
create policy sermon_outlines_insert on public.sermon_outlines for insert to authenticated
  with check (church_id = (select public.current_church_id()) and owner_id = (select auth.uid()) and (select public.can_preach()));
drop policy if exists sermon_outlines_update on public.sermon_outlines;
create policy sermon_outlines_update on public.sermon_outlines for update to authenticated
  using (church_id = (select public.current_church_id()) and owner_id = (select auth.uid()))
  with check (church_id = (select public.current_church_id()) and owner_id = (select auth.uid()));
drop policy if exists sermon_outlines_delete on public.sermon_outlines;
create policy sermon_outlines_delete on public.sermon_outlines for delete to authenticated
  using (church_id = (select public.current_church_id()) and owner_id = (select auth.uid()));

-- Buscar: cada palabra tiene que estar (sin acentos, en cualquier parte). Primero lo que la tiene en el título, los temas o el pasaje.
-- Devuelve también un pedacito del texto donde aparece la primera palabra.
create or replace function public.search_outlines(p_q text)
returns table (id uuid, score int, snippet text)
language sql stable set search_path to 'public' as $$
  with w as (
    select array_agg(x) as words from unnest(regexp_split_to_array(public.fold_text(btrim(p_q)), '\s+')) x where length(x) >= 2
  )
  select o.id,
    (select coalesce(sum(
        (case when public.fold_text(o.title) like '%' || x || '%' then 6 else 0 end)
      + (case when public.fold_text(array_to_string(o.topics, ' ')) like '%' || x || '%' then 4 else 0 end)
      + (case when public.fold_text(concat_ws(' ', o.passage, o.series)) like '%' || x || '%' then 3 else 0 end)
      + 1), 0)::int from unnest(w.words) x) as score,
    (case when strpos(public.fold_text(o.body), w.words[1]) > 0
      then substr(o.body, greatest(1, strpos(public.fold_text(o.body), w.words[1]) - 60), 180) end) as snippet
  from public.sermon_outlines o, w
  where w.words is not null
    and not exists (select 1 from unnest(w.words) x where strpos(o.doc, x) = 0)
  order by 2 desc, o.updated_at desc
  limit 200
$$;
grant execute on function public.search_outlines(text) to authenticated;

-- Los archivos: carpeta <iglesia>/<persona>/. Cada uno sube y borra los suyos; los compartidos los pueden abrir los demás que predican.
insert into storage.buckets (id, name, public) values ('bosquejos', 'bosquejos', false) on conflict (id) do nothing;
drop policy if exists bosquejos_insert on storage.objects;
create policy bosquejos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'bosquejos' and (storage.foldername(name))[1] = (select public.current_church_id())::text
              and (storage.foldername(name))[2] = (select auth.uid())::text and (select public.can_preach()));
drop policy if exists bosquejos_select on storage.objects;
create policy bosquejos_select on storage.objects for select to authenticated
  using (bucket_id = 'bosquejos' and (storage.foldername(name))[1] = (select public.current_church_id())::text
         and ((storage.foldername(name))[2] = (select auth.uid())::text
              or exists (select 1 from public.sermon_outlines o where o.file_path = storage.objects.name and o.shared and (select public.can_preach()))));
drop policy if exists bosquejos_delete on storage.objects;
create policy bosquejos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'bosquejos' and (storage.foldername(name))[1] = (select public.current_church_id())::text
         and (storage.foldername(name))[2] = (select auth.uid())::text);

-- La pantalla /bosquejos se prende y apaga con la función "bosquejos".
insert into public.feature_routes (route, feature) values
  ('/bosquejos', 'bosquejos')
on conflict (route) do update set feature = excluded.feature;

select public.demo_guard_install();
