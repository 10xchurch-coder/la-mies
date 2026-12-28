// Los días que vienen del plan de lectura (sin la app ni los avisos: se puede probar sola).
import type { BiblePlanRow } from './api';
import { planDay, planDays, planReadings } from './biblePlan';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export type Day = { date: string; day: number; reading: string; at: Date; end: Date };

/** Los días que vienen (hoy incluido) con su lectura, la hora del aviso y la medianoche. */
export function upcomingDays(plan: BiblePlanRow, now: Date, hour: number, count = 7): Day[] {
  const readings = planReadings(plan.plan);
  const total = planDays(plan.plan);
  const done = new Set(plan.done);
  const last = iso(new Date(new Date(`${plan.started_on}T12:00:00`).getTime() + (total - 1) * 86400000));
  const out: Day[] = [];
  for (let i = 0; i < count; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    // Terminado el plan, planDay se queda en el último día: no se recuerda más.
    if (iso(day) > last) break;
    if (iso(day) < plan.started_on) continue;
    const d = planDay(plan.started_on, iso(day), total);
    if (!readings[d] || done.has(d)) continue;
    out.push({
      date: iso(day), day: d, reading: readings[d],
      at: new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, 0, 0),
      end: new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, 0, 0, 0),
    });
  }
  return out;
}

