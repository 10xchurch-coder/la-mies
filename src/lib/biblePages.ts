// La hoja de notas de cada capítulo (en tablets va al lado de la Biblia): lo escrito con el teclado y lo escrito a mano.
import { supabase, localUser } from './supabase';
import { tx } from './i18n';

import { type BiblePage } from './inkPath';
export { INK_COLORS, INK_SIZES, hasInk, isEmptyPage, strokePath, type BiblePage, type Ink, type InkStroke } from './inkPath';
import { hasInk, isEmptyPage } from './inkPath';

export async function loadPage(book: number, chapter: number): Promise<BiblePage> {
  const r = await supabase.from('bible_pages').select('book, chapter, body, ink, updated_at').eq('book', book).eq('chapter', chapter).maybeSingle();
  if (r.error) throw r.error;
  return (r.data as BiblePage | null) ?? { book, chapter, body: '', ink: null };
}

/** Guarda la hoja. Si quedó vacía del todo, se borra. */
export async function savePage(p: BiblePage): Promise<void> {
  const { data } = await localUser();
  const me = data.user?.id;
  if (!me) throw new Error(tx('Sin sesión'));
  if (isEmptyPage(p)) {
    const r = await supabase.from('bible_pages').delete().eq('profile_id', me).eq('book', p.book).eq('chapter', p.chapter);
    if (r.error) throw r.error;
    return;
  }
  const r = await supabase.from('bible_pages').upsert({ profile_id: me, book: p.book, chapter: p.chapter, body: p.body, ink: hasInk(p.ink) ? p.ink : null, updated_at: new Date().toISOString() },
    { onConflict: 'profile_id,book,chapter' });
  if (r.error) throw r.error;
}

/** Las hojas con algo escrito, la más nueva primero (para "Mis notas y resaltados"). */
export async function myPages(): Promise<{ book: number; chapter: number; body: string; hasInk: boolean; updated_at: string }[]> {
  const r = await supabase.from('bible_pages').select('book, chapter, body, ink, updated_at').order('updated_at', { ascending: false }).limit(500);
  if (r.error) throw r.error;
  return ((r.data ?? []) as (BiblePage & { updated_at: string })[]).map((p) => ({ book: p.book, chapter: p.chapter, body: p.body, hasInk: hasInk(p.ink), updated_at: p.updated_at }));
}


/** La foto de lo escrito con el Apple Pencil (para verla en el teléfono, la compu o Android). Devuelve el camino con versión. */
export async function savePageImage(book: number, chapter: number, pngBase64: string, suffix = ''): Promise<string> {
  const { data } = await localUser();
  const me = data.user?.id;
  if (!me) throw new Error(tx('Sin sesión'));
  const bin = atob(pngBase64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const path = `${me}/${book}-${chapter}${suffix}.png`;
  const r = await supabase.storage.from('hojas').upload(path, bytes, { contentType: 'image/png', upsert: true });
  if (r.error) throw r.error;
  return `${path}?v=${Date.now()}`;
}

/** Link para mostrar esa foto (vale una hora). */
export async function pageImageUrl(img: string): Promise<string | null> {
  const [path] = img.split('?');
  const { data } = await supabase.storage.from('hojas').createSignedUrl(path, 3600);
  return data?.signedUrl ? `${data.signedUrl}&${img.split('?')[1] ?? ''}` : null;
}
