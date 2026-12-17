// Fechas, horas y números en castellano rioplatense, sin depender de Intl.
// Si la app está en inglés (src/lib/i18n.ts), las fechas y los números salen como se escriben en inglés: este es el único lugar que lo decide.
import { getLang, txLocale, tx, txList } from './i18n';

const DAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']; // i18n-skip
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']; // i18n-skip
const DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']; // i18n-skip
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; // i18n-skip
const en = () => getLang() === 'en';
/** Un número con decimales: con coma en castellano ("2,3") y con punto en inglés ("2.3"). */
const dec = (n: number, digits = 1) => (en() ? n.toFixed(digits) : n.toFixed(digits).replace('.', ','));

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function fmtTime(d: Date | string | number): string {
  const x = new Date(d);
  return `${pad(x.getHours())}:${pad(x.getMinutes())}`;
}

/** "sáb 24 oct" */
export function fmtDay(d: Date | string | number): string {
  const x = new Date(d);
  if (en()) return `${DAYS_EN[x.getDay()]}, ${MONTHS_EN[x.getMonth()]} ${x.getDate()}`; // "Sat, Oct 24"
  return `${DAYS[x.getDay()]} ${x.getDate()} ${MONTHS[x.getMonth()]}`;
}

/** "sáb 24 oct 2026" */
export function fmtDayYear(d: Date | string | number): string {
  return `${fmtDay(d)}${en() ? ',' : ''} ${new Date(d).getFullYear()}`;
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "hoy", "ayer", "sáb 24 oct" */
export function fmtRelativeDay(d: Date | string | number): string {
  const x = new Date(d);
  const now = new Date();
  if (isSameDay(x, now)) return tx('hoy');
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (isSameDay(x, y)) return tx('ayer');
  return fmtDay(x);
}

/** "1 h 40 min" / "42 min" */
export function fmtMinutes(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return tx('{m} min', { m });
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? tx('{h} h {r} min', { h, r }) : `${h} h`;
}

/** "00:42:15" */
export function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** "2,3 km" / "850 m" */
export function fmtDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`;
  return `${dec(m / 1000)} km`;
}

/** Hace que una fecha "YYYY-MM-DD" de la base se lea bien. */
export function fmtDateOnly(s: string | null | undefined): string {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  if (en()) return `${MONTHS_EN[(m || 1) - 1]} ${d}, ${y}`; // "Oct 24, 2026"
  return `${d} ${MONTHS[(m || 1) - 1]} ${y}`;
}

/** Normaliza un celular argentino a formato wa.me (549 + área + número). */
export function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('549')) return digits;
  if (digits.startsWith('54')) return `549${digits.slice(2)}`;
  if (digits.startsWith('0')) return `549${digits.slice(1)}`;
  if (digits.startsWith('15')) return `549376${digits.slice(2)}`;
  return `549${digits}`;
}

export const INTEREST_LABEL: Record<string, string> = {
  get very() { return tx('Muy interesado'); },
  get some() { return tx('Interesado'); },
  get little() { return tx('Poco interés'); },
  get none() { return tx('No volver'); },
};

export const MARITAL_LABEL: Record<string, string> = {
  single: 'Soltero/a',
  married: 'Casado/a',
  get partner() { return tx('En pareja'); },
  widowed: 'Viudo/a',
  separated: 'Separado/a',
  divorced: 'Divorciado/a',
};

export const PROMISE_LABEL: Record<string, string> = { get sat() { return tx('sábado'); }, get sun() { return tx('domingo'); } };

export function groupWord(grouping: string | null | undefined, plural = false): string {
  if (grouping === 'bus_routes') return plural ? tx('Rutas') : tx('Ruta');
  return plural ? tx('Grupos') : tx('Grupo');
}
/** "Todas las rutas" / "Todos los grupos". */
export function allGroupsLabel(grouping: string | null | undefined): string {
  return grouping === 'bus_routes' ? tx('Todas las rutas') : tx('Todos los grupos');
}
/** Artículo que acompaña a la palabra: "la ruta" / "el grupo". */
export function groupArticle(grouping: string | null | undefined, kind: 'el' | 'mi' | 'tu' | 'todo' = 'el'): string {
  // En inglés no hay masculino ni femenino: "the route", "my group", "all my group".
  if (en()) return kind === 'el' ? 'the' : kind === 'mi' ? 'my' : kind === 'tu' ? 'your' : 'all';
  const fem = grouping === 'bus_routes';
  if (kind === 'el') return fem ? 'la' : 'el';
  if (kind === 'todo') return fem ? 'toda' : 'todo';
  return kind; // "mi" y "tu" no cambian
}

// ---------- Parte 2 ----------
const DAY_NAMES = txList(['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']);
export const dayName = (dow: number) => DAY_NAMES[dow] ?? '';

/** Fecha local como "YYYY-MM-DD" (como la guarda la base). */
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "YYYY-MM-DD" → Date local a las 12 (evita saltos por zona horaria). */
export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12);
}

/** "sáb 24 oct" para una fecha "YYYY-MM-DD". */
export function fmtDateShort(s: string): string {
  return fmtDay(parseDate(s));
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** Próximas fechas (desde hoy) que caen en esos días de la semana. */
export function upcomingDates(dows: number[], count: number, from = new Date()): string[] {
  const out: string[] = [];
  let d = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 12);
  for (let i = 0; i < 400 && out.length < count; i++) {
    if (dows.includes(d.getDay())) out.push(isoDate(d));
    d = addDays(d, 1);
  }
  return out;
}

/** El sábado del último fin de semana (o de este, si hoy es sábado o domingo). */
export function lastSaturday(from = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 12);
  const back = (d.getDay() + 1) % 7; // sáb 0, dom 1, lun 2...
  return isoDate(addDays(d, -back));
}

export const ROLE_LABEL: Record<string, string> = {
  get member() { return tx('Miembro'); },
  get captain() { return tx('Jefe de ruta'); },
  get evangelism() { return tx('Coordinador de evangelismo'); },
  get deacon() { return tx('Diácono'); },
  get secretary() { return tx('Secretaría'); },
  get assistant_pastor() { return tx('Pastor asistente'); },
  get app_admin() { return tx('Administrador de la app'); },
  get admin() { return tx('Pastor'); },
};

export const STATUS_LABEL: Record<string, string> = { get contact() { return tx('Contacto'); }, get visitor() { return tx('Visita'); }, get member() { return tx('Miembro'); }, get inactive() { return tx('Inactivo'); } };

export const FAITH_LABEL: Record<string, { label: string; hint: string; tone: 'green' | 'blue' | 'amber' | 'gray' | 'red' }> = {
  fiel: { get label() { return tx('Nunca falta'); }, get hint() { return tx('95% o más'); }, tone: 'green' },
  constante: { get label() { return tx('Casi siempre'); }, hint: '80 a 95%', tone: 'green' },
  frecuente: { get label() { return tx('Seguido'); }, get hint() { return tx('la mitad o más'); }, tone: 'blue' },
  ocasional: { get label() { return tx('A veces'); }, get hint() { return tx('como una vez por mes'); }, tone: 'amber' },
  esporadico: { get label() { return tx('Muy de vez en cuando'); }, get hint() { return tx('menos de una vez por mes'); }, tone: 'red' },
  inactivo: { get label() { return tx('Dejó de venir'); }, get hint() { return tx('no vino en este período'); }, tone: 'red' },
  sin_asistencia: { get label() { return tx('Nunca vino'); }, get hint() { return tx('todavía sin asistencia'); }, tone: 'gray' },
  nuevo: { get label() { return tx('Nuevo'); }, get hint() { return tx('recién agregado'); }, tone: 'gray' },
};

export const KIND_LABEL: Record<string, string> = { get soulwinning() { return tx('Evangelismo'); }, get flyers() { return tx('Volantes'); } };

/** Saca el id de un link de YouTube (youtu.be/x, watch?v=x, live/x, shorts/x). */
export function youtubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = url.match(/(?:youtu\.be\/|v=|\/live\/|\/shorts\/|\/embed\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

export function fmtBytes(n: number | null | undefined): string {
  if (!n) return '';
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${dec(n / 1024 / 1024)} MB`;
}

// ---------- Fechas de nacimiento ----------
/** Edad cumplida a partir de una fecha ISO (AAAA-MM-DD). */
export function ageFrom(birthdate: string | null | undefined, today = new Date()): number | null {
  if (!birthdate) return null;
  const [y, m, d] = birthdate.split('-').map(Number);
  if (!y || !m || !d) return null;
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age--;
  return age >= 0 && age <= 120 ? age : null;
}

/** Edad para mostrar: la fecha de nacimiento manda; si no hay, la edad anotada. */
export function displayAge(p: { birthdate?: string | null; age?: number | null }): number | null {
  return ageFrom(p.birthdate) ?? p.age ?? null;
}

/** "DD/MM/AAAA" → ISO, o null si no es una fecha válida. */
/** `future`: aceptar años que vienen (eventos); sin eso solo fechas pasadas, como un cumpleaños o un bautismo. */
export function parseDateAR(text: string, future = false): string | null {
  const m = text.trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (!m) return null;
  const d = Number(m[1]); const mo = Number(m[2]); const y = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > new Date().getFullYear() + (future ? 20 : 0)) return null;
  const dt = new Date(y, mo - 1, d);
  if (dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** ISO → "DD/MM/AAAA" para mostrar en un campo. */
export function fmtDateAR(iso: string | null | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : '';
}

/**
 * Lo que escribe la persona en "edad o fecha de nacimiento": "7" es edad, "12/03/2018" es fecha.
 * Devuelve las dos cosas listas para guardar.
 */
export function parseAgeOrBirthdate(text: string): { age: number | null; birthdate: string | null } {
  const t = text.trim();
  if (!t) return { age: null, birthdate: null };
  const iso = parseDateAR(t);
  if (iso) return { age: ageFrom(iso), birthdate: iso };
  const n = Number(t.replace(/\D/g, ''));
  return { age: Number.isFinite(n) && t.replace(/\D/g, '').length > 0 && n >= 0 && n <= 120 ? n : null, birthdate: null };
}

/** Escribe la fecha con barras mientras se tipea: "12032018" → "12/03/2018". Si son 1 a 3 dígitos, se deja como edad. */
export function maskDateOrAge(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 3 && !text.includes('/')) return digits;
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** $ 12.345,50 (pesos) o US$ 100. En inglés: $ 12,345.50 */
export function fmtMoney(n: number | string | null | undefined, currency = 'ARS'): string {
  const v = Number(n) || 0;
  const s = Math.abs(v).toLocaleString(txLocale(), { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  return `${v < 0 ? '−' : ''}${currency === 'USD' ? 'US$' : '$'} ${s}`;
}

/** "12.345,50" o "12345.5" → 12345.5 */
export function parseMoney(t: string): number | null {
  let s = t.replace(/[^0-9.,]/g, '');
  if (!s) return null;
  // En inglés la coma separa los miles ("1,500" o "1,500.50"). En castellano no cambia nada de lo de siempre.
  if (en() && (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s))) s = s.replace(/,/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) ?? []).length > 1 || /\.\d{3}$/.test(s)) s = s.replace(/\./g, '');
  const v = Number(s);
  return Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
}

/** Mientras se escribe una fecha: deja solo números y pone las barras solas (23051990 → 23/05/1990).
 *  Si se borra justo una barra, se borra también el número de antes, para que el borrar no se trabe. */
export function maskDateAR(next: string, prev = ''): string {
  let digits = next.replace(/\D/g, '').slice(0, 8);
  if (next.length < prev.length && prev.endsWith('/') && !next.endsWith('/')) digits = digits.slice(0, -1);
  if (digits.length <= 2) return digits.length === 2 && next.length > prev.length ? `${digits}/` : digits;
  if (digits.length <= 4) {
    const s = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits.length === 4 && next.length > prev.length ? `${s}/` : s;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

const TITLES = new Set(['pastor', 'pastora', 'pr', 'pr.', 'ps', 'ps.', 'hno', 'hno.', 'hna', 'hna.', 'hermano', 'hermana', 'diacono', 'diácono', 'misionero', 'misionera', 'evangelista']);
/** Nombre corto para mostrar: el primer nombre, pero con el título si lo tiene ("Pastor Pablo", no "Pastor"). */
export function shortName(full: string | null | undefined): string {
  const w = (full ?? '').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return '';
  return w.length > 1 && TITLES.has(w[0].toLowerCase()) ? `${w[0]} ${w[1]}` : w[0];
}
