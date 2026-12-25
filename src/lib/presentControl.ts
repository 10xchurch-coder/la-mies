// Modo presentación: qué aparatos manejan la pantalla. Solo 1 o 2 por iglesia ("aparatos de control");
// los demás ven la letra como vista de escenario y no pueden cambiar nada.
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

const KEY = 'lamies.device.id';
let cached: string | null = null;

/** Un número fijo para este aparato (se guarda en el aparato; no cambia al cerrar sesión). */
export async function deviceId(): Promise<string> {
  if (cached) return cached;
  let id = await AsyncStorage.getItem(KEY).catch(() => null);
  if (!id) {
    id = `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    await AsyncStorage.setItem(KEY, id).catch(() => undefined);
  }
  cached = id;
  return id;
}

/** Un nombre para reconocer el aparato en la lista ("Mac", "iPad", "Android"). */
export function deviceKind(): string {
  if (Platform.OS === 'ios') return (Platform as { isPad?: boolean }).isPad ? 'iPad' : 'iPhone';
  if (Platform.OS === 'android') return 'Android';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/iPad|Macintosh.*Mobile/i.test(ua)) return 'iPad';
  if (/Mac/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Android/i.test(ua)) return 'Android';
  return 'Computadora';
}

export type Controller = { device_id: string; device_name: string };

/** ¿Este aparato maneja la pantalla? `unknown` mientras se pregunta. */
export function usePresentControl() {
  const [me, setMe] = useState<string | null>(null);
  const [list, setList] = useState<Controller[] | null>(null);
  const load = useCallback(async () => {
    const id = await deviceId();
    setMe(id);
    const { data, error } = await supabase.from('present_controllers').select('device_id, device_name').order('created_at');
    setList(error ? [] : ((data ?? []) as Controller[]));
  }, []);
  useEffect(() => { load(); }, [load]);
  const isCtrl = !!me && !!list?.some((c) => c.device_id === me);
  /** Pide manejar desde este aparato. Si ya hay 2, devuelve cuáles son (para elegir a cuál reemplazar). */
  const take = useCallback(async (name: string, replace?: string): Promise<{ ok: boolean; current?: Controller[]; error?: string }> => {
    const id = await deviceId();
    const { data, error } = await supabase.rpc('present_control_take', { p_device: id, p_name: name, p_replace: replace ?? null });
    if (error) return { ok: false, error: error.message };
    const r = data as { ok: boolean; current?: Controller[] };
    await load();
    return r;
  }, [load]);
  const release = useCallback(async (device?: string) => {
    const id = device ?? (await deviceId());
    await supabase.rpc('present_control_release', { p_device: id });
    await load();
  }, [load]);
  return { me, list, isCtrl, ready: list !== null, take, release, reload: load };
}
