// Repite algo cada tanto SOLO mientras la pantalla está a la vista y la app en primer plano.
// (Las pestañas y las pantallas de atrás siguen "vivas": con un reloj común seguían pidiendo
// datos sin que nadie las mire, gastando batería, datos del teléfono y trabajo del servidor.)
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from 'expo-router';

export function useFocusedInterval(fn: () => void, everyMs: number, on = true) {
  const focused = useIsFocused();
  const ref = useRef(fn);
  ref.current = fn;
  const wasAway = useRef(false);
  useEffect(() => {
    if (!on) return;
    if (!focused) { wasAway.current = true; return; }
    // Al volver a la pantalla se pone al día en el momento.
    if (wasAway.current) { wasAway.current = false; ref.current(); }
    let id: ReturnType<typeof setInterval> | null = null;
    const start = () => { if (!id) id = setInterval(() => ref.current(), everyMs); };
    const stop = () => { if (id) { clearInterval(id); id = null; } };
    if (AppState.currentState !== 'background') start();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') start(); else if (s === 'background') stop(); });
    return () => { stop(); sub.remove(); };
  }, [on, focused, everyMs]);
}
