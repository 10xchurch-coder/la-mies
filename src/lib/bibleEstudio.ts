// La Biblia de estudio por colores: cada tema (seguridad eterna, bautismo, infierno…) tiene su color y su ícono,
// y cada pasaje del tema lleva una nota corta. Sirve para evangelizar (los seis colores del evangelio, en orden)
// y para discipular (los diez temas para crecer).
// Los datos salen de content/biblia-estudio/ con scripts/bible-study-build.py, que revisa cada cita contra la Reina Valera Gómez.
// Van por libro, capítulo y versículo: se ven en la Gómez y en la King James (cuentan igual los versículos);
// en la RV1909 se esconden en los pocos capítulos donde los números cambian.
// Sin nada de la app ni de la base, para poder probarse sola.
import { getLang } from './i18n';
import { blend } from './bibleLook';

export type StudyGroup = 'evangelio' | 'crecer';
export type StudyTopic = { id: string; grupo: StudyGroup; nombre: string; corto: string; en: string; icono: string; color: string; resumen: string };
/** Un pasaje de un tema: libro, capítulo, del versículo `v` al `e` (si falta, uno solo). `k`: esencial. `q`: pasaje que suelen preguntar. */
export type StudyPassage = { t: string; b: number; c: number; v: number; e?: number; n: string; k?: 1; q?: 1 };
type StudyData = { temas: StudyTopic[]; pasajes: StudyPassage[] };

let data: StudyData | null = null;
function load(): StudyData {
  if (!data) data = require('../data/bible/estudio.json') as StudyData;
  return data;
}

/** Los temas, en orden: primero los seis del evangelio (el orden en que se presenta), después los de crecer. */
export const studyTopics = (): StudyTopic[] => load().temas;
export const studyTopic = (id: string | undefined): StudyTopic | undefined => load().temas.find((t) => t.id === id);
/** El número del paso dentro del evangelio (1 a 6), o 0 si el tema no es de ese grupo. */
export function gospelStep(id: string): number {
  const g = load().temas.filter((t) => t.grupo === 'evangelio');
  return g.findIndex((t) => t.id === id) + 1;
}
/** El nombre del tema en el idioma de la app. Las notas están solo en castellano. */
export const topicName = (t: StudyTopic, short = false): string => (getLang() === 'en' ? t.en : short ? t.corto : t.nombre);
export const passageEnd = (p: StudyPassage): number => p.e ?? p.v;

/** El fondo del versículo para ese tema: el color del tema aclarado (fondo claro) u oscurecido (fondo oscuro). */
export const studyBg = (color: string, dark: boolean): string => (dark ? blend(color, 0, 0.58) : blend(color, 255, 0.74));

const byOrder = (a: StudyPassage, b: StudyPassage) => a.b - b.b || a.c - b.c || a.v - b.v;
const sorted = new Map<string, StudyPassage[]>();
/** Todos los pasajes de un tema, en el orden de la Biblia. */
export function topicPassages(id: string): StudyPassage[] {
  let list = sorted.get(id);
  if (!list) { list = load().pasajes.filter((p) => p.t === id).sort(byOrder); sorted.set(id, list); }
  return list;
}
/** Lo esencial del tema: los pasajes para mostrar primero, en el orden en que conviene presentarlos. */
export const topicKeys = (id: string): StudyPassage[] => load().pasajes.filter((p) => p.t === id && p.k);
/** Los pasajes del tema que suelen preguntar (los que parecen decir lo contrario), con su explicación. */
export const topicQuestions = (id: string): StudyPassage[] => topicPassages(id).filter((p) => p.q);

/** El pasaje anterior (-1) o siguiente (+1) del mismo tema, en el orden de la Biblia. null en las puntas. */
export function chainNeighbor(p: StudyPassage, dir: 1 | -1): StudyPassage | null {
  const list = topicPassages(p.t);
  const i = list.indexOf(p);
  return i < 0 ? null : list[i + dir] ?? null;
}

export type StudyHit = { topic: StudyTopic; passage: StudyPassage; first: boolean };
const chapters = new Map<string, Record<number, StudyHit[]>>();
let indexed: Map<string, StudyPassage[]> | null = null;
/**
 * Lo marcado en un capítulo: para cada versículo, sus temas. Si un versículo tiene más de uno, primero va el esencial.
 * `first` dice si es el primer versículo del pasaje (ahí va el ícono).
 */
export function chapterStudy(book: number, chapter: number): Record<number, StudyHit[]> {
  const key = `${book}:${chapter}`;
  const hit = chapters.get(key);
  if (hit) return hit;
  if (!indexed) {
    indexed = new Map();
    for (const p of load().pasajes) { const k = `${p.b}:${p.c}`; indexed.set(k, [...(indexed.get(k) ?? []), p]); }
  }
  const out: Record<number, StudyHit[]> = {};
  const order = load().temas.map((t) => t.id);
  const list = [...(indexed.get(key) ?? [])].sort((a, b) => (b.k ?? 0) - (a.k ?? 0) || order.indexOf(a.t) - order.indexOf(b.t));
  for (const p of list) {
    const topic = studyTopic(p.t);
    if (!topic) continue;
    for (let v = p.v; v <= passageEnd(p); v++) (out[v] ??= []).push({ topic, passage: p, first: v === p.v });
  }
  chapters.set(key, out);
  return out;
}

/** Los temas de los versículos tocados, sin repetir pasajes. */
export function studyOfVerses(book: number, chapter: number, verses: number[]): StudyHit[] {
  const all = chapterStudy(book, chapter);
  const seen = new Set<StudyPassage>();
  const out: StudyHit[] = [];
  for (const v of [...verses].sort((a, b) => a - b)) for (const h of all[v] ?? []) if (!seen.has(h.passage)) { seen.add(h.passage); out.push(h); }
  return out;
}

/** Cuántos pasajes y versículos hay marcados (para la pantalla de temas). */
export function studyTotals(): { topics: number; passages: number; verses: number } {
  const d = load();
  return { topics: d.temas.length, passages: d.pasajes.length, verses: d.pasajes.reduce((n, p) => n + passageEnd(p) - p.v + 1, 0) };
}
