-- Cuenta regresiva del plan de lectura (como "te quedan 2:59" en la pantalla bloqueada).
-- * Cada persona elige a qué hora le avisa (20, 21, 22 o 23 h). Por defecto, 21 h.
-- * La app guarda las lecturas de los próximos días ("upcoming") para que el servidor sepa qué decir.
-- * iPhone (iOS 17.2+): la app guarda su "llave" (push-to-start token) y el servidor prende la tarjeta a la hora
--   elegida con la función plan-aviso-vivo (cada 5 minutos). Necesita la clave de Apple (APNS_*) en los secretos.
-- * Android: no usa nada de esto; la alarma vive en el teléfono.

alter table public.bible_plans add column if not exists remind_hour smallint not null default 21;
alter table public.bible_plans drop constraint if exists bible_plans_remind_hour_check;
alter table public.bible_plans add constraint bible_plans_remind_hour_check check (remind_hour between 18 and 23);
alter table public.bible_plans add column if not exists upcoming jsonb not null default '{}'::jsonb;
alter table public.bible_plans add column if not exists live_sent_on date;

-- La llave de cada iPhone para prender la tarjeta. Solo la ve su dueño (y el servidor).
create table if not exists public.plan_live_tokens (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  token      text not null,
  updated_at timestamptz not null default now()
);
alter table public.plan_live_tokens enable row level security;
drop policy if exists plan_live_tokens_own on public.plan_live_tokens;
create policy plan_live_tokens_own on public.plan_live_tokens for all to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
grant select, insert, update, delete on public.plan_live_tokens to authenticated;

-- Estado del servidor (si la clave de Apple anda, los canales por zona horaria). Nadie más lo lee.
create table if not exists public.plan_live_state (k text primary key, v jsonb not null, updated_at timestamptz not null default now());
alter table public.plan_live_state enable row level security;
revoke all on table public.plan_live_state from anon, authenticated, public;

-- ¿El servidor ya puede prender la tarjeta del iPhone? (Si no, la app sigue con el aviso común.)
create or replace function public.plan_live_ready() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (v->>'ok')::boolean from public.plan_live_state where k = 'apns'), false);
$$;
grant execute on function public.plan_live_ready() to authenticated;

-- Días seguidos leyendo (la misma racha que muestra la app), contados hasta "p_today".
create or replace function public.streak_of(p uuid, p_today date) returns integer
language plpgsql stable security definer set search_path = public as $$
declare d date; expect date; n integer := 0;
begin
  select max(on_date) into d from public.reading_log where user_id = p and on_date <= p_today;
  if d is null or d < p_today - 1 then return 0; end if;
  expect := d;
  for d in select on_date from public.reading_log where user_id = p and on_date <= expect order by on_date desc loop
    if d = expect then n := n + 1; expect := expect - 1; else exit; end if;
  end loop;
  return n;
end $$;
revoke all on function public.streak_of(uuid, date) from public, anon, authenticated;

-- A quién hay que prenderle la tarjeta ahora: ya es su hora, no la leyó, no se le mandó hoy.
create or replace function public.plan_live_due() returns jsonb
language sql stable security definer set search_path = public as $$
  with b as (
    select bp.profile_id, t.token, bp.remind_hour, bp.done, bp.upcoming, bp.live_sent_on,
           coalesce(c.timezone, 'America/Argentina/Buenos_Aires') as tz, c.disabled_features
    from public.bible_plans bp
    join public.plan_live_tokens t on t.profile_id = bp.profile_id
    join public.profiles p on p.id = bp.profile_id and p.disabled_at is null
    join public.churches c on c.id = p.church_id
  ), l as (
    select b.*, (now() at time zone b.tz) as local_now from b
  ), d as (
    select l.*, local_now::date as today, (upcoming -> (local_now::date)::text) as up from l
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'profile_id', profile_id, 'token', token, 'tz', tz, 'today', today,
    'day', (up->>'day')::int, 'reading', up->>'reading',
    'end_ms', (extract(epoch from ((today + 1)::timestamp at time zone tz)) * 1000)::bigint,
    'streak', public.streak_of(profile_id, today))), '[]'::jsonb)
  from d
  where up is not null
    and extract(hour from local_now) >= remind_hour
    and live_sent_on is distinct from today
    and not ((up->>'day')::int = any (coalesce(done, '{}')))
    and not ('plan_lectura' = any (coalesce(disabled_features, '{}')));
$$;
revoke all on function public.plan_live_due() from public, anon, authenticated;

-- El reloj de la base llama a la función cada 5 minutos (con la misma clave que usa el calendario).
create or replace function public.plan_live_tick() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.plan_live_tokens) then return; end if;
  perform net.http_post(
    url := 'https://kntylzdronpglqqgroqv.supabase.co/functions/v1/plan-aviso-vivo',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', (select secret from public.calendar_sync_key)),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000);
end $$;
revoke all on function public.plan_live_tick() from public, anon, authenticated;

select cron.unschedule('lamies-plan-vivo') where exists (select 1 from cron.job where jobname = 'lamies-plan-vivo');
select cron.schedule('lamies-plan-vivo', '*/5 * * * *', 'select public.plan_live_tick()');
