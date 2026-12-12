-- 0124: huella de cada actividad traída de un calendario vinculado. Solo se vuelve a escribir si cambió
-- en el calendario, así lo que se arregla en la app (nombre, foto, lugar) no se pisa cada hora.
alter table public.events add column if not exists feed_hash text;
