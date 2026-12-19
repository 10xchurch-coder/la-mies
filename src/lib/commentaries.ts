// Comentarios bíblicos clásicos de dominio público: Matthew Henry, Jamieson-Fausset-Brown y John Gill.
// En inglés van con la King James. Las traducciones al español se suman en comentarios/es/<autor>/ cuando estén.
// Los archivos están en la web de la app (uno por autor, libro y capítulo) y se piden solo cuando se abren.
import { Platform } from 'react-native';
import { WEB_URL } from './share';
import { tx } from './i18n';

export type CommentaryId = 'mh' | 'jfb' | 'gill';
export type Commentary = { id: CommentaryId; name: string; short: string; years: string; about: () => string };
export const COMMENTARIES: Commentary[] = [
  { id: 'mh', name: 'Matthew Henry', short: 'Henry', years: '1706–1721', about: () => tx('Devocional y práctico: explica cada pasaje y lo aplica a la vida.') },
  { id: 'jfb', name: 'Jamieson, Fausset y Brown', short: 'JFB', years: '1871', about: () => tx('Corto y claro: explica palabras, lugares y costumbres, versículo por versículo.') },
  { id: 'gill', name: 'John Gill', short: 'Gill', years: '1746–1763', about: () => tx('Pastor bautista. El más detallado: idiomas originales y escritos judíos antiguos.') },
];
/** Qué comentarios ya están traducidos al español (se van sumando). */
export const SPANISH_READY: CommentaryId[] = [];

/** [desde, hasta, texto]. desde = 0: introducción del capítulo. */
export type CommentaryEntry = [number, number, string];

const base = () => (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.pathname.startsWith('/la-mies') ? '/la-mies' : Platform.OS === 'web' ? '' : WEB_URL);
const cache = new Map<string, Promise<CommentaryEntry[]>>();

export function loadCommentary(id: CommentaryId, lang: 'en' | 'es', book: number, chapter: number): Promise<CommentaryEntry[]> {
  const key = `${lang}/${id}/${book}/${chapter}`;
  let p = cache.get(key);
  if (!p) {
    p = fetch(`${base()}/comentarios/${key}.json`)
      .then((r) => (r.ok ? r.json() : { e: [] }))
      .then((d: { e?: CommentaryEntry[] }) => (Array.isArray(d.e) ? d.e : []))
      .catch((e) => { cache.delete(key); throw e; });
    cache.set(key, p);
  }
  return p;
}

/** Las partes que hablan de alguno de estos versículos (o todo el capítulo si no se eligió ninguno). */
export function entriesFor(all: CommentaryEntry[], verses: number[]): CommentaryEntry[] {
  if (!verses.length) return all;
  const lo = Math.min(...verses), hi = Math.max(...verses);
  return all.filter(([a, b]) => a > 0 && a <= hi && (b || a) >= lo);
}

/** Separa el texto en párrafos y, dentro de cada uno, las partes en **negrita**. */
export function paragraphs(text: string): { bold: boolean; t: string }[][] {
  return text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    .map((p) => p.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) => (t.startsWith('**') && t.endsWith('**') ? { bold: true, t: t.slice(2, -2) } : { bold: false, t })));
}
