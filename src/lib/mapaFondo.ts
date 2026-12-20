// El fondo de los mapas bíblicos (Mapa y Viajes): relieve, mapa físico, satélite o ciudades de hoy.
// Se guarda en el aparato y vale para los dos mapas.
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { MapType } from '@/components/map';
import { tx } from '@/lib/i18n';

export type Fondo = 'relieve' | 'fisico' | 'satelite' | 'calles';
const KEY = 'lamies.mapaFondo';
let current: Fondo = 'relieve';
let loaded = false;
const subs = new Set<(f: Fondo) => void>();

/** Los fondos que hay en este aparato (el físico es solo de la web y la computadora). */
export function fondos(): { id: Fondo; label: string }[] {
  return [
    // En el iPhone no hay mapa de relieve: el más parecido es el "simple" (claro, sin nombres de comercios).
    { id: 'relieve', label: Platform.OS === 'ios' ? tx('Simple') : tx('Relieve') },
    ...(Platform.OS === 'web' ? [{ id: 'fisico' as Fondo, label: tx('Físico') }] : []),
    { id: 'satelite', label: tx('Satélite') },
    { id: 'calles', label: tx('Ciudades de hoy') },
  ];
}

/** Lo que va en el <MapView>: el tipo de mapa y, en la web, el fondo físico. */
export function fondoProps(f: Fondo): { mapType: MapType } {
  if (f === 'satelite') return { mapType: 'satellite' };
  if (f === 'calles') return { mapType: 'standard' };
  if (f === 'fisico' && Platform.OS === 'web') return { mapType: 'terrain', webTiles: 'physical' } as { mapType: MapType };
  return { mapType: Platform.OS === 'ios' ? 'mutedStandard' : 'terrain' };
}

export function useMapaFondo(): [Fondo, (f: Fondo) => void] {
  const [f, setF] = useState<Fondo>(current);
  useEffect(() => {
    subs.add(setF);
    if (!loaded) {
      loaded = true;
      AsyncStorage.getItem(KEY).then((v) => {
        if (v && fondos().some((x) => x.id === v)) { current = v as Fondo; subs.forEach((s) => s(current)); }
      }).catch(() => undefined);
    }
    return () => { subs.delete(setF); };
  }, []);
  const set = (n: Fondo) => {
    current = n;
    subs.forEach((s) => s(n));
    AsyncStorage.setItem(KEY, n).catch(() => undefined);
  };
  return [f, set];
}
