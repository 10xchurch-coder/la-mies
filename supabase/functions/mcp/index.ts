// La Mies para la IA (conector MCP).
// El pastor, la secretaría o un administrador conecta La Mies a su IA (Claude, ChatGPT u otra) y le habla:
// "agregá el campamento del 18 al 20 de enero, $60.000…" y la IA lo hace en la app.
// * Entrada: la IA inicia sesión con la cuenta de La Mies (OAuth 2.1 de Supabase) y la persona la autoriza
//   en /autorizar. Cada pedido trae el token de esa persona: todo pasa con SUS permisos (la seguridad de la base).
// * Por ahora solo para el equipo (is_staff): miembros comunes no pueden usarlo.
// * Protocolo: MCP por HTTP (JSON-RPC, sin estado).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const RESOURCE = `${SUPABASE_URL}/functions/v1/mcp`;
const META = `${RESOURCE}/.well-known/oauth-protected-resource`;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id',
  'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id',
};
const json = (b: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json', ...extra } });

const IMAGE_KEYS = ['culto', 'santa_cena', 'bautismo', 'futbol', 'asado', 'comida', 'feria', 'hombres', 'mujeres', 'jovenes', 'ninos', 'oracion', 'estudio', 'musica', 'evangelismo', 'conferencia', 'campamento', 'aniversario'];

// ---------- fechas en la zona de la iglesia ----------
function offsetOf(date: string, tz: string): string {
  try {
    const at = new Date(`${date}T12:00:00Z`);
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(at);
    const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const off = Math.round((Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - at.getTime()) / 60000);
    const a = Math.abs(off);
    return `${off < 0 ? '-' : '+'}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
  } catch { return '-03:00'; }
}
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isTime = (s: unknown): s is string => typeof s === 'string' && /^\d{1,2}:\d{2}$/.test(s);
const pad = (t: string) => t.padStart(5, '0');
function localDay(iso: string, tz: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}
function localTime(iso: string, tz: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
}

// ---------- herramientas ----------
type Ctx = { db: SupabaseClient; uid: string; church: string; tz: string };
type Tool = { name: string; description: string; inputSchema: Record<string, unknown>; annotations?: Record<string, unknown>; run: (a: Record<string, unknown>, c: Ctx) => Promise<unknown> };
const S = (props: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const str = (description: string, extra: Record<string, unknown> = {}) => ({ type: 'string', description, ...extra });
const bool = (description: string) => ({ type: 'boolean', description });
const num = (description: string) => ({ type: 'number', description });
function ok<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

const EVENT_FIELDS = {
  title: str('Event name, in Spanish (Argentina), e.g. "Campamento de jóvenes".'),
  date: str('Start date, YYYY-MM-DD.'),
  end_date: str('Last day for multi-day events, YYYY-MM-DD. Omit for one-day events.'),
  time: str('Start time HH:MM (24h, church local time). Omit for all-day events.'),
  end_time: str('End time HH:MM (24h). Optional.'),
  place: str('Where it happens, e.g. "En la iglesia" or "Casa del pastor".'),
  description: str('Details people should know, in Spanish. Plain text.'),
  cost: str('Cost as people should read it, e.g. "$60.000" or "Gratis".'),
  program: str('Short program / what will happen.'),
  bring: str('What to bring.'),
  weekly: bool('Repeats every week on the same weekday.'),
  yearly: bool('Repeats every year on the same date.'),
  registration: bool('People can sign up in the app.'),
  reg_price: num('Sign-up price in pesos (number).'),
  reg_deadline: str('Last day to sign up, YYYY-MM-DD.'),
  image_key: str(`Picture for the event. One of: ${IMAGE_KEYS.join(', ')}.`, { enum: IMAGE_KEYS }),
};

function eventRow(a: Record<string, unknown>, tz: string, partial: boolean) {
  const row: Record<string, unknown> = {};
  for (const k of ['title', 'place', 'description', 'cost', 'program', 'bring', 'weekly', 'yearly', 'registration', 'reg_price', 'image_key']) if (k in a) row[k] = a[k];
  if ('reg_deadline' in a) { if (a.reg_deadline && !isDate(a.reg_deadline)) throw new Error('reg_deadline must be YYYY-MM-DD'); row.reg_deadline = a.reg_deadline || null; }
  if (a.image_key && !IMAGE_KEYS.includes(String(a.image_key))) throw new Error(`image_key must be one of ${IMAGE_KEYS.join(', ')}`);
  if ('date' in a || 'time' in a || 'end_date' in a || 'end_time' in a) {
    if (!isDate(a.date)) throw new Error('date (YYYY-MM-DD) is required when changing the date or time');
    const d = a.date as string;
    const allDay = !isTime(a.time);
    row.all_day = allDay;
    row.starts_at = allDay ? `${d}T00:00:00${offsetOf(d, tz)}` : `${d}T${pad(a.time as string)}:00${offsetOf(d, tz)}`;
    const ed = isDate(a.end_date) ? a.end_date as string : d;
    if (a.end_date && !isDate(a.end_date)) throw new Error('end_date must be YYYY-MM-DD');
    if (ed < d) throw new Error('end_date is before date');
    if (isTime(a.end_time)) row.ends_at = `${ed}T${pad(a.end_time as string)}:00${offsetOf(ed, tz)}`;
    else row.ends_at = ed > d ? `${ed}T23:59:00${offsetOf(ed, tz)}` : null;
  } else if (!partial) throw new Error('date is required');
  if (!partial && !String(a.title ?? '').trim()) throw new Error('title is required');
  return row;
}

function showEvent(e: Record<string, unknown>, tz: string) {
  const s = e.starts_at as string;
  return {
    id: e.id, title: e.title,
    date: localDay(s, tz), time: e.all_day ? null : localTime(s, tz),
    end_date: e.ends_at ? localDay(e.ends_at as string, tz) : null,
    weekly: e.weekly, yearly: e.yearly, place: e.place, description: e.description, cost: e.cost,
    registration: e.registration, reg_price: e.reg_price, reg_deadline: e.reg_deadline, image_key: e.image_key,
    from_linked_calendar: typeof e.source_id === 'string' && (e.source_id as string).startsWith('feed:'),
  };
}

const TOOLS: Tool[] = [
  {
    name: 'church_overview',
    description: 'Start here. Returns the church name, time zone, today\'s date there, the weekly services, and who is signed in. All app text is Spanish (Argentina, voseo).',
    inputSchema: S({}),
    annotations: { readOnlyHint: true },
    async run(_a, c) {
      const [ch, sv, me] = await Promise.all([
        c.db.from('churches').select('name, timezone').eq('id', c.church).maybeSingle(),
        c.db.from('church_services').select('id, name, dow, time, active').eq('church_id', c.church).order('dow'),
        c.db.from('profiles').select('display_name').eq('id', c.uid).maybeSingle(),
      ]);
      const days = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
      return {
        church: ch.data?.name, timezone: c.tz, today: localDay(new Date().toISOString(), c.tz),
        signed_in_as: me.data?.display_name,
        weekly_services: (sv.data ?? []).filter((s) => s.active !== false).map((s) => ({ name: s.name, day: days[s.dow], time: s.time })),
      };
    },
  },
  {
    name: 'list_events',
    description: 'List calendar events (special dates, weekly and yearly activities) between two dates. Use it to find an event id before updating or deleting.',
    inputSchema: S({ from: str('From date YYYY-MM-DD (default today).'), to: str('To date YYYY-MM-DD (default 120 days from today).'), search: str('Optional words in the title.') }),
    annotations: { readOnlyHint: true },
    async run(a, c) {
      const today = localDay(new Date().toISOString(), c.tz);
      const from = isDate(a.from) ? a.from : today;
      const to = isDate(a.to) ? a.to : new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10);
      let q = c.db.from('events').select('*').eq('church_id', c.church)
        .or(`weekly.eq.true,yearly.eq.true,and(starts_at.lte.${to}T23:59:59${offsetOf(to, c.tz)},or(starts_at.gte.${from}T00:00:00${offsetOf(from, c.tz)},ends_at.gte.${from}T00:00:00${offsetOf(from, c.tz)}))`)
        .order('starts_at').limit(300);
      if (typeof a.search === 'string' && a.search.trim()) q = q.ilike('title', `%${a.search.trim()}%`);
      return (ok(await q) as Record<string, unknown>[]).map((e) => showEvent(e, c.tz));
    },
  },
  {
    name: 'create_event',
    description: 'Add an event to the church calendar. Write texts in Spanish (Argentina). For multi-day events give date and end_date. Show the user what you will add if anything is unclear.',
    inputSchema: S(EVENT_FIELDS, ['title', 'date']),
    async run(a, c) {
      const row = { ...eventRow(a, c.tz, false), church_id: c.church, created_by: c.uid };
      const e = ok(await c.db.from('events').insert(row).select('*').single()) as Record<string, unknown>;
      return { created: showEvent(e, c.tz) };
    },
  },
  {
    name: 'update_event',
    description: 'Change an event. Send its id (from list_events) and only the fields to change. To change the date or time, send date (and time/end_date if needed).',
    inputSchema: S({ id: str('Event id.'), ...EVENT_FIELDS }, ['id']),
    async run(a, c) {
      const { id, ...rest } = a;
      const row = eventRow(rest, c.tz, true);
      if (!Object.keys(row).length) throw new Error('Nothing to change');
      const e = ok(await c.db.from('events').update(row).eq('id', String(id)).select('*').maybeSingle()) as Record<string, unknown> | null;
      if (!e) throw new Error('Event not found (or you cannot edit it)');
      return { updated: showEvent(e, c.tz) };
    },
  },
  {
    name: 'delete_event',
    description: 'Remove an event from the calendar. Confirm with the user first. Events that came from a linked Google/Apple calendar stay removed.',
    inputSchema: S({ id: str('Event id.') }, ['id']),
    annotations: { destructiveHint: true },
    async run(a, c) {
      const r = ok(await c.db.from('events').delete().eq('id', String(a.id)).select('id, title')) as { title: string }[];
      if (!r.length) throw new Error('Event not found (or you cannot delete it)');
      return { deleted: r[0].title };
    },
  },
  {
    name: 'list_home_cards',
    description: 'List the cards the church added to the home screen card stack (the app also shows this week\'s events automatically).',
    inputSchema: S({}),
    annotations: { readOnlyHint: true },
    async run(_a, c) {
      return ok(await c.db.from('home_cards').select('id, title, body, image_key, event_id, starts_on, ends_on, sort_order, active').eq('church_id', c.church).order('sort_order'));
    },
  },
  {
    name: 'create_home_card',
    description: 'Add a card to the home screen stack (an announcement everyone sees when opening the app). Body max 160 characters, Spanish. Link event_id so tapping opens the event. Use ends_on so it disappears after the date.',
    inputSchema: S({
      title: str('Card title (max 80).'), body: str('Short text (max 160).'), event_id: str('Optional event id to open when tapped.'),
      image_key: str(`Picture: ${IMAGE_KEYS.join(', ')}.`, { enum: IMAGE_KEYS }), starts_on: str('First day to show, YYYY-MM-DD (default today).'),
      ends_on: str('Last day to show, YYYY-MM-DD.'), sort_order: num('Position (lower shows first).'),
    }, ['title']),
    async run(a, c) {
      const row: Record<string, unknown> = { church_id: c.church, created_by: c.uid, title: String(a.title).slice(0, 80), active: true };
      for (const k of ['body', 'event_id', 'image_key', 'sort_order']) if (a[k] != null) row[k] = a[k];
      if (typeof row.body === 'string' && row.body.length > 160) throw new Error('body is longer than 160 characters');
      row.starts_on = isDate(a.starts_on) ? a.starts_on : localDay(new Date().toISOString(), c.tz);
      if (isDate(a.ends_on)) row.ends_on = a.ends_on;
      return { created: ok(await c.db.from('home_cards').insert(row).select('*').single()) };
    },
  },
  {
    name: 'update_home_card',
    description: 'Change a home screen card (send id and the fields to change; active=false hides it).',
    inputSchema: S({ id: str('Card id.'), title: str('Title.'), body: str('Text (max 160).'), event_id: str('Event id.'), image_key: str('Picture.', { enum: IMAGE_KEYS }), starts_on: str('YYYY-MM-DD'), ends_on: str('YYYY-MM-DD'), sort_order: num('Position.'), active: bool('Shown or hidden.') }, ['id']),
    async run(a, c) {
      const { id, ...rest } = a;
      const r = ok(await c.db.from('home_cards').update(rest).eq('id', String(id)).select('*').maybeSingle());
      if (!r) throw new Error('Card not found');
      return { updated: r };
    },
  },
  {
    name: 'delete_home_card',
    description: 'Remove a card from the home screen stack.',
    inputSchema: S({ id: str('Card id.') }, ['id']),
    annotations: { destructiveHint: true },
    async run(a, c) {
      const r = ok(await c.db.from('home_cards').delete().eq('id', String(a.id)).select('title')) as { title: string }[];
      if (!r.length) throw new Error('Card not found');
      return { deleted: r[0].title };
    },
  },
  {
    name: 'send_announcement',
    description: 'Send an announcement: it arrives as a phone notification to everyone in the audience. ALWAYS show the exact title and text to the user and get a clear yes before calling this. Spanish (Argentina, voseo).',
    inputSchema: S({
      title: str('Title.'), body: str('Message.'),
      audience: str('Who gets it.', { enum: ['all', 'staff', 'leaders', 'teachers', 'ministry', 'group'] }),
      ministry_id: str('For audience=ministry.'), group_id: str('For audience=group.'),
    }, ['title', 'body', 'audience']),
    annotations: { destructiveHint: false, openWorldHint: true },
    async run(a, c) {
      const row = { title: a.title, body: a.body, audience: a.audience, ministry_id: a.ministry_id ?? null, group_id: a.group_id ?? null, author_id: c.uid };
      return { sent: ok(await c.db.from('announcements').insert(row).select('id, title, audience, created_at').single()) };
    },
  },
  {
    name: 'list_announcements',
    description: 'Recent announcements that were sent.',
    inputSchema: S({ limit: num('How many (default 15).') }),
    annotations: { readOnlyHint: true },
    async run(a, c) {
      return ok(await c.db.from('announcements').select('id, title, body, audience, sent_to, created_at').eq('church_id', c.church).order('created_at', { ascending: false }).limit(Math.min(Number(a.limit) || 15, 50)));
    },
  },
  {
    name: 'search_people',
    description: 'Find people in the church list (members, visitors and evangelism contacts) by name or phone.',
    inputSchema: S({ query: str('Name or part of a phone number.'), limit: num('Max results (default 20).') }, ['query']),
    annotations: { readOnlyHint: true },
    async run(a, c) {
      const q = String(a.query ?? '').trim().replace(/[%,()]/g, ' ');
      if (!q) throw new Error('query is required');
      return ok(await c.db.from('contacts').select('id, name, phone, status, address, gospel_presented, invited, promise_day, created_at')
        .eq('archived', false).or(`name.ilike.%${q}%,phone.ilike.%${q.replace(/\D/g, '') || q}%`).order('name').limit(Math.min(Number(a.limit) || 20, 100)));
    },
  },
  {
    name: 'add_contact',
    description: 'Add a new evangelism contact (someone the church talked to). No map pin is placed. Check search_people first to avoid duplicates.',
    inputSchema: S({
      name: str('Full name.'), phone: str('Argentine phone, e.g. +54 9 376 412-3456.'), address: str('Address or neighborhood.'),
      gospel_presented: bool('They heard the gospel.'), invited: bool('They were invited to church.'),
      promise_day: str('They promised to come on…', { enum: ['sat', 'sun'] }), note: str('Short note.'),
    }, ['name']),
    async run(a, c) {
      const id = crypto.randomUUID();
      const gospel = !!a.gospel_presented;
      const day = a.promise_day === 'sat' || a.promise_day === 'sun' ? a.promise_day : null;
      const invited = !!a.invited || !!day;
      ok(await c.db.from('contacts').insert({
        id, name: String(a.name).trim(), phone: a.phone ?? null, address: a.address ?? null, created_by: c.uid,
        interest: 'some', gospel_presented: gospel, invited, promise_day: day, pickup: false, share_mode: 'group',
      }));
      ok(await c.db.from('contact_visits').insert({ contact_id: id, note: a.note ?? null, gospel_presented: gospel, invited, promise_day: day }));
      return { created: { id, name: a.name } };
    },
  },
  {
    name: 'add_visit',
    description: 'Record a conversation or visit with someone already in the list (find the id with search_people).',
    inputSchema: S({ contact_id: str('Person id.'), note: str('What happened.'), gospel_presented: bool('Presented the gospel.'), invited: bool('Invited to church.'), promise_day: str('Promised to come on…', { enum: ['sat', 'sun'] }) }, ['contact_id']),
    async run(a, c) {
      const day = a.promise_day === 'sat' || a.promise_day === 'sun' ? a.promise_day : null;
      ok(await c.db.from('contact_visits').insert({ contact_id: a.contact_id, note: a.note ?? null, gospel_presented: !!a.gospel_presented, invited: !!a.invited || !!day, promise_day: day }));
      const patch: Record<string, unknown> = {};
      if (a.gospel_presented) patch.gospel_presented = true;
      if (a.invited || day) patch.invited = true;
      if (day) patch.promise_day = day;
      if (Object.keys(patch).length) await c.db.from('contacts').update(patch).eq('id', String(a.contact_id));
      return { saved: true };
    },
  },
  {
    name: 'list_songs',
    description: 'The church songbook (cancionero): title, author, key and the Spotify/YouTube links. Use missing_links=true to see songs that still have no link.',
    inputSchema: S({ search: str('Optional words in the title or author.'), missing_links: bool('Only songs without a Spotify or YouTube link.'), with_lyrics: bool('Include the full lyrics (long).') }),
    annotations: { readOnlyHint: true },
    async run(a, c) {
      let q = c.db.from('songs').select(a.with_lyrics ? 'id, title, author, song_key, spotify_url, youtube_url, lyrics' : 'id, title, author, song_key, spotify_url, youtube_url')
        .eq('church_id', c.church).order('position').order('title').limit(500);
      if (typeof a.search === 'string' && a.search.trim()) { const t = a.search.trim().replace(/[%,()]/g, ' '); q = q.or(`title.ilike.%${t}%,author.ilike.%${t}%`); }
      if (a.missing_links) q = q.is('spotify_url', null).is('youtube_url', null);
      return ok(await q);
    },
  },
  {
    name: 'update_song',
    description: 'Change a song in the songbook: add or fix its Spotify link, YouTube link, lyrics, key, author or title. Send the id (from list_songs) and only what changes. Links must be the full https:// address of that exact song (e.g. https://open.spotify.com/track/...). Send an empty string to remove a link.',
    inputSchema: S({ id: str('Song id.'), title: str('Title.'), author: str('Author / artist.'), song_key: str('Musical key, e.g. "G" or "Re".'), spotify_url: str('https://open.spotify.com/track/… link.'), youtube_url: str('https://www.youtube.com/watch?v=… link.'), lyrics: str('Full lyrics (Spanish), verses separated by a blank line.') }, ['id']),
    async run(a, c) {
      const row: Record<string, unknown> = {};
      for (const k of ['title', 'author', 'song_key', 'lyrics']) if (typeof a[k] === 'string') row[k] = (a[k] as string).trim() || (k === 'lyrics' ? '' : null);
      for (const k of ['spotify_url', 'youtube_url']) if (typeof a[k] === 'string') {
        const v = (a[k] as string).trim();
        if (v && !/^https?:\/\//i.test(v)) throw new Error(`${k} must start with https://`);
        row[k] = v || null;
      }
      if (!Object.keys(row).length) throw new Error('Nothing to change');
      row.updated_at = new Date().toISOString();
      const r = ok(await c.db.from('songs').update(row).eq('id', String(a.id)).select('id, title, spotify_url, youtube_url').maybeSingle());
      if (!r) throw new Error('Song not found (or you cannot edit the songbook)');
      return { updated: r };
    },
  },
  {
    name: 'create_song',
    description: 'Add a new song to the songbook. Check list_songs first so it is not added twice.',
    inputSchema: S({ title: str('Title.'), author: str('Author / artist.'), lyrics: str('Full lyrics.'), song_key: str('Musical key.'), spotify_url: str('Spotify link (https://).'), youtube_url: str('YouTube link (https://).') }, ['title']),
    async run(a, c) {
      const row: Record<string, unknown> = { church_id: c.church, title: String(a.title).trim(), lyrics: typeof a.lyrics === 'string' ? a.lyrics : '' };
      for (const k of ['author', 'song_key', 'spotify_url', 'youtube_url']) if (typeof a[k] === 'string' && (a[k] as string).trim()) row[k] = (a[k] as string).trim();
      return { created: ok(await c.db.from('songs').insert(row).select('id, title').single()) };
    },
  },
  {
    name: 'weekly_report',
    description: 'The weekly report (evangelism, attendance, baptisms, new members…) for the week before the given Monday (default: last week).',
    inputSchema: S({ monday: str('A Monday, YYYY-MM-DD. The report covers the 7 days before it.') }),
    annotations: { readOnlyHint: true },
    async run(a, c) {
      return ok(await c.db.rpc('weekly_report', isDate(a.monday) ? { p_monday: a.monday } : {}));
    },
  },
];

const INSTRUCTIONS = 'La Mies is a church app. You act as the signed-in pastor/secretary of their church with their permissions. ' +
  'Call church_overview first. Everything people see in the app is in Spanish (Argentina, voseo: "vení", "anotate"), so write titles and texts in Spanish even if the user talks in English. ' +
  'Dates are in the church time zone. Before deleting anything or sending an announcement, confirm with the user.';

// ---------- MCP ----------
async function handle(msg: { id?: unknown; method?: string; params?: Record<string, unknown> }, ctx: Ctx): Promise<unknown> {
  const reply = (result: unknown) => ({ jsonrpc: '2.0', id: msg.id, result });
  const fail = (code: number, message: string) => ({ jsonrpc: '2.0', id: msg.id, error: { code, message } });
  switch (msg.method) {
    case 'initialize': {
      const v = String(msg.params?.protocolVersion ?? '2025-06-18');
      return reply({
        protocolVersion: ['2025-06-18', '2025-03-26', '2024-11-05'].includes(v) ? v : '2025-06-18',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'La Mies', version: '1.1.0' },
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping': return reply({});
    case 'tools/list': return reply({ tools: TOOLS.map(({ run: _r, ...t }) => t) });
    case 'tools/call': {
      const t = TOOLS.find((x) => x.name === msg.params?.name);
      if (!t) return fail(-32602, `Unknown tool ${msg.params?.name}`);
      try {
        const out = await t.run((msg.params?.arguments ?? {}) as Record<string, unknown>, ctx);
        return reply({ content: [{ type: 'text', text: JSON.stringify(out, null, 1) }], structuredContent: Array.isArray(out) ? { items: out } : out });
      } catch (e) {
        return reply({ content: [{ type: 'text', text: `Error: ${e instanceof Error ? e.message : String(e)}` }], isError: true });
      }
    }
    case 'resources/list': return reply({ resources: [] });
    case 'prompts/list': return reply({ prompts: [] });
    default: return fail(-32601, `Method not found: ${msg.method}`);
  }
}

const unauthorized = (why: string) => json({ error: 'unauthorized', error_description: why }, 401, {
  'WWW-Authenticate': `Bearer resource_metadata="${META}"`,
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const path = new URL(req.url).pathname;
  if (path.endsWith('/.well-known/oauth-protected-resource')) {
    return json({
      resource: RESOURCE,
      authorization_servers: [`${SUPABASE_URL}/auth/v1`],
      bearer_methods_supported: ['header'],
      resource_name: 'La Mies',
    });
  }
  if (req.method === 'GET') return json({ error: 'Use POST (MCP Streamable HTTP).' }, 405, { Allow: 'POST' });
  if (req.method === 'DELETE') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  const auth = req.headers.get('Authorization') ?? '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  if (!token || token === ANON) return unauthorized('Sign in with your La Mies account.');
  const db = createClient(SUPABASE_URL, ANON, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const { data: u, error } = await db.auth.getUser(token);
  if (error || !u?.user) return unauthorized('Your La Mies sign-in expired. Connect again.');

  let body: unknown;
  try { body = await req.json(); } catch { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400); }
  const batch = Array.isArray(body) ? body : [body];

  // Solo el equipo (pastor, secretaría, administradores) por ahora.
  const [{ data: staff }, { data: church }] = await Promise.all([db.rpc('is_staff'), db.rpc('current_church_id')]);
  const tzRow = church ? await db.from('churches').select('timezone').eq('id', church).maybeSingle() : { data: null };
  const ctx: Ctx = { db, uid: u.user.id, church: church as string, tz: (tzRow.data as { timezone?: string } | null)?.timezone || 'America/Argentina/Buenos_Aires' };

  const out: unknown[] = [];
  for (const m of batch as { id?: unknown; method?: string; params?: Record<string, unknown> }[]) {
    if (m.id === undefined || m.id === null) continue; // notificaciones: no llevan respuesta
    if (m.method === 'tools/call' && (!staff || !church)) {
      out.push({ jsonrpc: '2.0', id: m.id, result: { isError: true, content: [{ type: 'text', text: 'Por ahora, conectar La Mies a una IA es solo para el pastor, la secretaría y los administradores de la iglesia.' }] } });
      continue;
    }
    out.push(await handle(m, ctx));
  }
  if (!out.length) return new Response(null, { status: 202, headers: cors });
  return json(Array.isArray(body) ? out : out[0]);
});
