// Lee un calendario en formato iCal (.ics), el que dan Google Calendar y el Calendario de Apple (iCloud).
// Devuelve las actividades listas para guardar en "events". Sin dependencias: se usa igual en la app,
// en las pruebas y en la función "sincronizar-calendario" (allá hay una copia idéntica de este archivo).

export type IcsEvent = {
  key: string;            // identificador estable (UID + fecha si es una de varias)
  title: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  place: string | null;
  description: string | null;
  weekly: boolean;
  yearly: boolean;
};

type Prop = { params: Record<string, string>; value: string };
type Raw = Record<string, Prop[]>;
type When = { allDay: true; date: string } | { allDay: false; at: Date };

const DAY = 86400000;

function unfold(text: string): string[] {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

function parseLine(line: string): { name: string; params: Record<string, string>; value: string } | null {
  let inQ = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQ = !inQ;
    else if (c === ':' && !inQ) { colon = i; break; }
  }
  if (colon < 0) return null;
  const head = line.slice(0, colon).split(';');
  const params: Record<string, string> = {};
  for (const p of head.slice(1)) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: head[0].toUpperCase(), params, value: line.slice(colon + 1) };
}

const unescape = (s: string) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();

/** Diferencia (ms) entre la hora de una zona y UTC en ese momento. */
function tzOffset(at: number, tz: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(at));
    const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(at / 1000) * 1000;
  } catch {
    return -3 * 3600000;
  }
}

function wallToUtc(y: number, mo: number, d: number, h: number, mi: number, s: number, tz: string): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  let t = guess - tzOffset(guess, tz);
  t = guess - tzOffset(t, tz);
  return new Date(t);
}

function offsetStr(date: string, tz: string): string {
  const off = Math.round(tzOffset(new Date(`${date}T12:00:00Z`).getTime(), tz) / 60000);
  const sign = off < 0 ? '-' : '+';
  const a = Math.abs(off);
  return `${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

function parseWhen(p: Prop | undefined, tz: string): When | null {
  if (!p) return null;
  const v = p.value.trim();
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (p.params.VALUE === 'DATE' || h === undefined) return { allDay: true, date: `${y}-${mo}-${d}` };
  if (z) return { allDay: false, at: new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s ?? 0))) };
  return { allDay: false, at: wallToUtc(+y, +mo, +d, +h, +mi, +(s ?? 0), p.params.TZID || tz) };
}

/** Fecha (YYYY-MM-DD) de un momento en la zona dada. */
function dateIn(at: Date, tz: string): string {
  return new Date(at.getTime() + tzOffset(at.getTime(), tz)).toISOString().slice(0, 10);
}
const addDaysIso = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const whenKey = (w: When, tz: string) => (w.allDay ? w.date : dateIn(w.at, tz));
const shift = (w: When, days: number): When => (w.allDay ? { allDay: true, date: addDaysIso(w.date, days) } : { allDay: false, at: new Date(w.at.getTime() + days * DAY) });

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function shouldSkip(title: string, description: string | null, words: string[]): boolean {
  const hay = norm(`${title}\n${description ?? ''}`);
  return words.map((w) => norm(w.trim())).filter(Boolean).some((w) => hay.includes(w));
}

type Rule = { freq: string; interval: number; count?: number; until?: string; byday: number[] };
const DOW: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

function parseRule(v: string | undefined, tz: string): Rule | null {
  if (!v) return null;
  const o: Record<string, string> = {};
  for (const part of v.split(';')) { const [k, x] = part.split('='); if (k && x) o[k.toUpperCase()] = x; }
  if (!o.FREQ) return null;
  let until: string | undefined;
  if (o.UNTIL) { const w = parseWhen({ params: {}, value: o.UNTIL }, tz); if (w) until = whenKey(w, tz); }
  const byday = (o.BYDAY ?? '').split(',').map((x) => DOW[x.replace(/^[+-]?\d+/, '')]).filter((x) => x !== undefined);
  return { freq: o.FREQ.toUpperCase(), interval: Math.max(1, Number(o.INTERVAL) || 1), count: o.COUNT ? Number(o.COUNT) : undefined, until, byday };
}

/** Fechas (días desde el inicio) en que cae una regla repetida, dentro de [from, to]. */
function expand(start: When, rule: Rule, tz: string, from: string, to: string): number[] {
  const first = whenKey(start, tz);
  const out: number[] = [];
  let n = 0;
  const stop = rule.until && rule.until < to ? rule.until : to;
  const take = (day: string) => {
    if (day < first) return true;
    n++;
    if (rule.count && n > rule.count) return false;
    if (day > stop) return false;
    if (day >= from) out.push(Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / DAY));
    return true;
  };
  const d0 = new Date(`${first}T12:00:00Z`);
  for (let i = 0; i < 3000; i++) {
    if (rule.freq === 'DAILY') { if (!take(addDaysIso(first, i * rule.interval))) break; }
    else if (rule.freq === 'WEEKLY') {
      const days = rule.byday.length ? [...rule.byday].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)) : [d0.getUTCDay()];
      const monday = addDaysIso(first, -((d0.getUTCDay() + 6) % 7) + i * 7 * rule.interval);
      let go = true;
      for (const dw of days) { if (!take(addDaysIso(monday, (dw + 6) % 7))) { go = false; break; } }
      if (!go) break;
    } else if (rule.freq === 'MONTHLY' || rule.freq === 'YEARLY') {
      const step = rule.freq === 'MONTHLY' ? rule.interval : rule.interval * 12;
      const d = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + i * step, 1, 12));
      const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 12)).getUTCDate();
      if (d0.getUTCDate() > last) { if (d.toISOString().slice(0, 10) > stop) break; continue; }
      d.setUTCDate(d0.getUTCDate());
      if (!take(d.toISOString().slice(0, 10))) break;
    } else break;
  }
  return out;
}

export function parseIcs(text: string, opts: { tz?: string; from: string; to: string; skip?: string[] }): IcsEvent[] {
  const tz = opts.tz || 'America/Argentina/Buenos_Aires';
  let calTz = tz;
  const raws: Raw[] = [];
  let cur: Raw | null = null;
  let depth = 0;
  for (const line of unfold(text)) {
    const p = parseLine(line);
    if (!p) continue;
    if (p.name === 'X-WR-TIMEZONE' && !cur) calTz = p.value.trim() || tz;
    if (p.name === 'BEGIN') { if (p.value.toUpperCase() === 'VEVENT' && depth === 0) cur = {}; else if (cur) depth++; continue; }
    if (p.name === 'END') { if (cur && depth > 0) depth--; else if (cur && p.value.toUpperCase() === 'VEVENT') { raws.push(cur); cur = null; } continue; }
    if (cur && depth === 0) (cur[p.name] ??= []).push({ params: p.params, value: p.value });
  }
  const g = (r: Raw, k: string) => r[k]?.[0];
  const overrides = new Set<string>();
  for (const r of raws) { const rid = parseWhen(g(r, 'RECURRENCE-ID'), calTz); if (rid) overrides.add(`${g(r, 'UID')?.value}|${whenKey(rid, calTz)}`); }

  const out: IcsEvent[] = [];
  for (const r of raws) {
    if ((g(r, 'STATUS')?.value ?? '').toUpperCase() === 'CANCELLED') continue;
    const start = parseWhen(g(r, 'DTSTART'), calTz);
    if (!start) continue;
    const title = unescape(g(r, 'SUMMARY')?.value ?? '') || '(sin nombre)';
    const description = unescape(g(r, 'DESCRIPTION')?.value ?? '') || null;
    if (opts.skip?.length && shouldSkip(title, description, opts.skip)) continue;
    const place = unescape(g(r, 'LOCATION')?.value ?? '') || null;
    const uid = g(r, 'UID')?.value ?? `${title}-${whenKey(start, calTz)}`;
    let end = parseWhen(g(r, 'DTEND'), calTz);
    if (!end && g(r, 'DURATION')) {
      const m = /P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(g(r, 'DURATION')!.value);
      const ms = m ? ((+(m[1] ?? 0) * 7 + +(m[2] ?? 0)) * DAY + (+(m[3] ?? 0)) * 3600000 + (+(m[4] ?? 0)) * 60000) : 0;
      end = start.allDay ? { allDay: true, date: addDaysIso(start.date, Math.round(ms / DAY)) } : { allDay: false, at: new Date(start.at.getTime() + ms) };
    }
    const make = (s: When, e: When | null, key: string, weekly = false, yearly = false): IcsEvent => {
      if (s.allDay) {
        const lastDay = e && e.allDay ? addDaysIso(e.date, -1) : s.date;
        const off = offsetStr(s.date, calTz);
        return { key, title, place, description, weekly, yearly, all_day: true, starts_at: `${s.date}T00:00:00${off}`, ends_at: lastDay > s.date ? `${lastDay}T23:59:00${offsetStr(lastDay, calTz)}` : null };
      }
      return { key, title, place, description, weekly, yearly, all_day: false, starts_at: s.at.toISOString(), ends_at: e && !e.allDay ? e.at.toISOString() : null };
    };
    const rid = parseWhen(g(r, 'RECURRENCE-ID'), calTz);
    if (rid) { // una fecha cambiada de una serie
      const k = whenKey(start, calTz);
      if (k <= opts.to && (end ? whenKey(end, calTz) : k) >= opts.from) out.push(make(start, end, `${uid}|${whenKey(rid, calTz)}`));
      continue;
    }
    const rule = parseRule(g(r, 'RRULE')?.value, calTz);
    if (!rule) {
      const k = whenKey(start, calTz);
      const ek = end ? whenKey(end.allDay ? shift(end, -1) : end, calTz) : k;
      if (k <= opts.to && ek >= opts.from) out.push(make(start, end, uid));
      continue;
    }
    const open = !rule.count && !rule.until;
    if (open && rule.freq === 'YEARLY' && rule.interval === 1) { out.push(make(start, end, uid, false, true)); continue; }
    if (open && rule.freq === 'WEEKLY' && rule.interval === 1 && rule.byday.length <= 1 && !start.allDay) { out.push(make(start, end, uid, true)); continue; }
    const ex = new Set<string>();
    for (const e of r.EXDATE ?? []) for (const v of e.value.split(',')) { const w = parseWhen({ params: e.params, value: v }, calTz); if (w) ex.add(whenKey(w, calTz)); }
    for (const days of expand(start, rule, calTz, opts.from, opts.to)) {
      const s = shift(start, days);
      const k = whenKey(s, calTz);
      if (ex.has(k) || overrides.has(`${uid}|${k}`)) continue;
      out.push(make(s, end ? shift(end, days) : null, `${uid}|${k}`));
    }
  }
  return out.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

export const DEFAULT_SKIP = ['potencial', 'potential', 'tentativo', 'tentative'];
