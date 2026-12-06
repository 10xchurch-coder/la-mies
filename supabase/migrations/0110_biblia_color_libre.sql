-- Resaltar con cualquier color: además de los colores fijos (amarillo, verde…), se guarda un color elegido como "#rrggbb".
do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.bible_marks'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%color%';
  if c is not null then execute format('alter table public.bible_marks drop constraint %I', c); end if;
end $$;
alter table public.bible_marks add constraint bible_marks_color_check
  check (color is null or color ~ '^([a-z]{3,10}|#[0-9a-f]{6})$');
