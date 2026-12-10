// Qué avisos llegan al teléfono (cada uno elige en Ajustes) y el número en el ícono de la app.
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { supabase } from './supabase';

/** Los grupos de avisos que se pueden apagar, en el orden en que se muestran. */
export const NOTIF_GROUPS = [
  { key: 'chat_iglesia', label: 'Chat de la iglesia', hint: 'Cada mensaje nuevo del chat general', icon: 'message-circle' },
  { key: 'grupos', label: 'Grupos de chat', hint: 'Mensajes de tus grupos (cada grupo también se puede silenciar)', icon: 'users' },
  { key: 'ministerios', label: 'Ministerios', hint: 'Mensajes y anuncios de tus ministerios', icon: 'briefcase' },
  { key: 'privados', label: 'Mensajes privados', hint: 'Cuando un hermano te escribe a vos', icon: 'mail' },
  { key: 'oracion', label: 'Oración', hint: 'Pedidos de oración y pedidos urgentes', icon: 'heart' },
  { key: 'eventos', label: 'Eventos y anuncios', hint: 'Actividades, cultos especiales y anuncios de la iglesia', icon: 'calendar' },
  { key: 'salidas', label: 'Salidas de evangelismo', hint: 'Chat y avisos de la salida en curso', icon: 'map' },
  { key: 'cumples', label: 'Cumpleaños', hint: 'Los cumpleaños de los hermanos', icon: 'gift' },
  { key: 'clases', label: 'Clases', hint: 'Clases, tareas y certificados', icon: 'book-open' },
  { key: 'servicio', label: 'Turnos y colectivo', hint: 'Tus turnos de servicio y el colectivo', icon: 'truck' },
  { key: 'seguimiento', label: 'Seguimiento', hint: 'A quién escribir o visitar, y ausencias', icon: 'user-check' },
  { key: 'equipo', label: 'Avisos del equipo', hint: 'Informes, pedidos al pastor y otros avisos', icon: 'bell' },
] as const;
export type NotifKey = (typeof NOTIF_GROUPS)[number]['key'] | 'todo' | 'sin_numero';

export async function myNotifOff(): Promise<string[]> {
  const { data, error } = await supabase.rpc('my_notif_off');
  if (error) throw error;
  return Array.isArray(data) ? (data as string[]) : [];
}
export async function setNotifOff(off: string[]): Promise<void> {
  const { error } = await supabase.rpc('set_notif_off', { p_off: off });
  if (error) throw error;
  syncAppBadge();
}

// ---------- Número en el ícono ----------
let busy = false;
/** Pone en el ícono de la app el número de cosas pendientes (avisos y mensajes sin leer). */
export async function syncAppBadge(): Promise<void> {
  if (Platform.OS === 'web' || busy) return;
  busy = true;
  try {
    const { data, error } = await supabase.rpc('my_badge');
    if (!error) await Notifications.setBadgeCountAsync(Math.max(0, Number(data ?? 0)));
  } catch { /* sin señal o sin permiso: queda el de antes */ }
  finally { busy = false; }
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Se leyó algo (un chat, un aviso): el número se actualiza en un ratito. */
export function badgeSoon() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; syncAppBadge(); }, 1500);
}

/** Mantiene el número al día: al abrir, al salir de la app y cada tanto. */
export function startAppBadge(): () => void {
  if (Platform.OS === 'web') return () => undefined;
  syncAppBadge();
  const sub = AppState.addEventListener('change', (s) => { if (s === 'active' || s === 'background') syncAppBadge(); });
  const every = setInterval(syncAppBadge, 120000);
  return () => { sub.remove(); clearInterval(every); };
}
