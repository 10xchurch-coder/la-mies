// Mi crecimiento: cuentas puras (sin pantalla) para el nivel, las rachas, la fidelidad y los reconocimientos.
// Se prueba sola en tests/growth.test.ts.
import { tx } from './i18n';

export type WeekCount = { week: string; n: number };
export type GrowthData = {
  today: string;
  contact: { saved_on: string | null; baptized_on: string | null; member_since: string | null;
    discipleship: { one?: Record<string, string>; course?: Record<string, string> } | null; discipleship_since: string | null } | null;
  member_class: { started_on: string; done: Record<string, string>; final_on: string | null } | null;
  course_name: string | null;
  member_lessons: number;
  attendance: WeekCount[];
  reading: WeekCount[];
};

/** Racha de semanas seguidas con al menos una asistencia. La semana actual no corta la racha si todavía no terminó. */
export function weekStreaks(weeks: WeekCount[], today: string): { current: number; best: number } {
  let best = 0, run = 0;
  for (const w of weeks) { run = w.n > 0 ? run + 1 : 0; best = Math.max(best, run); }
  let current = 0;
  const list = [...weeks];
  const last = list[list.length - 1];
  // La semana en curso (lunes a domingo): si todavía no vino pero no terminó, no cuenta en contra.
  if (last && last.n === 0 && !weekIsOver(last.week, today)) list.pop();
  for (let i = list.length - 1; i >= 0 && list[i].n > 0; i--) current++;
  return { current, best };
}

export function weekIsOver(monday: string, today: string): boolean {
  const end = new Date(`${monday}T12:00:00`); end.setDate(end.getDate() + 6);
  return new Date(`${today}T12:00:00`).getTime() > end.getTime();
}

/** Fidelidad en las últimas `n` semanas terminadas, contando desde la primera vez que vino
 *  (las semanas de antes no cuentan en contra). */
export function faithfulness(weeks: WeekCount[], today: string, n = 12): { pct: number; came: number; of: number } {
  const ended = weeks.filter((w) => weekIsOver(w.week, today));
  const first = ended.findIndex((w) => w.n > 0);
  const done = first < 0 ? [] : ended.slice(first).slice(-n);
  const came = done.filter((w) => w.n > 0).length;
  return { pct: done.length ? Math.round((came / done.length) * 100) : 0, came, of: done.length };
}

export const countDone = (m: Record<string, string> | null | undefined) => Object.values(m ?? {}).filter(Boolean).length;

export type GrowthInput = {
  readTotal: number;          // días que abrió el devocional
  planDone: number;           // lecturas del plan tildadas
  weeksAttended: number;      // semanas con asistencia (últimas 26)
  outings: number;            // salidas a evangelizar
  oneDone: number; courseDone: number; memberDone: number;
  baptized: boolean; member: boolean;
};

/** Puntos de crecimiento: suman lo que hace cada uno para crecer y servir. */
export function growthPoints(g: GrowthInput): number {
  return g.readTotal + g.planDone + g.weeksAttended * 3 + g.outings * 5 + (g.oneDone + g.courseDone) * 10 + g.memberDone * 5
    + (g.baptized ? 30 : 0) + (g.member ? 30 : 0);
}

export type GrowthLevel = { n: number; name: string; min: number; hint: string };
/** De la semilla a la cosecha (Marcos 4:28: "primero hierba, luego espiga, después grano lleno en la espiga"). */
export const GROWTH_LEVELS: GrowthLevel[] = [
  { n: 1, get name() { return tx('Semilla'); }, min: 0, get hint() { return tx('Recién empezás: cada día cuenta.'); } },
  { n: 2, get name() { return tx('Brote'); }, min: 40, get hint() { return tx('Ya se ve que algo está creciendo.'); } },
  { n: 3, get name() { return tx('Hierba'); }, min: 120, get hint() { return tx('Raíces firmes en la Palabra.'); } },
  { n: 4, get name() { return tx('Espiga'); }, min: 300, get hint() { return tx('Ya das fruto y ayudás a otros.'); } },
  { n: 5, get name() { return tx('Grano lleno'); }, min: 600, get hint() { return tx('Maduro, fiel y sirviendo.'); } },
  { n: 6, get name() { return tx('Cosecha'); }, min: 1000, get hint() { return tx('Un obrero de la mies.'); } },
];

export function growthLevel(points: number): { current: GrowthLevel; next: GrowthLevel | null; pct: number } {
  let i = 0;
  for (let k = 0; k < GROWTH_LEVELS.length; k++) if (points >= GROWTH_LEVELS[k].min) i = k;
  const current = GROWTH_LEVELS[i];
  const next = GROWTH_LEVELS[i + 1] ?? null;
  const pct = next ? Math.round(((points - current.min) / (next.min - current.min)) * 100) : 100;
  return { current, next, pct: Math.max(0, Math.min(100, pct)) };
}

/** Para servir en un ministerio: el discipulado uno a uno y el curso, completos. */
export function readyToServe(oneDone: number, oneTotal: number, courseDone: number, courseTotal: number): boolean {
  return (oneTotal <= 0 || oneDone >= oneTotal) && (courseTotal <= 0 || courseDone >= courseTotal);
}

export type Recognition = { id: string; title: string; hint: string; icon: string; earned: boolean; progress: number; goal: number };

export type RecognitionInput = {
  readBest: number; attendBest: number; attendCurrent: number;
  outingStreak: number; outings: number; oneDone: number; oneTotal: number; courseDone: number; courseTotal: number;
  planDone: number; planTotal: number; baptized: boolean; member: boolean;
};

export function recognitions(r: RecognitionInput): Recognition[] {
  const x = (id: string, title: string, hint: string, icon: string, progress: number, goal: number): Recognition =>
    ({ id, title, hint, icon, progress: Math.min(progress, goal), goal, earned: progress >= goal });
  return [
    x('read7', tx('Una semana en la Palabra'), tx('7 días seguidos con el devocional'), 'book-open', r.readBest, 7),
    x('read30', tx('Un mes en la Palabra'), tx('30 días seguidos'), 'book-open', r.readBest, 30),
    x('read365', tx('Un año en la Palabra'), tx('365 días seguidos'), 'award', r.readBest, 365),
    x('sun4', tx('Un mes sin faltar'), tx('4 semanas seguidas en la iglesia'), 'home', r.attendBest, 4),
    x('sun12', tx('Fiel 3 meses'), tx('12 semanas seguidas sin faltar'), 'home', r.attendBest, 12),
    x('sun26', tx('Nunca falta'), tx('26 semanas seguidas sin faltar'), 'star', r.attendBest, 26),
    x('win4', tx('Sembrador constante'), tx('4 semanas seguidas saliendo a evangelizar'), 'map', r.outingStreak, 4),
    x('win12', tx('Ganador de almas'), tx('12 semanas seguidas saliendo a evangelizar'), 'map-pin', r.outingStreak, 12),
    x('one', tx('Discipulado completo'), tx('Las clases uno a uno'), 'user-check', r.oneDone, Math.max(1, r.oneTotal)),
    x('course', tx('Curso completo'), tx('Todas las clases del curso'), 'check-circle', r.courseDone, Math.max(1, r.courseTotal)),
    x('plan', tx('Biblia completa'), tx('Terminaste tu plan de lectura'), 'book', r.planDone, Math.max(1, r.planTotal)),
    x('bapt', tx('Bautizado'), tx('Diste el paso del bautismo'), 'droplet', r.baptized ? 1 : 0, 1),
    x('member', tx('Miembro'), tx('Parte de la iglesia'), 'users', r.member ? 1 : 0, 1),
  ];
}
