// Los colores elegidos a mano para resaltar: se recuerdan los últimos 4 para tenerlos a un toque.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isCustomColor } from './bibleLook';

const KEY = 'lamies.biblia.colores';
const MAX = 4;

export async function loadRecentColors(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? (list as unknown[]).filter((c): c is string => typeof c === "string" && isCustomColor(c)).slice(0, MAX) : [];
  } catch { return []; }
}

/** Pone el color primero en la lista (sin repetir) y la guarda. */
export function addRecentColor(list: string[], color: string): string[] {
  const next = [color, ...list.filter((c) => c !== color)].slice(0, MAX);
  AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => undefined);
  return next;
}
