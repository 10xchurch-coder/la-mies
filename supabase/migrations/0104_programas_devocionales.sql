-- Devocionales: programas para elegir (los de La Mies, hechos para todo el año, y los que cada iglesia sube o arma),
-- subir muchos días de una vez desde un archivo, y borrar varios juntos.

create table if not exists public.devotional_programs (
  id uuid primary key default gen_random_uuid(),
  church_id uuid references public.churches(id) on delete cascade,   -- null = de La Mies, para todas las iglesias
  name text not null check (length(name) between 2 and 80),
  description text,
  days int not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid
);
create table if not exists public.devotional_program_days (
  program_id uuid not null references public.devotional_programs(id) on delete cascade,
  idx int not null check (idx >= 0 and idx < 1000),
  reference text not null, verse text not null,
  message text, devotional text, study text, prayer text,
  background text not null default 'auto',
  primary key (program_id, idx)
);
alter table public.devotional_programs enable row level security;
alter table public.devotional_program_days enable row level security;
drop policy if exists dev_programs_read on public.devotional_programs;
create policy dev_programs_read on public.devotional_programs for select to authenticated
  using (church_id is null or church_id = public.current_church_id());
drop policy if exists dev_programs_delete on public.devotional_programs;
create policy dev_programs_delete on public.devotional_programs for delete to authenticated
  using (church_id = public.current_church_id() and public.has_perm('devocional.editar'));
drop policy if exists dev_program_days_read on public.devotional_program_days;
create policy dev_program_days_read on public.devotional_program_days for select to authenticated
  using (exists (select 1 from public.devotional_programs p where p.id = program_id and (p.church_id is null or p.church_id = public.current_church_id())));
grant select, delete on public.devotional_programs to authenticated;
grant select on public.devotional_program_days to authenticated;

-- Pone días en el calendario de devocionales de la iglesia. Cada día: {on_date, reference, verse, message, devotional, study, prayer}.
-- p_replace: si ese día ya tenía algo, se reemplaza; si no, se deja como estaba.
create or replace function public.devotional_put_days(p_days jsonb, p_replace boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_church uuid := public.current_church_id(); v_new int := 0; v_rep int := 0; v_kept int := 0; d jsonb; v_on date; v_exists boolean;
begin
  if v_church is null or public.has_perm('devocional.editar') is not true then raise exception 'Solo quien edita el devocional puede cargar días'; end if;
  if jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) > 1000 then raise exception 'Se pueden cargar hasta 1000 días por vez'; end if;
  for d in select * from jsonb_array_elements(p_days) loop
    v_on := (d->>'on_date')::date;
    if v_on is null or nullif(btrim(d->>'reference'), '') is null or nullif(btrim(d->>'verse'), '') is null then continue; end if;
    select exists (select 1 from public.daily_content where church_id = v_church and on_date = v_on) into v_exists;
    if v_exists and not p_replace then v_kept := v_kept + 1; continue; end if;
    insert into public.daily_content (church_id, on_date, reference, verse, message, devotional, study, prayer, background, created_by)
    values (v_church, v_on, btrim(d->>'reference'), btrim(d->>'verse'), nullif(btrim(d->>'message'), ''), nullif(btrim(d->>'devotional'), ''),
            nullif(btrim(d->>'study'), ''), nullif(btrim(d->>'prayer'), ''), coalesce(nullif(d->>'background', ''), 'auto'), auth.uid())
    on conflict (church_id, on_date) do update set reference = excluded.reference, verse = excluded.verse, message = excluded.message,
      devotional = excluded.devotional, study = excluded.study, prayer = excluded.prayer, background = excluded.background;
    if v_exists then v_rep := v_rep + 1; else v_new := v_new + 1; end if;
  end loop;
  return jsonb_build_object('new', v_new, 'replaced', v_rep, 'kept', v_kept);
end $$;

-- Guarda días como un programa de la iglesia (para volver a usarlo otro año). Cada día: {reference, verse, message, devotional, study, prayer}.
create or replace function public.devotional_program_save(p_name text, p_description text, p_days jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_church uuid := public.current_church_id(); v_id uuid; d jsonb; i int := 0;
begin
  if v_church is null or public.has_perm('devocional.editar') is not true then raise exception 'Solo quien edita el devocional puede guardar programas'; end if;
  if jsonb_array_length(p_days) > 1000 then raise exception 'Hasta 1000 días por programa'; end if;
  insert into public.devotional_programs (church_id, name, description, created_by) values (v_church, btrim(p_name), nullif(btrim(coalesce(p_description, '')), ''), auth.uid()) returning id into v_id;
  for d in select * from jsonb_array_elements(p_days) loop
    if nullif(btrim(d->>'reference'), '') is null or nullif(btrim(d->>'verse'), '') is null then continue; end if;
    insert into public.devotional_program_days (program_id, idx, reference, verse, message, devotional, study, prayer, background)
    values (v_id, i, btrim(d->>'reference'), btrim(d->>'verse'), nullif(btrim(d->>'message'), ''), nullif(btrim(d->>'devotional'), ''),
            nullif(btrim(d->>'study'), ''), nullif(btrim(d->>'prayer'), ''), coalesce(nullif(d->>'background', ''), 'auto'));
    i := i + 1;
  end loop;
  update public.devotional_programs set days = i where id = v_id;
  return v_id;
end $$;

-- Usa un programa desde una fecha: el primer día del programa cae en p_start, y así seguido.
-- p_idx: solo esos días del programa (los elegidos), uno atrás del otro desde p_start.
create or replace function public.devotional_program_apply(p_program uuid, p_start date, p_replace boolean, p_idx int[] default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_days jsonb;
begin
  if not exists (select 1 from public.devotional_programs p where p.id = p_program and (p.church_id is null or p.church_id = public.current_church_id())) then
    raise exception 'No se encontró el programa';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('on_date', p_start + (x.n - 1)::int, 'reference', x.reference, 'verse', x.verse, 'message', x.message,
           'devotional', x.devotional, 'study', x.study, 'prayer', x.prayer, 'background', x.background) order by x.n), '[]'::jsonb)
    into v_days
  from (select d.*, row_number() over (order by d.idx) as n from public.devotional_program_days d
        where d.program_id = p_program and (p_idx is null or d.idx = any(p_idx))) x;
  return public.devotional_put_days(v_days, p_replace);
end $$;

revoke all on function public.devotional_put_days(jsonb, boolean), public.devotional_program_save(text, text, jsonb), public.devotional_program_apply(uuid, date, boolean, int[]) from public, anon;
grant execute on function public.devotional_put_days(jsonb, boolean), public.devotional_program_save(text, text, jsonb), public.devotional_program_apply(uuid, date, boolean, int[]) to authenticated;

-- El programa de La Mies: el devocional que se escribe para la Iglesia Bautista Victoria desde el 1 de diciembre de 2026
-- (un tema por semana, para creyentes nuevos). Se completa mes a mes: volver a correr esta función lo pone al día.
create or replace function public.devotional_program_refresh_lamies() returns int
language plpgsql security definer set search_path = public as $$
declare v_id uuid; n int;
begin
  select id into v_id from public.devotional_programs where church_id is null and name = 'La Mies: un año con Cristo';
  if v_id is null then
    insert into public.devotional_programs (church_id, name, description)
    values (null, 'La Mies: un año con Cristo', 'Un versículo, una lectura corta, un estudio y una oración para cada día. Un tema por semana: la salvación por gracia, la seguridad, la oración, la Biblia, la iglesia, evangelizar y más. Pensado para creyentes nuevos. Se completa mes a mes.')
    returning id into v_id;
  end if;
  delete from public.devotional_program_days where program_id = v_id;
  insert into public.devotional_program_days (program_id, idx, reference, verse, message, devotional, study, prayer, background)
  select v_id, (row_number() over (order by on_date) - 1)::int, reference, verse, message, devotional, study, prayer, 'auto'
  from public.daily_content where church_id = '2c35b2a1-494d-475d-8a87-b7df18974838' and on_date >= date '2026-12-01' and devotional is not null;
  get diagnostics n = row_count;
  update public.devotional_programs set days = n where id = v_id;
  return n;
end $$;
revoke all on function public.devotional_program_refresh_lamies() from public, anon, authenticated;
select public.devotional_program_refresh_lamies();
