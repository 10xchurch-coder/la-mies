// La Biblia dentro de la app: versiones disponibles, libros, referencias y cómo se arma el texto para compartir.
// Sin nada de la app ni de la base, para poder probarse sola.
import { BOOKS, planDayChapters, planDays, type PlanId } from './biblePlan';
import { RV1909, type BookText } from './bibleData';
import { EN_BOOKS, KJV, RVG, loadKjvBook, loadRvgBook } from './bibleStudyData';
import { getLang, tx } from './i18n';
import { OPEN_BIBLE, allowedOf, cleanBibleConfig, pickVersion, type BibleChurchConfig } from './bibleChurch';

export type BibleVersionId = 'rv1909' | 'rvg' | 'kjv';

export type BibleVersion = {
  id: BibleVersionId;
  /** Nombre completo, para el encabezado. */
  name: string;
  /** Sigla que va al final de lo que se comparte: "Juan 3:16 (RV1909)". */
  short: string;
  /** Aviso de derechos que se muestra al pie del capítulo. */
  notice: string;
  books: (() => BookText)[];
  /** Idioma del texto. Si falta, es español. */
  lang?: 'es' | 'en';
  /** Nombres de los libros en el idioma de la versión. Si faltan, van los de siempre (en español). */
  bookNames?: string[];
  /**
   * Si está, hay que pedir cada libro antes de leerlo (ver ensureBook): hasta entonces `books[i]()` devuelve [].
   * Es para que en la web el texto se baje recién cuando se abre, y la app no tarde más en arrancar.
   */
  load?: (book: number) => Promise<void>;
};

/** Las versiones que ya están en la app. Las demás se suman acá cuando haya permiso y texto. */
export const VERSIONS: BibleVersion[] = [
  { id: 'rv1909', get name() { return tx('Reina-Valera 1909'); }, get short() { return tx('RV1909'); }, notice: 'Reina-Valera 1909 · Dominio público', books: RV1909 },
  { id: 'rvg', get name() { return tx('Reina Valera Gómez'); }, short: 'RVG', get notice() { return tx('Reina Valera Gómez · Usada con permiso'); }, books: RVG, load: loadRvgBook },
  { id: 'kjv', get name() { return tx('King James Version (inglés)'); }, short: 'KJV', notice: 'King James Version · Dominio público', books: KJV, lang: 'en', bookNames: EN_BOOKS, load: loadKjvBook },
];

export const DEFAULT_VERSION: BibleVersionId = 'rv1909';

/** Versiones que se están preparando: se muestran como "Próximamente" (no se pueden elegir todavía). */
export const COMING_VERSIONS: { id: string; name: string; short: string }[] = [
  { id: 'rv1960', name: 'Reina-Valera 1960', short: 'RV1960' },
];

// ---- Lo que permite la iglesia (ver lib/bibleChurch). La app lo carga al entrar y cada vez que el pastor lo cambia. ----
let churchBible: BibleChurchConfig = OPEN_BIBLE;
/** Guarda qué versiones permite la iglesia de esta persona. Con null vuelve a "todas". */
export function setChurchBible(raw: unknown): void {
  churchBible = cleanBibleConfig(raw, VERSIONS.map((v) => v.id));
}
export const getChurchBible = (): BibleChurchConfig => churchBible;
/** Las versiones que se pueden elegir en esta iglesia. Todos los botones para elegir versión salen de acá. */
export const allowedVersions = (): BibleVersion[] => allowedOf(VERSIONS, churchBible);
/** ¿Hay más de una para elegir? Si no, no se muestran los botones de versión ni "comparar". */
export const canChooseVersion = (): boolean => allowedVersions().length > 1;

/**
 * La versión pedida, siempre una que la iglesia permite. Si la persona todavía no eligió ninguna, va la del idioma de la app
 * (King James en inglés) si la iglesia la permite; si no, la que la iglesia puso de inicio. Lo mismo si tenía una que ya no se permite.
 */
export function versionOf(id: string | undefined): BibleVersion {
  return pickVersion(VERSIONS, churchBible, VERSIONS.some((v) => v.id === id) ? id : undefined, getLang());
}

export const OT_COUNT = 39;
/** El nombre del libro en el idioma de la app ("Juan" / "John"). */
export const bookName = (i: number): string => (getLang() === 'en' ? EN_BOOKS[i] : undefined) ?? BOOKS[i]?.[0] ?? '';
export const chaptersIn = (i: number): number => BOOKS[i]?.[1] ?? 0;
/** El nombre del libro como lo dice esa versión ("John" en la King James, "Juan" en las demás). */
export const bookNameIn = (version: BibleVersion, i: number): string => version.bookNames?.[i] ?? bookName(i);

/** Sin tildes, mayúsculas ni espacios de más, para comparar nombres. */
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const BY_NAME = new Map(BOOKS.map((b, i) => [plain(b[0]), i]));
// En los planes con un salmo por día, la lectura dice "Salmo 5" (en singular).
BY_NAME.set('salmo', BOOKS.findIndex((b) => b[0] === 'Salmos'));
// También por su nombre en inglés ("John"), para que una cita armada con la app en inglés se siga entendiendo.
EN_BOOKS.forEach((name, i) => { if (!BY_NAME.has(plain(name))) BY_NAME.set(plain(name), i); });
BY_NAME.set('psalm', BOOKS.findIndex((b) => b[0] === 'Salmos'));

/** Posición del libro por su nombre ("Juan", "1 Corintios", "genesis"), o -1. */
export function findBook(name: string): number {
  return BY_NAME.get(plain(name)) ?? -1;
}

/** Deja listo un libro de esa versión para leerlo. En la RV1909 no hace nada (ya viene cargada). Nunca falla: si no se pudo, el libro queda vacío. */
export async function ensureBook(version: BibleVersion, book: number): Promise<void> {
  if (!version.load || !Number.isInteger(book) || book < 0 || book >= BOOKS.length) return;
  try { await version.load(book); } catch { /* sin conexión en la web: se reintenta la próxima vez que se pida */ }
}
/** Lo mismo para varios libros a la vez. */
export async function ensureBooks(version: BibleVersion, books: Iterable<number>): Promise<void> {
  if (!version.load) return;
  await Promise.all([...new Set(books)].map((b) => ensureBook(version, b)));
}

/** Los versículos de un capítulo. Devuelve [] si el libro o el capítulo no existen (o si el libro todavía no se pidió, ver ensureBook). */
export function chapterText(version: BibleVersion, book: number, chapter: number): string[] {
  if (book < 0 || book >= BOOKS.length || chapter < 1 || chapter > chaptersIn(book)) return [];
  return version.books[book]()[chapter - 1] ?? [];
}

/**
 * Dónde abrir la Biblia para una lectura del plan: "Génesis 1–4" -> Génesis 1; "Judas" -> Judas 1;
 * "Génesis 50; Éxodo 1–2" -> Génesis 50; "Hechos 3 · Salmo 5 · Proverbios 3" -> Hechos 3. null si no se entiende.
 */
export function parseReading(text: string): { book: number; chapter: number } | null {
  const first = (text ?? '').split(/[;·]/)[0].trim();
  if (!first) return null;
  const whole = findBook(first);
  if (whole >= 0) return { book: whole, chapter: 1 };
  const m = first.match(/^(.+?)\s+(\d+)(?:\s*[–-]\s*\d+)?$/);
  if (!m) return null;
  const book = findBook(m[1]);
  const chapter = Number(m[2]);
  if (book < 0 || chapter < 1 || chapter > chaptersIn(book)) return null;
  return { book, chapter };
}

/** Los versículos tocados, ordenados, como "16", "16–18" o "1, 3–5". */
export function verseSpan(verses: number[]): string {
  const v = [...new Set(verses)].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < v.length) {
    let j = i;
    while (j + 1 < v.length && v[j + 1] === v[j] + 1) j++;
    parts.push(i === j ? `${v[i]}` : j === i + 1 ? `${v[i]}, ${v[j]}` : `${v[i]}–${v[j]}`);
    i = j + 1;
  }
  return parts.join(', ');
}

/** El texto para copiar o mandar por WhatsApp: los versículos completos, y abajo la cita. */
export function shareVerses(version: BibleVersion, book: number, chapter: number, verses: number[]): string {
  const text = chapterText(version, book, chapter);
  const v = [...new Set(verses)].filter((n) => n >= 1 && n <= text.length).sort((a, b) => a - b);
  if (!v.length) return '';
  const body = v.length === 1 ? text[v[0] - 1] : v.map((n) => `${n} ${text[n - 1]}`).join(' ');
  const single = BOOKS[book][1] === 1;
  const name = bookNameIn(version, book);
  const ref = single ? `${name} ${verseSpan(v)}` : `${name} ${chapter}:${verseSpan(v)}`;
  return `“${body}”\n— ${ref} (${version.short})`;
}

/** El enlace a un versículo: abre ese lugar en la app (o, si la persona no tiene cuenta, una página que lo explica). */
export function verseLink(webUrl: string, version: BibleVersion, book: number, chapter: number, verse: number): string {
  return `${webUrl}/verso?libro=${book}&cap=${chapter}&ver=${verse}&v=${version.id}`;
}

/** El capítulo anterior (-1) o siguiente (+1), pasando de un libro al otro. null al principio o al final de la Biblia. */
export function neighbor(book: number, chapter: number, dir: 1 | -1): { book: number; chapter: number } | null {
  if (dir === 1) {
    if (chapter < chaptersIn(book)) return { book, chapter: chapter + 1 };
    return book + 1 < BOOKS.length ? { book: book + 1, chapter: 1 } : null;
  }
  if (chapter > 1) return { book, chapter: chapter - 1 };
  return book > 0 ? { book: book - 1, chapter: chaptersIn(book - 1) } : null;
}

/** Los números que llegan por la dirección de la pantalla, ya revisados. */
export function cleanPlace(libro: unknown, cap: unknown): { book: number; chapter: number } | null {
  const book = Number(libro);
  const chapter = Number(cap ?? 1);
  if (!Number.isInteger(book) || book < 0 || book >= BOOKS.length) return null;
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > chaptersIn(book)) return null;
  return { book, chapter };
}

// ---- Marcar solo lo leído en el plan de lectura ----

/** Cómo se anota un capítulo leído: "42:3" = Juan 3 (libro 42, capítulo 3). */
export const chapterKey = (book: number, chapter: number): string => `${book}:${chapter}`;

const dayMap: Partial<Record<PlanId, Map<string, number[]>>> = {};
/** Para cada capítulo, los días del plan en que toca leerlo. */
function daysByChapter(plan: PlanId): Map<string, number[]> {
  const hit = dayMap[plan];
  if (hit) return hit;
  const m = new Map<string, number[]>();
  for (let d = 0; d < planDays(plan); d++) {
    for (const c of planDayChapters(plan, d)) {
      const k = chapterKey(findBook(c.book), c.ch);
      m.set(k, [...(m.get(k) ?? []), d]);
    }
  }
  return (dayMap[plan] = m);
}

/** Los días del plan en que toca leer este capítulo ([] si no es parte del plan). */
export function chapterDays(plan: PlanId, book: number, chapter: number): number[] {
  return daysByChapter(plan).get(chapterKey(book, chapter)) ?? [];
}

/**
 * Al leer un capítulo: los días del plan que con eso quedan completos, o sea que ya se leyeron todos sus capítulos
 * y todavía no estaban tildados. Solo mira los días de ese capítulo, así un día que la persona destildó a mano
 * no se vuelve a tildar solo al leer otra cosa.
 */
export function daysCompletedBy(plan: PlanId, book: number, chapter: number, read: ReadonlySet<string>, done: readonly number[]): number[] {
  const have = new Set(done);
  return chapterDays(plan, book, chapter).filter((d) =>
    !have.has(d) && planDayChapters(plan, d).every((c) => read.has(chapterKey(findBook(c.book), c.ch))));
}
