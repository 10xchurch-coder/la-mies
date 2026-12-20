-- Turnos de servicio (20 dic 2026): cada uno confirma su turno o avisa que no puede y le pide el cambio a otro hermano.
-- El otro acepta o no desde la app; si acepta, el turno pasa a su nombre y el líder del ministerio recibe el aviso.

alter table public.duties add column if not exists status text not null default 'pendiente';
do $$ begin
  alter table public.duties add constraint duties_status_chk check (status in ('pendiente', 'confirmado', 'no_puede'));
exception when duplicate_object then null; end $$;

create table if not exists public.duty_swaps (
  id           uuid primary key default gen_random_uuid(),
  church_id    uuid not null references public.churches(id) on delete cascade,
  duty_id      uuid not null references public.duties(id) on delete cascade,
  from_profile uuid not null references public.profiles(id) on delete cascade,
  to_profile   uuid not null references public.profiles(id) on delete cascade,
  state        text not null default 'pedido' check (state in ('pedido', 'aceptado', 'rechazado', 'cancelado')),
  created_at   timestamptz not null default now(),
  answered_at  timestamptz
);
create index if not exists duty_swaps_to_idx on public.duty_swaps (to_profile, state);
alter table public.duty_swaps enable row level security;
drop policy if exists duty_swaps_select on public.duty_swaps;
create policy duty_swaps_select on public.duty_swaps for select to authenticated
  using (church_id = (select public.current_church_id())
         and ((select auth.uid()) in (from_profile, to_profile)
              or exists (select 1 from public.duties d where d.id = duty_id and public.is_ministry_leader(d.ministry_id))));
-- Se escribe solo con las funciones de abajo.

-- Confirmar (o avisar que no puede) un turno propio.
create or replace function public.duty_confirm(p_duty uuid, p_ok boolean)
returns void language plpgsql security definer set search_path = public as $$
declare d record;
begin
  select * into d from public.duties where id = p_duty and church_id = public.current_church_id();
  if d.id is null or d.profile_id is distinct from auth.uid() then raise exception 'Ese turno no es tuyo.'; end if;
  update public.duties set status = case when p_ok then 'confirmado' else 'no_puede' end where id = p_duty;
  if not p_ok then
    perform public.notify(m.leader_id, 'duty', coalesce(p.display_name, 'Alguien') || ' no puede servir el ' || to_char(d.on_date, 'DD/MM'),
      initcap(d.task) || ' en ' || lower(m.name) || '. Buscá un reemplazo o esperá que pida el cambio.', '/servir')
    from public.ministries m, public.profiles p where m.id = d.ministry_id and p.id = auth.uid() and m.leader_id is not null and m.leader_id <> auth.uid();
  end if;
end $$;

-- Pedirle a otro hermano que sirva en mi lugar.
create or replace function public.duty_ask_swap(p_duty uuid, p_to uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare d record; v_id uuid; v_name text; v_min text;
begin
  select * into d from public.duties where id = p_duty and church_id = public.current_church_id();
  if d.id is null or d.profile_id is distinct from auth.uid() then raise exception 'Ese turno no es tuyo.'; end if;
  if p_to = auth.uid() or not exists (select 1 from public.profiles where id = p_to and church_id = d.church_id and disabled_at is null) then
    raise exception 'Elegí a otra persona de la iglesia.';
  end if;
  update public.duty_swaps set state = 'cancelado', answered_at = now() where duty_id = p_duty and state = 'pedido';
  insert into public.duty_swaps (church_id, duty_id, from_profile, to_profile) values (d.church_id, p_duty, auth.uid(), p_to) returning id into v_id;
  update public.duties set status = 'no_puede' where id = p_duty;
  select display_name into v_name from public.profiles where id = auth.uid();
  select name into v_min from public.ministries where id = d.ministry_id;
  perform public.notify(p_to, 'duty', coalesce(v_name, 'Un hermano') || ' te pide si podés servir en su lugar',
    initcap(d.task) || ' en ' || lower(v_min) || ', el ' || to_char(d.on_date, 'DD/MM') || '. Tocá para aceptar o no.', '/servir');
  return v_id;
end $$;

-- Responder un pedido de cambio. Si acepta, el turno pasa a su nombre.
create or replace function public.duty_answer_swap(p_swap uuid, p_yes boolean)
returns void language plpgsql security definer set search_path = public as $$
declare s record; d record; v_name text; v_contact uuid;
begin
  select * into s from public.duty_swaps where id = p_swap and church_id = public.current_church_id() and state = 'pedido';
  if s.id is null or s.to_profile <> auth.uid() then raise exception 'Ese pedido ya no está.'; end if;
  select * into d from public.duties where id = s.duty_id;
  select display_name into v_name from public.profiles where id = auth.uid();
  update public.duty_swaps set state = case when p_yes then 'aceptado' else 'rechazado' end, answered_at = now() where id = p_swap;
  if p_yes then
    select id into v_contact from public.contacts where profile_id = auth.uid() and church_id = d.church_id and not archived order by created_at limit 1;
    update public.duties set profile_id = auth.uid(), contact_id = v_contact, status = 'confirmado' where id = d.id;
    perform public.notify(s.from_profile, 'duty', coalesce(v_name, 'Tu hermano') || ' sirve en tu lugar', 'El ' || to_char(d.on_date, 'DD/MM') || ': ' || d.task || '. ¡Gracias!', '/servir');
    perform public.notify(m.leader_id, 'duty', 'Cambio de turno: ' || to_char(d.on_date, 'DD/MM'),
      coalesce(v_name, 'Otro hermano') || ' sirve en ' || lower(m.name) || ' (' || d.task || ').', '/servir')
    from public.ministries m where m.id = d.ministry_id and m.leader_id is not null and m.leader_id not in (auth.uid(), s.from_profile);
  else
    perform public.notify(s.from_profile, 'duty', coalesce(v_name, 'Tu hermano') || ' no puede reemplazarte',
      'El ' || to_char(d.on_date, 'DD/MM') || '. Pedíselo a otro o avisale al líder.', '/servir');
  end if;
end $$;
grant execute on function public.duty_confirm(uuid, boolean), public.duty_ask_swap(uuid, uuid), public.duty_answer_swap(uuid, boolean) to authenticated;

insert into public.feature_routes (route, feature) values
  ('/servir', 'ministerios')
on conflict (route) do update set feature = excluded.feature;

select public.demo_guard_install();
