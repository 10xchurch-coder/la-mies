-- 0150 · Notas a mano con la hoja de Apple (PencilKit, iPad).
-- El dibujo va en bible_pages.ink.pk (base64). Una foto PNG de ese dibujo se guarda en el bucket privado "hojas"
-- (<usuario>/<libro>-<capítulo>.png) para verlo en el teléfono, Android o la compu. Cada uno ve solo las suyas.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hojas', 'hojas', false, 10485760, array['image/png'])
on conflict (id) do nothing;

drop policy if exists hojas_insert on storage.objects;
create policy hojas_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'hojas' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists hojas_update on storage.objects;
create policy hojas_update on storage.objects for update to authenticated
  using (bucket_id = 'hojas' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'hojas' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists hojas_select on storage.objects;
create policy hojas_select on storage.objects for select to authenticated
  using (bucket_id = 'hojas' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists hojas_delete on storage.objects;
create policy hojas_delete on storage.objects for delete to authenticated
  using (bucket_id = 'hojas' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- El dibujo de Apple con mucho escrito ocupa más que los trazos de antes: hasta 4 MB por hoja.
alter table public.bible_pages drop constraint if exists bible_pages_ink_check;
alter table public.bible_pages add constraint bible_pages_ink_check check (ink is null or octet_length(ink::text) <= 4000000);
