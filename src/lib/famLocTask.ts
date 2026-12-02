// Ubicación en familia: lo que hace ESTE teléfono para mandar dónde estoy.
//
// Hay dos maneras:
//  · "fondo": una tarea del sistema nos despierta con posiciones nuevas aunque la app esté cerrada (como Life360).
//    Solo en las versiones de la tienda cuyo permiso ya explica este uso (ver BG_MIN_BUILD en famLoc.ts).
//  · "abierta": mientras la app está abierta (versiones anteriores y la web).
// Convive con las otras tareas de GPS (salida, colectivo, chat en vivo): cada una tiene su nombre y no se tocan.
// Gasta poca batería: precisión media, un punto cada ~100 m o cada varios minutos, y los puntos llegan en tandas.
import { askLocation } from './locConsent';
import { useSyncExternalStore } from 'react';
import { Alert, Platform } from 'react-native';
import Constants from 'expo-constants';
import { requireOptionalNativeModule } from 'expo';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Battery from 'expo-battery';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { backgroundAllowed, isPaused, shouldSend, thinTrack } from './famLoc';
import { haversine } from './geo';
import { locMe, locPushMany, type LocMe, type PushStatus } from './famLocApi';
import { tx } from './i18n';

export const FAMILY_TASK = 'lamies-familia';
const KEY = 'lamies.famloc.device'; // { userId }: este teléfono manda la ubicación de esta cuenta
const LAST = 'lamies.famloc.last';  // { t, lat, lng }: lo último que se mandó
const OPTS = 'lamies.famloc.opts';  // versión de la configuración del GPS (si cambia, se reinicia la tarea)
const OPTS_VERSION = '3';
const QUEUE = 'lamies.famloc.queue'; // puntos que no se pudieron subir (sin señal o sin sesión): se mandan después
const WAKE = 'lamies.famloc.wake';   // { lat, lng }: el centro del círculo que despierta a la app al salir de él
export const FAMILY_WAKE_TASK = 'lamies-familia-despertar';
const MAX_QUEUE = 3000;

type QPoint = { lat: number; lng: number; accuracy: number | null; speed: number | null; heading: number | null; at: number };
async function readQueue(): Promise<QPoint[]> {
  try { const raw = await AsyncStorage.getItem(QUEUE); return raw ? (JSON.parse(raw) as QPoint[]) : []; } catch { return []; }
}
async function writeQueue(q: QPoint[]): Promise<void> {
  try { if (q.length) await AsyncStorage.setItem(QUEUE, JSON.stringify(q.slice(-MAX_QUEUE))); else await AsyncStorage.removeItem(QUEUE); } catch { /* sin lugar: se pierden los más viejos */ }
}

/** El número de compilación de la app instalada (no el de la actualización que bajó sola). 0 si no se puede saber. */
export function nativeBuild(): number {
  try {
    if (Platform.OS === 'ios') return Number(Constants.platform?.ios?.buildNumber ?? 0) || 0;
    if (Platform.OS === 'android') {
      const app = requireOptionalNativeModule<{ nativeBuildVersion?: string | null }>('ExpoApplication');
      return Number(app?.nativeBuildVersion ?? 0) || 0;
    }
  } catch {
    // sin el dato: se trata como versión vieja (solo con la app abierta)
  }
  return 0;
}

/** ¿Esta versión instalada puede compartir con la app cerrada? */
export const canBackground: boolean = Platform.OS !== 'web' && backgroundAllowed(Platform.OS, nativeBuild());

// ---------------------------------------------------------------------------
// Estado compartido entre la pantalla y el aviso del inicio
// ---------------------------------------------------------------------------
export type DeviceMode = 'fondo' | 'abierta' | 'no';
type State = { me: LocMe | null; mode: DeviceMode; loaded: boolean };
let state: State = { me: null, mode: 'no', loaded: false };
const listeners = new Set<() => void>();
function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export function useFamLoc(): State {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state, () => state);
}

async function deviceUser(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? ((JSON.parse(raw) as { userId?: string }).userId ?? null) : null;
  } catch {
    return null;
  }
}

async function currentUser(): Promise<string | null> {
  try {
    return (await supabase.auth.getSession()).data.session?.user.id ?? null;
  } catch {
    return null;
  }
}

async function stopTask() {
  if (Platform.OS === 'web') return;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(FAMILY_TASK)) await Location.stopLocationUpdatesAsync(FAMILY_TASK);
  } catch {
    // ya estaba parada
  }
}

async function batteryPct(): Promise<number | null> {
  try {
    const v = await Battery.getBatteryLevelAsync();
    return v >= 0 ? Math.round(v * 100) : null;
  } catch {
    return null;
  }
}

/** Manda una posición si corresponde. Si la base dice que está apagado, este teléfono deja de mandar. */
export async function sendFix(loc: Location.LocationObject, force = false): Promise<PushStatus | null> {
  return sendFixes([loc], force);
}

/**
 * Manda todos los puntos que juntó el teléfono (se guardan 30 días en el historial).
 * Saca los repetidos del mismo lugar; el último queda como "dónde está ahora".
 */
export async function sendFixes(locs: Location.LocationObject[], force = false): Promise<PushStatus | null> {
  const queued = await readQueue();
  if (!locs.length && !queued.length) return null;
  let last: { t: number; lat: number; lng: number } | null = null;
  try {
    const raw = await AsyncStorage.getItem(LAST);
    last = raw ? JSON.parse(raw) : null;
  } catch {
    last = null;
  }
  const sorted = [...locs].sort((a, b) => a.timestamp - b.timestamp)
    .filter((l) => (l.coords.accuracy ?? 0) <= 150) // los puntos muy imprecisos ensucian el recorrido
    .filter((l) => !last || l.timestamp > last.t - 1000);
  if (!sorted.length && !queued.length) return null;
  const newest = sorted[sorted.length - 1];
  if (newest && !force && !queued.length && sorted.length === 1 && !shouldSend(last, { lat: newest.coords.latitude, lng: newest.coords.longitude })) return null;
  const fresh: QPoint[] = thinTrack(sorted.map((l) => ({ t: l.timestamp, lat: l.coords.latitude, lng: l.coords.longitude, l })), 15, 60_000)
    .map(({ l }) => ({ lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy, speed: l.coords.speed, heading: l.coords.heading, at: l.timestamp }));
  const all = [...queued, ...fresh].sort((a, b) => a.at - b.at);
  // Sin sesión (el teléfono bloqueado, o renovando la entrada sin señal): se guardan y se suben después. Nunca se apaga por esto.
  if (!(await currentUser())) { await writeQueue(all); return null; }
  const battery = await batteryPct();
  let status: PushStatus | null = null;
  for (let i = 0; i < all.length; i += 500) {
    status = await locPushMany(all.slice(i, i + 500).map((p) => ({ ...p, battery })));
    if (status !== 'ok' && status !== 'paused') { await writeQueue(all.slice(i)); break; }
  }
  if (status === 'ok' || status === 'paused') {
    await writeQueue([]);
    const end = all[all.length - 1];
    await AsyncStorage.setItem(LAST, JSON.stringify({ t: end.at, lat: end.lat, lng: end.lng }));
    if (status === 'ok') await armWake(end.lat, end.lng);
  }
  if (status === 'off') { await writeQueue([]); await stopDevice(); }
  return status;
}

/**
 * El "despertador": un círculo de unos 150 m alrededor de donde estoy. Al salir de él, el sistema despierta a la app
 * aunque la haya cerrado (o el teléfono la haya sacado de memoria), y la ubicación sigue. Así no hay días sin recorrido.
 */
async function armWake(lat: number, lng: number): Promise<void> {
  if (Platform.OS === 'web' || !canBackground) return;
  try {
    const raw = await AsyncStorage.getItem(WAKE);
    const prev = raw ? (JSON.parse(raw) as { lat: number; lng: number }) : null;
    const started = await Location.hasStartedGeofencingAsync(FAMILY_WAKE_TASK).catch(() => false);
    if (started && prev && haversine(prev, { lat, lng }) < 100) return;
    await Location.startGeofencingAsync(FAMILY_WAKE_TASK, [{ identifier: 'aca', latitude: lat, longitude: lng, radius: 150, notifyOnEnter: false, notifyOnExit: true }]);
    await AsyncStorage.setItem(WAKE, JSON.stringify({ lat, lng }));
  } catch {
    // sin permiso de "siempre": queda solo la tarea normal
  }
}

async function stopWake(): Promise<void> {
  if (Platform.OS === 'web') return;
  try { if (await Location.hasStartedGeofencingAsync(FAMILY_WAKE_TASK)) await Location.stopGeofencingAsync(FAMILY_WAKE_TASK); } catch { /* ya estaba */ }
  await AsyncStorage.removeItem(WAKE).catch(() => undefined);
}

// La tarea de fondo. Si cambió la cuenta o se cerró la sesión, se apaga sola: nunca manda la ubicación de otro.
if (Platform.OS !== 'web' && !TaskManager.isTaskDefined(FAMILY_TASK)) {
  TaskManager.defineTask(FAMILY_TASK, async ({ data, error }) => {
    if (error) return;
    const locations = (data as { locations?: Location.LocationObject[] } | undefined)?.locations ?? [];
    if (!locations.length) return;
    const [owner, user] = await Promise.all([deviceUser(), currentUser()]);
    // Solo se apaga si este teléfono no comparte, o si entró OTRA cuenta. Sin sesión por un rato: sigue y guarda los puntos.
    if (!owner || !canBackground || (user && owner !== user)) {
      await stopDevice();
      return;
    }
    await sendFixes(locations);
  });
}

// El despertador: al salir del círculo, vuelve a prender la ubicación y manda dónde estoy.
if (Platform.OS !== 'web' && !TaskManager.isTaskDefined(FAMILY_WAKE_TASK)) {
  TaskManager.defineTask(FAMILY_WAKE_TASK, async ({ error }) => {
    if (error) return;
    const owner = await deviceUser();
    if (!owner || !canBackground) { await stopWake(); return; }
    await startTask();
    const here = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 }).catch(() => null)
      ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
    if (here) await sendFixes([here], true);
  });
}

async function startTask(): Promise<boolean> {
  if (!canBackground) return false;
  try {
    const bg = await Location.getBackgroundPermissionsAsync();
    if (bg.status !== 'granted') return false;
    const started = await Location.hasStartedLocationUpdatesAsync(FAMILY_TASK);
    const version = await AsyncStorage.getItem(OPTS).catch(() => null);
    if (started && version === OPTS_VERSION) return true;
    if (started) await Location.stopLocationUpdatesAsync(FAMILY_TASK); // configuración vieja: se vuelve a prender con la nueva
    await Location.startLocationUpdatesAsync(FAMILY_TASK, {
      // Como Life360: GPS de verdad y un punto cada ~25 m, para que el historial muestre las calles por donde anduvo.
      accuracy: Location.Accuracy.High,
      distanceInterval: 20,
      timeInterval: 30 * 1000,          // Android: un punto cada 30 segundos como mucho
      pausesUpdatesAutomatically: false, // iPhone: que no se pause solo cuando cree que no te movés
      activityType: Location.ActivityType.AutomotiveNavigation, // anda en auto o caminando; con "Other" el iPhone espacia mucho los puntos
      showsBackgroundLocationIndicator: false,
      foregroundService: {
        notificationTitle: tx('La Mies · compartís tu ubicación'),
        notificationBody: tx('Te ven las personas que vos elegiste. Tocá para pausar o apagar.'),
        notificationColor: '#6D4BC3',
        killServiceOnDestroy: false,
      },
    });
    await AsyncStorage.setItem(OPTS, OPTS_VERSION).catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

/** Este teléfono empieza a mandar mi ubicación (lo toca la persona; nunca se prende solo). */
export async function startDevice(): Promise<DeviceMode> {
  const user = await currentUser();
  if (!user) throw new Error(tx('Tenés que entrar a la app.'));
  const perm = await askLocation('familia', { background: canBackground });
  if (!perm.fg) throw new Error(tx('Falta el permiso de ubicación. Lo podés dar en los Ajustes del teléfono.'));
  await AsyncStorage.setItem(KEY, JSON.stringify({ userId: user }));
  await AsyncStorage.removeItem(LAST);
  const mode: DeviceMode = (await startTask()) ? 'fondo' : 'abierta';
  setState({ mode });
  const here = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
  if (here) await sendFix(here, true);
  return mode;
}

/** Este teléfono deja de mandar. */
export async function stopDevice(): Promise<void> {
  await stopTask();
  await stopWake();
  await AsyncStorage.multiRemove([KEY, LAST, QUEUE]).catch(() => undefined);
  setState({ mode: 'no' });
}

/** Vuelve a leer lo mío y acomoda este teléfono: si está apagado en la base o es otra cuenta, deja de mandar. */
export async function refreshFamLoc(): Promise<LocMe | null> {
  let me: LocMe | null = null;
  try {
    me = await locMe();
  } catch {
    setState({ loaded: true });
    return state.me; // sin señal: se queda como estaba
  }
  const [savedOwner, user] = await Promise.all([deviceUser(), currentUser()]);
  let owner = savedOwner;
  // Compartir está prendido para esta cuenta pero este teléfono había dejado de mandar (una versión vieja se apagaba sola
  // cuando el teléfono estaba bloqueado): se retoma solo, sin volver a preguntar, si el permiso sigue dado.
  if (!owner && user && me?.enabled && me.available && Platform.OS !== 'web') {
    const perm = await Location.getForegroundPermissionsAsync().catch(() => null);
    if (perm?.status === 'granted') {
      await AsyncStorage.setItem(KEY, JSON.stringify({ userId: user })).catch(() => undefined);
      owner = user;
    }
  }
  let mode: DeviceMode = 'no';
  if (owner && (!user || owner !== user || !me?.enabled || !me.available)) {
    if (user) await stopDevice(); // sin sesión no se decide nada
  } else if (owner) {
    mode = (await startTask()) ? 'fondo' : 'abierta';
    const here = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 }).catch(() => null);
    if (here) sendFixes([here]).catch(() => undefined); // también sube lo que haya quedado guardado sin señal
  }
  setState({ me, mode, loaded: true });
  return me;
}

/**
 * Con la app abierta: sigue la posición y la manda (para las versiones sin segundo plano y la web,
 * y para que se vea al día mientras se mira el mapa). Devuelve cómo apagarlo.
 */
export async function watchWhileOpen(): Promise<() => void> {
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== 'granted') return () => undefined;
    const sub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 25, timeInterval: 30_000 },
      (loc) => { sendFix(loc).catch(() => undefined); },
    );
    return () => sub.remove();
  } catch {
    return () => undefined;
  }
}

/** Mi posición de ahora, para "Pedir ayuda" y para guardar un lugar. */
export async function hereNow(): Promise<{ lat: number; lng: number } | null> {
  try {
    if (!(await askLocation('familia')).fg) return null;
    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return { lat: loc.coords.latitude, lng: loc.coords.longitude };
  } catch {
    return null;
  }
}

export const sharingNow = (me: LocMe | null): boolean => !!me && me.available && me.enabled && !isPaused(me.paused_until);
