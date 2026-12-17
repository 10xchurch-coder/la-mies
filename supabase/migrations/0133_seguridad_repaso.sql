-- 0133 · Repaso de seguridad (diciembre 2026).
--
-- Nada cambia para el uso normal de una iglesia. Se cierran caminos que solo se podían usar
-- sabiendo el id de algo de OTRA iglesia, o cambiando la propia cuenta a mano (sin la app).
--
--   1. Mensajes de un ministerio: solo se borran los de mi iglesia.
--   2. Visitas: solo se corrigen las de mi iglesia, y no se pueden pasar a una persona de otra iglesia.
--   3. Asistencia: solo de personas de mi iglesia. "Voy" a una actividad: solo de mi iglesia.
--   4. Una fila con "persona" + "iglesia" tiene que ser de una persona de ESA iglesia (candado general).
--   5. can_see_class / is_ministry_leader / set_bus_rider: miran la iglesia de la clase, el ministerio o la persona.
--   6. El cargo ("Pastor", "Diácono"…) no se lo pone uno mismo: lo pone el pastor o un administrador.
--   7. Saldo del banco: el movimiento que se le pega tiene que ser de mi iglesia.
--   8. "En línea" y "escribiendo…" del chat: pasa a un canal privado por iglesia y por sala
--      (antes el canal de "Toda la iglesia" se llamaba igual en todas las iglesias).

-- ---------------------------------------------------------------------------------------------
-- 1. Mensajes de ministerio
-- ---------------------------------------------------------------------------------------------
alter policy ministry_messages_delete on public.ministry_messages
  using (church_id = public.current_church_id()
    and (user_id = (select auth.uid()) or public.is_ministry_leader(ministry_id)));

-- ---------------------------------------------------------------------------------------------
-- 2. Visitas
-- ---------------------------------------------------------------------------------------------
alter policy contact_visits_update on public.contact_visits
  using (church_id = public.current_church_id()
    and (user_id = (select auth.uid()) or public.has_perm('personas.editar')))
  with check (church_id = public.current_church_id()
    and (user_id = (select auth.uid()) or public.has_perm('personas.editar')));

-- ---------------------------------------------------------------------------------------------
-- 3. Asistencia
-- ---------------------------------------------------------------------------------------------
alter policy attendances_write on public.attendances
  using (church_id = public.current_church_id() and public.can_take_attendance())
  with check (church_id = public.current_church_id() and public.can_take_attendance());

-- 3b. "Voy" a una actividad: solo a actividades de mi iglesia.
alter policy rsvps_own on public.event_rsvps
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.events e where e.id = event_rsvps.event_id and e.church_id = public.current_church_id()));

-- ---------------------------------------------------------------------------------------------
-- 4. Candado general: la persona de una fila es de la misma iglesia que la fila
-- ---------------------------------------------------------------------------------------------
create or replace function public.same_church_contact() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v jsonb := to_jsonb(new);
  v_contact uuid := nullif(v->>'contact_id', '')::uuid;
  v_church uuid := nullif(v->>'church_id', '')::uuid;
begin
  if v_contact is null or v_church is null then return new; end if;
  if tg_op = 'UPDATE' then
    if (to_jsonb(old)->>'contact_id') is not distinct from (v->>'contact_id')
       and (to_jsonb(old)->>'church_id') is not distinct from (v->>'church_id') then
      return new;
    end if;
  end if;
  if not exists (select 1 from public.contacts c where c.id = v_contact and c.church_id = v_church) then
    raise exception 'Esa persona no es de esta iglesia' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.same_church_contact() from public, anon, authenticated;

do $$
declare r record;
begin
  for r in
    select c1.table_name t
    from information_schema.columns c1
    join information_schema.columns c2 on c2.table_schema = c1.table_schema and c2.table_name = c1.table_name and c2.column_name = 'church_id'
    join information_schema.tables tb on tb.table_schema = c1.table_schema and tb.table_name = c1.table_name and tb.table_type = 'BASE TABLE'
    where c1.table_schema = 'public' and c1.column_name = 'contact_id'
  loop
    -- "zzz": después de los que ponen la iglesia de la fila (…_stamp).
    execute format('create or replace trigger zzz_same_church_contact before insert or update on public.%I for each row execute function public.same_church_contact()', r.t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------
-- 5. Ayudantes que miraban solo el permiso
-- ---------------------------------------------------------------------------------------------
create or replace function public.can_see_class(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.classes k where k.id = p_class and k.church_id = public.current_church_id())
    and (public.has_perm('ens.ver') or public.is_teacher_of(p_class) or public.in_teaching_ministry()
      or exists (select 1 from public.class_schedule s where s.class_id = p_class and auth.uid() in (s.teacher_id, s.helper_id))
      or exists (select 1 from public.classes k where k.id = p_class and k.kind = 'grupo')
      or (public.is_teacher_anywhere()
        and exists (select 1 from public.classes k
          where k.id = p_class and k.church_id = public.current_church_id() and coalesce(k.kind, 'escuela') = 'escuela')))
$$;

create or replace function public.is_ministry_leader(p_ministry uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.ministries m
    where m.id = p_ministry and m.church_id = public.current_church_id()
      and (public.has_perm('ens.editar') or m.leader_id = auth.uid()
        or exists (select 1 from public.ministry_members mm
          where mm.ministry_id = m.id and mm.profile_id = auth.uid() and mm.is_leader)))
$$;

create or replace function public.set_bus_rider(p_contact uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare c public.contacts;
begin
  select * into c from public.contacts where id = p_contact;
  if c.id is null or not (public.can_edit_contact(c)
      or (c.church_id = public.current_church_id() and public.can_take_attendance())) then
    raise exception 'No podés cambiar esta ficha';
  end if;
  update public.contacts set bus_rider = p_on where id = p_contact;
end $$;

-- ---------------------------------------------------------------------------------------------
-- 6. El cargo no se lo pone uno mismo
-- ---------------------------------------------------------------------------------------------
create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or current_setting('lamies.bypass_guard', true) = 'on' then return new; end if;
  if new.id <> old.id then raise exception 'No se puede cambiar el id'; end if;
  if (new.group_id is distinct from old.group_id or new.takes_attendance is distinct from old.takes_attendance)
     and not public.has_perm('personas.editar') then
    raise exception 'No tenés permiso para cambiar la ruta o la asistencia de alguien';
  end if;
  if new.title is distinct from old.title
     and not (public.has_perm('admin.permisos') or public.current_role_name()::text = 'admin') then
    raise exception 'El cargo lo pone el pastor o un administrador';
  end if;
  if (new.role is distinct from old.role or new.extra_roles is distinct from old.extra_roles or new.church_id is distinct from old.church_id
      or new.disabled_at is distinct from old.disabled_at or new.finance_role is distinct from old.finance_role)
     and not public.has_perm('admin.permisos') then
    raise exception 'Solo el pastor o el administrador de la app cambian roles';
  end if;
  if public.is_top_role(old.id) and old.id <> auth.uid() and not public.is_top_role(auth.uid())
     and (new.role is distinct from old.role or new.extra_roles is distinct from old.extra_roles or new.disabled_at is distinct from old.disabled_at or new.finance_role is distinct from old.finance_role) then
    raise exception 'Al pastor o al administrador de la app solo los cambia otro pastor o administrador';
  end if;
  if new.church_id is distinct from old.church_id then raise exception 'No se puede cambiar la iglesia'; end if;
  if new.is_network_admin is distinct from old.is_network_admin then
    raise exception 'El administrador de la red se asigna desde la base de datos';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------------------------
-- 7. Saldo del banco
-- ---------------------------------------------------------------------------------------------
create or replace function public.fin_save_bank_snapshot(p_account uuid, p_balance numeric, p_entry uuid default null, p_photo text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.finance_level() < 2 then raise exception 'No tenés permiso de finanzas'; end if;
  if not exists (select 1 from public.fin_accounts where id = p_account and church_id = public.current_church_id()) then raise exception 'Cuenta inválida'; end if;
  if p_entry is not null and not exists (select 1 from public.fin_entries where id = p_entry and church_id = public.current_church_id()) then raise exception 'Movimiento inválido'; end if;
  if p_photo is not null and p_photo not like 'finance/' || public.current_church_id()::text || '/%' and p_photo not like public.current_church_id()::text || '/%' then raise exception 'Foto inválida'; end if;
  if p_balance is null or abs(p_balance) > 1e12 then raise exception 'Saldo inválido'; end if;
  insert into public.fin_bank_snapshots (account_id, balance, entry_id, photo_path) values (p_account, p_balance, p_entry, p_photo);
end $$;

-- ---------------------------------------------------------------------------------------------
-- 8. Chat: "en línea" y "escribiendo…" por un canal privado de cada iglesia y cada sala
--    Tema: chat:<iglesia>:church | chat:<iglesia>:outing | chat:<iglesia>:ministry:<id> | chat:<iglesia>:group:<id>
-- ---------------------------------------------------------------------------------------------
create or replace function public.chat_topic_ok(p_topic text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare a text[] := string_to_array(coalesce(p_topic, ''), ':'); v_id uuid; n int;
begin
  n := coalesce(array_length(a, 1), 0);
  if n not in (3, 4) or a[1] <> 'chat' then return false; end if;
  if a[2] is distinct from public.current_church_id()::text then return false; end if;
  if a[3] in ('ministry', 'group') then
    if n <> 4 then return false; end if;
    begin v_id := a[4]::uuid; exception when others then return false; end;
    return coalesce(public.chat_can_access(a[3], v_id), false);
  end if;
  if n <> 3 or a[3] not in ('church', 'outing') then return false; end if;
  return coalesce(public.chat_can_access(a[3], null), false);
end $$;
revoke all on function public.chat_topic_ok(text) from public, anon;
grant execute on function public.chat_topic_ok(text) to authenticated;

do $$
begin
  if to_regclass('realtime.messages') is null then return; end if;
  if exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'lamies_chat_listen') then
    alter policy lamies_chat_listen on realtime.messages
      using (extension in ('broadcast', 'presence') and public.chat_topic_ok(realtime.topic()));
  else
    create policy lamies_chat_listen on realtime.messages for select to authenticated
      using (extension in ('broadcast', 'presence') and public.chat_topic_ok(realtime.topic()));
  end if;
  if exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'lamies_chat_send') then
    alter policy lamies_chat_send on realtime.messages
      with check (extension in ('broadcast', 'presence') and public.chat_topic_ok(realtime.topic()));
  else
    create policy lamies_chat_send on realtime.messages for insert to authenticated
      with check (extension in ('broadcast', 'presence') and public.chat_topic_ok(realtime.topic()));
  end if;
end $$;
