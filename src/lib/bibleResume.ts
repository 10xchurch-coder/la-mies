// Volver a la Biblia donde se dejó: si la app se cerró con la Biblia abierta, al abrirla de nuevo
// va directo a la Biblia, al mismo capítulo y a la misma altura de la pantalla.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'lamies.biblia.abierta';
/** Pasado este tiempo, la app vuelve a abrir en Iglesia como siempre. */
const MAX_AGE = 24 * 60 * 60 * 1000;

export type BibleResume = { open: boolean; book: number; chapter: number; y: number; at: number };

let mem: BibleResume | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function write() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    if (mem) AsyncStorage.setItem(KEY, JSON.stringify(mem)).catch(() => undefined);
  }, 600);
}

export function cleanResume(raw: unknown): BibleResume | null {
  const r = raw as Partial<BibleResume> | null;
  if (!r || typeof r !== 'object') return null;
  if (!Number.isInteger(r.book) || r.book! < 0 || r.book! > 65 || !Number.isInteger(r.chapter) || r.chapter! < 1) return null;
  return { open: r.open === true, book: r.book!, chapter: r.chapter!, y: typeof r.y === 'number' && r.y > 0 ? Math.round(r.y) : 0, at: typeof r.at === 'number' ? r.at : 0 };
}

let loaded = false;
export async function loadResume(): Promise<BibleResume | null> {
  if (loaded || mem) return mem;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!mem) mem = raw ? cleanResume(JSON.parse(raw)) : null;
  } catch { /* sin dato */ }
  loaded = true;
  return mem;
}

/** ¿Hay que abrir la Biblia al arrancar? Solo si quedó abierta hace menos de un día. */
export function shouldReopen(r: BibleResume | null, now = Date.now()): boolean {
  return !!r && r.open && now - r.at < MAX_AGE;
}

/** La Biblia está a la vista (true) o la persona se fue a otra pantalla (false). */
export function setBibleOpen(open: boolean, book: number, chapter: number) {
  const same = mem && mem.book === book && mem.chapter === chapter;
  mem = { open, book, chapter, y: same ? mem!.y : 0, at: Date.now() };
  write();
}

/** Hasta dónde bajó en el capítulo. */
export function setBibleScroll(book: number, chapter: number, y: number) {
  mem = { open: mem?.open ?? true, book, chapter, y: Math.max(0, Math.round(y)), at: Date.now() };
  write();
}

/** Lo que bajó en este capítulo la última vez (0 si era otro capítulo). */
export function savedScroll(book: number, chapter: number): number {
  return mem && mem.book === book && mem.chapter === chapter ? mem.y : 0;
}

/** Lo ya leído (sin esperar), o undefined si todavía no se leyó. */
export function peekResume(): BibleResume | null | undefined {
  return loaded ? mem : undefined;
}

// Se abre una sola vez por arranque: después, volver al inicio va a Iglesia como siempre.
let checked = false;
export function firstLaunchCheck(): boolean {
  if (checked) return false;
  checked = true;
  return true;
}
