// Quién está logueado, su perfil, su iglesia y su grupo.
import { setFollowupConfig } from '@/lib/messages';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session as AuthSession } from '@supabase/supabase-js';
import { PROFILE_COLS } from '@/lib/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { netState } from '../lib/netFetch';
import { registerForPush } from '../lib/push';
import type { Church, Contact, Group, Profile } from '../types';
import { financeLevelFromPerms, hasRole, rolePerms, type Perm } from '../lib/perms';
import { isDemoSession, leaveDemo } from '../lib/demo';
import { tx } from '@/lib/i18n';

// Quién fue el último en entrar en este teléfono. Si la app se abre sin señal y la sesión no se puede renovar,
// se sigue como esa persona con lo último guardado; cuando vuelve la señal, la sesión se renueva sola.
const LAST_USER = 'lamies.lastUser';
async function offlineSession(): Promise<AuthSession | null> {
  if (netState().online) return null;
  try {
    const u = JSON.parse((await AsyncStorage.getItem(LAST_USER)) ?? 'null') as { id: string; email?: string } | null;
    return u?.id ? ({ access_token: '', refresh_token: '', token_type: 'bearer', expires_in: 0, user: { id: u.id, email: u.email, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' } } as unknown as AuthSession) : null;
  } catch {
    return null;
  }
}
function rememberUser(s: AuthSession | null) {
  if (s?.user.id && s.access_token) AsyncStorage.setItem(LAST_USER, JSON.stringify({ id: s.user.id, email: s.user.email })).catch(() => undefined);
}

// Lo último que se leyó de la cuenta (perfil, permisos, iglesia, ficha, grupo). Al abrir la app se muestra esto
// al instante y se actualiza por detrás con internet: así la app abre sin esperar. La seguridad no cambia: lo que se
// puede ver y hacer lo decide la base en cada pedido, no esta copia.
const SNAP = 'lamies.auth.snap';
type Snap = { v: 1; userId: string; session: AuthSession; profile: Profile | null; perms: string[]; church: Church | null; me: Contact | null; group: Group | null };
async function readSnap(): Promise<Snap | null> {
  try {
    const raw = await AsyncStorage.getItem(SNAP);
    const s = raw ? (JSON.parse(raw) as Snap) : null;
    return s && s.v === 1 && s.userId && s.session?.user?.id === s.userId && Array.isArray(s.perms) ? s : null;
  } catch { return null; }
}
const clearSnap = () => AsyncStorage.removeItem(SNAP).catch(() => undefined);
// Se empieza a leer apenas carga la app, antes de que se dibuje nada.
let snapEarly: Promise<Snap | null> | null = readSnap();
const takeSnap = () => { const p = snapEarly ?? readSnap(); snapEarly = null; return p; };

type AuthState = {
  loading: boolean;
  session: AuthSession | null;
  profile: Profile | null;
  church: Church | null;
  group: Group | null;
  /** La ficha de la persona (foto, colectivo, estado de miembro). */
  me: Contact | null;
  /** Dan roles y permisos (pastor y administrador de la app). */
  isAdmin: boolean;
  /** Pueden cargar y editar personas (pastor, secretaría…). */
  isStaff: boolean;
  /** Capitán, secretaría o pastor: ven el panel, la fidelidad y las ausencias. */
  isLeader: boolean;
  /** 0 sin acceso · 1 revisor · 2 carga · 3 tesorero · 4 pastor / administrador de finanzas */
  financeLevel: number;
  /** Permisos efectivos (rol + permisos sueltos). */
  perms: string[];
  can: (p: Perm) => boolean;
  /** "Ver como miembro": el pastor mira la app como la ve un hermano común. Solo cambia lo que se muestra, no lo que se puede hacer en la base. */
  viewAsMember: boolean;
  setViewAsMember: (on: boolean) => void;
  /** Permisos reales de la cuenta (no cambian con "ver como miembro"). */
  realPerms: string[];
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);

/** Permisos aproximados de una persona según su rol (los exactos los da la base con perms_of). */
export function permsOf(p: Profile | null | undefined): string[] {
  if (!p) return [];
  let v: string[] = [...rolePerms(p.role), ...(p.extra_roles ?? []).flatMap((r) => rolePerms(r))];
  if (p.role !== 'admin' && p.role !== 'app_admin' && p.finance_role) {
    v = v.filter((x) => !x.startsWith('fin.'));
    const f: Record<string, string[]> = { manager: ['fin.ver', 'fin.cargar', 'fin.tesoreria', 'fin.roles'], treasurer: ['fin.ver', 'fin.cargar', 'fin.tesoreria'], secretary: ['fin.ver', 'fin.cargar'], viewer: ['fin.ver'] };
    v = [...v, ...(f[p.finance_role] ?? [])];
  }
  return v;
}

/** Nivel de finanzas de una persona según su rol (igual que public.finance_level_of sin permisos sueltos). */
export function financeLevelOf(p: Profile | null | undefined): number {
  return financeLevelFromPerms(permsOf(p));
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [church, setChurch] = useState<Church | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const [me, setMe] = useState<Contact | null>(null);
  const [realPerms, setPerms] = useState<string[]>([]);
  const [viewAsMember, setViewAsMemberRaw] = useState(false);

  // Una sola lectura a la vez por persona (al abrir llegan dos avisos de sesión casi juntos).
  const inflight = React.useRef<{ id: string; p: Promise<void> } | null>(null);
  const sessionRef = React.useRef<AuthSession | null>(null);

  const fetchProfile = useCallback(async (userId: string) => {
    // Lo propio se lee con my_profile() (el teléfono y domicilio de los demás no se leen directo).
    let { data: p, error: e1 } = await supabase.rpc('my_profile');
    if (!p || !(p as Profile).id) ({ data: p, error: e1 } = await supabase.from('profiles').select(PROFILE_COLS).eq('id', userId).maybeSingle());
    if (e1) throw e1;
    const prof = (p as Profile | null) ?? null;
    // Lo demás depende solo del perfil: se pide todo junto, no uno detrás del otro.
    const [permsRes, churchRes, meRes, groupRes] = await Promise.all([
      supabase.rpc('my_permissions'),
      prof?.church_id ? supabase.from('churches').select('*').eq('id', prof.church_id).maybeSingle() : Promise.resolve({ data: null }),
      prof?.church_id ? supabase.from('contacts').select('*').eq('profile_id', userId).maybeSingle() : Promise.resolve({ data: null }),
      prof?.group_id ? supabase.from('groups').select('*').eq('id', prof.group_id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    let m = (meRes.data as Contact | null) ?? null;
    if (prof?.church_id && !m) {
      const { data: newId } = await supabase.rpc('ensure_my_card');
      if (newId) ({ data: m } = await supabase.from('contacts').select('*').eq('id', newId as string).maybeSingle() as unknown as { data: Contact | null });
    }
    const perms = !permsRes.error && Array.isArray(permsRes.data) ? (permsRes.data as string[]) : permsOf(prof);
    const c = prof?.church_id ? ((churchRes.data as Church | null) ?? null) : null;
    const g = prof?.group_id ? ((groupRes.data as Group | null) ?? null) : null;
    setProfile(prof);
    setPerms(perms);
    setChurch(c);
    setFollowupConfig(c?.followup ?? null);
    setMe(prof?.church_id ? m : null);
    setGroup(g);
    if (prof?.church_id) registerForPush(userId);
    const sess = sessionRef.current;
    if (sess?.access_token && sess.user.id === userId) {
      const snap: Snap = { v: 1, userId, session: sess, profile: prof, perms, church: c, me: prof?.church_id ? m : null, group: g };
      AsyncStorage.setItem(SNAP, JSON.stringify(snap)).catch(() => undefined);
    }
  }, []);

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setViewAsMemberRaw(false);
      setProfile(null);
      setPerms([]);
      setChurch(null);
      setGroup(null);
      setMe(null);
      return;
    }
    if (inflight.current?.id === userId) return inflight.current.p;
    const p = fetchProfile(userId).catch(() => undefined).finally(() => { if (inflight.current?.p === p) inflight.current = null; });
    inflight.current = { id: userId, p };
    return p;
  }, [fetchProfile]);

  useEffect(() => {
    let mounted = true;
    let shown = false;
    // 1) Al instante: lo último guardado en el teléfono. Va SIEMPRE primero (antes se cruzaba con el
    //    chequeo de sesión y, si ese ganaba, la app esperaba internet con la ruedita).
    // 2) Después, por detrás: la sesión de verdad y los datos al día.
    (async () => {
      const snap = await takeSnap();
      if (!mounted) return;
      if (snap) {
        shown = true;
        sessionRef.current = snap.session;
        setSession(snap.session);
        setProfile(snap.profile);
        setPerms(snap.perms);
        setChurch(snap.church);
        setFollowupConfig(snap.church?.followup ?? null);
        setMe(snap.me);
        setGroup(snap.group);
        setLoading(false);
      }
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      const s = data.session ?? (await offlineSession());
      rememberUser(s);
      if (!s) clearSnap();
      sessionRef.current = s;
      setSession(s);
      if (!shown || !s) {
        // Sin nada guardado (primera vez o se cerró la sesión): hay que esperar.
        shown = true;
        await loadProfile(s?.user.id);
        setLoading(false);
      } else {
        // Ya se ve la app: se actualiza sin tapar nada.
        loadProfile(s.user.id);
      }
    })();
    const { data: sub } = supabase.auth.onAuthStateChange(async (event, real) => {
      if (event === 'INITIAL_SESSION') return; // ya lo resuelve getSession arriba
      if (event === 'SIGNED_OUT') { AsyncStorage.removeItem(LAST_USER).catch(() => undefined); clearSnap(); }
      const s = real ?? (event === 'SIGNED_OUT' ? null : await offlineSession());
      rememberUser(s);
      const sameUser = !!s && sessionRef.current?.user.id === s.user.id;
      sessionRef.current = s;
      setSession(s);
      // Renovar el token no cambia nada de la persona: no hace falta volver a leer todo.
      if (event === 'TOKEN_REFRESHED' && sameUser) return;
      await loadProfile(s?.user.id);
      setLoading(false);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const canSwitchView = realPerms.includes('admin.permisos');
  const value = useMemo<AuthState>(
    () => {
      const asMember = viewAsMember && canSwitchView;
      // Mirando como miembro: sin rol especial, sin permisos sueltos, sin rol de finanzas y sin ser de la red de iglesias.
      const shownProfile = asMember && profile ? { ...profile, role: 'member', extra_roles: [], finance_role: null, is_network_admin: false } as Profile : profile;
      const perms = asMember ? permsOf(shownProfile) : realPerms;
      return {
        loading,
        session,
        profile: shownProfile,
        church,
        group,
        me,
        isAdmin: perms.includes('admin.permisos'),
        isStaff: perms.includes('personas.editar'),
        isLeader: perms.includes('personas.ver_todas') || perms.includes('inf.panel') || hasRole(shownProfile, 'captain'),
        financeLevel: financeLevelFromPerms(perms),
        perms,
        can: (k: Perm) => perms.includes(k),
        viewAsMember: asMember,
        setViewAsMember: (on: boolean) => setViewAsMemberRaw(on && canSwitchView),
        realPerms,
        refreshProfile: () => loadProfile(session?.user.id),
        signOut: async () => {
          setViewAsMemberRaw(false);
          // En la demostración se sale solo de este navegador: los demás visitantes usan la misma cuenta de ejemplo.
          if (isDemoSession(session)) await leaveDemo();
          else await supabase.auth.signOut();
        },
      };
    },
    [loading, session, profile, church, group, me, realPerms, viewAsMember, canSwitchView, loadProfile],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error(tx('useAuth fuera de AuthProvider'));
  return v;
}
