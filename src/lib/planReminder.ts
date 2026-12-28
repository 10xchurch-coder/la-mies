// Recordatorio del plan de lectura: si el día está por terminar y la lectura de hoy no está hecha, avisa.
// * A la hora que eligió la persona (20, 21, 22 o 23 h; por defecto 21 h) y a las 23 h ("te queda 1 hora").
// * Con la app nueva, además, una cuenta regresiva hasta la medianoche en la pantalla bloqueada:
//   Android: un aviso con reloj que se arma acá mismo (anda sin señal).
//   iPhone: la tarjeta de "Actividad en vivo". La prende el servidor a la hora elegida (plan-aviso-vivo) o la
//   app misma si se abre dentro de ese rato. Se va sola a la medianoche o al marcar la lectura.
// Se arma para los próximos 7 días; al tildar la lectura de un día, se borran los avisos de ese día.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { myBiblePlan, planLiveReady, readingStreak, savePlanLiveToken, savePlanUpcoming, type BiblePlanRow } from './api';
import { upcomingDays } from './planUpcoming';
import { tx } from './i18n';
import { androidClear, androidSchedule, iosLiveCount, iosLiveEndAll, iosLiveStart, iosLiveToken, liveSupported, type CountdownItem } from './planLive';

const KIND = 'plan_reminder';
export const REMIND_HOURS = [20, 21, 22, 23];

export { upcomingDays };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

async function cancelAll(): Promise<void> {
  const list = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(list.filter((n) => (n.content.data as { kind?: string } | undefined)?.kind === KIND)
    .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

export const streakTitle = (n: number) =>
  n > 1 ? tx('🔥 {n} días seguidos', { n }) : n === 1 ? tx('🔥 1 día · ¡seguí así!') : tx('📖 Lectura de hoy');

/** Vuelve a armar los recordatorios según el plan (o los saca si no hay plan o la iglesia apagó los planes). */
export async function syncPlanReminders(row?: BiblePlanRow | null, enabled = true): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const perm = await Notifications.getPermissionsAsync();
    await cancelAll();
    const plan = !enabled ? null : row === undefined ? await myBiblePlan() : row;
    const now = new Date();
    if (!plan) {
      androidClear();
      iosLiveEndAll();
      if (Platform.OS === 'ios') savePlanLiveToken(null).catch(() => undefined);
      return;
    }
    const hour = REMIND_HOURS.includes(plan.remind_hour ?? 21) ? (plan.remind_hour ?? 21) : 21;
    const days = upcomingDays(plan, now, hour);

    // Para el servidor (tarjeta del iPhone): qué se lee cada día.
    savePlanUpcoming(Object.fromEntries(days.map((d) => [d.date, { day: d.day, reading: d.reading }]))).catch(() => undefined);

    const streak = await readingStreak().then((s) => s.current ?? 0).catch(() => 0);
    const live = liveSupported();

    // Hoy ya está leída: se saca la tarjeta del iPhone si había una.
    if (Platform.OS === 'ios' && !days.some((d) => d.date === iso(now))) iosLiveEndAll();

    // Android con la app nueva: la cuenta regresiva reemplaza al aviso común de la hora elegida.
    let androidLive = false;
    if (Platform.OS === 'android' && live) {
      const items: CountdownItem[] = days.map((d) => ({
        id: d.day, at: d.at.getTime(), end: d.end.getTime(),
        title: tx('{streak} · Te queda poco para la lectura de hoy', { streak: streakTitle(streak) }),
        body: tx('Hoy: {reading}. ¡Todavía estás a tiempo! Tocá para leer.', { reading: d.reading }),
        link: 'lamies://plan-lectura',
      }));
      androidLive = perm.granted && androidSchedule(items);
    }

    // iPhone con la app nueva: la llave para que el servidor prenda la tarjeta a la hora elegida.
    let serverLive = false;
    if (Platform.OS === 'ios' && live) {
      const token = iosLiveToken();
      if (token) {
        savePlanLiveToken(token).catch(() => undefined);
        serverLive = await planLiveReady().catch(() => false);
      }
      // Si la app se abre dentro del rato del aviso y la lectura no está hecha, se prende ya.
      const today = days.find((d) => d.date === iso(now));
      if (today && now >= today.at && now < today.end && iosLiveCount() === 0) {
        iosLiveStart(streakTitle(streak), tx('Hoy: {reading} · ¡Todavía estás a tiempo!', { reading: today.reading }), today.end.getTime());
      }
    }

    if (!perm.granted) return;
    for (const d of days) {
      const slots: { at: Date; left: number }[] = [];
      // El aviso de la hora elegida, salvo que ya lo dé la cuenta regresiva.
      if (!androidLive && !serverLive) slots.push({ at: d.at, left: 24 - hour });
      // El último empujón a las 23 h (si la hora elegida no es ya las 23).
      if (hour < 23) slots.push({ at: new Date(d.end.getTime() - 3600000), left: 1 });
      for (const s of slots) {
        if (s.at.getTime() <= Date.now() + 30000) continue;
        await Notifications.scheduleNotificationAsync({
          content: {
            title: s.left === 1 ? tx('⏳ Te queda 1 hora para la lectura de hoy') : tx('⏳ Te quedan {n} horas para la lectura de hoy', { n: s.left }),
            body: tx('Hoy: {reading}. Tocá para leer.', { reading: d.reading }),
            sound: true,
            data: { kind: KIND, link: '/plan-lectura', day: d.day },
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: s.at },
        });
      }
    }
  } catch {
    // Sin permiso o sin señal: se vuelve a intentar la próxima vez que se abra la app.
  }
}
