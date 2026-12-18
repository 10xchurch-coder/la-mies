import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { createClient } from '@supabase/supabase-js';
import { LargeSecureStore } from './secureStore';
import { makeOfflineFetch, setOfflineUser, setTokenGetter } from './netFetch';
import { tx } from './i18n';

// Los dos valores públicos de Supabase se pegan en app.json → expo.extra
// (supabaseUrl y supabaseAnonKey). Así viajan con la app cuando se compila en la nube.
const extra = (Constants.expoConfig?.extra ?? {}) as { supabaseUrl?: string; supabaseAnonKey?: string };
const pick = (v?: string) => (v && !v.startsWith('PEGAR_ACA') ? v : undefined);
const url = pick(process.env.EXPO_PUBLIC_SUPABASE_URL) ?? pick(extra.supabaseUrl);
const anonKey = pick(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY) ?? pick(extra.supabaseAnonKey);

export const supabaseConfigured = Boolean(url && anonKey);

export const supabase = createClient(url ?? 'https://falta-configurar.invalid', anonKey ?? 'falta-configurar', {
  auth: {
    // En el teléfono la sesión va cifrada; en la web usa el almacenamiento del navegador.
    storage: Platform.OS === 'web' ? undefined : new LargeSecureStore(),
    autoRefreshToken: true,
    persistSession: true,
    // En la web, el link del correo (confirmar cuenta, cambiar contraseña) trae la sesión en la dirección.
    detectSessionInUrl: Platform.OS === 'web',
  },
  // Sin señal, las pantallas se abren con lo último guardado y la asistencia se anota para subir después.
  global: url && anonKey ? { fetch: makeOfflineFetch(url, anonKey) } : undefined,
});
setTokenGetter(async () => (await supabase.auth.getSession()).data.session?.access_token ?? null);
// Lo guardado en el teléfono es de una sola cuenta: se borra al cerrar sesión o al entrar con otra.
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT') setOfflineUser(null).catch(() => undefined);
  else if (session?.user.id && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) setOfflineUser(session.user.id).catch(() => undefined);
});

// Renueva el token solo mientras la app está en primer plano (en la web lo hace el navegador solo).
// Hay que arrancarlo también al abrir la app: el aviso de "volvió al frente" no llega en el primer arranque,
// y sin esto la sesión vencía a la hora de uso y la app pedía los datos como si no hubiera nadie conectado.
if (Platform.OS !== 'web') {
  if (AppState.currentState === 'active') supabase.auth.startAutoRefresh();
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Quién soy, sin ir al servidor: sale de la sesión guardada en el teléfono.
 *  `auth.getUser()` le pregunta al servidor cada vez (unos 300 ms antes de cada lectura, y sin señal falla).
 *  La base igual revisa quién soy en cada pedido; esto es solo para saber mi id. Misma forma que `getUser()`. */
export async function localUser(): Promise<{ data: { user: { id: string } | null } }> {
  try {
    const { data } = await supabase.auth.getSession();
    return { data: { user: data.session?.user ? { id: data.session.user.id } : null } };
  } catch {
    return { data: { user: null } };
  }
}

/** Mensaje legible para mostrar en pantalla. */
export function errorMessage(e: unknown): string {
  if (!e) return tx('Error desconocido');
  if (typeof e === 'string') return e;
  const any = e as { message?: string; error_description?: string };
  const m = any.message ?? any.error_description ?? tx('Error');
  if (/invalid login credentials/i.test(m)) return tx('Correo o contraseña incorrectos');
  if (/email not confirmed/i.test(m)) return tx('Primero confirmá tu correo (mirá tu bandeja de entrada)');
  if (/network request failed|failed to fetch|load failed|networkerror/i.test(m)) return tx('Sin conexión. Esto necesita internet: probá de nuevo cuando tengas señal.');
  if (/already registered/i.test(m)) return tx('Ese correo ya tiene cuenta. Iniciá sesión.');
  if (/password should be at least/i.test(m)) return tx('La contraseña tiene que tener al menos 10 caracteres');
  if (/weak password|password is too weak|known to be weak/i.test(m)) return tx('Esa contraseña es muy fácil de adivinar. Usá letras, números y más de 10 caracteres.');
  if (/invalid totp code|invalid code|code has expired/i.test(m)) return tx('Código incorrecto o vencido. Mirá el nuevo código en tu app de autenticación.');
  if (/aal2|mfa/i.test(m) && /required/i.test(m)) return tx('Falta el código de verificación en dos pasos.');
  if (/rate limit|too many requests/i.test(m)) return tx('Demasiados intentos. Esperá unos minutos y probá de nuevo.');
  return m;
}

/**
 * Nombre único para un canal de tiempo real que escucha cambios de la base (postgres_changes).
 * Si dos pantallas (o la misma, al volver rápido) piden el mismo nombre, supabase devuelve el canal que ya
 * estaba suscripto y agregarle escuchas da error ("cannot add postgres_changes callbacks after subscribe").
 * No usar para presencia ni para mensajes entre teléfonos: ahí el nombre tiene que ser igual para todos.
 */
export const uniqueChannel = (name: string) => `${name}-${Math.random().toString(36).slice(2, 10)}`;
