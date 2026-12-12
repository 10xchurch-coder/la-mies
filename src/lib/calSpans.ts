// Vista de mes tipo "calendario de Apple": cada fecha especial es una barra con su nombre,
// y si dura varios días es una sola barra que cruza esos días (cortada solo al cambiar de semana).
import { addDays, isoDate } from '@/lib/format';
import type { ChurchEvent } from '@/types';

export type Span = { ev: ChurchEvent; start: string; end: string; startAt: Date };
export type Bar = { span: Span; col: number; len: number; lane: number; contLeft: boolean; contRight: boolean };

const DAY = 86400000;

/** Todas las veces que ocurre cada fecha especial (no semanal) que toca el rango [from, to]. */
export function eventSpans(events: ChurchEvent[], from: string, to: string): Span[] {
  const out: Span[] = [];
  for (const ev of events) {
    if (ev.weekly) continue;
    const s0 = new Date(ev.starts_at);
    const endDay = ev.ends_at ? isoDate(new Date(ev.ends_at)) : isoDate(s0);
    const len = Math.max(0, Math.round((new Date(`${endDay}T12:00:00`).getTime() - new Date(`${isoDate(s0)}T12:00:00`).getTime()) / DAY));
    const years = ev.yearly ? [-1, 0, 1, 2, 3, 4] : [0];
    for (const y of years) {
      const d = new Date(s0);
      d.setFullYear(s0.getFullYear() + y);
      if (y < 0 && d < s0) continue; // un evento anual no aparece antes de su primer año
      const s = isoDate(d);
      const e = isoDate(addDays(d, len));
      if (e >= from && s <= to) out.push({ ev, start: s, end: e, startAt: d });
    }
  }
  // Los largos primero (como Apple), después por hora.
  return out.sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end) || a.startAt.getTime() - b.startAt.getTime());
}

/** Barras de una semana (7 días desde `weekStart`), cada una en su renglón ("lane") sin pisarse. */
export function weekBars(spans: Span[], weekStart: string): Bar[] {
  const days = Array.from({ length: 7 }, (_, i) => isoDate(addDays(new Date(`${weekStart}T12:00:00`), i)));
  const last = days[6];
  const lanes: number[] = []; // última columna ocupada en cada renglón
  const bars: Bar[] = [];
  for (const span of spans) {
    if (span.end < weekStart || span.start > last) continue;
    const col = span.start < weekStart ? 0 : days.indexOf(span.start);
    const endCol = span.end > last ? 6 : days.indexOf(span.end);
    let lane = lanes.findIndex((c) => c < col);
    if (lane < 0) { lane = lanes.length; lanes.push(endCol); } else lanes[lane] = endCol;
    bars.push({ span, col, len: endCol - col + 1, lane, contLeft: span.start < weekStart, contRight: span.end > last });
  }
  return bars;
}
