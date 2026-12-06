-- Oración urgente: un pedido para toda la iglesia que aparece arriba de todo en el inicio de cada hermano
-- el resto de ese día, y les llega un aviso al teléfono.
alter table public.prayer_requests add column if not exists urgent_on date;
alter table public.prayer_requests drop constraint if exists prayer_urgent_church;
alter table public.prayer_requests add constraint prayer_urgent_church check (urgent_on is null or visibility = 'church');

-- Al cargarlo: el día lo pone la iglesia (no el teléfono), uno por persona por día (el equipo, sin límite),
-- y se avisa a todos los de la iglesia menos a quien lo pidió y a quien lo tiene bloqueado.
create or replace function public.prayer_urgent_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.urgent_on is null then return new; end if;
  if tg_op = 'UPDATE' and old.urgent_on is not null then new.urgent_on := old.urgent_on; return new; end if;
  new.urgent_on := public.church_today();
  if not public.is_staff() and exists (select 1 from public.prayer_requests p
      where p.user_id = new.user_id and p.urgent_on = new.urgent_on and p.id <> new.id) then
    raise exception 'Ya pediste oración urgente hoy. Podés cargarlo como pedido normal.';
  end if;
  return new;
end $$;
drop trigger if exists prayer_urgent_before on public.prayer_requests;
create trigger prayer_urgent_before before insert or update of urgent_on on public.prayer_requests
  for each row execute function public.prayer_urgent_before();

create or replace function public.prayer_urgent_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if new.urgent_on is null or (tg_op = 'UPDATE' and old.urgent_on is not null) then return new; end if;
  select display_name into v_name from public.profiles where id = new.user_id;
  insert into public.notifications (church_id, user_id, kind, title, body, link)
  select new.church_id, p.id, 'prayer_urgent', '🙏 Oración urgente · ' || coalesce(v_name, 'un hermano'),
         left(new.body, 180), '/oracion'
  from public.profiles p
  where p.church_id = new.church_id and p.id <> new.user_id and p.disabled_at is null
    and not exists (select 1 from public.user_blocks b where b.blocker_id = p.id and b.blocked_id = new.user_id);
  return new;
end $$;
drop trigger if exists prayer_urgent_after on public.prayer_requests;
create trigger prayer_urgent_after after insert or update of urgent_on on public.prayer_requests
  for each row execute function public.prayer_urgent_after();

-- Los urgentes de hoy, para el inicio.
create or replace function public.prayer_urgent_today()
returns table (id uuid, author text, body text, created_at timestamptz, prayed integer, i_prayed boolean, mine boolean)
language sql stable security definer set search_path = public as $$
  select p.id, pr.display_name, p.body, p.created_at,
         (select count(*)::int from public.prayer_prayed x where x.request_id = p.id),
         exists (select 1 from public.prayer_prayed x where x.request_id = p.id and x.user_id = auth.uid()),
         p.user_id = auth.uid()
  from public.prayer_requests p join public.profiles pr on pr.id = p.user_id
  where p.church_id = public.current_church_id() and p.urgent_on = public.church_today()
    and p.answered_at is null and public.can_see_prayer(p.id) and not public.is_blocked_by_me(p.user_id)
  order by p.created_at desc limit 5
$$;
revoke all on function public.prayer_urgent_today() from public, anon;
grant execute on function public.prayer_urgent_today() to authenticated;

-- La lista de pedidos dice cuáles son urgentes hoy.
drop function if exists public.prayer_list();
create function public.prayer_list()
returns table (id uuid, user_id uuid, author text, body text, visibility text, people uuid[], anonymous boolean,
               answered_at timestamptz, answer_note text, created_at timestamptz, prayed integer, i_prayed boolean, mine boolean, urgent boolean)
language sql stable security definer set search_path = public as $$
  select p.id,
         case when p.anonymous and p.user_id <> auth.uid() then null else p.user_id end,
         case when p.anonymous and p.user_id <> auth.uid() then null else pr.display_name end,
         p.body, p.visibility, case when p.user_id = auth.uid() then p.people else '{}'::uuid[] end, p.anonymous,
         p.answered_at, p.answer_note, p.created_at,
         (select count(*)::int from public.prayer_prayed x where x.request_id = p.id),
         exists (select 1 from public.prayer_prayed x where x.request_id = p.id and x.user_id = auth.uid()),
         p.user_id = auth.uid(),
         coalesce(p.urgent_on = public.church_today(), false)
  from public.prayer_requests p join public.profiles pr on pr.id = p.user_id
  where public.can_see_prayer(p.id) and (p.answered_at is null or p.answered_at > now() - interval '30 days')
    and not public.is_blocked_by_me(p.user_id)
  order by (p.urgent_on = public.church_today() and p.answered_at is null) desc nulls last, p.created_at desc limit 200
$$;
revoke all on function public.prayer_list() from public, anon;
grant execute on function public.prayer_list() to authenticated;
