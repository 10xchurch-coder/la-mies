-- 0126: "Lo invité a la iglesia" en cada contacto y en cada visita (además de "Le presenté el evangelio"
-- y "Prometió venir"). El informe semanal cuenta los invitados (invitados o que prometieron venir).
alter table public.contacts add column if not exists invited boolean not null default false;
alter table public.contact_visits add column if not exists invited boolean not null default false;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.weekly_report'::regproc);
  if position('''invited''' in d) = 0 then
    d := replace(d,
      '''promises'', (select count(*) from public.contact_visits where church_id = v_church and promise_day is not null and visited_at >= v_from and visited_at < v_to),',
      '''promises'', (select count(*) from public.contact_visits where church_id = v_church and promise_day is not null and visited_at >= v_from and visited_at < v_to),
    ''invited'', (select count(*) from public.contact_visits where church_id = v_church and (invited or promise_day is not null) and visited_at >= v_from and visited_at < v_to),');
    if position('''invited''' in d) = 0 then raise exception 'weekly_report cambió: no se encontró dónde agregar invited'; end if;
    execute d;
  end if;
end $$;
