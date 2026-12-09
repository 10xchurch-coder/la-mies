// Fondos del modo presentación: la colección de la iglesia (fotos propias) y las fotos que trae la app.
import { supabase } from './supabase';
import { ALL_PHOTOS, photoUrl } from './backgrounds';
import { pickPresentMedia, presentUrl, removePresentFiles } from './files';
import type { MediaRef, PresentBg } from './present';

export type ChurchBg = { id: string; path: string; name: string };

/** Las fotos de la app, para elegir sin subir nada. */
export const APP_BGS: readonly string[] = ALL_PHOTOS;

export async function listChurchBgs(): Promise<ChurchBg[]> {
  const { data, error } = await supabase.from('present_backgrounds').select('id, path, name').order('created_at', { ascending: false }).limit(300);
  if (error) throw error;
  return (data ?? []) as ChurchBg[];
}

/** Sube una foto a la colección de la iglesia. null si la persona no eligió ninguna. */
export async function addChurchBg(churchId: string): Promise<ChurchBg | null> {
  const m = await pickPresentMedia(churchId, 'image');
  if (!m) return null;
  const name = (m.name || 'Fondo').replace(/\.[A-Za-z0-9]+$/, '').slice(0, 120) || 'Fondo';
  const { data, error } = await supabase.from('present_backgrounds').insert({ path: m.path, name }).select('id, path, name').single();
  if (error) { removePresentFiles([m.path]); throw error; }
  return data as ChurchBg;
}

export async function removeChurchBg(b: ChurchBg): Promise<void> {
  const { error } = await supabase.from('present_backgrounds').delete().eq('id', b.id);
  if (error) throw error;
  removePresentFiles([b.path]);
}

/** El link de la foto de fondo, del tamaño que se va a ver (miniatura o proyector). */
export async function bgUrl(bg: PresentBg | null | undefined, small = false): Promise<string | null> {
  if (!bg) return null;
  if ('photo' in bg) return small ? photoUrl(bg.photo, 400, 225, 60) : photoUrl(bg.photo, 1920, 1080, 80);
  return presentUrl(bg.media.path).catch(() => null);
}

export const sameBg = (a: PresentBg | null | undefined, b: PresentBg | null | undefined): boolean => {
  if (!a || !b) return !a && !b;
  if ('photo' in a) return 'photo' in b && a.photo === b.photo;
  return 'media' in b && a.media.path === b.media.path;
};

export const mediaBg = (m: MediaRef): PresentBg => ({ media: m });
