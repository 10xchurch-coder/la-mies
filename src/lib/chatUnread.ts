// El numerito azul en el botón "Chat" de abajo: cuántos mensajes del chat de la iglesia no leí todavía.
// Se actualiza al momento cuando llega un mensaje (tiempo real), al volver a la app y cada tanto por si se cortó la señal.
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { supabase, uniqueChannel } from './supabase';

let count = 0;
const listeners = new Set<(n: number) => void>();
const emit = (n: number) => { count = n; listeners.forEach((l) => l(n)); };

// Mientras el chat de la iglesia está en pantalla, no hay nada "sin leer".
let viewing = false;
export function setChurchChatViewing(v: boolean) {
  viewing = v;
  if (v) emit(0);
  else setTimeout(refreshChatUnread, 1500); // al salir, se cuenta de nuevo (ya con lo leído guardado)
}

let busy = false;
export async function refreshChatUnread(): Promise<void> {
  if (viewing) { emit(0); return; }
  if (busy) return;
  busy = true;
  try {
    const { data, error } = await supabase.rpc('chat_church_unread');
    if (!error) emit(viewing ? 0 : Math.max(0, Number(data ?? 0)));
  } catch { /* sin señal: queda el número de antes */ }
  finally { busy = false; }
}

/** Se abrió el chat de la iglesia: el número se va enseguida (la base ya lo marcó leído). */
export function clearChatUnread() { emit(0); }

/** Texto del numerito: nada si es 0, "99+" si son muchos. */
export const unreadLabel = (n: number): string | undefined => (n <= 0 ? undefined : n > 99 ? '99+' : String(n));

/** Mantiene el número al día mientras la barra de abajo está en pantalla. */
export function useChatUnread(churchId: string | null | undefined, enabled: boolean): number {
  const [n, setN] = useState(count);
  useEffect(() => { listeners.add(setN); setN(count); return () => { listeners.delete(setN); }; }, []);
  useEffect(() => {
    if (!churchId || !enabled) { emit(0); return; }
    refreshChatUnread();
    let t: ReturnType<typeof setTimeout> | null = null;
    // Si llegan varios juntos, se cuenta una sola vez.
    const soon = () => { if (t) clearTimeout(t); t = setTimeout(refreshChatUnread, 800); };
    const ch = supabase
      .channel(uniqueChannel(`unread-church-${churchId}`))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'church_chat_messages', filter: `church_id=eq.${churchId}` }, soon)
      .subscribe();
    const every = setInterval(refreshChatUnread, 60000);
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') refreshChatUnread(); });
    return () => {
      if (t) clearTimeout(t);
      clearInterval(every);
      app.remove();
      supabase.removeChannel(ch);
    };
  }, [churchId, enabled]);
  return n;
}
