// Biblioteca de bosquejos del predicador: guardar, subir (Word o PDF), leer con IA, buscar y ordenar en carpetas.
import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import { supabase, errorMessage } from './supabase';
import { findRefs } from './sermonOutline';
import { bookName } from './bible';
import { tx } from './i18n';
import type { PickedFile } from './files';

export type Bosquejo = {
  id: string; owner_id: string; title: string; passage: string | null; books: number[]; topics: string[]; series: string | null;
  summary: string | null; body: string | null; file_path: string | null; file_name: string | null; file_type: string | null;
  preached: string[]; shared: boolean; ai_read: boolean; created_at: string; updated_at: string;
};
const COLS = 'id, owner_id, title, passage, books, topics, series, summary, file_path, file_name, file_type, preached, shared, ai_read, created_at, updated_at';

/** Quien puede tener biblioteca: el equipo de la iglesia o quien sube prédicas (la base pide lo mismo: can_preach). */
export const canPreach = (perms: readonly string[]) => perms.includes('personas.editar') || perms.includes('predicas.subir');

/** Todos los míos y los que compartieron conmigo (sin el texto largo, para que la lista abra rápido). */
export async function listBosquejos(): Promise<Bosquejo[]> {
  const { data, error } = await supabase.from('sermon_outlines').select(COLS).order('updated_at', { ascending: false }).limit(2000);
  if (error) throw new Error(errorMessage(error));
  return ((data ?? []) as Omit<Bosquejo, 'body'>[]).map((r) => ({ ...r, body: null }));
}

export async function getBosquejo(id: string): Promise<Bosquejo | null> {
  const { data, error } = await supabase.from('sermon_outlines').select(`${COLS}, body`).eq('id', id).maybeSingle();
  if (error) throw new Error(errorMessage(error));
  return (data as Bosquejo) ?? null;
}

/** Los libros de la Biblia que nombra (para la carpeta "Por libro"). */
export function booksOf(passage: string | null | undefined, body: string | null | undefined): number[] {
  const set = new Set<number>();
  for (const line of `${passage ?? ''}\n${(body ?? '').slice(0, 40000)}`.split('\n')) for (const r of findRefs(line).refs) set.add(r.book);
  return [...set].sort((a, b) => a - b);
}

export type BosquejoPatch = Partial<Pick<Bosquejo, 'title' | 'passage' | 'topics' | 'series' | 'summary' | 'body' | 'preached' | 'shared'>>;

export async function createBosquejo(p: BosquejoPatch): Promise<string> {
  const row = { title: p.title?.trim() || tx('Bosquejo sin título'), ...p, books: booksOf(p.passage, p.body) };
  const { data, error } = await supabase.from('sermon_outlines').insert(row).select('id').single();
  if (error) throw new Error(errorMessage(error));
  return (data as { id: string }).id;
}

export async function saveBosquejo(id: string, p: BosquejoPatch, current?: Pick<Bosquejo, 'passage' | 'body'>): Promise<void> {
  const patch: Record<string, unknown> = { ...p };
  if ('passage' in p || 'body' in p) patch.books = booksOf(p.passage ?? current?.passage, p.body ?? current?.body);
  const { error } = await supabase.from('sermon_outlines').update(patch).eq('id', id);
  if (error) throw new Error(errorMessage(error));
}

export async function deleteBosquejo(b: Pick<Bosquejo, 'id' | 'file_path'>): Promise<void> {
  const { error } = await supabase.from('sermon_outlines').delete().eq('id', b.id);
  if (error) throw new Error(errorMessage(error));
  if (b.file_path) await supabase.storage.from('bosquejos').remove([b.file_path]).catch(() => undefined);
}

const safe = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').slice(-80);

/** Sube un archivo (Word, PDF o texto) y crea su ficha. Después hay que llamar a readWithAi para completarla. */
export async function importBosquejo(churchId: string, userId: string, f: PickedFile): Promise<string> {
  const path = `${churchId}/${userId}/${Date.now().toString(36)}-${safe(f.name)}`;
  const body = Platform.OS === 'web' ? await (await fetch(f.uri)).arrayBuffer() : await new File(f.uri).arrayBuffer();
  const up = await supabase.storage.from('bosquejos').upload(path, body, { contentType: f.mimeType, upsert: false });
  if (up.error) throw new Error(errorMessage(up.error));
  const title = f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
  const { data, error } = await supabase.from('sermon_outlines')
    .insert({ title, file_path: path, file_name: f.name, file_type: f.mimeType }).select('id').single();
  if (error) {
    await supabase.storage.from('bosquejos').remove([path]).catch(() => undefined);
    throw new Error(errorMessage(error));
  }
  return (data as { id: string }).id;
}

/** La IA lee el archivo y completa título, pasaje, temas, serie, resumen y el texto. false si no pudo (queda lo que había). */
export async function readWithAi(id: string, topics: string[]): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke('leer-bosquejo', { body: { id, topics } });
  const r = data as { ai?: boolean; passage?: string | null; body?: string | null } | null;
  if (error || !r) return false;
  // Los libros de la Biblia que nombra, para la carpeta "Por libro".
  if (r.passage !== undefined || r.body) await saveBosquejo(id, {}, { passage: r.passage ?? null, body: r.body ?? null }).catch(() => undefined);
  return !!r.ai;
}

export async function fileUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from('bosquejos').createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export type Hit = { id: string; score: number; snippet: string | null };
/** Busca en todo (título, temas, pasaje, serie, resumen y el texto), sin acentos: "gracia efesios" trae los que tienen las dos palabras. */
export async function searchBosquejos(q: string): Promise<Hit[]> {
  const { data, error } = await supabase.rpc('search_outlines', { p_q: q });
  if (error) throw new Error(errorMessage(error));
  return (data ?? []) as Hit[];
}

// ---------- Carpetas inteligentes ----------
export type Carpeta =
  | { kind: 'todos' } | { kind: 'tema'; name: string } | { kind: 'libro'; book: number } | { kind: 'serie'; name: string }
  | { kind: 'sintema' } | { kind: 'compartidos' } | { kind: 'nopredicado' } | { kind: 'hace' };

export function inCarpeta(b: Bosquejo, c: Carpeta, me: string): boolean {
  switch (c.kind) {
    case 'todos': return true;
    case 'tema': return b.topics.includes(c.name);
    case 'libro': return b.books.includes(c.book);
    case 'serie': return (b.series ?? '') === c.name;
    case 'sintema': return !b.topics.length;
    case 'compartidos': return b.owner_id !== me;
    case 'nopredicado': return !b.preached.length;
    case 'hace': { const last = [...b.preached].sort().pop(); return !!last && Date.now() - new Date(`${last}T12:00:00`).getTime() > 365 * 864e5; }
  }
}

/** Los temas, libros y series que hay, con cuántos bosquejos tiene cada uno (los más usados primero). */
export function carpetas(list: Bosquejo[]) {
  const count = <K,>(keys: K[]) => { const m = new Map<K, number>(); keys.forEach((k) => m.set(k, (m.get(k) ?? 0) + 1)); return [...m.entries()]; };
  return {
    temas: count(list.flatMap((b) => b.topics)).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))),
    libros: count(list.flatMap((b) => b.books)).sort((a, b) => a[0] - b[0]),
    series: count(list.map((b) => b.series ?? '').filter(Boolean)).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  };
}

export const bookLabel = (i: number) => bookName(i);

/** Temas para sugerir la primera vez. */
export const TEMAS_SUGERIDOS = (): string[] => [
  tx('Evangelio'), tx('Salvación'), tx('Fe'), tx('Oración'), tx('Familia'), tx('Matrimonio'), tx('Jóvenes'), tx('Santidad'),
  tx('Ganar almas'), tx('Iglesia'), tx('Espíritu Santo'), tx('Segunda venida'), tx('Dar y mayordomía'), tx('Navidad'), tx('Pascua'),
  tx('Consuelo'), tx('Liderazgo'), tx('Doctrina'),
];
