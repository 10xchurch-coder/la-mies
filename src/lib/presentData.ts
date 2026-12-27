// Modo presentación: lo que se trae de otras partes de la app (anuncios, calendario y orden del culto).
import { listAnnouncements, listEvents } from './api';
import { supabase } from './supabase';
import { cleanGroupSlides, type AnnouncementsItem, type GroupSlide, type NoticeCard } from './present';
import { announcementCards } from './presentExtras';
import { cleanItems as cleanPlanItems, type PlanItem } from './servicePlan';

/** Arma de nuevo las diapositivas de anuncios con lo que hay ahora en Anuncios y en el Calendario. */
export async function loadAnnouncementCards(item: AnnouncementsItem): Promise<NoticeCard[]> {
  const [anns, events] = await Promise.all([
    item.anns ? listAnnouncements() : Promise.resolve([]),
    item.events ? listEvents() : Promise.resolve([]),
  ]);
  return announcementCards(anns, events, item, new Date());
}

export type ServicePlanRow = { id: string; service_date: string; title: string | null };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Los órdenes del culto cargados (de ayer en adelante). null si esa parte de la app todavía no existe
 * o no se puede leer: en ese caso el botón no se muestra.
 */
export async function listServicePlans(churchId: string): Promise<ServicePlanRow[] | null> {
  try {
    const from = new Date();
    from.setDate(from.getDate() - 1);
    const { data, error } = await supabase.from('service_plans').select('id, service_date, title')
      .eq('church_id', churchId).gte('service_date', iso(from)).order('service_date').limit(12);
    if (error || !Array.isArray(data)) return null;
    return (data as Record<string, unknown>[])
      .filter((r) => typeof r.id === 'string' && typeof r.service_date === 'string')
      .map((r) => ({ id: r.id as string, service_date: r.service_date as string, title: typeof r.title === 'string' ? r.title : null }));
  } catch { return null; }
}

/** Las partes de un orden del culto. null si no se pudo leer. */
export async function getServicePlanEntries(id: string): Promise<PlanItem[] | null> {
  try {
    const { data, error } = await supabase.from('service_plans').select('items').eq('id', id).maybeSingle();
    if (error || !data) return null;
    return cleanPlanItems((data as { items?: unknown }).items);
  } catch { return null; }
}

// --- Grupos de anuncios (como carpetas): se arman una vez y se usan en cualquier culto ---
export type PresentGroup = { id: string; name: string; secs: number; slides: GroupSlide[]; updated_at: string };

export async function listGroups(): Promise<PresentGroup[]> {
  const { data, error } = await supabase.from('present_groups').select('id, name, secs, slides, updated_at').order('name');
  if (error) throw error;
  return (data ?? []).map((g) => ({ ...(g as PresentGroup), slides: cleanGroupSlides((g as { slides: unknown }).slides) }));
}

export async function getGroup(id: string): Promise<PresentGroup | null> {
  const { data, error } = await supabase.from('present_groups').select('id, name, secs, slides, updated_at').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? { ...(data as PresentGroup), slides: cleanGroupSlides((data as { slides: unknown }).slides) } : null;
}

export async function createGroup(name: string): Promise<PresentGroup> {
  const { data, error } = await supabase.from('present_groups').insert({ name: name.trim().slice(0, 80) || 'Anuncios' }).select('id, name, secs, slides, updated_at').single();
  if (error) throw error;
  return { ...(data as PresentGroup), slides: [] };
}

export async function saveGroup(g: { id: string; name: string; secs: number; slides: GroupSlide[] }): Promise<void> {
  const { error } = await supabase.from('present_groups').update({ name: g.name.trim().slice(0, 80) || 'Anuncios', secs: g.secs, slides: g.slides }).eq('id', g.id);
  if (error) throw error;
}

export async function deleteGroup(id: string): Promise<void> {
  const { error } = await supabase.from('present_groups').delete().eq('id', id);
  if (error) throw error;
}
