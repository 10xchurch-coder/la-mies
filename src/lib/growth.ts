// Mi progreso y niveles: cuentas puras (sin pantalla). Dos escaleras de etapas que se desbloquean de a una:
// crecer (Marcos 4:28) y la Gran Comisión (Mateo 28:19-20, 2 Timoteo 2:2). Se prueba en tests/growth.test.ts.
import { tx } from './i18n';

export type WeekCount = { week: string; n: number };
export type GrowthOf = {
  today: string;
  self: boolean;
  contact: { id: string; name: string; has_account: boolean; saved_on: string | null; baptized: boolean; baptized_on: string | null;
    member_since: string | null; is_member: boolean;
    discipleship: { one?: Record<string, string>; course?: Record<string, string> } | null; discipleship_since: string | null } | null;
  course_name: string | null;
  serving: boolean;
  reading: { current: number; best: number; total: number; weeks: WeekCount[] };
  plan: { plan: string; started_on: string; done: number[] } | null;
  attendance: WeekCount[];
  evangelism: { sessions: number; streak_weeks: number; presentations: number; reached: number; came: number; baptized: number; reached_discipled: number } | null;
  disciples: { started: number; done: number; multiplying: number; gen2: number; gen3: number } | null;
};

/** Racha de semanas seguidas con al menos una asistencia. La semana en curso no corta la racha si todavía no terminó. */
export function weekStreaks(weeks: WeekCount[], today: string): { current: number; best: number } {
  let best = 0, run = 0;
  for (const w of weeks) { run = w.n > 0 ? run + 1 : 0; best = Math.max(best, run); }
  let current = 0;
  const list = [...weeks];
  const last = list[list.length - 1];
  if (last && last.n === 0 && !weekIsOver(last.week, today)) list.pop();
  for (let i = list.length - 1; i >= 0 && list[i].n > 0; i--) current++;
  return { current, best };
}

export function weekIsOver(monday: string, today: string): boolean {
  const end = new Date(`${monday}T12:00:00`); end.setDate(end.getDate() + 6);
  return new Date(`${today}T12:00:00`).getTime() > end.getTime();
}

/** Fidelidad en las últimas `n` semanas terminadas, contando desde la primera vez que vino. */
export function faithfulness(weeks: WeekCount[], today: string, n = 12): { pct: number; came: number; of: number } {
  const ended = weeks.filter((w) => weekIsOver(w.week, today));
  const first = ended.findIndex((w) => w.n > 0);
  const done = first < 0 ? [] : ended.slice(first).slice(-n);
  const came = done.filter((w) => w.n > 0).length;
  return { pct: done.length ? Math.round((came / done.length) * 100) : 0, came, of: done.length };
}

export const countDone = (m: Record<string, string> | null | undefined) => Object.values(m ?? {}).filter(Boolean).length;

/** Para servir en un ministerio: el discipulado uno a uno y el curso, completos. */
export function readyToServe(oneDone: number, oneTotal: number, courseDone: number, courseTotal: number): boolean {
  return (oneTotal <= 0 || oneDone >= oneTotal) && (courseTotal <= 0 || courseDone >= courseTotal);
}

// ---------- Escaleras ----------
export type Goal = { id: string; title: string; detail: string; icon: string; progress: number; goal: number; earned: boolean };
export type Stage = { n: number; name: string; hint: string; goals: Goal[]; complete: boolean };
export type Ladder = { stages: Stage[]; /** Índice de la etapa en curso (= stages.length si completó todo). */ current: number };

const goal = (id: string, title: string, detail: string, icon: string, progress: number, target: number): Goal =>
  ({ id, title, detail, icon, progress: Math.max(0, Math.min(progress, target)), goal: target, earned: progress >= target });

function ladder(raw: { name: string; hint: string; goals: (Goal | null)[] }[]): Ladder {
  const stages = raw
    .map((s) => ({ name: s.name, hint: s.hint, goals: s.goals.filter((g): g is Goal => !!g) }))
    .filter((s) => s.goals.length)
    .map((s, i) => ({ ...s, n: i + 1, complete: s.goals.every((g) => g.earned) }));
  let current = stages.findIndex((s) => !s.complete);
  if (current < 0) current = stages.length;
  return { stages, current };
}

export type GrowthInput = {
  readBest: number; attendBest: number; planStarted: boolean; planDone: number; planTotal: number;
  oneDone: number; oneTotal: number; courseDone: number; courseTotal: number; courseName: string;
  baptized: boolean; member: boolean; serving: boolean;
  useReading: boolean; usePlan: boolean;
};

/** Crecer: de la semilla al grano lleno (Marcos 4:28). */
export function growthLadder(g: GrowthInput): Ladder {
  const R = g.useReading, P = g.usePlan;
  const half = Math.ceil(g.planTotal / 2);
  return ladder([
    { name: tx('Semilla'), hint: tx('Echar raíces'), goals: [
      R ? goal('read7', tx('Una semana en la Palabra'), tx('Abrí el devocional del día 7 días seguidos. Cuenta tu mejor racha, aunque después se haya cortado.'), 'book-open', g.readBest, 7) : null,
      goal('sun4', tx('Un mes sin faltar'), tx('Vení a la iglesia 4 semanas seguidas. Cuenta la semana en que viniste a por lo menos una reunión y te anotaron en la asistencia.'), 'home', g.attendBest, 4),
      P ? goal('plan0', tx('Empezaste un plan'), tx('Elegí un plan de lectura de la Biblia y empezá a leer.'), 'bookmark', g.planStarted ? 1 : 0, 1) : null,
      goal('bapt', tx('Bautizado'), tx('Obedeciste al Señor en el bautismo. Lo anota el pastor o la secretaría en tu ficha.'), 'droplet', g.baptized ? 1 : 0, 1),
    ] },
    { name: tx('Brote'), hint: tx('Crecer cada día'), goals: [
      R ? goal('read30', tx('Un mes en la Palabra'), tx('Abrí el devocional del día 30 días seguidos.'), 'book-open', g.readBest, 30) : null,
      goal('sun12', tx('Fiel 3 meses'), tx('Vení a la iglesia 12 semanas seguidas sin faltar ninguna.'), 'home', g.attendBest, 12),
      g.oneTotal > 0 ? goal('one', tx('Discipulado completo'), tx('Terminá las {n} clases del discipulado uno a uno con tu maestro.', { n: g.oneTotal }), 'user-check', g.oneDone, g.oneTotal) : null,
      goal('member', tx('Miembro'), tx('Sos miembro de la iglesia. Lo anota el pastor o la secretaría en tu ficha.'), 'users', g.member ? 1 : 0, 1),
    ] },
    { name: tx('Hierba'), hint: tx('Firme en la fe'), goals: [
      R ? goal('read100', tx('100 días en la Palabra'), tx('Abrí el devocional del día 100 días seguidos.'), 'book-open', g.readBest, 100) : null,
      goal('sun26', tx('Medio año sin faltar'), tx('Vení a la iglesia 26 semanas seguidas sin faltar ninguna.'), 'home', g.attendBest, 26),
      g.courseTotal > 0 ? goal('course', tx('Graduado'), tx('Terminá las {n} clases de {course}. Con el discipulado y este curso completos ya podés servir en un ministerio.', { n: g.courseTotal, course: g.courseName }), 'award', g.courseDone, g.courseTotal) : null,
      P && g.planTotal > 0 ? goal('plan50', tx('Mitad del plan'), tx('Leé la mitad de tu plan de lectura.'), 'bookmark', g.planDone, half) : null,
    ] },
    { name: tx('Espiga'), hint: tx('Dar fruto y servir'), goals: [
      goal('serve', tx('Sirviendo'), tx('Servís en un ministerio de la iglesia (estás en su lista de gente).'), 'heart', g.serving ? 1 : 0, 1),
      R ? goal('read365', tx('Un año en la Palabra'), tx('Abrí el devocional del día 365 días seguidos.'), 'sun', g.readBest, 365) : null,
      goal('sun52', tx('Un año sin faltar'), tx('Vení a la iglesia 52 semanas seguidas sin faltar ninguna.'), 'star', g.attendBest, 52),
      P && g.planTotal > 0 ? goal('plan', tx('Plan terminado'), tx('Terminá tu plan de lectura completo.'), 'book', g.planDone, g.planTotal) : null,
    ] },
  ]);
}

export type MissionInput = {
  sessions: number; streak: number; presentations: number; reached: number; came: number; baptized: number;
  reachedDiscipled: number; discDone: number; multiplying: number; gen3: number; useDisc: boolean;
};

/** El próximo logro: el que está más cerca de cumplirse en la etapa en curso (para empujar a seguir). */
export function nextGoal(l: Ladder): Goal | null {
  const s = l.stages[l.current];
  if (!s) return null;
  const open = s.goals.filter((g) => !g.earned);
  open.sort((a, b) => b.progress / b.goal - a.progress / a.goal);
  return open[0] ?? null;
}

/** La Gran Comisión: ir, predicar, bautizar y hacer discípulos que hagan discípulos (2 Timoteo 2:2). */
export function missionLadder(m: MissionInput): Ladder {
  const D = m.useDisc;
  return ladder([
    { name: tx('Sembrador'), hint: tx('Salir a sembrar'), goals: [
      goal('out1', tx('Primera salida'), tx('Salí a evangelizar con la app, desde el Mapa. Cuenta cuando la salida termina.'), 'map', m.sessions, 1),
      goal('pres10', tx('10 presentaciones'), tx('Presentale el evangelio a 10 personas. Cuenta cada vez que en la app marcás que le presentaste el evangelio.'), 'message-circle', m.presentations, 10),
      goal('reach10', tx('10 personas alcanzadas'), tx('Anotá en la app a 10 personas a las que les predicaste o invitaste a la iglesia (en una salida, en la calle o con "Le prediqué o invité a alguien").'), 'user-plus', m.reached, 10),
      goal('win4', tx('Un mes saliendo'), tx('Salí a evangelizar 4 semanas seguidas.'), 'zap', m.streak, 4),
    ] },
    { name: tx('Regador'), hint: tx('Invitar y acompañar'), goals: [
      goal('out25', tx('25 salidas'), tx('Completá 25 salidas a evangelizar.'), 'map', m.sessions, 25),
      goal('pres50', tx('50 presentaciones'), tx('Presentale el evangelio a 50 personas.'), 'message-circle', m.presentations, 50),
      goal('came5', tx('Trajiste a 5'), tx('5 personas que vos anotaste vinieron a la iglesia (aparecen en la asistencia).'), 'home', m.came, 5),
      goal('bapt1', tx('Un bautismo'), tx('Una persona que vos anotaste se bautizó.'), 'droplet', m.baptized, 1),
    ] },
    { name: tx('Segador'), hint: tx('Ver el fruto'), goals: [
      goal('pres100', tx('100 presentaciones'), tx('Presentale el evangelio a 100 personas.'), 'message-circle', m.presentations, 100),
      goal('came10', tx('Trajiste a 10'), tx('10 personas que vos anotaste vinieron a la iglesia.'), 'home', m.came, 10),
      goal('bapt5', tx('5 bautismos'), tx('5 personas que vos anotaste se bautizaron.'), 'droplet', m.baptized, 5),
      goal('win12', tx('3 meses saliendo'), tx('Salí a evangelizar 12 semanas seguidas.'), 'zap', m.streak, 12),
    ] },
    { name: tx('Discipulador'), hint: tx('Enseñarles a guardar todo'), goals: [
      D ? goal('disc1', tx('Discipulaste a alguien'), tx('Terminaste el discipulado uno a uno con una persona: sos su maestro en Discipulado y completó todas las clases.'), 'user-check', m.discDone, 1) : null,
      D ? goal('fruit', tx('Fruto que permanece'), tx('Una persona que vos anotaste terminó el discipulado (con vos o con otro maestro).'), 'feather', m.reachedDiscipled, 1) : null,
      D ? goal('disc3', tx('3 discípulos'), tx('Terminaste el discipulado uno a uno con 3 personas.'), 'users', m.discDone, 3) : null,
      goal('came25', tx('Trajiste a 25'), tx('25 personas que vos anotaste vinieron a la iglesia.'), 'home', m.came, 25),
    ] },
    { name: tx('Multiplicador'), hint: tx('Discípulos que hacen discípulos'), goals: [
      D ? goal('multi1', tx('Tu discípulo discipula'), tx('Alguien que vos discipulaste está discipulando a otra persona. Segunda generación.'), 'git-branch', m.multiplying, 1) : null,
      D ? goal('disc10', tx('10 discípulos'), tx('Terminaste el discipulado uno a uno con 10 personas.'), 'users', m.discDone, 10) : null,
      D ? goal('multi3', tx('3 discípulos multiplicando'), tx('3 personas que vos discipulaste están discipulando a otros.'), 'git-branch', m.multiplying, 3) : null,
      goal('came50', tx('Trajiste a 50'), tx('50 personas que vos anotaste vinieron a la iglesia.'), 'home', m.came, 50),
      goal('bapt20', tx('20 bautismos'), tx('20 personas que vos anotaste se bautizaron.'), 'droplet', m.baptized, 20),
    ] },
    { name: tx('Pescador de hombres'), hint: tx('Cuatro generaciones'), goals: [
      D ? goal('gen3', tx('Cuarta generación'), tx('Vos discipulaste a alguien, que discipuló a otro, que ya está discipulando a otro más. Como Pablo, Timoteo, los hombres fieles y los otros (2 Timoteo 2:2).'), 'share-2', m.gen3, 1) : null,
      D ? goal('multi10', tx('10 discípulos multiplicando'), tx('10 personas que vos discipulaste están discipulando a otros.'), 'git-branch', m.multiplying, 10) : null,
      goal('came100', tx('Trajiste a 100'), tx('100 personas que vos anotaste vinieron a la iglesia.'), 'home', m.came, 100),
      goal('pres500', tx('500 presentaciones'), tx('Presentale el evangelio a 500 personas.'), 'message-circle', m.presentations, 500),
    ] },
  ]);
}
