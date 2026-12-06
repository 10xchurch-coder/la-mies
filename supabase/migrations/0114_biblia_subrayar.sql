-- En la Biblia se puede resaltar (fondo de color) o subrayar (línea y letra de color).
alter table public.bible_marks add column if not exists underline boolean not null default false;
