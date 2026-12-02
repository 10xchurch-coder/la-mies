-- 1) Decisiones: más opciones y "Otra" con texto propio.
-- 2) Sugerencias: el pastor y la secretaría pueden borrarlas (y cada uno las suyas).
-- 3) Maestros y ayudantes de una clase quedan también en el ministerio de enseñanza.

-- ---------- 1. Decisiones ----------
alter table public.decisions add column if not exists label text check (label is null or length(label) between 2 and 80);
alter table public.decisions drop constraint if exists decisions_kind_check;
alter table public.decisions add constraint decisions_kind_check
  check (kind in ('saved', 'baptized', 'member', 'rededicated', 'service', 'missions', 'assurance', 'other'));
alter table public.decisions drop constraint if exists decisions_other_label;
alter table public.decisions add constraint decisions_other_label check (kind <> 'other' or label is not null);
-- Salvo, bautizado y miembro: una sola vez por persona. Las demás pueden repetirse.
drop index if exists public.decisions_once;
create unique index if not exists decisions_once2 on public.decisions (contact_id, kind) where kind in ('saved', 'baptized', 'member');

create or replace function public.personas_decision(p_contact uuid, p_kind text, p_on date, p_note text, p_label text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.contacts; v_on date := public.personas_day(p_on); v_note text := nullif(btrim(coalesce(p_note, '')), '');
        v_label text := nullif(btrim(coalesce(p_label, '')), ''); v_id uuid;
begin
  select * into c from public.contacts where id = p_contact and church_id = public.current_church_id() and not archived;
  if c.id is null or not public.personas_can(c) then raise exception 'No tenés permiso para anotar decisiones de esta persona'; end if;
  if p_kind is null or p_kind not in ('saved', 'baptized', 'member', 'rededicated', 'service', 'missions', 'assurance', 'other') then raise exception 'Elegí qué decisión tomó'; end if;
  if length(v_note) > 500 then raise exception 'La nota es muy larga (hasta 500 letras)'; end if;
  if p_kind = 'other' then
    if v_label is null or length(v_label) < 2 then raise exception 'Escribí qué decisión tomó'; end if;
    if length(v_label) > 80 then raise exception 'La decisión es muy larga (hasta 80 letras)'; end if;
  else
    v_label := null;
  end if;
  if p_kind = 'member' then
    if public.has_perm('personas.editar') is not true then raise exception 'Solo el pastor o la secretaría anotan miembros nuevos'; end if;
    if c.status = 'inactive' then raise exception 'Esta persona está en Inactivos. Primero volvela a activa desde su ficha.'; end if;
  end if;
  if p_kind in ('saved', 'baptized', 'member') then
    insert into public.decisions (church_id, contact_id, kind, on_date, note, created_by) values (c.church_id, c.id, p_kind, v_on, v_note, auth.uid())
    on conflict (contact_id, kind) where kind in ('saved', 'baptized', 'member') do update set on_date = excluded.on_date, note = coalesce(excluded.note, decisions.note), created_by = excluded.created_by
    returning id into v_id;
  else
    insert into public.decisions (church_id, contact_id, kind, on_date, note, label, created_by) values (c.church_id, c.id, p_kind, v_on, v_note, v_label, auth.uid()) returning id into v_id;
  end if;
  if p_kind = 'saved' then
    update public.contacts set saved_on = v_on where id = c.id;
  elsif p_kind = 'baptized' then
    update public.contacts set baptized = true, baptized_here = true, baptized_on = v_on where id = c.id;
  elsif p_kind = 'member' then
    update public.contacts set status = 'member', member_since = v_on where id = c.id;
  end if;
  return jsonb_build_object('id', v_id,
    'in_discipleship', exists (select 1 from public.disciple_tracks d where d.contact_id = c.id and d.active),
    'has_followup', c.follow_up_user_id is not null,
    'in_member_class', exists (select 1 from public.member_class m where m.contact_id = c.id),
    'is_member', c.status = 'member' or p_kind = 'member',
    'baptized', c.baptized or c.baptized_on is not null or p_kind = 'baptized');
end $$;

-- La versión de 4 datos (la usan los teléfonos que todavía no se actualizaron).
create or replace function public.personas_decision(p_contact uuid, p_kind text, p_on date default null, p_note text default null) returns jsonb
language sql security definer set search_path = public as $$ select public.personas_decision(p_contact, p_kind, p_on, p_note, null::text) $$;

create or replace function public.personas_decisions_recent() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'contact_id', x.contact_id, 'name', x.name, 'kind', x.kind, 'label', x.label, 'on_date', x.on_date, 'note', x.note,
           'mine', coalesce(x.created_by = auth.uid(), false)) order by x.on_date desc, x.created_at desc), '[]'::jsonb)
  from (select d.*, c.name from public.decisions d join public.contacts c on c.id = d.contact_id
        where d.church_id = public.current_church_id() and (coalesce(public.is_captain_or_admin(), false) or d.created_by = auth.uid())
        order by d.on_date desc, d.created_at desc limit 60) x
$$;

create or replace function public.personas_person(p_contact uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c public.contacts; v_can boolean;
begin
  select * into c from public.contacts where id = p_contact and church_id = public.current_church_id();
  if c.id is null or not (public.personas_can(c, true) or coalesce(public.can_see_contact(c), false)) then return null; end if;
  v_can := public.personas_can(c);
  return jsonb_build_object(
    'can', v_can, 'can_lesson', public.personas_can(c, true), 'staff', coalesce(public.has_perm('personas.editar'), false),
    'total', public.followup_num(c.church_id, 'disc_one_classes', 4, 0, 20),
    'lessons', coalesce(c.discipleship -> 'one', '{}'::jsonb),
    'track', (select jsonb_build_object('teacher_id', t.id, 'teacher_name', t.name, 'started_on', d.started_on, 'finished_on', d.finished_on, 'active', d.active,
                'last_met', greatest(d.last_met_on, (select max(e.value::date) from jsonb_each_text(coalesce(c.discipleship -> 'one', '{}'::jsonb)) e where e.value ~ '^\d{4}-\d{2}-\d{2}$')))
              from public.disciple_tracks d left join public.contacts t on t.id = d.teacher_contact_id where d.contact_id = c.id),
    'mclass', (select jsonb_build_object('started_on', m.started_on, 'done', m.done, 'final_on', m.final_on) from public.member_class m where m.contact_id = c.id),
    'care', (select jsonb_build_object('gift_on', k.gift_on, 'gift_by', (select display_name from public.profiles where id = k.gift_by),
                'visit_on', k.visit_on, 'visit_by', (select display_name from public.profiles where id = k.visit_by))
             from public.visitor_care k where k.contact_id = c.id),
    'decisions', case when v_can then coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'label', d.label, 'on_date', d.on_date, 'note', d.note) order by d.on_date desc, d.created_at desc)
                           from public.decisions d where d.contact_id = c.id), '[]'::jsonb) else '[]'::jsonb end);
end $$;

revoke all on function public.personas_decision(uuid, text, date, text, text), public.personas_decision(uuid, text, date, text),
  public.personas_decisions_recent(), public.personas_person(uuid) from public, anon;
grant execute on function public.personas_decision(uuid, text, date, text, text), public.personas_decision(uuid, text, date, text),
  public.personas_decisions_recent(), public.personas_person(uuid) to authenticated;

-- ---------- 2. Sugerencias ----------
grant delete on public.suggestions to authenticated;
drop policy if exists suggestions_delete on public.suggestions;
create policy suggestions_delete on public.suggestions for delete to authenticated
  using (church_id = public.current_church_id() and (public.is_staff() or user_id = auth.uid()));

-- ---------- 3. Maestros → ministerio de enseñanza ----------
-- El ministerio de enseñanza de la iglesia: el marcado como de enseñanza (el primero, si hay varios).
create or replace function public.teaching_ministry(p_church uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.ministries where church_id = p_church and is_teaching order by sort_order, created_at limit 1
$$;

create or replace function public.class_teacher_to_ministry() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_church uuid; v_min uuid; v_contact uuid;
begin
  select church_id into v_church from public.classes where id = new.class_id;
  v_min := public.teaching_ministry(v_church);
  if v_min is null then return null; end if;
  v_contact := coalesce(new.contact_id,
    (select id from public.contacts where profile_id = new.profile_id and church_id = v_church and not archived order by created_at limit 1));
  if v_contact is not null then
    insert into public.ministry_people (ministry_id, contact_id) values (v_min, v_contact) on conflict do nothing;
  end if;
  return null;
end $$;
drop trigger if exists class_teachers_to_ministry on public.class_teachers;
create trigger class_teachers_to_ministry after insert or update of profile_id, contact_id on public.class_teachers
  for each row execute function public.class_teacher_to_ministry();

-- Los maestros que ya estaban cargados también.
insert into public.ministry_people (ministry_id, contact_id)
select distinct public.teaching_ministry(cl.church_id), coalesce(ct.contact_id, c.id)
from public.class_teachers ct
join public.classes cl on cl.id = ct.class_id
left join lateral (select id from public.contacts x where x.profile_id = ct.profile_id and x.church_id = cl.church_id and not x.archived order by x.created_at limit 1) c on true
where public.teaching_ministry(cl.church_id) is not null and coalesce(ct.contact_id, c.id) is not null
on conflict do nothing;
