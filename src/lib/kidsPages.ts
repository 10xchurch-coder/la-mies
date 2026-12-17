// Las páginas de cada libro de Abi y Tito, como imágenes, para leerlo adentro de la app.
// Las arma el workflow "Páginas de los libros" y quedan en la rama "libros" del repositorio.
import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE = 'https://raw.githubusercontent.com/10xchurch-coder/la-mies/libros/';
const KEY = 'lamies.libros.indice';

export type KidsPagesIndex = Record<string, { pages: number; ratio: number }>;

export const pageUrl = (bookId: string, n: number) => `${BASE}${bookId}/${String(n).padStart(2, '0')}.jpg`;

/** Cuántas páginas tiene cada libro. Si no hay internet, usa lo último que se guardó en el teléfono. */
export async function kidsPagesIndex(): Promise<KidsPagesIndex> {
  try {
    const res = await fetch(`${BASE}index.json`);
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as KidsPagesIndex;
    AsyncStorage.setItem(KEY, JSON.stringify(data)).catch(() => undefined);
    return data;
  } catch {
    try { return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') as KidsPagesIndex; } catch { return {}; }
  }
}

const markKey = (id: string) => `lamies.libros.pagina.${id}`;
/** La página donde quedó (para seguir leyendo la próxima vez). */
export async function lastPage(id: string): Promise<number> {
  try { return Math.max(1, Number(await AsyncStorage.getItem(markKey(id))) || 1); } catch { return 1; }
}
export function savePage(id: string, n: number): void {
  AsyncStorage.setItem(markKey(id), String(n)).catch(() => undefined);
}
