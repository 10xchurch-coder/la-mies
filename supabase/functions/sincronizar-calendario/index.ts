// Trae las actividades de un calendario de Google o de Apple (enlace .ics / webcal) al calendario de la app.
//  * { all: true } con el encabezado x-cron: lo llama la base cada hora, para todos los enlaces activos.
//  * { feed_id }: "Actualizar ahora" desde la app (quien edita el calendario).
//  * { preview: true, url, skip }: probar un enlace antes de guardarlo; no guarda nada.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { DEFAULT_SKIP, parseIcs, type IcsEvent } from './ics.ts';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const DAY = 86400000;
type Feed = { id: string; church_id: string; url: string; skip_words: string };

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const words = (s: string | null | undefined) => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);

// Solo calendarios de internet: nunca una dirección de adentro de una red (este programa corre en un servidor).
const PRIVATE_HOST = /^(localhost$|.*\.local$|.*\.internal$|.*\.localhost$|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/i;

async function download(url: string): Promise<string> {
  const u = url.trim().replace(/^webcal:\/\//i, 'https://');
  if (!/^https:\/\//i.test(u)) throw new Error('El enlace tiene que empezar con https:// o webcal://');
  let host = '';
  try { host = new URL(u).hostname; } catch { throw new Error('Ese enlace no es una dirección válida.'); }
  if (!host.includes('.') || PRIVATE_HOST.test(host)) throw new Error('Ese enlace no es de un calendario público.');
  const r = await fetch(u, { headers: { 'User-Agent': 'LaMies/1.0 (calendario de la iglesia)', Accept: 'text/calendar, */*' }, redirect: 'follow' });
  if (!r.ok) throw new Error(`El calendario respondió ${r.status}. Revisá que el enlace sea público.`);
  if (Number(r.headers.get('content-length') ?? 0) > 6_000_000) throw new Error('El calendario es demasiado grande.');
  const text = await r.text();
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('Ese enlace no es un calendario (.ics).');
  if (text.length > 6_000_000) throw new Error('El calendario es demasiado grande.');
  return text;
}

function windowFor(_tz: string) {
  const now = Date.now();
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  return { from: iso(now - 7 * DAY), to: iso(now + 730 * DAY) };
}

const STOP = new Set(['de', 'la', 'el', 'los', 'las', 'en', 'con', 'del', 'y', 'a', 'al', 'para', 'the', 'of', 'and', 'at']);
const tokens = (s: string) => norm(s).split(' ').filter((w) => w && !STOP.has(w));
function lev1(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4) return false;
  let i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++d > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return d + (a.length - i) + (b.length - j) <= 1;
}
/** Mismo nombre aunque cambien acentos, mayúsculas, "de/la/con" o una letra ("Ferria" / "Feria"). */
export function sameTitle(a: string, b: string): boolean {
  const x = tokens(a), y = tokens(b);
  if (!x.length || !y.length) return norm(a) === norm(b);
  const [s, l] = x.length <= y.length ? [x, y] : [y, x];
  return s.every((w) => l.some((v) => lev1(w, v)));
}

type Existing = { id: string; title: string; starts_at: string; all_day: boolean; weekly: boolean; yearly: boolean; source_id: string | null; feed_hash: string | null };

async function syncFeed(admin: ReturnType<typeof createClient>, feed: Feed) {
  const { data: ch } = await admin.from('churches').select('timezone').eq('id', feed.church_id).maybeSingle();
  const tz = (ch as { timezone?: string } | null)?.timezone || 'America/Argentina/Buenos_Aires';
  const dayOf = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
  const dowOf = (iso: string) => new Date(`${dayOf(iso)}T12:00:00Z`).getUTCDay();
  try {
    const items = parseIcs(await download(feed.url), { tz, ...windowFor(tz), skip: words(feed.skip_words) });
    const prefix = `feed:${feed.id}:`;
    const { data: rows } = await admin.from('events').select('id, title, starts_at, all_day, weekly, yearly, source_id, feed_hash').eq('church_id', feed.church_id)
      .or(`source_id.like.${prefix}%,weekly.eq.true,yearly.eq.true,starts_at.gte.${new Date(Date.now() - 14 * DAY).toISOString()}`);
    const all = (rows ?? []) as Existing[];
    // Lo que se borró en la app no vuelve.
    const { data: ign } = await admin.from('calendar_feed_ignored').select('source_id').eq('feed_id', feed.id);
    const ignored = new Set(((ign ?? []) as { source_id: string }[]).map((x) => x.source_id));
    const have = new Map(all.filter((e) => e.source_id?.startsWith(prefix)).map((e) => [e.source_id!, e]));
    // Lo que ya estaba en la app (cargado a mano o traído antes) y es lo mismo: se adopta en vez de duplicarlo.
    const loose = all.filter((e) => !e.source_id?.startsWith('feed:'));
    let added = 0, changed = 0, adopted = 0;
    const keep = new Set<string>();
    const fresh: { it: IcsEvent; sid: string; hash: string }[] = [];
    for (const it of items as IcsEvent[]) {
      const sid = `${prefix}${it.key}`.slice(0, 500);
      keep.add(sid);
      if (ignored.has(sid)) continue;
      const hash = JSON.stringify([it.title, it.starts_at, it.ends_at, it.all_day, it.place, it.description, it.weekly, it.yearly]);
      const cur = have.get(sid);
      if (cur) {
        // Solo si cambió en el calendario: así lo que se arregló en la app (nombre, foto…) no se pisa cada hora.
        if (cur.feed_hash !== hash) {
          const { error } = await admin.from('events').update({ title: it.title.slice(0, 200), starts_at: it.starts_at, ends_at: it.ends_at, all_day: it.all_day, place: it.place, description: it.description, weekly: it.weekly, yearly: it.yearly, feed_hash: hash }).eq('id', cur.id);
          if (!error) changed++;
        }
        continue;
      }
      fresh.push({ it, sid, hash });
    }
    // Semanal: mismo día de la semana. Anual: mismo día y mes (puede estar guardado en otro año). Lo demás: mismo día.
    const match = (it: IcsEvent, e: Existing) => e.weekly === it.weekly && (it.weekly ? dowOf(e.starts_at) === dowOf(it.starts_at)
      : it.yearly && e.yearly ? dayOf(e.starts_at).slice(5) === dayOf(it.starts_at).slice(5) : dayOf(e.starts_at) === dayOf(it.starts_at));
    const adopt = async (f: { it: IcsEvent; sid: string; hash: string }, e: Existing) => {
      loose.splice(loose.indexOf(e), 1);
      const { error } = await admin.from('events').update({ source_id: f.sid, feed_hash: f.hash, starts_at: f.it.starts_at, ends_at: f.it.ends_at, all_day: f.it.all_day, yearly: f.it.yearly }).eq('id', e.id);
      if (!error) adopted++;
    };
    const left: typeof fresh = [];
    for (const f of fresh) {
      const e = loose.find((x) => match(f.it, x) && sameTitle(x.title, f.it.title));
      if (e) await adopt(f, e); else left.push(f);
    }
    // Mismo día, uno solo de cada lado y los dos de todo el día: es el mismo aunque el nombre esté traducido.
    const rest: typeof fresh = [];
    for (const f of left) {
      const mine = loose.filter((x) => !f.it.weekly && match(f.it, x) && x.all_day === f.it.all_day);
      const theirs = left.filter((g) => !g.it.weekly && dayOf(g.it.starts_at) === dayOf(f.it.starts_at));
      if (mine.length === 1 && theirs.length === 1) await adopt(f, mine[0]); else rest.push(f);
    }
    for (const f of rest) {
      const { error } = await admin.from('events').insert({ church_id: feed.church_id, title: f.it.title.slice(0, 200), starts_at: f.it.starts_at, ends_at: f.it.ends_at, all_day: f.it.all_day, place: f.it.place, description: f.it.description, weekly: f.it.weekly, yearly: f.it.yearly, source_id: f.sid, feed_hash: f.hash });
      if (!error) added++;
      else console.log('sincronizar-calendario: no se pudo agregar', f.it.title, error.message);
    }
    const gone = [...have.entries()].filter(([sid]) => !keep.has(sid)).map(([, e]) => e.id);
    if (gone.length) await admin.from('events').delete().in('id', gone);
    const status = `ok: ${items.length} actividades (${added} nuevas, ${adopted} ya estaban, ${changed} cambiadas, ${gone.length} sacadas)`;
    await admin.from('calendar_feeds').update({ last_sync_at: new Date().toISOString(), last_status: status, last_count: items.length }).eq('id', feed.id);
    return { ok: true, count: items.length, added, changed, adopted, removed: gone.length };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await admin.from('calendar_feeds').update({ last_sync_at: new Date().toISOString(), last_status: `error: ${msg}`.slice(0, 300) }).eq('id', feed.id);
    return { ok: false, error: msg };
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const body = await req.json().catch(() => ({}));

  const cron = req.headers.get('x-cron');
  if (cron) {
    const { data: k } = await admin.from('calendar_sync_key').select('secret').maybeSingle();
    if (!k || (k as { secret: string }).secret !== cron) return json({ error: 'sin_permiso' }, 403);
    const { data: feeds } = await admin.from('calendar_feeds').select('id, church_id, url, skip_words').eq('active', true);
    const out = [];
    for (const f of (feeds ?? []) as Feed[]) out.push({ id: f.id, ...(await syncFeed(admin, f)) });
    return json({ ok: true, feeds: out });
  }

  const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const { data: allowed } = await user.rpc('has_perm', { p_perm: 'cal.editar' });
  if (!allowed) return json({ error: 'sin_permiso' }, 403);
  // La iglesia de ejemplo no trae calendarios de afuera (a la demostración entra cualquiera).
  const { data: demo } = await user.rpc('is_demo_user');
  if (demo) return json({ error: 'sin_permiso' }, 403);

  if (body.preview) {
    try {
      const { data: church } = await user.rpc('current_church_id');
      const { data: ch } = await admin.from('churches').select('timezone').eq('id', church).maybeSingle();
      const tz = (ch as { timezone?: string } | null)?.timezone || 'America/Argentina/Buenos_Aires';
      const text = await download(String(body.url ?? ''));
      const skip = body.skip === undefined ? DEFAULT_SKIP : words(String(body.skip));
      const w = windowFor(tz);
      const all = parseIcs(text, { tz, ...w });
      const kept = parseIcs(text, { tz, ...w, skip });
      const keptKeys = new Set(kept.map((x) => x.key));
      return json({
        ok: true,
        items: kept.map((x) => ({ title: x.title, starts_at: x.starts_at, ends_at: x.ends_at, all_day: x.all_day, weekly: x.weekly, yearly: x.yearly })),
        skipped: all.filter((x) => !keptKeys.has(x.key)).map((x) => ({ title: x.title, starts_at: x.starts_at })),
      });
    } catch (e) {
      return json({ ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  }

  // Actualizar un enlace ahora: la fila se lee como el usuario (así se respeta la seguridad de su iglesia).
  const { data: feed } = await user.from('calendar_feeds').select('id, church_id, url, skip_words').eq('id', String(body.feed_id ?? '')).maybeSingle();
  if (!feed) return json({ error: 'no_existe' }, 404);
  return json(await syncFeed(admin, feed as Feed));
});
