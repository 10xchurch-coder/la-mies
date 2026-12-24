// El cuaderno: la Biblia como un libro donde se escribe encima y al costado del texto (tablets y compu).
// La página mide siempre 800 de ancho "de papel"; en cada pantalla se agranda o achica entera, así lo escrito queda
// sobre las mismas palabras en el iPad, en la compu o al girar la tablet.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { InkStroke, Lay } from '@/lib/inkPath';

export const PAGINA = 800;
export const BORDE = 48; // margen de la página a la izquierda (y a la derecha, además del margen para escribir)
export const KEY = 'lamies.cuaderno.lay';

export const LETRAS = [{ f: 16, id: 'muychica' }, { f: 18, id: 'chica' }, { f: 21, id: 'mediana' }, { f: 25, id: 'grande' }] as const;
export const RENGLONES = [{ lh: 1.5, id: 'normal' }, { lh: 1.9, id: 'amplio' }, { lh: 2.6, id: 'muy' }] as const;
export const MARGENES = [{ m: 0, id: 'sin' }, { m: 150, id: 'angosto' }, { m: 260, id: 'ancho' }] as const;
export const FINALES = [{ e: 200, id: 'poco' }, { e: 500, id: 'medio' }, { e: 1000, id: 'mucho' }] as const;

export const DEFAULT_LAY = (v: string): Lay => ({ v, f: 21, lh: 1.9, m: 150, e: 500, fo: 'lora' });

export function cleanLay(o: unknown, v: string): Lay {
  const x = (o ?? {}) as Partial<Lay>;
  const d = DEFAULT_LAY(v);
  return {
    v: typeof x.v === 'string' && x.v ? x.v : d.v,
    f: LETRAS.some((l) => l.f === x.f) ? (x.f as number) : d.f,
    lh: RENGLONES.some((l) => l.lh === x.lh) ? (x.lh as number) : d.lh,
    m: MARGENES.some((l) => l.m === x.m) ? (x.m as number) : d.m,
    e: FINALES.some((l) => l.e === x.e) ? (x.e as number) : d.e,
    pw: typeof x.pw === 'number' && x.pw > 200 ? Math.round(x.pw) : undefined,
    fo: typeof x.fo === 'string' && x.fo ? x.fo : 'lora',
  };
}
export async function loadLay(v: string): Promise<Lay> {
  try { const r = await AsyncStorage.getItem(KEY); return r ? cleanLay(JSON.parse(r), v) : DEFAULT_LAY(v); } catch { return DEFAULT_LAY(v); }
}
export function saveLay(l: Lay) { AsyncStorage.setItem(KEY, JSON.stringify(l)).catch(() => undefined); }

/** ¿El borrador toca este trazo? (algún punto a menos de r) */
export function touches(s: InkStroke, x: number, y: number, r: number): boolean {
  const r2 = r * r;
  for (let i = 0; i < s.p.length; i += 2) {
    const dx = s.p[i] - x, dy = s.p[i + 1] - y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}
