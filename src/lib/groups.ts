// Grupos de chat (como en WhatsApp): mis grupos, armar uno, sumar o sacar personas, silenciar y salir.
import { supabase } from './supabase';
import { tx } from './i18n';

export type GroupRow = {
  id: string; name: string; members: number; admin: boolean; muted: boolean; only_admins: boolean; description: string | null;
  last_body: string | null; last_kind: string | null; last_name: string | null; last_mine: boolean | null; last_at: string; unread: number;
  auto: boolean; listed: boolean;
};
export type JoinableGroup = { id: string; name: string; description: string | null; members: number; auto: boolean; requested: boolean };
export type GroupRequest = { profile_id: string; name: string; photo_path: string | null; created_at: string };
export type GroupMember = { profile_id: string; name: string; photo_path: string | null; admin: boolean; me: boolean };
export type GroupTemplate = 'mujeres' | 'varones' | 'jovenes' | 'equipo' | 'maestros';

export const TEMPLATES: { key: GroupTemplate; name: string; icon: string; hint: string }[] = [
  { key: 'mujeres', get name() { return tx('Mujeres'); }, icon: 'heart', get hint() { return tx('Todas las hermanas con la app'); } },
  { key: 'varones', get name() { return tx('Varones'); }, icon: 'shield', get hint() { return tx('Todos los hermanos con la app'); } },
  { key: 'jovenes', get name() { return tx('Jóvenes'); }, icon: 'zap', get hint() { return tx('De 13 a 30 años (los que tienen la edad cargada)'); } },
  { key: 'equipo', get name() { return tx('Equipo'); }, icon: 'briefcase', get hint() { return tx('Pastores, secretaría, diáconos y líderes'); } },
  { key: 'maestros', get name() { return tx('Maestros'); }, icon: 'book', get hint() { return tx('Maestros y ayudantes de las clases'); } },
];

function ok<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

export const myGroups = async () => (ok(await supabase.rpc('my_groups')) ?? []) as GroupRow[];
export type ChurchGroup = { id: string; name: string; members: number; description: string | null; last_body: string | null; last_kind: string | null;
  last_name: string | null; last_at: string; inside: boolean; auto: boolean; only_admins: boolean };
/** Todos los grupos de la iglesia (solo el pastor: permiso admin.permisos). */
export const churchAllGroups = async () => (ok(await supabase.rpc('church_all_groups')) ?? []) as ChurchGroup[];
export const groupMembers = async (id: string) => (ok(await supabase.rpc('group_members', { p_group: id })) ?? []) as GroupMember[];
export const groupCreate = async (name: string, people: string[], template: GroupTemplate | null) =>
  ok(await supabase.rpc('group_create', { p_name: name, p_people: people, p_template: template })) as string;
export const groupAdd = async (id: string, people: string[]) => ok(await supabase.rpc('group_add', { p_group: id, p_people: people })) as number;
export const groupRemove = async (id: string, person: string) => { ok(await supabase.rpc('group_remove', { p_group: id, p_person: person })); };
export const groupUpdate = async (id: string, name: string, description: string, onlyAdmins: boolean) => {
  ok(await supabase.rpc('group_update', { p_group: id, p_name: name, p_description: description, p_only_admins: onlyAdmins }));
};
export const groupSetAdmin = async (id: string, person: string, admin: boolean) => { ok(await supabase.rpc('group_set_admin', { p_group: id, p_person: person, p_admin: admin })); };
export const groupMute = async (id: string, muted: boolean) => { ok(await supabase.rpc('group_mute', { p_group: id, p_muted: muted })); };

/** Suma o saca a cada uno de los grupos automáticos (Mujeres, Varones, Adolescentes) según su ficha. */
export const chatAutoSync = async () => { await supabase.rpc('chat_auto_sync_mine'); };
export const groupsToJoin = async () => (ok(await supabase.rpc('groups_to_join')) ?? []) as JoinableGroup[];
/** 'entro' = ya está adentro, 'pedido' = espera que un administrador lo acepte, 'ya' = ya era del grupo. */
export const groupRequestJoin = async (id: string) => ok(await supabase.rpc('group_request_join', { p_group: id })) as 'entro' | 'pedido' | 'ya';
export const groupRequests = async (id: string) => (ok(await supabase.rpc('group_requests', { p_group: id })) ?? []) as GroupRequest[];
export const groupRequestAnswer = async (id: string, person: string, yes: boolean) => {
  ok(await supabase.rpc('group_request_answer', { p_group: id, p_person: person, p_yes: yes }));
};
export const groupSetListed = async (id: string, listed: boolean) => { ok(await supabase.rpc('group_set_listed', { p_group: id, p_listed: listed })); };

/** La última línea del grupo, como en la lista de WhatsApp. */
export function groupPreview(g: GroupRow): string {
  if (!g.last_kind) return tx('Grupo nuevo · {n} personas', { n: g.members });
  const who = g.last_mine ? tx('Vos') : g.last_name ?? '';
  const what = g.last_kind === 'image' ? tx('📷 Foto') : g.last_kind === 'file' ? tx('📄 Documento') : g.last_kind === 'location' || g.last_kind === 'live' ? tx('📍 Ubicación') : g.last_body ?? '';
  return `${who}: ${what}`;
}
