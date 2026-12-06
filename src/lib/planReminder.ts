// Recordatorio del plan de lectura: si el día está por terminar y la lectura de hoy no está hecha,
// avisa a las 21 h ("te quedan 3 horas") y a las 23 h ("te queda 1 hora"). Son avisos del propio teléfono
// (andan sin señal) y se arman para los próximos 7 días; al tildar la lectura de un día, se borran los de ese día.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { myBiblePlan, type BiblePlanRow } from './api';
import { planDay, planDays, planReadings } from './biblePlan';
import { tx } from './i18n';

const KIND = 'plan_reminder';
const SLOTS: { hour: number; left: number }[] = [{ hour: 21, left: 3 }, { hour: 23, left: 1 }];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

async function cancelAll(): Promise<void> {
  const list = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(list.filter((n) => (n.content.data as { kind?: string } | undefined)?.kind === KIND)
    .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

/** Vuelve a armar los recordatorios según el plan (o los saca si no hay plan o la iglesia apagó los planes). */
export async function syncPlanReminders(row?: BiblePlanRow | null, enabled = true): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const perm = await Notifications.getPermissionsAsync();
    await cancelAll();
    if (!enabled || !perm.granted) return;
    const plan = row === undefined ? await myBiblePlan() : row;
    if (!plan) return;
    const readings = planReadings(plan.plan);
    const total = planDays(plan.plan);
    const done = new Set(plan.done);
    const now = new Date();
    for (let i = 0; i < 7; i++) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      const d = planDay(plan.started_on, iso(day), total);
      // Terminado el plan, planDay se queda en el último día: no se recuerda más.
      if (iso(day) > iso(new Date(new Date(`${plan.started_on}T12:00:00`).getTime() + (total - 1) * 86400000))) break;
      if (!readings[d] || done.has(d)) continue;
      for (const s of SLOTS) {
        const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), s.hour, 0, 0);
        if (at.getTime() <= Date.now() + 30000) continue;
        await Notifications.scheduleNotificationAsync({
          content: {
            title: s.left === 1 ? tx('⏳ Te queda 1 hora para la lectura de hoy') : tx('⏳ Te quedan {n} horas para la lectura de hoy', { n: s.left }),
            body: tx('Hoy: {reading}. Tocá para leer.', { reading: readings[d] }),
            sound: true,
            data: { kind: KIND, link: '/plan-lectura', day: d },
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
        });
      }
    }
  } catch {
    // Sin permiso o sin señal: se vuelve a intentar la próxima vez que se abra la app.
  }
}
