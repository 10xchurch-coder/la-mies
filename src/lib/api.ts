// Llamadas a la base, con tipos. Si algo falla, lanza un Error con mensaje legible.
import { shortName } from './format';
import { badgeSoon } from './notifPrefs';
import type { PlanId } from './biblePlan';
import { localizeDaily } from './dailyVerse';
import type { PanelDetail } from './outings';
import type { FollowContext } from './followWhy';
import { supabase, errorMessage, localUser } from './supabase';
import { sortAccounts } from './accounts';
import type { Bbox } from './geo';
import type { FamilyMember, FamilyRole } from './families';
import type {
  Cancellation,
  OutingRow, SessionSummary, HouseRow, Zone, ZoneProgress, FollowupRow, PipelineRow, ChurchEvent, PrayerRow, Announcement, SuggestionRow, DirectoryRow, Missionary, MissionaryReport, PastorMessage, PastorThreadRow, WeeklyReport,
  AbsenceRow, Attendance, ChurchReport, ChurchService, ClassAttendance, ClassRow, ClassSchedule, ClassTeacher, Contact, ContactChild,
  ContactVisit, CoverageRow, Duty, Engagement, Group, JourneyStep, Material, Ministry, MinistryMember, MinistryMessage, MinistryPerson, MinistryPersonRow,
  NotificationRow, OutingKind, Profile, RoadRow, ScoreRow, Sermon, Session, SheetRow, TeamLiveRow, TeamTotals, TrackPointRow,
  TrainingItem, UpcomingItem, DailyContent, ReadingStreak, ReadingBoardRow, AccountRow, DailyComment, DailySocial,
} from '../types';
import { tx, txLocale } from './i18n';

function ok<T>(res: { data: T | null; error: unknown }): T {
  if (res.error) throw new Error(errorMessage(res.error));
  return res.data as T;
}

export async function coverageInBbox(b: Bbox): Promise<CoverageRow[]> {
  return ok(await supabase.rpc('coverage_in_bbox', { p_min_lat: b.minLat, p_min_lng: b.minLng, p_max_lat: b.maxLat, p_max_lng: b.maxLng })) ?? [];
}

export async function roadsInBbox(b: Bbox): Promise<RoadRow[]> {
  return ok(await supabase.rpc('roads_in_bbox', { p_min_lat: b.minLat, p_min_lng: b.minLng, p_max_lat: b.maxLat, p_max_lng: b.maxLng })) ?? [];
}

export async function sideHistory(road: number, seg: number, side: 1 | -1, kind: OutingKind | null = null) {
  return (ok(await supabase.rpc('side_history', { p_road: road, p_seg: seg, p_side: side, p_kind: kind })) ?? []) as {
    covered_at: string; user_name: string | null; session_id: string | null; kind: OutingKind; presentations: number; promises: number; manual?: boolean; user_id?: string | null;
  }[];
}

export async function teamLive(): Promise<TeamLiveRow[]> {
  return ok(await supabase.rpc('team_live')) ?? [];
}

export async function teamTotals(period: 'day' | 'week' | 'month' | 'all'): Promise<TeamTotals> {
  return ok(await supabase.rpc('team_totals', { p_period: period }));
}

export async function scoreboard(period: 'day' | 'week' | 'month' | 'all'): Promise<ScoreRow[]> {
  return ok(await supabase.rpc('scoreboard', { p_period: period })) ?? [];
}

export async function myProgress() {
  return ok(await supabase.rpc('my_progress'));
}

/** Progreso y niveles: el mío (sin id) o el de una persona (solo pastor/secretaría). */
export async function growthOf(contactId?: string | null): Promise<import('./growth').GrowthOf | null> {
  return (ok(await supabase.rpc('growth_of', { p_contact: contactId ?? null })) as import('./growth').GrowthOf | null) ?? null;
}

export async function churchReport(from: Date, to: Date): Promise<ChurchReport | null> {
  return ok(await supabase.rpc('church_report', { p_from: from.toISOString(), p_to: to.toISOString() }));
}

/** Lo que hay detrás de los números del panel: cada visita con el nombre del contacto y quién la cargó. */
export async function panelDetail(from: Date, to: Date): Promise<PanelDetail> {
  const d1 = from.toISOString().slice(0, 10);
  const d2 = to.toISOString().slice(0, 10);
  type N = { name: string; status?: string } | null;
  const [vis, att, dis, bap] = await Promise.all([
    supabase.from('contact_visits').select('contact_id, user_id, visited_at, gospel_presented, promise_day, contacts(name)').gte('visited_at', from.toISOString()).lt('visited_at', to.toISOString()).order('visited_at').limit(1000),
    supabase.from('attendances').select('contact_id, attended_on, contacts(name, status)').gte('attended_on', d1).lt('attended_on', d2).order('attended_on').limit(2000),
    supabase.from('contacts').select('id, name, discipleship_since, created_by').gte('discipleship_since', d1).lt('discipleship_since', d2),
    supabase.from('contacts').select('id, name, baptized_on, created_by').gte('baptized_on', d1).lt('baptized_on', d2),
  ]);
  const visits = ((ok(vis) ?? []) as unknown as { contact_id: string; user_id: string | null; visited_at: string; gospel_presented: boolean; promise_day: string | null; contacts: N }[])
    .map((r) => ({ contact_id: r.contact_id, user_id: r.user_id, visited_at: r.visited_at, gospel_presented: !!r.gospel_presented, promise_day: r.promise_day, name: r.contacts?.name ?? tx('Sin nombre') }));
  // "Vinieron" son las visitas y contactos que vinieron, no los miembros de siempre.
  const first = new Map<string, string | null>();
  for (const x of visits) if (!first.has(x.contact_id)) first.set(x.contact_id, x.user_id);
  const came = ((ok(att) ?? []) as unknown as { contact_id: string; attended_on: string; contacts: N }[])
    .filter((r) => r.contacts && r.contacts.status !== 'member')
    .map((r) => ({ contact_id: r.contact_id, name: r.contacts?.name ?? tx('Sin nombre'), when: r.attended_on, user_id: first.get(r.contact_id) ?? null }));
  const discipleship = ((ok(dis) ?? []) as { id: string; name: string; discipleship_since: string; created_by: string | null }[]).map((c) => ({ contact_id: c.id, name: c.name, when: c.discipleship_since, user_id: c.created_by }));
  const baptisms = ((ok(bap) ?? []) as { id: string; name: string; baptized_on: string; created_by: string | null }[]).map((c) => ({ contact_id: c.id, name: c.name, when: c.baptized_on, user_id: c.created_by }));
  return { visits, came, discipleship, baptisms };
}

export async function listContacts(): Promise<Contact[]> {
  return ok(await supabase.from('contacts').select('*').eq('archived', false).neq('status', 'inactive').order('created_at', { ascending: false }).limit(500)) ?? [];
}

export async function getContact(id: string) {
  const [c, children, visits, attendances] = await Promise.all([
    supabase.from('contacts').select('*').eq('id', id).maybeSingle(),
    supabase.from('contact_children').select('*').eq('contact_id', id).order('age', { ascending: false }),
    supabase.from('contact_visits').select('*').eq('contact_id', id).order('visited_at', { ascending: false }),
    supabase.from('attendances').select('*').eq('contact_id', id).order('attended_on', { ascending: false }),
  ]);
  return {
    contact: ok(c) as Contact | null,
    children: (ok(children) ?? []) as ContactChild[],
    visits: (ok(visits) ?? []) as ContactVisit[],
    attendances: (ok(attendances) ?? []) as Attendance[],
  };
}

// Columnas del perfil que cualquiera de la iglesia puede leer. Teléfono y domicilio van aparte.
export const PROFILE_COLS = 'id, church_id, group_id, role, is_network_admin, display_name, share_default, biometric_lock, created_at, updated_at, takes_attendance, disabled_at, deletion_requested_at, title, directory_visible, finance_role, rules_accepted_at, extra_roles';

type PrivateRow = { id: string; phone: string | null; home_address: string | null; home_lat: number | null; home_lng: number | null };
/** Agrega teléfono y domicilio a los perfiles que el usuario puede ver (los suyos; los líderes, los de todos). */
export async function withPrivate<T extends { id: string }>(rows: T[]): Promise<T[]> {
  const { data } = await supabase.rpc('profiles_private');
  const m = new Map(((data ?? []) as PrivateRow[]).map((r) => [r.id, r]));
  return rows.map((r) => { const x = m.get(r.id); return x ? { ...r, phone: x.phone, home_address: x.home_address, home_lat: x.home_lat, home_lng: x.home_lng } : r; });
}

export async function listProfiles(): Promise<Profile[]> {
  const rows = (ok(await supabase.from('profiles').select(PROFILE_COLS).order('display_name')) ?? []) as unknown as Profile[];
  return withPrivate(rows);
}

export async function getProfile(id: string): Promise<Profile | null> {
  const { data } = await supabase.from('profiles').select(PROFILE_COLS).eq('id', id).maybeSingle();
  return data ? (await withPrivate([data as unknown as Profile]))[0] : null;
}

export async function listGroups(): Promise<Group[]> {
  return ok(await supabase.from('groups').select('*').order('name')) ?? [];
}

export async function mySessions(): Promise<Session[]> {
  const { data: u } = await localUser();
  if (!u.user) return [];
  return ok(await supabase.from('sessions').select('*').eq('user_id', u.user.id).order('started_at', { ascending: false }).limit(60)) ?? [];
}

export async function sessionPoints(sessionId: string): Promise<TrackPointRow[]> {
  return ok(await supabase.from('track_points').select('id, session_id, recorded_at, lat, lng, accuracy_m, speed_mps').eq('session_id', sessionId).order('recorded_at').limit(6000)) ?? [];
}

export async function trimSession(sessionId: string, cutoff: Date): Promise<Session> {
  return ok(await supabase.rpc('trim_session', { p_session: sessionId, p_cutoff: cutoff.toISOString(), p_auto_stopped: false }));
}

export async function listTraining(): Promise<TrainingItem[]> {
  return ok(await supabase.from('training_items').select('*').eq('published', true).order('sort_order').order('title')) ?? [];
}

export async function getTraining(id: string): Promise<TrainingItem | null> {
  return ok(await supabase.from('training_items').select('*').eq('id', id).maybeSingle());
}

export async function updateProfile(patch: Partial<Profile>): Promise<void> {
  const { data: u } = await localUser();
  if (!u.user) throw new Error(tx('No hay sesión'));
  ok(await supabase.from('profiles').update(patch).eq('id', u.user.id));
}

// ---------- Parte 2: la iglesia ----------
export async function uid(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error(tx('No hay sesión'));
  return id;
}

export async function listPeople(): Promise<Contact[]> {
  return ok(await supabase.from('contacts').select('*').eq('archived', false).neq('status', 'inactive').order('name').limit(2000)) ?? [];
}

/** Une dos fichas de la misma persona. Devuelve el id de la que queda. */
export async function mergeContacts(keep: string, drop: string, name?: string | null): Promise<string> {
  return ok(await supabase.rpc('merge_contacts', { p_keep: keep, p_drop: drop, p_name: name ?? null })) as string;
}

export async function updateContact(id: string, patch: Partial<Contact>): Promise<void> {
  ok(await supabase.from('contacts').update(patch).eq('id', id));
}

/** Borra la ficha de una persona (y sus asistencias, visitas, etc.). Solo quien puede editar personas. */
export async function deleteContact(id: string): Promise<void> {
  const { data, error } = await supabase.from('contacts').delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error(tx('No tenés permiso para borrar a esta persona.'));
}

/**
 * Cuando una persona queda en una ruta, su esposo/a y sus hijos pasan a la misma ruta, solos.
 * Solo se mueven los que no tenían ruta o estaban en la que tenía antes esta persona;
 * a quien se le haya puesto otra ruta a propósito no se lo toca.
 */
export async function syncFamilyRoute(id: string, previousGroup: string | null): Promise<void> {
  const me = ok(await supabase.from('contacts').select('id, group_id, spouse_id').eq('id', id).single()) as { id: string; group_id: string | null; spouse_id: string | null };
  if (!me.group_id) return;
  const kids = await familyChildren(id);
  const ids = [me.spouse_id, ...kids.map((k) => k.child_contact_id)].filter((x): x is string => !!x && x !== id);
  if (!ids.length) return;
  const rows = (ok(await supabase.from('contacts').select('id, group_id').in('id', ids)) ?? []) as { id: string; group_id: string | null }[];
  const move = rows.filter((r) => !r.group_id || r.group_id === previousGroup).map((r) => r.id);
  if (move.length) ok(await supabase.from('contacts').update({ group_id: me.group_id }).in('id', move));
}

export async function addPerson(p: Partial<Contact> & { name: string }): Promise<Contact> {
  const me = await uid();
  return ok(await supabase.from('contacts').insert({ created_by: me, share_mode: 'group', ...p }).select('*').single());
}

export async function linkAccount(contactId: string, profileId: string): Promise<void> {
  ok(await supabase.rpc('link_account', { p_contact: contactId, p_profile: profileId }));
}

export async function personJourney(id: string): Promise<JourneyStep[]> {
  return (ok(await supabase.rpc('person_journey', { p_contact: id })) as JourneyStep[] | null) ?? [];
}

export async function listServices(): Promise<ChurchService[]> {
  return ok(await supabase.from('church_services').select('*').eq('active', true).order('sort_order')) ?? [];
}

export async function listAllServices(): Promise<ChurchService[]> {
  return ok(await supabase.from('church_services').select('*').order('sort_order')) ?? [];
}

/** Fechas en que una reunión o una actividad semanal no se hizo. Si todavía no existe la tabla, devuelve []. */
export async function listCancellations(from: string, to?: string): Promise<Cancellation[]> {
  let q = supabase.from('cancellations').select('id, on_date, service_id, event_id, note').gte('on_date', from);
  if (to) q = q.lte('on_date', to);
  const { data, error } = await q.order('on_date');
  if (error) return [];
  return (data as Cancellation[]) ?? [];
}

/** Marca (o desmarca) que una reunión o una actividad semanal no se hizo esa fecha. */
export async function setCancelled(p: { serviceId?: string | null; eventId?: string | null; date: string; cancelled: boolean; note?: string | null }): Promise<void> {
  ok(await supabase.rpc('set_cancelled', { p_service: p.serviceId ?? null, p_event: p.eventId ?? null, p_date: p.date, p_cancelled: p.cancelled, p_note: p.note ?? null }));
}

export type ActivityCheck = { kind: 'service' | 'class' | 'event'; item_id: string; name: string; on_date: string };

/** Reuniones, clases y evangelismo que pasaron sin nada cargado (para preguntar "¿hubo o no hubo?"). */
export async function activityChecks(): Promise<ActivityCheck[]> {
  return ok(await supabase.rpc('activity_checks')) ?? [];
}

/** held: true = sí hubo, false = no hubo (queda suspendida), null = borrar la respuesta. */
export async function answerActivity(kind: ActivityCheck['kind'], id: string, date: string, held: boolean | null): Promise<void> {
  ok(await supabase.rpc('answer_activity', { p_kind: kind, p_id: id, p_date: date, p_held: held }));
}

export async function attendanceSheet(date: string, serviceId: string): Promise<SheetRow[]> {
  return ok(await supabase.rpc('attendance_sheet', { p_date: date, p_service: serviceId })) ?? [];
}

export async function setAttendance(contactId: string, date: string, serviceId: string, present: boolean): Promise<void> {
  ok(await supabase.rpc('set_attendance', { p_contact: contactId, p_date: date, p_service: serviceId, p_present: present }));
}

export async function peopleEngagement(weeks = 12): Promise<Engagement[]> {
  return ok(await supabase.rpc('people_engagement', { p_weeks: weeks })) ?? [];
}

export async function weekendAbsences(saturday: string): Promise<AbsenceRow[]> {
  return ok(await supabase.rpc('weekend_absences', { p_saturday: saturday })) ?? [];
}

/** A quiénes ya se les escribió por faltar ese fin de semana (ya no aparecen en la lista). */
export async function absenceMessaged(saturday: string): Promise<string[]> {
  const r = await supabase.from('absence_messages').select('contact_id').eq('weekend', saturday).limit(5000);
  return r.error ? [] : (r.data ?? []).map((x) => x.contact_id as string);
}
/** Anota (o saca) que ya se le escribió a alguien que faltó. */
export async function setAbsenceMessaged(contactId: string, saturday: string, sent: boolean): Promise<void> {
  if (sent) ok(await supabase.from('absence_messages').upsert({ contact_id: contactId, weekend: saturday }, { onConflict: 'contact_id,weekend', ignoreDuplicates: true }));
  else ok(await supabase.from('absence_messages').delete().eq('contact_id', contactId).eq('weekend', saturday));
}

export async function myUpcoming(days = 21): Promise<UpcomingItem[]> {
  return ok(await supabase.rpc('my_upcoming', { p_days: days })) ?? [];
}

// Clases
export async function listClasses(): Promise<ClassRow[]> {
  return ok(await supabase.from('classes').select('*').eq('active', true).order('sort_order')) ?? [];
}
/** Solo las clases de la escuela dominical (sin los grupos pequeños). */
export async function listSchoolClasses(): Promise<ClassRow[]> {
  return (await listClasses()).filter((k) => (k.kind ?? 'escuela') === 'escuela');
}
/** Los grupos pequeños de la iglesia. */
export async function listSmallGroups(): Promise<ClassRow[]> {
  return (await listClasses()).filter((k) => k.kind === 'grupo');
}
/** Los grupos donde estoy como integrante. */
export async function myGroupIds(): Promise<string[]> {
  return ((ok(await supabase.rpc('my_group_ids')) ?? []) as (string | { my_group_ids: string })[]).map((r) => (typeof r === 'string' ? r : r.my_group_ids));
}
/** "Quiero sumarme": avisa a los líderes. Devuelve a cuántos les llegó. */
export async function groupJoinRequest(classId: string): Promise<number> {
  return (ok(await supabase.rpc('group_join_request', { p_class: classId })) as number | null) ?? 0;
}
export async function groupSetLesson(classId: string, materialId: string | null): Promise<void> {
  ok(await supabase.rpc('group_set_lesson', { p_class: classId, p_material: materialId }));
}
/** Las lecciones propias de un grupo (estudio propio). */
export async function groupLessons(classId: string): Promise<Material[]> {
  return ok(await supabase.from('materials').select('*').eq('class_id', classId).order('chapter_order')) ?? [];
}
/** Las últimas prédicas hasta una fecha (para la guía del grupo). */
export async function sermonsUntil(date: string, limit = 6): Promise<Sermon[]> {
  return ok(await supabase.from('sermons').select('*').lte('preached_on', date).order('preached_on', { ascending: false }).limit(limit)) ?? [];
}
export async function classTeachers(classId?: string): Promise<ClassTeacher[]> {
  let q = supabase.from('class_teachers').select('*');
  if (classId) q = q.eq('class_id', classId);
  return ok(await q) ?? [];
}
export async function classStudents(classId: string): Promise<Contact[]> {
  const rows = (ok(await supabase.from('class_students').select('contact_id').eq('class_id', classId)) ?? []) as { contact_id: string }[];
  if (!rows.length) return [];
  return ok(await supabase.from('contacts').select('*').in('id', rows.map((r) => r.contact_id)).order('name')) ?? [];
}
const SCHEDULE_COLS = '*, teacher_contact:contacts!class_schedule_teacher_contact_id_fkey(id,name), helper_contact:contacts!class_schedule_helper_contact_id_fkey(id,name)';
export async function classSchedule(classId: string | null, from: string, to: string): Promise<ClassSchedule[]> {
  let q = supabase.from('class_schedule').select(SCHEDULE_COLS).gte('on_date', from).lte('on_date', to).order('on_date');
  if (classId) q = q.eq('class_id', classId);
  return (ok(await q) ?? []) as ClassSchedule[];
}
export async function saveSchedule(row: Partial<ClassSchedule> & { class_id: string; on_date: string }): Promise<void> {
  const { teacher_contact: _t, helper_contact: _h, ...plain } = row;
  ok(await supabase.from('class_schedule').upsert({ ...plain }, { onConflict: 'class_id,on_date' }));
}
/** Nombre del maestro o ayudante de un turno: primero la ficha, si no la cuenta. */
export function scheduleName(s: ClassSchedule | undefined | null, who: 'teacher' | 'helper', nameOf: (pid: string | null) => string | undefined): string | undefined {
  if (!s) return undefined;
  const c = who === 'teacher' ? s.teacher_contact : s.helper_contact;
  if (c?.name) return c.name;
  const pid = who === 'teacher' ? s.teacher_id : s.helper_id;
  return pid ? nameOf(pid) : undefined;
}
/** Los miembros de la iglesia (para elegir maestros, cónyuge, etc.). */
export async function listMembers(): Promise<Contact[]> {
  return ok(await supabase.from('contacts').select('*').eq('archived', false).eq('status', 'member').order('name').limit(1000)) ?? [];
}
/** Sugerencias de personas por nombre (sin importar acentos), para el cónyuge. */
export async function searchPeople(q: string): Promise<{ id: string; name: string; status: string; photo_path: string | null }[]> {
  return ok(await supabase.rpc('search_people', { p_q: q })) ?? [];
}
/** Hijos de la familia: los de la persona y los de su cónyuge. */
export async function familyChildren(contactId: string): Promise<ContactChild[]> {
  return ok(await supabase.rpc('family_children', { p_contact: contactId })) ?? [];
}
/** Guarda los hijos de la familia; a los que no tienen ficha se les crea una. */
export async function setFamilyChildren(contactId: string, kids: { child_contact_id?: string | null; name: string; age: number | null; birthdate: string | null }[]): Promise<void> {
  ok(await supabase.rpc('set_family_children', { p_contact: contactId, p_kids: kids }));
}
export async function familyParents(childId: string): Promise<{ id: string; name: string; photo_path: string | null }[]> {
  const { data, error } = await supabase.rpc('family_parents', { p_child: childId });
  return error ? [] : ((data ?? []) as { id: string; name: string; photo_path: string | null }[]);
}
export async function classAttendance(classId: string, date: string): Promise<ClassAttendance[]> {
  return ok(await supabase.from('class_attendance').select('*').eq('class_id', classId).eq('on_date', date)) ?? [];
}
export async function saveClassAttendance(classId: string, date: string, contactId: string, present: boolean, note: string | null): Promise<void> {
  ok(await supabase.from('class_attendance').upsert(
    { class_id: classId, on_date: date, contact_id: contactId, present, note },
    { onConflict: 'class_id,on_date,contact_id' },
  ));
}

// Material
export async function listMaterials(): Promise<Material[]> {
  return ok(await supabase.from('materials').select('*').order('series').order('chapter_order')) ?? [];
}
export async function getMaterial(id: string): Promise<Material | null> {
  return ok(await supabase.from('materials').select('*').eq('id', id).maybeSingle());
}

// Ministerios
export async function listMinistries(): Promise<Ministry[]> {
  return ok(await supabase.from('ministries').select('*').order('sort_order')) ?? [];
}
export async function ministryMembers(ministryId?: string): Promise<MinistryMember[]> {
  let q = supabase.from('ministry_members').select('*');
  if (ministryId) q = q.eq('ministry_id', ministryId);
  return ok(await q) ?? [];
}
/** Integrantes de un ministerio por ficha, con nombre y foto (incluye a los que no tienen la app). */
/** Nombres de los líderes de cada ministerio (líder principal y colíderes), por id de ministerio. */
export async function ministryLeaderNames(): Promise<Record<string, string>> {
  const rows = (ok(await supabase.rpc('ministry_leader_names')) ?? []) as { ministry_id: string; names: string | null }[];
  const out: Record<string, string[]> = {};
  for (const r of rows) for (const full of (r.names ?? '').split('|')) {
    const n = shortName(full);
    if (n) (out[r.ministry_id] ??= []).includes(n) || out[r.ministry_id].push(n);
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join(', ')]));
}
export async function ministryPeople(ministryId: string): Promise<MinistryPerson[]> {
  return ok(await supabase.rpc('ministry_people_list', { p_ministry: ministryId })) ?? [];
}
/** Todas las filas ministerio-ficha (para contar integrantes o ver dónde sirve alguien). */
export async function ministryPeopleRows(filter?: { ministryId?: string; contactId?: string }): Promise<MinistryPersonRow[]> {
  let q = supabase.from('ministry_people').select('*');
  if (filter?.ministryId) q = q.eq('ministry_id', filter.ministryId);
  if (filter?.contactId) q = q.eq('contact_id', filter.contactId);
  return ok(await q) ?? [];
}
export async function addMinistryPerson(ministryId: string, contactId: string): Promise<void> {
  ok(await supabase.from('ministry_people').upsert({ ministry_id: ministryId, contact_id: contactId }, { onConflict: 'ministry_id,contact_id', ignoreDuplicates: true }));
}
export async function removeMinistryPerson(ministryId: string, contactId: string): Promise<void> {
  ok(await supabase.from('ministry_people').delete().eq('ministry_id', ministryId).eq('contact_id', contactId));
}
export async function setMinistryPersonLeader(ministryId: string, contactId: string, isLeader: boolean): Promise<void> {
  ok(await supabase.from('ministry_people').update({ is_leader: isLeader }).eq('ministry_id', ministryId).eq('contact_id', contactId));
}
export async function ministryMessages(ministryId: string): Promise<MinistryMessage[]> {
  return ok(await supabase.from('ministry_messages').select('*').eq('ministry_id', ministryId).order('created_at', { ascending: false }).limit(200)) ?? [];
}
export async function sendMinistryMessage(ministryId: string, body: string, kind: MinistryMessage['kind']): Promise<void> {
  const me = await uid();
  ok(await supabase.from('ministry_messages').insert({ ministry_id: ministryId, user_id: me, body, kind }));
}
export async function listDuties(ministryId: string | null, from: string): Promise<Duty[]> {
  let q = supabase.from('duties').select('*').gte('on_date', from).order('on_date').limit(300);
  if (ministryId) q = q.eq('ministry_id', ministryId);
  return ok(await q) ?? [];
}

// Avisos
export async function listNotifications(): Promise<NotificationRow[]> {
  return ok(await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100)) ?? [];
}
export async function unreadCount(): Promise<number> {
  const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
  return count ?? 0;
}
export async function markRead(id?: string): Promise<void> {
  let q = supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
  if (id) q = q.eq('id', id);
  ok(await q);
  badgeSoon();
}

// Prédicas
export async function listSermons(): Promise<Sermon[]> {
  return ok(await supabase.from('sermons').select('*').order('preached_on', { ascending: false }).limit(200)) ?? [];
}
export async function getSermon(id: string): Promise<Sermon | null> {
  return ok(await supabase.from('sermons').select('*').eq('id', id).maybeSingle());
}

// ---------- Parte 3: versículo del día, devocional, racha, cuentas ----------
export async function dailyFor(date: string | null = null): Promise<DailyContent | null> {
  const d = ok(await supabase.rpc('daily_for', { p_date: date })) as DailyContent | null;
  return d && d.id ? localizeDaily(d) : null;
}

/** Lo de los últimos días (hoy primero), como máximo 31. */
export async function dailyRange(days = 31): Promise<DailyContent[]> {
  return Promise.all(((ok(await supabase.rpc('daily_range', { p_days: days })) ?? []) as DailyContent[]).filter((d) => d && d.id).map(localizeDaily));
}
export async function dailyComments(date: string): Promise<DailyComment[]> {
  return ok(await supabase.rpc('daily_comments_list', { p_date: date })) ?? [];
}
export async function sendDailyComment(date: string, body: string): Promise<void> {
  ok(await supabase.from('daily_comments').insert({ on_date: date, body }));
}
export async function deleteDailyComment(id: string): Promise<void> {
  ok(await supabase.from('daily_comments').delete().eq('id', id));
}
export async function dailySocial(date: string): Promise<DailySocial> {
  const rows = (ok(await supabase.rpc('daily_social', { p_date: date })) ?? []) as DailySocial[];
  return rows[0] ?? { comments: 0, likes: 0, liked: false, open: false };
}
export async function setDailyLike(date: string, liked: boolean): Promise<void> {
  if (liked) ok(await supabase.from('daily_likes').upsert({ on_date: date }, { onConflict: 'church_id,on_date,user_id', ignoreDuplicates: true }));
  else {
    const me = await uid();
    ok(await supabase.from('daily_likes').delete().eq('on_date', date).eq('user_id', me));
  }
}

export async function listDailyContent(from: string, to: string): Promise<DailyContent[]> {
  return ok(await supabase.from('daily_content').select('*').gte('on_date', from).lte('on_date', to).order('on_date')) ?? [];
}

export async function saveDailyContent(row: Partial<DailyContent> & { on_date: string; reference: string; verse: string }): Promise<void> {
  // study/prayer pueden faltar en bases viejas; se mandan solo si tienen valor.
  const { id, church_id: _c, created_by: _b, created_at: _a, ...rest } = row;
  if (id) ok(await supabase.from('daily_content').update(rest).eq('id', id));
  else ok(await supabase.from('daily_content').insert(rest));
}

export async function deleteDailyContent(id: string): Promise<void> {
  ok(await supabase.from('daily_content').delete().eq('id', id));
}

/** Borra varios días juntos (de a 200 por vez). */
export async function deleteDailyMany(ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += 200) ok(await supabase.from('daily_content').delete().in('id', ids.slice(i, i + 200)));
}

export type DevPutResult = { new: number; replaced: number; kept: number };
export type DevProgram = { id: string; church_id: string | null; name: string; description: string | null; days: number; created_at: string };
export type DevProgramDay = { program_id: string; idx: number; reference: string; verse: string; message: string | null; devotional: string | null; study: string | null; prayer: string | null };
type DevDayIn = { on_date?: string; reference: string; verse: string; message?: string; devotional?: string; study?: string; prayer?: string };

/** Pone muchos días en el calendario de devocionales (de a 300 por vez). */
export async function devPutDays(days: DevDayIn[], replace: boolean): Promise<DevPutResult> {
  const total: DevPutResult = { new: 0, replaced: 0, kept: 0 };
  for (let i = 0; i < days.length; i += 300) {
    const r = ok(await supabase.rpc('devotional_put_days', { p_days: days.slice(i, i + 300), p_replace: replace })) as DevPutResult;
    total.new += r.new; total.replaced += r.replaced; total.kept += r.kept;
  }
  return total;
}
export async function devProgramSave(name: string, description: string, days: DevDayIn[]): Promise<string> {
  return ok(await supabase.rpc('devotional_program_save', { p_name: name, p_description: description, p_days: days })) as string;
}
export async function devPrograms(): Promise<DevProgram[]> {
  return ok(await supabase.from('devotional_programs').select('*').order('church_id', { nullsFirst: true }).order('created_at', { ascending: false })) ?? [];
}
export async function devProgramDays(id: string): Promise<DevProgramDay[]> {
  return ok(await supabase.from('devotional_program_days').select('*').eq('program_id', id).order('idx')) ?? [];
}
export async function devProgramApply(id: string, start: string, replace: boolean, idx?: number[]): Promise<DevPutResult> {
  return ok(await supabase.rpc('devotional_program_apply', { p_program: id, p_start: start, p_replace: replace, p_idx: idx ?? null })) as DevPutResult;
}
export async function devProgramDelete(id: string): Promise<void> {
  ok(await supabase.from('devotional_programs').delete().eq('id', id));
}

export async function markReading(): Promise<ReadingStreak> {
  return ok(await supabase.rpc('mark_reading'));
}

export async function readingStreak(): Promise<ReadingStreak> {
  return ok(await supabase.rpc('reading_streak'));
}

export async function readingBoard(): Promise<ReadingBoardRow[]> {
  return ok(await supabase.rpc('reading_board')) ?? [];
}

export async function accountsOverview(): Promise<AccountRow[]> {
  const [rows, reqs, joined] = await Promise.all([
    supabase.rpc('accounts_overview'),
    supabase.rpc('account_deletion_requests'),
    // Cuándo entró cada uno: para mostrar arriba las cuentas nuevas (cualquiera que tenga el código de la iglesia puede entrar).
    supabase.from('profiles').select('id, created_at'),
  ]);
  const list = (ok(rows) ?? []) as AccountRow[];
  // Si la función de pedidos todavía no existe en la base, se sigue sin ese dato.
  const pending = new Map(((reqs.data ?? []) as { id: string; deletion_requested_at: string }[]).map((r) => [r.id, r.deletion_requested_at]));
  const since = new Map(((joined.data ?? []) as { id: string; created_at: string }[]).map((r) => [r.id, r.created_at]));
  return sortAccounts(list.map((r) => ({ ...r, deletion_requested_at: pending.get(r.id) ?? null, joined_at: since.get(r.id) ?? null })));
}

export async function setAccountDisabled(userId: string, disabled: boolean): Promise<void> {
  ok(await supabase.rpc('set_account_disabled', { p_user: userId, p_disabled: disabled }));
}

/** Borra la cuenta y los datos personales en el momento (lo de la iglesia pasa a un administrador). */
export async function deleteMyAccount(): Promise<void> {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// v0.7 · Salidas (arreglar las propias o, si sos secretaría/pastor, las de cualquiera)
// ---------------------------------------------------------------------------
export async function listOutings(days = 14, userId: string | null = null): Promise<OutingRow[]> {
  return ok(await supabase.rpc('list_outings', { p_days: days, p_user: userId })) ?? [];
}
export async function outingPoints(sessionId: string): Promise<{ recorded_at: string; lat: number; lng: number; accuracy_m: number | null; speed_mps: number | null }[]> {
  return ok(await supabase.rpc('outing_points', { p_session: sessionId })) ?? [];
}
export async function finishOuting(sessionId: string, cutoff: Date | null): Promise<void> {
  ok(await supabase.rpc('finish_outing', { p_session: sessionId, p_cutoff: cutoff ? cutoff.toISOString() : null }));
}
export async function cutOutingRange(sessionId: string, from: Date, to: Date): Promise<void> {
  ok(await supabase.rpc('cut_outing_range', { p_session: sessionId, p_from: from.toISOString(), p_to: to.toISOString() }));
}
export async function deleteOuting(sessionId: string): Promise<void> {
  ok(await supabase.rpc('delete_outing', { p_session: sessionId }));
}
export async function sessionSummary(sessionId: string): Promise<SessionSummary> {
  return ok(await supabase.rpc('session_summary', { p_session: sessionId })) as SessionSummary;
}
export async function housesInBbox(b: Bbox): Promise<HouseRow[]> {
  return ok(await supabase.rpc('houses_in_bbox', { p_min_lat: b.minLat, p_min_lng: b.minLng, p_max_lat: b.maxLat, p_max_lng: b.maxLng })) ?? [];
}

// Zonas
export async function listZones(includeArchived = false): Promise<Zone[]> {
  let q = supabase.from('zones').select('*').order('created_at', { ascending: false });
  if (!includeArchived) q = q.eq('archived', false);
  return ok(await q) ?? [];
}
export async function saveZone(z: Partial<Zone> & { name: string; polygon: [number, number][] }): Promise<Zone> {
  const row = { name: z.name, color: z.color ?? '#2F8F5B', polygon: z.polygon, assigned: z.assigned ?? [], on_date: z.on_date ?? null, note: z.note ?? null, archived: z.archived ?? false };
  if (z.id) return ok(await supabase.from('zones').update(row).eq('id', z.id).select('*').single());
  return ok(await supabase.from('zones').insert(row).select('*').single());
}
export async function deleteZone(id: string): Promise<void> {
  ok(await supabase.from('zones').delete().eq('id', id));
}
export async function zoneProgress(id: string): Promise<ZoneProgress | null> {
  return ok(await supabase.rpc('zone_progress', { p_zone: id })) as ZoneProgress | null;
}

// Seguimiento
export async function myFollowups(): Promise<FollowupRow[]> {
  return ok(await supabase.rpc('my_followups')) ?? [];
}
export async function pipelineReport(months = 6): Promise<PipelineRow[]> {
  return ok(await supabase.rpc('pipeline_report', { p_months: months })) ?? [];
}

// Eventos
export async function listEvents(): Promise<ChurchEvent[]> {
  // Lo semanal, lo anual y todo desde hace un año (para que las fechas viejas no tapen las nuevas).
  const since = new Date(Date.now() - 400 * 86400000).toISOString();
  return ok(await supabase.from('events').select('*').or(`weekly.eq.true,yearly.eq.true,starts_at.gte.${since}`).order('starts_at').limit(1500)) ?? [];
}
const EXTRA_EVENT_KEYS = ['photo_path', 'image_key', 'cost', 'transport', 'bring', 'program', 'contact_name', 'contact_phone', 'registration', 'reg_price', 'reg_capacity', 'reg_deadline', 'reg_ask_ride', 'reg_ask_lodging'] as const;
export async function saveEvent(e: Partial<ChurchEvent> & { title: string; starts_at: string }): Promise<string> {
  const row: Record<string, unknown> = { title: e.title, starts_at: e.starts_at, ends_at: e.ends_at ?? null, all_day: !!e.all_day, place: e.place ?? null, description: e.description ?? null, weekly: !!e.weekly, yearly: !e.weekly && !!e.yearly };
  for (const k of EXTRA_EVENT_KEYS) if (k in e) row[k] = (e as Record<string, unknown>)[k] ?? null;
  if (e.id) { ok(await supabase.from('events').update(row).eq('id', e.id)); return e.id; }
  const r = ok(await supabase.from('events').insert(row).select('id').single()) as { id: string };
  return r.id;
}
export async function getEvent(id: string): Promise<ChurchEvent | null> {
  return (ok(await supabase.from('events').select('*').eq('id', id).maybeSingle()) as ChurchEvent | null) ?? null;
}
export async function eventRegistrations(eventId: string, on: string): Promise<import('@/types').EventRegistration[]> {
  return ok(await supabase.from('event_registrations').select('*').eq('event_id', eventId).eq('occurs_on', on).order('created_at')) ?? [];
}
export async function eventRegistrationCount(eventId: string, on: string): Promise<number> {
  const { data } = await supabase.rpc('event_registration_count', { p_event: eventId, p_on: on });
  return (data as number | null) ?? 0;
}
export async function saveRegistration(r: Partial<import('@/types').EventRegistration> & { event_id: string; occurs_on: string; name: string }): Promise<void> {
  const { id, ...row } = r;
  if (id) ok(await supabase.from('event_registrations').update(row).eq('id', id));
  else ok(await supabase.from('event_registrations').insert(row));
}
export async function deleteRegistration(id: string): Promise<void> {
  ok(await supabase.from('event_registrations').delete().eq('id', id));
}
export async function deleteEvent(id: string): Promise<void> {
  ok(await supabase.from('events').delete().eq('id', id));
}
export async function rsvpRows(): Promise<{ event_id: string; occurs_on: string; user_id: string }[]> {
  return ok(await supabase.from('event_rsvps').select('event_id, occurs_on, user_id').limit(5000)) ?? [];
}
export async function setRsvp(eventId: string, on: string, going: boolean): Promise<void> {
  const { data: u } = await localUser();
  if (going) ok(await supabase.from('event_rsvps').upsert({ event_id: eventId, occurs_on: on, user_id: u.user?.id }, { onConflict: 'event_id,user_id,occurs_on' }));
  else ok(await supabase.from('event_rsvps').delete().eq('event_id', eventId).eq('occurs_on', on).eq('user_id', u.user?.id ?? ''));
}

// Oración
export async function prayerList(): Promise<PrayerRow[]> {
  return ok(await supabase.rpc('prayer_list')) ?? [];
}
export async function addPrayer(body: string, visibility: PrayerRow['visibility'], people: string[], anonymous: boolean, category: 'salud' | 'salvacion' | 'otro' = 'otro', urgent = false): Promise<void> {
  const { data: u } = await localUser();
  // "Urgente": el día lo pone la base (el de la iglesia); acá solo se marca.
  const row: Record<string, unknown> = { body, visibility, people, anonymous, user_id: u.user?.id, category };
  if (urgent && visibility === 'church') row.urgent_on = new Date().toISOString().slice(0, 10);
  ok(await supabase.from('prayer_requests').insert(row));
}
export type UrgentPrayer = { id: string; author: string | null; body: string; created_at: string; prayed: number; i_prayed: boolean; mine: boolean };
/** Los pedidos urgentes de hoy, para mostrar arriba de todo en el inicio. */
export async function prayerUrgentToday(): Promise<UrgentPrayer[]> {
  return ok(await supabase.rpc('prayer_urgent_today')) ?? [];
}
export async function setPrayed(id: string, prayed: boolean): Promise<void> {
  const { data: u } = await localUser();
  if (prayed) ok(await supabase.from('prayer_prayed').upsert({ request_id: id, user_id: u.user?.id }, { onConflict: 'request_id,user_id' }));
  else ok(await supabase.from('prayer_prayed').delete().eq('request_id', id).eq('user_id', u.user?.id ?? ''));
}
export async function markPrayerAnswered(id: string, note: string | null): Promise<void> {
  ok(await supabase.from('prayer_requests').update({ answered_at: new Date().toISOString(), answer_note: note }).eq('id', id));
}
export async function deletePrayer(id: string): Promise<void> {
  ok(await supabase.from('prayer_requests').delete().eq('id', id));
}

// Anuncios
export async function listAnnouncements(): Promise<Announcement[]> {
  return ok(await supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(100)) ?? [];
}
export async function sendAnnouncement(a: Pick<Announcement, 'title' | 'body' | 'audience'> & { ministry_id?: string | null; group_id?: string | null }): Promise<void> {
  const { data: u } = await localUser();
  ok(await supabase.from('announcements').insert({ ...a, author_id: u.user?.id }));
}
export async function deleteAnnouncement(id: string): Promise<void> {
  ok(await supabase.from('announcements').delete().eq('id', id));
}

// Apuntes de la prédica
export async function mySermonNotes(sermonId: string): Promise<{ answers: string[]; notes: string | null } | null> {
  const { data: u } = await localUser();
  return ok(await supabase.from('sermon_notes').select('answers, notes').eq('sermon_id', sermonId).eq('user_id', u.user?.id ?? '').maybeSingle()) as { answers: string[]; notes: string | null } | null;
}
export async function saveSermonNotes(sermonId: string, answers: string[], notes: string | null): Promise<void> {
  const { data: u } = await localUser();
  ok(await supabase.from('sermon_notes').upsert({ sermon_id: sermonId, user_id: u.user?.id, answers, notes, updated_at: new Date().toISOString() }, { onConflict: 'sermon_id,user_id' }));
}

// Sugerencias
export async function suggestionsList(): Promise<SuggestionRow[]> {
  return ok(await supabase.rpc('suggestions_list')) ?? [];
}
export async function addSuggestion(body: string, anonymous: boolean): Promise<void> {
  const { data: u } = await localUser();
  ok(await supabase.from('suggestions').insert({ body, anonymous, user_id: u.user?.id }));
}
/** Borra una sugerencia (el pastor o la secretaría, o quien la escribió). */
export async function deleteSuggestion(id: string): Promise<void> {
  const r = await supabase.from('suggestions').delete().eq('id', id).select('id');
  if (r.error) throw r.error;
  if (!r.data?.length) throw new Error(tx('No tenés permiso para borrar esto.'));
}
export async function answerSuggestion(id: string, status: SuggestionRow['status'], reply: string | null): Promise<void> {
  ok(await supabase.from('suggestions').update({ status, reply }).eq('id', id));
}

// Funciones de la iglesia: prender o apagar una parte de la app (solo pastor o administrador de la app)
export async function setFeature(key: string, enabled: boolean): Promise<string[]> {
  return (ok(await supabase.rpc('set_feature', { p_key: key, p_enabled: enabled })) ?? []) as string[];
}

// Mensajes privados al pastor (solo por funciones: nada de esto se guarda para usar sin internet)
export async function pastorThread(member: string | null): Promise<PastorMessage[]> {
  return (ok(await supabase.rpc('pastor_thread', { p_member: member })) ?? []) as PastorMessage[];
}
export async function pastorInbox(): Promise<PastorThreadRow[]> {
  return (ok(await supabase.rpc('pastor_inbox')) ?? []) as PastorThreadRow[];
}
export async function sendPastorMessage(body: string, member: string | null): Promise<void> {
  ok(await supabase.rpc('send_pastor_message', { p_body: body, p_member: member }));
}
export async function readPastorThread(member: string | null): Promise<void> {
  ok(await supabase.rpc('read_pastor_thread', { p_member: member }));
}
export async function pastorUnread(): Promise<number> {
  return Number(ok(await supabase.rpc('pastor_unread')) ?? 0);
}

// Misioneros y sus informes
export async function missionariesList(): Promise<Missionary[]> {
  return (ok(await supabase.from('missionaries').select('id, name, field, bio, photo_path, thumb_path, position').order('position').order('name')) ?? []) as Missionary[];
}
export async function latestReportMonths(): Promise<Record<string, string>> {
  const rows = (ok(await supabase.from('missionary_reports').select('missionary_id, month').order('month', { ascending: false })) ?? []) as { missionary_id: string; month: string }[];
  const out: Record<string, string> = {};
  for (const r of rows) if (!out[r.missionary_id]) out[r.missionary_id] = r.month;
  return out;
}
export async function missionaryReports(missionaryId: string): Promise<MissionaryReport[]> {
  return (ok(await supabase.from('missionary_reports').select('id, missionary_id, month, title, summary, pdf_path, pdf_name, photo_paths, created_at')
    .eq('missionary_id', missionaryId).order('month', { ascending: false })) ?? []) as MissionaryReport[];
}
export async function saveMissionary(m: { id?: string; name: string; field: string | null; bio: string | null; photo_path: string | null; thumb_path: string | null }): Promise<string> {
  const row = { name: m.name.trim(), field: m.field?.trim() || null, bio: m.bio?.trim() || null, photo_path: m.photo_path, thumb_path: m.thumb_path };
  if (m.id) { ok(await supabase.from('missionaries').update(row).eq('id', m.id)); return m.id; }
  const res = ok(await supabase.from('missionaries').insert(row).select('id').single()) as { id: string };
  return res.id;
}
export async function deleteMissionary(id: string): Promise<void> {
  ok(await supabase.from('missionaries').delete().eq('id', id));
}
export async function saveMissionaryReport(r: { missionary_id: string; month: string; title: string | null; summary: string | null; pdf_path: string | null; pdf_name: string | null; photo_paths: string[]; announce: boolean }): Promise<void> {
  const { announce, ...rest } = r;
  const row = { ...rest, title: r.title?.trim() || null, summary: r.summary?.trim() || null };
  const { data: found } = await supabase.from('missionary_reports').select('id').eq('missionary_id', r.missionary_id).eq('month', r.month).maybeSingle();
  if (found?.id) ok(await supabase.from('missionary_reports').update(row).eq('id', found.id));
  else ok(await supabase.from('missionary_reports').insert({ ...row, announce }));
}
export async function deleteMissionaryReport(id: string): Promise<void> {
  ok(await supabase.from('missionary_reports').delete().eq('id', id));
}

// Directorio, roles, informe
export async function directoryList(): Promise<DirectoryRow[]> {
  return ok(await supabase.rpc('directory_list')) ?? [];
}
export async function setDirectoryVisible(visible: boolean): Promise<void> {
  const { data: u } = await localUser();
  ok(await supabase.from('profiles').update({ directory_visible: visible }).eq('id', u.user?.id ?? ''));
}
export async function setProfileTitle(profileId: string, title: string): Promise<void> {
  ok(await supabase.rpc('set_profile_title', { p_profile: profileId, p_title: title }));
}
export async function setChurchRecipients(absence: string[] | null, report: string[] | null): Promise<void> {
  ok(await supabase.rpc('set_church_recipients', { p_absence: absence, p_report: report }));
}
// ---------- Quiénes están detrás de cada número del inicio del escritorio ----------
export type WeekListKey = 'attendance' | 'first_time' | 'baptisms' | 'new_members' | 'absent' | 'gospel' | 'people_out';
export type WeekListItem = { key: string; name: string; sub: string; contact_id: string | null };

/** Las listas de la semana que empieza el lunes dado (lunes a domingo). */
export async function weekLists(monday: string, since: string | null = null): Promise<Record<WeekListKey, WeekListItem[]>> {
  // Punto de partida de la iglesia: lo anterior no cuenta como crecimiento.
  const from0 = since ?? '0000-01-01';
  const start = new Date(`${monday}T00:00:00`);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
  const p2 = (n: number) => String(n).padStart(2, '0');
  const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const to = iso(end);
  const weekend = iso(new Date(end.getFullYear(), end.getMonth(), end.getDate() - 2));
  const day = (s: string | null | undefined) => !s ? tx('sin fecha') : new Date(s.length === 10 ? `${s}T12:00:00` : s).toLocaleDateString(txLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
  type N = { name: string; status?: string; baseline?: string | null } | null;
  // Si una consulta falla, esa lista queda vacía; las demás se muestran igual.
  const rows = <T,>(r: { data: unknown; error: unknown }): T[] => (r.error || !Array.isArray(r.data) ? [] : (r.data as T[]));
  const [att, bap, mem, members, vis, rep, out] = await Promise.all([
    supabase.from('attendances').select('contact_id, attended_on, contacts(name, status, baseline)').gte('attended_on', monday).lt('attended_on', to).order('attended_on').limit(5000),
    supabase.from('contacts').select('id, name, baptized_on').gte('baptized_on', monday > from0 ? monday : from0).lt('baptized_on', to).order('baptized_on'),
    supabase.from('contacts').select('id, name, member_since, baseline').gte('member_since', monday > from0 ? monday : from0).lt('member_since', to).order('member_since'),
    supabase.from('contacts').select('id, name').eq('status', 'member').eq('archived', false).order('name').limit(5000),
    supabase.from('contact_visits').select('contact_id, user_id, visited_at, contacts(name)').eq('gospel_presented', true).gte('visited_at', start.toISOString()).lt('visited_at', end.toISOString()).order('visited_at').limit(2000),
    supabase.rpc('church_report', { p_from: start.toISOString(), p_to: end.toISOString() }),
    supabase.from('outing_attendance').select('contact_id, went_on, contacts(name, profile_id)').gte('went_on', monday).lt('went_on', to).order('went_on').limit(2000),
  ]);
  const attRows = rows<{ contact_id: string; attended_on: string; contacts: N }>(att);
  const byPerson = new Map<string, { name: string; status: string; baseline: string | null; days: string[] }>();
  for (const r of attRows) {
    const p = byPerson.get(r.contact_id) ?? { name: r.contacts?.name ?? tx('Sin nombre'), status: r.contacts?.status ?? '', baseline: r.contacts?.baseline ?? null, days: [] };
    if (!p.days.includes(r.attended_on)) p.days.push(r.attended_on);
    byPerson.set(r.contact_id, p);
  }
  const ids = [...byPerson.keys()];
  // Primera vez: vino esta semana y no tiene ninguna asistencia anterior.
  const earlier = new Set<string>();
  if (ids.length) {
    const prev = rows<{ contact_id: string }>(await supabase.from('attendances').select('contact_id').in('contact_id', ids).lt('attended_on', monday).limit(5000));
    for (const r of prev) earlier.add(r.contact_id);
  }
  const cameWeekend = new Set(attRows.filter((r) => r.attended_on >= weekend).map((r) => r.contact_id));
  const report = (rep.error ? null : rep.data) as { members?: { user_id: string; display_name: string; sessions: number; presentations: number }[] } | null;
  const who = new Map((report?.members ?? []).map((m) => [m.user_id, m.display_name]));
  const people = [...byPerson.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name, 'es'));
  // Salieron a evangelizar: los que usaron la app y los que se marcaron a mano (sin repetir a nadie).
  const withApp = (report?.members ?? []).filter((m) => m.sessions > 0);
  const appIds = new Set(withApp.map((m) => m.user_id));
  const byHand = new Map<string, { name: string; days: string[] }>();
  for (const r of rows<{ contact_id: string; went_on: string; contacts: { name: string; profile_id: string | null } | null }>(out)) {
    if (r.contacts?.profile_id && appIds.has(r.contacts.profile_id)) continue;
    const p = byHand.get(r.contact_id) ?? { name: r.contacts?.name ?? tx('Sin nombre'), days: [] };
    p.days.push(r.went_on);
    byHand.set(r.contact_id, p);
  }
  return {
    attendance: people.map(([id, p]) => ({ key: id, contact_id: id, name: p.name, sub: `${p.status === 'member' ? tx('Miembro') : tx('Visita')} · ${p.days.map(day).join(', ')}` })),
    first_time: people.filter(([id, p]) => !earlier.has(id) && !p.baseline && p.days[0] >= from0).map(([id, p]) => ({ key: id, contact_id: id, name: p.name, sub: tx('Vino el {map}', { map: p.days.map(day).join(', ') }) })),
    baptisms: rows<{ id: string; name: string; baptized_on: string }>(bap).map((c) => ({ key: c.id, contact_id: c.id, name: c.name, sub: tx('Bautizado el {day}', { day: day(c.baptized_on) }) })),
    new_members: rows<{ id: string; name: string; member_since: string; baseline: string | null }>(mem).filter((c) => c.baseline !== 'member').map((c) => ({ key: c.id, contact_id: c.id, name: c.name, sub: tx('Miembro desde el {day}', { day: day(c.member_since) }) })),
    absent: rows<{ id: string; name: string }>(members).filter((c) => !cameWeekend.has(c.id)).map((c) => ({ key: c.id, contact_id: c.id, name: c.name, sub: tx('No vino el fin de semana') })),
    gospel: rows<{ contact_id: string; user_id: string | null; visited_at: string; contacts: N }>(vis)
      .map((v, i) => ({ key: `${v.contact_id}-${i}`, contact_id: v.contact_id, name: v.contacts?.name ?? tx('Sin nombre'), sub: `${v.user_id && who.get(v.user_id) ? tx('Se lo presentó {get} · ', { get: who.get(v.user_id) }) : ''}${day(v.visited_at)}` })),
    people_out: [
      ...withApp.sort((a, b) => b.presentations - a.presentations || a.display_name.localeCompare(b.display_name, 'es'))
        .map((m) => ({ key: m.user_id, contact_id: null, name: m.display_name, sub: `${m.sessions} ${m.sessions === 1 ? tx('salida') : tx('salidas')} · ${m.presentations} ${m.presentations === 1 ? tx('presentación') : tx('presentaciones')}` })),
      ...[...byHand.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name, 'es'))
        .map(([id, p]) => ({ key: `mano-${id}`, contact_id: id, name: p.name, sub: tx('Salió el {map} · sin la app', { map: p.days.map(day).join(', ') }) })),
    ],
  };
}

export async function weeklyReport(monday: string | null = null): Promise<WeeklyReport> {
  return ok(await supabase.rpc('weekly_report', { p_church: null, p_monday: monday })) as WeeklyReport;
}
/** Vuelve a calcular en el servidor las cuadras de una salida a partir de su recorrido. */
export async function recomputeCoverage(sessionId: string): Promise<number> {
  return (ok(await supabase.rpc('recompute_session_coverage', { p_session: sessionId })) as number) ?? 0;
}
/** Progreso de la iglesia mes a mes (null = toda la historia). */
export async function churchProgress(months: number | null = null): Promise<import('@/types').ProgressRow[]> {
  const rows = (ok(await supabase.rpc('church_progress', { p_months: months })) ?? []) as import('@/types').ProgressRow[];
  return rows.map((r) => ({ ...r, avg_attendance: Number(r.avg_attendance), hours: Number(r.hours), km: Number(r.km) }));
}

// ---------- Finanzas ----------
type T = typeof import('@/types');
const num = <R extends Record<string, unknown>>(r: R, keys: string[]) => {
  const o: Record<string, unknown> = { ...r };
  for (const k of keys) o[k] = Number(o[k] ?? 0);
  return o as R;
};
export async function finFunds(): Promise<import('@/types').FinFund[]> {
  return ((ok(await supabase.from('fin_funds').select('*').order('sort_order')) ?? []) as import('@/types').FinFund[]).map((f) => num(f, ['opening_balance']));
}
export async function finAccounts(): Promise<import('@/types').FinAccount[]> {
  return ok(await supabase.from('fin_accounts').select('*').eq('active', true).order('sort_order')) ?? [];
}
export async function finCategories(): Promise<import('@/types').FinCategory[]> {
  return ok(await supabase.from('fin_categories').select('*').eq('active', true).order('sort_order')) ?? [];
}
export async function addFinCategory(name: string, direction: 'in' | 'out'): Promise<import('@/types').FinCategory> {
  const { data: u } = await localUser();
  const church = (await supabase.from('profiles').select('church_id').eq('id', u.user?.id ?? '').maybeSingle()).data?.church_id;
  return ok(await supabase.from('fin_categories').insert({ church_id: church, name, direction, sort_order: 80 }).select('*').single()) as import('@/types').FinCategory;
}
export async function saveFinFund(f: Partial<import('@/types').FinFund> & { name: string }): Promise<void> {
  const row = { name: f.name, kind: f.kind ?? 'other', description: f.description ?? null, opening_balance: f.opening_balance ?? 0, opening_date: f.opening_date ?? null, active: f.active ?? true };
  if (f.id) ok(await supabase.from('fin_funds').update(row).eq('id', f.id));
  else ok(await supabase.from('fin_funds').insert({ ...row, sort_order: 90 }));
}
export async function finEntries(from: string, to: string, fundId?: string | null): Promise<import('@/types').FinEntry[]> {
  let q = supabase.from('fin_entries').select('*').gte('on_date', from).lte('on_date', to).order('on_date', { ascending: false }).order('created_at', { ascending: false }).limit(1000);
  if (fundId) q = q.or(`fund_id.eq.${fundId},to_fund_id.eq.${fundId}`);
  return ((ok(await q) ?? []) as import('@/types').FinEntry[]).map((e) => num(e, ['amount']));
}
export async function finEntry(id: string): Promise<import('@/types').FinEntry | null> {
  const r = ok(await supabase.from('fin_entries').select('*').eq('id', id).maybeSingle()) as import('@/types').FinEntry | null;
  return r ? num(r, ['amount']) : null;
}
export async function saveFinEntry(e: Partial<import('@/types').FinEntry> & Pick<import('@/types').FinEntry, 'on_date' | 'kind' | 'fund_id' | 'amount'>): Promise<string> {
  const { data: u } = await localUser();
  const church = (await supabase.from('profiles').select('church_id').eq('id', u.user?.id ?? '').maybeSingle()).data?.church_id;
  const row = {
    on_date: e.on_date, kind: e.kind, fund_id: e.fund_id, to_fund_id: e.kind === 'transfer' ? e.to_fund_id : null,
    account_id: e.account_id ?? null, to_account_id: e.kind === 'transfer' ? e.to_account_id ?? null : null, category_id: e.kind === 'transfer' ? null : e.category_id ?? null, amount: e.amount,
    currency: e.currency ?? 'ARS', method: e.method ?? 'cash', description: e.description ?? null, counterpart: e.counterpart ?? null,
  };
  if (e.id) {
    ok(await supabase.from('fin_entries').update(row).eq('id', e.id));
    return e.id;
  }
  const r = ok(await supabase.from('fin_entries').insert({ ...row, church_id: church }).select('id').single()) as { id: string };
  return r.id;
}
export async function voidFinEntry(id: string, reason: string): Promise<void> {
  ok(await supabase.from('fin_entries').update({ voided_at: new Date().toISOString(), void_reason: reason }).eq('id', id));
}
export async function finAttachments(opts: { entryId?: string; month?: string }): Promise<import('@/types').FinAttachment[]> {
  let q = supabase.from('fin_attachments').select('*').order('created_at', { ascending: false });
  if (opts.entryId) q = q.eq('entry_id', opts.entryId);
  if (opts.month) q = q.eq('month', opts.month);
  return ok(await q) ?? [];
}
export async function finMonthsWithFiles(): Promise<{ month: string; n: number }[]> {
  const rows = (ok(await supabase.from('fin_attachments').select('month').limit(5000)) ?? []) as { month: string }[];
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.month, (m.get(r.month) ?? 0) + 1);
  return [...m.entries()].map(([month, n]) => ({ month, n })).sort((a, b) => b.month.localeCompare(a.month));
}
export async function addFinAttachment(a: { entry_id: string | null; month: string; path: string; kind: 'receipt' | 'bank_screen' | 'other'; file_name?: string | null; note?: string | null }): Promise<void> {
  const { data: u } = await localUser();
  const church = (await supabase.from('profiles').select('church_id').eq('id', u.user?.id ?? '').maybeSingle()).data?.church_id;
  ok(await supabase.from('fin_attachments').insert({ ...a, church_id: church }));
}
export async function linkFinAttachment(id: string, entryId: string | null): Promise<void> {
  ok(await supabase.from('fin_attachments').update({ entry_id: entryId }).eq('id', id));
}
export async function finBalances(from: string | null = null, to: string | null = null): Promise<import('@/types').FinBalance[]> {
  const rows = (ok(await supabase.rpc('fin_balances', { p_from: from, p_to: to })) ?? []) as import('@/types').FinBalance[];
  return rows.map((r) => num(r, ['opening', 'income', 'expense', 'transfers_in', 'transfers_out', 'closing']));
}
export async function finMonthly(months = 12): Promise<import('@/types').FinMonthly[]> {
  const rows = (ok(await supabase.rpc('fin_monthly', { p_months: months })) ?? []) as import('@/types').FinMonthly[];
  return rows.map((r) => num(r, ['income', 'expense', 'net']));
}
export async function finByCategory(from: string, to: string): Promise<import('@/types').FinByCategory[]> {
  const rows = (ok(await supabase.rpc('fin_by_category', { p_from: from, p_to: to })) ?? []) as import('@/types').FinByCategory[];
  return rows.map((r) => num(r, ['total']));
}
export async function setFinanceRole(profileId: string, role: string | null): Promise<void> {
  ok(await supabase.rpc('set_finance_role', { p_profile: profileId, p_role: role }));
}
export type _FinT = T;
export async function finAccountBalances(to: string | null = null): Promise<import('@/types').FinAccountBalance[]> {
  const rows = (ok(await supabase.rpc('fin_account_balances', { p_to: to })) ?? []) as import('@/types').FinAccountBalance[];
  return rows.map((r) => ({ ...r, balance: Number(r.balance) }));
}
/** Marcar una vereda como hecha (done) o quitarla: de una salida (session) o de todas (session null). */
export async function setSideCoverage(road: number, seg: number, side: 1 | -1, kind: OutingKind, done: boolean, session: string | null = null): Promise<void> {
  ok(await supabase.rpc('set_side_coverage', { p_road: road, p_seg: seg, p_side: side, p_kind: kind, p_done: done, p_session: session }));
}
/** Marcar veredas a mano a nombre de alguien (o propio), en una fecha. */
export async function markSidesFor(user: string, date: string, kind: OutingKind, sides: { road_id: number; seg: number; side: 1 | -1 }[]): Promise<string> {
  return ok(await supabase.rpc('mark_sides_for', { p_user: user, p_date: date, p_kind: kind, p_sides: sides })) as string;
}
/** El punto de encuentro más reciente de hoy (si todavía no pasaron 2 horas). */
export async function currentMeetingPoint(): Promise<import('@/types').MeetingPoint | null> {
  const since = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
  const { data } = await supabase.from('meeting_points').select('*').gte('meet_at', since).order('created_at', { ascending: false }).limit(1);
  return ((data ?? [])[0] as import('@/types').MeetingPoint | undefined) ?? null;
}
export async function setMeetingPoint(lat: number, lng: number, meetAt: Date, note: string | null): Promise<void> {
  ok(await supabase.from('meeting_points').insert({ lat, lng, meet_at: meetAt.toISOString(), note }));
}
export async function clearMeetingPoint(id: string): Promise<void> {
  ok(await supabase.from('meeting_points').delete().eq('id', id));
}
/** Sacar un punto de casa que no es casa, o agregar una casa que falta. */
export async function editHouse(action: 'hide' | 'add', house: number | null, lat: number | null = null, lng: number | null = null): Promise<void> {
  ok(await supabase.rpc('edit_house', { p_action: action, p_house: house, p_lat: lat, p_lng: lng }));
}
/** Veredas que tienen casas (para "Ver sin visitar": no se pintan plazas ni el medio de las avenidas). */
export async function houseSidesInBbox(b: Bbox): Promise<Set<string>> {
  const rows = (ok(await supabase.rpc('house_sides_in_bbox', { p_min_lat: b.minLat, p_min_lng: b.minLng, p_max_lat: b.maxLat, p_max_lng: b.maxLng })) ?? []) as { road_id: number; seg: number; side: number }[];
  return new Set(rows.map((r) => `${r.road_id}:${r.seg}:${r.side}`));
}
export type FinRecurring = { id: string; from_fund_id: string; to_fund_id: string; amount: number; day: number; description: string | null; active: boolean };
export async function finRecurring(): Promise<FinRecurring[]> {
  return ((ok(await supabase.from('fin_recurring').select('*').order('created_at')) ?? []) as FinRecurring[]).map((r) => ({ ...r, amount: Number(r.amount) }));
}
export async function saveFinRecurring(r: Partial<FinRecurring> & { from_fund_id: string; to_fund_id: string; amount: number; day: number }): Promise<void> {
  const row = { from_fund_id: r.from_fund_id, to_fund_id: r.to_fund_id, amount: r.amount, day: r.day, description: r.description ?? null, active: r.active ?? true };
  if (r.id) { ok(await supabase.from('fin_recurring').update(row).eq('id', r.id)); return; }
  const { data: u } = await localUser();
  const church = (await supabase.from('profiles').select('church_id').eq('id', u.user?.id ?? '').maybeSingle()).data?.church_id;
  ok(await supabase.from('fin_recurring').insert({ ...row, church_id: church }));
}

// ---------------------------------------------------------------------------
// En vivo, seguimiento de visitas nuevas, cumpleaños, niños y colectivo
// ---------------------------------------------------------------------------
export type LiveState = { live_video_id: string | null; live_title: string | null; live_since: string | null; youtube_channel_id: string | null; website: string | null };
export async function liveState(): Promise<LiveState | null> {
  const { data } = await supabase.from('churches').select('live_video_id, live_title, live_since, youtube_channel_id, website').maybeSingle();
  return (data as LiveState | null) ?? null;
}
export async function setLive(video: string | null, title: string | null = null): Promise<void> {
  ok(await supabase.rpc('set_live', { p_video: video ?? '', p_title: title }));
}
export type LiveComment = { id: string; user_id: string; author: string | null; body: string; created_at: string; mine: boolean };
export async function liveComments(video: string): Promise<LiveComment[]> {
  return (ok(await supabase.rpc('live_comments_list', { p_video: video, p_after: null })) as LiveComment[] | null) ?? [];
}
export async function addLiveComment(video: string, body: string): Promise<void> {
  ok(await supabase.from('live_comments').insert({ video_id: video, body }));
}
export async function deleteLiveComment(id: string): Promise<void> {
  ok(await supabase.from('live_comments').delete().eq('id', id));
}
export async function liveNotes(video: string): Promise<string> {
  const { data } = await supabase.from('live_notes').select('body').eq('video_id', video).maybeSingle();
  return (data as { body: string } | null)?.body ?? '';
}
export async function saveLiveNotes(video: string, body: string): Promise<void> {
  const { data: u } = await localUser();
  ok(await supabase.from('live_notes').upsert({ user_id: u.user?.id, video_id: video, body, updated_at: new Date().toISOString() }, { onConflict: 'user_id,video_id' }));
}

// ---------- Plan de lectura de la Biblia (uno por persona) ----------
export type BiblePlanRow = { plan: PlanId; started_on: string; done: number[]; remind_hour?: number };
export async function myBiblePlan(): Promise<BiblePlanRow | null> {
  const { data: u } = await localUser();
  if (!u.user) return null;
  // "*": así anda igual antes y después de que la base tenga remind_hour (migración 0160).
  const { data, error } = await supabase.from('bible_plans').select('*').eq('profile_id', u.user.id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const r = data as BiblePlanRow & { remind_hour?: number | null };
  return { plan: r.plan, started_on: r.started_on, done: r.done ?? [], remind_hour: r.remind_hour ?? 21 };
}
/** A qué hora le avisa a esta persona si todavía no hizo la lectura (20 a 23 h). */
export async function setPlanRemindHour(hour: number): Promise<void> {
  const { data: u } = await localUser();
  if (!u.user) return;
  ok(await supabase.from('bible_plans').update({ remind_hour: hour, updated_at: new Date().toISOString() }).eq('profile_id', u.user.id));
  import('./planReminder').then((m) => m.syncPlanReminders()).catch(() => undefined);
}
/** Las lecturas de los próximos días, para que el servidor sepa qué poner en la tarjeta del iPhone. */
export async function savePlanUpcoming(upcoming: Record<string, { day: number; reading: string }>): Promise<void> {
  const { data: u } = await localUser();
  if (!u.user) return;
  await supabase.from('bible_plans').update({ upcoming }).eq('profile_id', u.user.id);
}
/** La "llave" de este iPhone para que el servidor prenda la cuenta regresiva a la hora elegida. */
export async function savePlanLiveToken(token: string | null): Promise<void> {
  const { data: u } = await localUser();
  if (!u.user) return;
  if (!token) { await supabase.from('plan_live_tokens').delete().eq('profile_id', u.user.id); return; }
  await supabase.from('plan_live_tokens').upsert({ profile_id: u.user.id, token, updated_at: new Date().toISOString() }, { onConflict: 'profile_id' });
}
export async function planLiveReady(): Promise<boolean> {
  const { data, error } = await supabase.rpc('plan_live_ready');
  return !error && data === true;
}
export async function startBiblePlan(plan: PlanId, startedOn: string): Promise<void> {
  const { data: u } = await localUser();
  if (!u.user) throw new Error(tx('Tenés que entrar con tu cuenta.'));
  ok(await supabase.from('bible_plans').upsert({ profile_id: u.user.id, plan, started_on: startedOn, done: [], updated_at: new Date().toISOString() }, { onConflict: 'profile_id' }));
  import('./planReminder').then((m) => m.syncPlanReminders()).catch(() => undefined);
}
export async function saveBiblePlanDone(done: number[]): Promise<void> {
  const { data: u } = await localUser();
  if (!u.user) return;
  ok(await supabase.from('bible_plans').update({ done: [...new Set(done)].sort((a, b) => a - b), updated_at: new Date().toISOString() }).eq('profile_id', u.user.id));
  import('./planReminder').then((m) => m.syncPlanReminders()).catch(() => undefined);
}
export async function stopBiblePlan(): Promise<void> {
  const { data: u } = await localUser();
  if (!u.user) return;
  ok(await supabase.from('bible_plans').delete().eq('profile_id', u.user.id));
  import('./planReminder').then((m) => m.syncPlanReminders(null)).catch(() => undefined);
}

/** De dónde salió cada persona de "Mis contactos para seguir" (por id), y su nota. */
export async function followContext(ids: string[]): Promise<Record<string, FollowContext>> {
  if (!ids.length) return {};
  const r = await supabase.rpc('follow_context', { p_ids: ids });
  return r.error || !r.data ? {} : (r.data as Record<string, FollowContext>);
}
export async function setFollowNote(contactId: string, note: string): Promise<void> {
  ok(await supabase.rpc('set_follow_note', { p_contact: contactId, p_note: note }));
}
export type FirstVisitTask = { id: string; contact_id: string; name: string; phone: string | null; photo_path: string | null; kind: 'call' | 'write2' | 'visit' | 'absent_visit'; due_at: string; overdue: boolean };
export async function myFirstVisitTasks(): Promise<FirstVisitTask[]> {
  const { data, error } = await supabase.rpc('my_follow_ups');
  return error ? [] : ((data ?? []) as FirstVisitTask[]);
}
/** Cómo se cerró el paso: le escribí, le hablé en persona, no lo pude contactar o lo visité. */
export type FollowUpOutcome = 'wrote' | 'in_person' | 'unreachable' | 'visited';
export async function completeFollowUp(id: string, outcome: FollowUpOutcome | null = null): Promise<void> {
  ok(await supabase.rpc('complete_follow_up', { p_task: id, p_outcome: outcome }));
}
/** Fija el punto de partida de la iglesia: hoy, y marca a todos los que ya están cargados como "ya estaban". */
export async function setBaseline(): Promise<number> {
  return (ok(await supabase.rpc('set_baseline', { p_date: null })) as number) ?? 0;
}
/** Cuántas veces vino cada persona a esa reunión, clase o salida en los últimos tres meses. Sirve para ordenar las listas. */
export async function attendanceCounts(kind: 'service' | 'class' | 'outing', ref: string | null = null): Promise<Record<string, number>> {
  // Si falla, la lista queda por orden alfabético y se puede tomar asistencia igual.
  const r = await supabase.rpc('attendance_counts', { p_kind: kind, p_ref: ref });
  return r.error || !r.data || typeof r.data !== 'object' ? {} : (r.data as Record<string, number>);
}

// ---------- Asistencia de evangelismo: quiénes salieron, aunque no usen la app ----------
export type OutingSheetRow = { contact_id: string; name: string; photo_path: string | null; status: string; marked: boolean; via_app: boolean };
/** La planilla de un día: miembros y asistentes, con quién está marcado y quién salió con la app. */
export async function outingSheet(date: string): Promise<{ total: number; rows: OutingSheetRow[] }> {
  const r = ok(await supabase.rpc('outing_sheet', { p_date: date })) as { total: number; rows: OutingSheetRow[] } | null;
  return { total: Number(r?.total) || 0, rows: r?.rows ?? [] };
}
/** Marca (o desmarca) a una persona como que salió a evangelizar ese día. No cuenta para la fidelidad. */
export async function setOutingAttendance(contactId: string, date: string, went: boolean): Promise<void> {
  if (went) ok(await supabase.from('outing_attendance').upsert({ contact_id: contactId, went_on: date }, { onConflict: 'contact_id,went_on', ignoreDuplicates: true }));
  else ok(await supabase.from('outing_attendance').delete().eq('contact_id', contactId).eq('went_on', date));
}

/** Quiénes quedaron marcados presentes ese día en cualquier reunión. */
export async function dayAttendeeIds(date: string): Promise<Set<string>> {
  const rows = (ok(await supabase.from('attendances').select('contact_id').eq('attended_on', date).limit(5000)) ?? []) as { contact_id: string }[];
  return new Set(rows.map((r) => r.contact_id));
}

export type BirthdayRow = { contact_id: string; name: string; phone: string | null; photo_path: string | null; birthdate: string; next_on: string; turns: number };
export async function upcomingBirthdays(days = 30): Promise<BirthdayRow[]> {
  return (ok(await supabase.rpc('upcoming_birthdays', { p_days: days })) as BirthdayRow[] | null) ?? [];
}

export type CheckinRow = { id: string; child_id: string; name: string; photo_path: string | null; room: string; code: string; in_at: string; out_at: string | null; brought_by: string | null; age: number | null };
export async function checkinsToday(): Promise<CheckinRow[]> {
  return (ok(await supabase.rpc('checkins_today')) as CheckinRow[] | null) ?? [];
}
export async function checkInChild(child: string, room: string, broughtBy: string | null): Promise<string> {
  return ok(await supabase.rpc('check_in_child', { p_child: child, p_room: room, p_brought_by: broughtBy })) as string;
}
export async function checkOutChild(code: string): Promise<{ child_id: string; name: string }[]> {
  return (ok(await supabase.rpc('check_out_child', { p_code: code })) as { child_id: string; name: string }[] | null) ?? [];
}

export type RiderRow = { contact_id: string; name: string; phone: string | null; photo_path: string | null; address: string | null; pickup_time: string | null; picked: boolean; status: string };
export async function routeRiders(group: string): Promise<RiderRow[]> {
  return (ok(await supabase.rpc('route_riders', { p_group: group })) as RiderRow[] | null) ?? [];
}
export async function setPicked(contact: string, group: string, on: boolean): Promise<void> {
  if (on) ok(await supabase.from('bus_pickups').upsert({ contact_id: contact, group_id: group }, { onConflict: 'contact_id,on_date' }));
  else ok(await supabase.from('bus_pickups').delete().eq('contact_id', contact).eq('on_date', new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })));
}
export async function setBusRider(contact: string, on: boolean): Promise<void> {
  ok(await supabase.rpc('set_bus_rider', { p_contact: contact, p_on: on }));
}

// Enlaces de la iglesia (música y radio)
export async function churchLinks(): Promise<import('@/types').ChurchLink[]> {
  return (ok(await supabase.from('church_links').select('id, kind, title, url, note, position').order('position').order('title')) ?? []) as import('@/types').ChurchLink[];
}
export async function saveChurchLink(l: { id?: string; kind: string; title: string; url: string | null; note: string | null; position?: number }): Promise<void> {
  const row = { kind: l.kind, title: l.title.trim(), url: l.url, note: l.note?.trim() || null, ...(l.position === undefined ? {} : { position: l.position }) };
  if (l.id) ok(await supabase.from('church_links').update(row).eq('id', l.id));
  else ok(await supabase.from('church_links').insert(row));
}
export async function deleteChurchLink(id: string): Promise<void> {
  ok(await supabase.from('church_links').delete().eq('id', id));
}

// La puerta de un evento: entradas con QR y registro rápido
export async function doorRegister(eventId: string, on: string, name: string, phone: string | null, people: number): Promise<import('@/types').DoorResult> {
  const rows = ok(await supabase.rpc('event_door_register', { p_event: eventId, p_on: on, p_name: name, p_phone: phone, p_people: people })) as { id: string; name: string; ticket_code: string; already: boolean }[];
  return rows[0];
}
export async function doorCheckIn(by: { code?: string; reg?: string }): Promise<import('@/types').DoorResult> {
  const rows = ok(await supabase.rpc('event_check_in', { p_code: by.code ?? null, p_reg: by.reg ?? null })) as import('@/types').DoorResult[];
  return rows[0];
}
export async function doorCounts(eventId: string, on: string): Promise<import('@/types').DoorCounts> {
  const rows = ok(await supabase.rpc('event_door_counts', { p_event: eventId, p_on: on })) as import('@/types').DoorCounts[];
  return rows[0] ?? { registered: 0, checked_in: 0, walk_ins: 0, people_in: 0 };
}
export async function doorSearch(eventId: string, on: string, q: string): Promise<import('@/types').DoorMatch[]> {
  return (ok(await supabase.rpc('event_door_search', { p_event: eventId, p_on: on, p_q: q })) ?? []) as import('@/types').DoorMatch[];
}
export async function canDoor(): Promise<boolean> {
  return !!ok(await supabase.rpc('can_door'));
}

// Sorteos
export async function listRaffles(): Promise<import('@/types').Raffle[]> {
  return (ok(await supabase.from('raffles').select('*').order('occurs_on', { ascending: false }).order('created_at', { ascending: false }).limit(100)) ?? []) as import('@/types').Raffle[];
}
export async function getRaffle(id: string): Promise<import('@/types').Raffle | null> {
  return (ok(await supabase.from('raffles').select('*').eq('id', id).maybeSingle()) as import('@/types').Raffle | null) ?? null;
}
export async function createRaffle(r: { title: string; prize: string | null; pool: string; event_id: string | null; class_id: string | null; occurs_on: string; unique_winner: boolean }): Promise<string> {
  const res = ok(await supabase.from('raffles').insert({ ...r, title: r.title.trim(), prize: r.prize?.trim() || null }).select('id').single()) as { id: string };
  return res.id;
}
export async function deleteRaffle(id: string): Promise<void> {
  ok(await supabase.from('raffles').delete().eq('id', id));
}
export async function rafflePoolCount(id: string): Promise<number> {
  return Number(ok(await supabase.rpc('raffle_pool_count', { p_raffle: id })) ?? 0);
}
export async function drawRaffle(id: string, count: number): Promise<{ id: string; name: string; phone: string | null }[]> {
  return (ok(await supabase.rpc('draw_raffle', { p_raffle: id, p_count: count })) ?? []) as { id: string; name: string; phone: string | null }[];
}
export async function raffleWinners(id: string): Promise<import('@/types').RaffleWinner[]> {
  return (ok(await supabase.from('raffle_winners').select('id, raffle_id, name, phone, claimed, drawn_at').eq('raffle_id', id).order('drawn_at')) ?? []) as import('@/types').RaffleWinner[];
}
export async function raffleWinnerNames(id: string): Promise<{ name: string; drawn_at: string }[]> {
  return (ok(await supabase.rpc('raffle_winner_names', { p_raffle: id })) ?? []) as { name: string; drawn_at: string }[];
}
export async function setWinnerClaimed(id: string, claimed: boolean): Promise<void> {
  ok(await supabase.from('raffle_winners').update({ claimed }).eq('id', id));
}
export async function removeWinner(id: string): Promise<void> {
  ok(await supabase.from('raffle_winners').delete().eq('id', id));
}

// Inactivos: los que no vienen hace tiempo, en una lista aparte
export async function inactiveList(q: string, limit = 50, offset = 0): Promise<import('@/types').InactiveRow[]> {
  return (ok(await supabase.rpc('inactive_list', { p_q: q || null, p_limit: limit, p_offset: offset })) ?? []) as import('@/types').InactiveRow[];
}
export async function setContactInactive(id: string, inactive: boolean): Promise<void> {
  ok(await supabase.rpc('set_contact_inactive', { p_contact: id, p_inactive: inactive }));
}
export async function setInactiveExempt(id: string, exempt: boolean): Promise<void> {
  ok(await supabase.rpc('set_inactive_exempt', { p_contact: id, p_exempt: exempt }));
}
export async function setInactiveMonths(months: number | null): Promise<void> {
  ok(await supabase.rpc('set_inactive_months', { p_months: months }));
}
export async function inactivePreview(months: number): Promise<number> {
  return Number(ok(await supabase.rpc('inactive_preview', { p_months: months })) ?? 0);
}
export async function inactiveSweepNow(): Promise<number> {
  return Number(ok(await supabase.rpc('inactive_sweep_now')) ?? 0);
}
export async function inactiveSearch(q: string): Promise<{ id: string; name: string; photo_path: string | null }[]> {
  return (ok(await supabase.rpc('inactive_search', { p_q: q })) ?? []) as { id: string; name: string; photo_path: string | null }[];
}

// Finanzas: a qué categoría se cargó cada comercio (el más nuevo primero), para elegirla sola la próxima vez.
export async function finVendorHistory(): Promise<{ counterpart: string | null; category_id: string | null }[]> {
  return (ok(await supabase.from('fin_entries').select('counterpart, category_id').eq('kind', 'expense').is('voided_at', null)
    .not('counterpart', 'is', null).not('category_id', 'is', null).order('created_at', { ascending: false }).limit(500)) ?? []) as { counterpart: string | null; category_id: string | null }[];
}

/** Lee la foto de un recibo (total, comercio, fecha y la categoría más probable). Si todavía no está activado en el servidor, da null. */
export async function readReceipt(path: string, categories: string[]): Promise<import('@/types').ReceiptRead | null> {
  const { data, error } = await supabase.functions.invoke('leer-recibo', { body: { path, categories, mode: 'receipt' } });
  if (error || !data || (data as { error?: string }).error) return null;
  return data as import('@/types').ReceiptRead;
}

/** Lee el saldo disponible de una captura de la app del banco. null si no se pudo. */
export async function readBankBalance(path: string): Promise<number | null> {
  const { data, error } = await supabase.functions.invoke('leer-recibo', { body: { path, mode: 'bank' } });
  if (error || !data || (data as { error?: string }).error) return null;
  const b = (data as { balance?: number | null }).balance;
  return typeof b === 'number' && Number.isFinite(b) ? b : null;
}

/** Con el saldo nuevo: el saldo anterior que se guardó, lo cargado desde entonces y cuánto entró. null si es la primera vez. */
export async function bankIncomeGuess(accountId: string, balance: number): Promise<{ prev_balance: number; prev_at: string; recorded_since: number; suggested: number } | null> {
  const rows = ok(await supabase.rpc('fin_bank_income_guess', { p_account: accountId, p_balance: balance })) as { prev_balance: number; prev_at: string; recorded_since: number; suggested: number }[] | null;
  const r = rows?.[0];
  return r ? { prev_balance: Number(r.prev_balance), prev_at: r.prev_at, recorded_since: Number(r.recorded_since), suggested: Number(r.suggested) } : null;
}

export async function saveBankSnapshot(accountId: string, balance: number, entryId: string | null, photo: string | null): Promise<void> {
  ok(await supabase.rpc('fin_save_bank_snapshot', { p_account: accountId, p_balance: balance, p_entry: entryId, p_photo: photo }));
}

export async function setFinTrackDonors(on: boolean): Promise<void> {
  ok(await supabase.rpc('set_fin_track_donors', { p_on: on }));
}

// Cancionero
export async function listSongs(): Promise<import('@/types').Song[]> {
  return (ok(await supabase.from('songs').select('*').order('position').order('title')) ?? []) as import('@/types').Song[];
}
export async function getSong(id: string): Promise<import('@/types').Song | null> {
  return (ok(await supabase.from('songs').select('*').eq('id', id).maybeSingle()) as import('@/types').Song | null) ?? null;
}
export async function saveSong(s: { id?: string; title: string; author: string | null; lyrics: string; spotify_url: string | null; youtube_url: string | null; song_key: string | null }): Promise<string> {
  const row = { title: s.title.trim(), author: s.author?.trim() || null, lyrics: s.lyrics.trim(), spotify_url: s.spotify_url, youtube_url: s.youtube_url, song_key: s.song_key?.trim() || null };
  if (s.id) { ok(await supabase.from('songs').update(row).eq('id', s.id)); return s.id; }
  const r = ok(await supabase.from('songs').insert(row).select('id').single()) as { id: string };
  return r.id;
}
export async function deleteSong(id: string): Promise<void> {
  ok(await supabase.from('songs').delete().eq('id', id));
}

/** Cuántas veces se usó cada categoría de gasto (las más usadas se muestran primero). */
export async function finCategoryUsage(): Promise<Record<string, number>> {
  const rows = (ok(await supabase.from('fin_entries').select('category_id').eq('kind', 'expense').is('voided_at', null).not('category_id', 'is', null)
    .order('created_at', { ascending: false }).limit(3000)) ?? []) as { category_id: string }[];
  const out: Record<string, number> = {};
  for (const r of rows) out[r.category_id] = (out[r.category_id] ?? 0) + 1;
  return out;
}

// ---------- Modo presentación: listas del culto ----------
export type PresentSetRow = { id: string; name: string; items: unknown; updated_at: string };
export async function listPresentSets(): Promise<Omit<PresentSetRow, 'items'>[]> {
  return (ok(await supabase.from('present_sets').select('id, name, updated_at').order('updated_at', { ascending: false })) ?? []) as Omit<PresentSetRow, 'items'>[];
}
export async function getPresentSet(id: string): Promise<PresentSetRow | null> {
  return (ok(await supabase.from('present_sets').select('id, name, items, updated_at').eq('id', id).maybeSingle()) as PresentSetRow | null) ?? null;
}
export async function createPresentSet(name: string): Promise<string> {
  const r = ok(await supabase.from('present_sets').insert({ name: name.trim() }).select('id').single()) as { id: string };
  return r.id;
}
export async function savePresentSet(id: string, name: string, items: unknown[]): Promise<void> {
  ok(await supabase.from('present_sets').update({ name: name.trim() || 'Lista del culto', items }).eq('id', id));
}
export async function deletePresentSet(id: string): Promise<void> {
  ok(await supabase.from('present_sets').delete().eq('id', id));
}

// ---------------------------------------------------------------------------
// Familias (migración 0075). Una familia es solo un vínculo entre personas:
// la asistencia y el seguimiento siguen siendo de cada uno.
// ---------------------------------------------------------------------------

/** La familia de una persona (vacío si no está en ninguna). */
export async function householdFamily(contactId: string): Promise<FamilyMember[]> {
  return (ok(await supabase.rpc('household_family', { p_contact: contactId })) as FamilyMember[] | null) ?? [];
}

/**
 * Pone a una persona en una familia. Con `household` va a esa familia; sin `household` y con `newName` se crea una.
 * Si ya estaba en esa familia, le cambia el lugar. Devuelve el id de la familia.
 * `canPickup` ("puede retirar a los chicos") solo lo cambia el pastor o la secretaría.
 */
export async function saveHouseholdMember(contactId: string, opts: { household?: string | null; newName?: string | null; role: FamilyRole; canPickup?: boolean | null }): Promise<string> {
  return ok(await supabase.rpc('household_save_member', {
    p_contact: contactId, p_household: opts.household ?? null, p_new_name: opts.newName ?? null, p_role: opts.role, p_can_pickup: opts.canPickup ?? null,
  })) as string;
}

/** Saca a una persona de su familia. Si la familia queda sin nadie, se borra. */
export async function removeHouseholdMember(contactId: string, householdId: string): Promise<void> {
  const { data, error } = await supabase.from('household_members').delete().eq('contact_id', contactId).select('contact_id');
  if (error) throw new Error(errorMessage(error));
  if (!data || data.length === 0) throw new Error(tx('No podés sacar a esta persona de la familia.'));
  // Solo se borra si quedó vacía (lo decide la base). Si no se puede, no pasa nada.
  await supabase.from('households').delete().eq('id', householdId);
}

export async function renameHousehold(householdId: string, name: string): Promise<void> {
  ok(await supabase.rpc('household_rename', { p_household: householdId, p_name: name }));
}

export type HouseholdHit = { id: string; name: string; members: string | null; can_manage: boolean };
/** Busca familias por su nombre o por el nombre de alguno de los suyos. */
export async function searchHouseholds(q: string): Promise<HouseholdHit[]> {
  return (ok(await supabase.rpc('household_search', { p_q: q })) as HouseholdHit[] | null) ?? [];
}

/** De qué familia es cada persona que puedo ver (para la columna "Familia" de las listas). */
export async function householdsByContact(): Promise<Map<string, { id: string; name: string; role: FamilyRole }>> {
  const { data, error } = await supabase.from('household_members').select('contact_id, household_id, role, households(name)').limit(5000);
  const out = new Map<string, { id: string; name: string; role: FamilyRole }>();
  if (error) return out;
  for (const r of (data ?? []) as unknown as { contact_id: string; household_id: string; role: FamilyRole; households: { name: string } | { name: string }[] | null }[]) {
    const h = Array.isArray(r.households) ? r.households[0] : r.households;
    if (h?.name) out.set(r.contact_id, { id: r.household_id, name: h.name, role: r.role });
  }
  return out;
}

/** Directorio: de qué familia es cada hermano que eligió aparecer (por el id de su cuenta). */
export async function directoryFamilies(): Promise<Map<string, { id: string; name: string }>> {
  const { data, error } = await supabase.rpc('directory_families');
  const out = new Map<string, { id: string; name: string }>();
  if (error) return out;
  for (const r of (data ?? []) as { profile_id: string; household_id: string; household_name: string }[]) out.set(r.profile_id, { id: r.household_id, name: r.household_name });
  return out;
}

export type PickupAdult = { child_id: string; contact_id: string; name: string; role: FamilyRole; photo_path: string | null };
/** Entrada de los chicos: los grandes de la familia de cada chico marcados "puede retirar". */
export async function childPickupAdults(childIds: string[]): Promise<PickupAdult[]> {
  if (!childIds.length) return [];
  const { data, error } = await supabase.rpc('child_pickup_adults', { p_children: childIds });
  return error ? [] : ((data ?? []) as PickupAdult[]);
}

// ---------------------------------------------------------------------------
// Paradas del colectivo (migración 0075): a quién pasa a buscar cada ruta, en orden.
// ---------------------------------------------------------------------------
export type BusStopRow = {
  id: string; pos: number; contact_id: string | null; household_id: string | null;
  /** El nombre de la persona o de la familia. */
  title: string;
  /** Si es una familia: los nombres de los suyos. */
  people: string | null;
  photo_path: string | null; address: string | null; lat: number | null; lng: number | null;
  /** true: el lugar se marcó a mano para esta parada. false: es la casa de la persona. */
  own_place: boolean;
  /** En el viaje de ahora: cuándo se le avisó y cuándo pasó el colectivo. */
  notified_at: string | null; reached_at: string | null;
  picked: boolean;
  /** A cuántas personas con cuenta les llega el aviso. 0: a nadie (no tienen la app). */
  will_notify: number;
};
export async function busStops(group: string): Promise<BusStopRow[]> {
  return (ok(await supabase.rpc('bus_stops_list', { p_group: group })) as BusStopRow[] | null) ?? [];
}
/** Las paradas que el chofer salteó en el viaje de ahora ("hoy no viene"). */
export async function busStopsSkipped(group: string): Promise<string[]> {
  const { data, error } = await supabase.rpc('bus_stops_skipped', { p_group: group });
  return error ? [] : ((data ?? []) as string[]);
}
export async function addBusStop(group: string, target: { contact?: string; household?: string }): Promise<string> {
  return ok(await supabase.rpc('bus_stop_add', { p_group: group, p_contact: target.contact ?? null, p_household: target.household ?? null })) as string;
}
/** El lugar propio de la parada. Con lat y lng en null vuelve a usar la casa de la persona. */
export async function setBusStopPlace(stop: string, lat: number | null, lng: number | null, address: string | null): Promise<void> {
  ok(await supabase.rpc('bus_stop_set_place', { p_stop: stop, p_lat: lat, p_lng: lng, p_address: address }));
}
export async function reorderBusStops(group: string, ids: string[]): Promise<void> {
  ok(await supabase.rpc('bus_stops_reorder', { p_group: group, p_ids: ids }));
}
export async function removeBusStop(stop: string): Promise<void> {
  const { data, error } = await supabase.from('bus_stops').delete().eq('id', stop).select('id');
  if (error) throw new Error(errorMessage(error));
  if (!data || data.length === 0) throw new Error(tx('No podés cambiar las paradas de esta ruta.'));
}
/** "Hoy no viene": saltea la parada en el viaje de ahora (o lo deshace). */
export async function skipBusStop(stop: string, skip: boolean): Promise<void> {
  ok(await supabase.rpc('bus_stop_skip', { p_stop: stop, p_skip: skip }));
}
