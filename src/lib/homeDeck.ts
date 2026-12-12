// Las tarjetas que pasan solas arriba de Iglesia (después del versículo del día), armadas con el calendario:
//  1) Anuncios: las fechas especiales de las próximas 2 semanas (la feria, una conferencia…). Si un evento
//     se repite varios días seguidos con el mismo nombre (la feria del 17 al 19), es una sola tarjeta.
//  2) Lo que viene en la semana: las reuniones y actividades semanales en orden, la más próxima primero.
//     Una actividad deja de aparecer cuando terminó (su hora de fin, o 2 horas después de empezar).
// Las fechas suspendidas ("no hubo") no aparecen. Todo se arma solo: no hay que cargar nada aparte.
import type { Cancellation, ChurchEvent, ChurchService } from '@/types';

export type WeekItem = { title: string; start: Date; date: string; allDay: boolean; eventId: string | null };

export type DeckCard = {
  key: string;
  kind: 'announcement' | 'activity' | 'week' | 'custom';
  /** En la tarjeta de la semana: todas las actividades semanales, en orden. */
  items?: WeekItem[];
  /** En las tarjetas propias: el texto corto. */
  body?: string | null;
  title: string;
  start: Date;
  /** Último día (para anuncios de varios días). */
  lastDay: string;
  allDay: boolean;
  place: string | null;
  /** Para la foto: el evento (si hay) o el nombre de la reunión. */
  ev: Pick<ChurchEvent, 'title' | 'photo_path' | 'image_key'>;
  eventId: string | null;
  serviceId: string | null;
  /** Fecha (AAAA-MM-DD) de esta vez, para abrir el evento en ese día. */
  date: string;
};

const pad = (n: number) => String(n).padStart(2, '0');
export const isoLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const atTime = (day: Date, hhmm: string) => {
  const [h, m] = (hhmm || '00:00').split(':').map(Number);
  const x = new Date(day); x.setHours(h || 0, m || 0, 0, 0); return x;
};
const ACTIVITY_LEN = 2 * 60 * 60 * 1000;

function cancelled(offs: Cancellation[], date: string, ids: { serviceId?: string | null; eventId?: string | null }) {
  return offs.some((c) => c.on_date === date && ((ids.serviceId && c.service_id === ids.serviceId) || (ids.eventId && c.event_id === ids.eventId)));
}

/** Anuncios: fechas especiales (no semanales) que terminan hoy o empiezan en los próximos `days` días. */
export function announcementCards(events: ChurchEvent[], offs: Cancellation[], now: Date, days = 14): DeckCard[] {
  const today = isoLocal(now);
  const until = isoLocal(addDays(now, days));
  const occ: { ev: ChurchEvent; start: Date; first: string; last: string }[] = [];
  for (const ev of events) {
    if (ev.weekly) continue;
    const base = new Date(ev.starts_at);
    const len = ev.ends_at ? Math.max(0, Math.round((new Date(ev.ends_at).getTime() - base.getTime()) / 86400000)) : 0;
    // Los de todos los años se repiten en la misma fecha (el año pasado, este y el que viene, por si cruza el año).
    const years = ev.yearly ? [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1] : [base.getFullYear()];
    for (const yr of years) {
      const start = new Date(base);
      start.setFullYear(yr);
      const first = isoLocal(start);
      const last = isoLocal(addDays(start, len));
      if (last < today || first > until) continue;
      if (cancelled(offs, first, { eventId: ev.id })) continue;
      // Ya terminó hoy (tenía hora de fin y pasó).
      if (last === today && !ev.all_day && ev.ends_at) {
        const end = new Date(start.getTime() + (new Date(ev.ends_at).getTime() - base.getTime()));
        if (end < now) continue;
      }
      occ.push({ ev, start, first, last });
    }
  }
  occ.sort((a, b) => a.start.getTime() - b.start.getTime());
  // Mismo nombre en días seguidos = una sola tarjeta.
  const out: DeckCard[] = [];
  for (const o of occ) {
    const prev = out.find((c) => c.title.trim().toLowerCase() === o.ev.title.trim().toLowerCase());
    if (prev && o.first <= isoLocal(addDays(new Date(`${prev.lastDay}T12:00:00`), 1))) {
      if (o.last > prev.lastDay) prev.lastDay = o.last;
      continue;
    }
    out.push({
      key: `a-${o.ev.id}-${o.first}`, kind: 'announcement', title: o.ev.title, start: o.start, lastDay: o.last, allDay: !!o.ev.all_day,
      place: o.ev.place, ev: o.ev, eventId: o.ev.id, serviceId: null, date: o.first,
    });
  }
  return out;
}

/** Lo que viene en la semana: reuniones y actividades semanales, en orden, las próximas `max`. */
export function activityCards(services: ChurchService[], events: ChurchEvent[], offs: Cancellation[], now: Date, max = 4): DeckCard[] {
  const out: DeckCard[] = [];
  for (let d = 0; d < 8; d++) {
    const day = addDays(now, d);
    const date = isoLocal(day);
    for (const s of services) {
      if (!s.active || s.dow !== day.getDay()) continue;
      const start = atTime(day, s.time);
      if (start.getTime() + ACTIVITY_LEN < now.getTime()) continue;
      if (cancelled(offs, date, { serviceId: s.id })) continue;
      out.push({ key: `s-${s.id}-${date}`, kind: 'activity', title: s.name, start, lastDay: date, allDay: false, place: null,
        ev: { title: s.name, photo_path: null, image_key: null }, eventId: null, serviceId: s.id, date });
    }
    for (const ev of events) {
      if (!ev.weekly) continue;
      const base = new Date(ev.starts_at);
      if (base.getDay() !== day.getDay()) continue;
      const start = new Date(day); start.setHours(base.getHours(), base.getMinutes(), 0, 0);
      const len = ev.ends_at ? Math.max(15 * 60000, new Date(ev.ends_at).getTime() - base.getTime()) : ACTIVITY_LEN;
      if (start.getTime() + len < now.getTime()) continue;
      if (cancelled(offs, date, { eventId: ev.id })) continue;
      out.push({ key: `w-${ev.id}-${date}`, kind: 'activity', title: ev.title, start, lastDay: date, allDay: !!ev.all_day, place: ev.place,
        ev, eventId: ev.id, serviceId: null, date });
    }
  }
  out.sort((a, b) => a.start.getTime() - b.start.getTime());
  // La misma reunión no se repite (si la semana que viene vuelve a tocar, ya está la de esta semana).
  const seen = new Set<string>();
  return out.filter((c) => { const k = c.serviceId ?? c.eventId ?? c.title; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, max);
}

/** Frase para animar a ir, según el tema de la foto. */
export function cheer(imageKey: string): string {
  switch (imageKey) {
    case 'evangelismo': return '¡Vení a ganar almas con nosotros!';
    case 'culto': return 'Te esperamos para adorar juntos';
    case 'santa_cena': return 'Recordamos juntos lo que Cristo hizo';
    case 'oracion': return 'Vení a orar con la iglesia';
    case 'jovenes': return '¡Jóvenes, los esperamos!';
    case 'ninos': return '¡Traé a los chicos!';
    case 'feria': return '¡Vení y traé a un amigo!';
    case 'asado': case 'comida': return 'Compartimos la mesa como familia';
    case 'hombres': case 'mujeres': return 'Un tiempo para crecer juntos';
    case 'estudio': return 'Abrimos la Palabra juntos';
    case 'musica': return 'Alabamos a Dios juntos';
    case 'conferencia': case 'campamento': return '¡No te lo pierdas!';
    case 'bautismo': return 'Celebramos juntos este paso de fe';
    case 'aniversario': return '¡Celebramos lo que Dios hizo!';
    case 'futbol': return '¡Vení a jugar y traé a un amigo!';
    default: return '¡Te esperamos!';
  }
}

/** Una sola tarjeta con todo lo que se hace cada semana, en orden desde lo más próximo. */
export function weekCard(services: ChurchService[], events: ChurchEvent[], offs: Cancellation[], now: Date): DeckCard | null {
  const all = activityCards(services, events, offs, now, 30);
  if (!all.length) return null;
  const items: WeekItem[] = all.map((c) => ({ title: c.title, start: c.start, date: c.date, allDay: c.allDay, eventId: c.eventId }));
  const first = all[0];
  return {
    key: 'semana', kind: 'week', title: 'Esta semana en la iglesia', start: first.start, lastDay: first.date, allDay: false, place: null,
    ev: { title: 'culto', photo_path: null, image_key: 'culto' }, eventId: null, serviceId: null, date: first.date, items,
  };
}

/** Lo que guarda la iglesia en "Tarjetas de Inicio". */
export type HomeCardRow = {
  id: string; title: string; body: string | null; image_key: string | null; photo_path: string | null;
  event_id: string | null; starts_on: string | null; ends_on: string | null; sort_order: number; active: boolean;
};

/** Las tarjetas propias que tocan hoy (prendidas y dentro de sus fechas). */
export function customCards(rows: HomeCardRow[], now: Date): DeckCard[] {
  const today = isoLocal(now);
  return rows
    .filter((r) => r.active && (!r.starts_on || r.starts_on <= today) && (!r.ends_on || r.ends_on >= today))
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((r) => ({
      key: `c-${r.id}`, kind: 'custom' as const, title: r.title, body: r.body, start: now, lastDay: r.ends_on ?? today, allDay: true, place: null,
      ev: { title: r.title, photo_path: r.photo_path, image_key: r.image_key }, eventId: r.event_id, serviceId: null, date: today,
    }));
}
