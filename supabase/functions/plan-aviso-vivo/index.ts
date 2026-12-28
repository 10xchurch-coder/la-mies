// Cuenta regresiva del plan de lectura en la pantalla bloqueada del iPhone (Live Activity).
// La llama la base cada 5 minutos (cron "lamies-plan-vivo", encabezado x-cron).
//  1. A quien ya le llegó su hora y no hizo la lectura de hoy: prende la tarjeta ("push-to-start", iOS 17.2+).
//  2. Pasada la medianoche de cada zona horaria: apaga las tarjetas de ese día (canal de difusión, iOS 18+).
// Necesita los secretos APNS_KEY_P8 (la clave .p8 de Apple, entera) y APNS_KEY_ID. Sin ellos no hace nada
// y la app sigue con el aviso común. APNS_TEAM_ID es opcional (por defecto, el equipo de La Mies).
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

const BUNDLE = 'com.hopeforargentina.lamies';
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });

type Due = { profile_id: string; token: string; tz: string; today: string; day: number; reading: string | null; end_ms: number; streak: number };

const b64url = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function providerToken(p8: string, keyId: string, teamId: string): Promise<string> {
  const pem = p8.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64url(new TextEncoder().encode(JSON.stringify({ alg: 'ES256', kid: keyId })));
  const body = b64url(new TextEncoder().encode(JSON.stringify({ iss: teamId, iat: Math.floor(Date.now() / 1000) })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

const ATTRS = {
  name: 'plan_lectura',
  backgroundColor: '1F6B45',
  titleColor: 'F2C14E',
  subtitleColor: 'FFFFFFD9',
  progressViewTint: 'F2C14E',
  progressViewLabelColor: 'FFFFFF',
  deepLinkUrl: '/plan-lectura',
  timerType: 'digital',
};

const streakLine = (n: number) => (n > 1 ? `🔥 ${n} días seguidos` : n === 1 ? '🔥 1 día · ¡seguí así!' : '📖 Lectura de hoy');

Deno.serve(async (req) => {
  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const cron = req.headers.get('x-cron');
  const { data: k } = await admin.from('calendar_sync_key').select('secret').maybeSingle();
  if (!cron || !k || (k as { secret: string }).secret !== cron) return json({ error: 'sin_permiso' }, 403);

  const p8 = Deno.env.get('APNS_KEY_P8');
  const keyId = Deno.env.get('APNS_KEY_ID');
  const teamId = Deno.env.get('APNS_TEAM_ID') ?? '8VK7D3J6QX';
  const setState = (key: string, v: unknown) => admin.from('plan_live_state').upsert({ k: key, v, updated_at: new Date().toISOString() });
  if (!p8 || !keyId) { await setState('apns', { ok: false, why: 'sin_clave' }); return json({ ok: false, why: 'sin_clave' }); }

  let jwt: string;
  try { jwt = await providerToken(p8, keyId, teamId); } catch (e) {
    console.error('plan-aviso-vivo: clave inválida', String(e));
    await setState('apns', { ok: false, why: 'clave_invalida' });
    return json({ ok: false, why: 'clave_invalida' });
  }
  const auth = { authorization: `bearer ${jwt}` };

  // Un canal por zona horaria: a la medianoche se apagan juntas todas las tarjetas de ese día (iOS 18+).
  const { data: st } = await admin.from('plan_live_state').select('k, v');
  const state = new Map<string, any>((st ?? []).map((r: { k: string; v: unknown }) => [r.k, r.v]));
  async function channelFor(tz: string): Promise<string | null> {
    const have = state.get(`canal:${tz}`)?.id;
    if (have) return have;
    try {
      const r = await fetch(`https://api-manage-broadcast.push.apple.com:2196/1/apps/${BUNDLE}/channels`, {
        method: 'POST', headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({ 'message-storage-policy': 1, 'push-type': 'LiveActivity' }),
      });
      const id = r.headers.get('apns-channel-id');
      if (r.status !== 201 || !id) { console.error('plan-aviso-vivo: canal', r.status, (await r.text()).slice(0, 300)); return null; }
      state.set(`canal:${tz}`, { id }); await setState(`canal:${tz}`, { id });
      return id;
    } catch (e) { console.error('plan-aviso-vivo: canal', String(e)); return null; }
  }

  const out = { started: 0, failed: 0, ended: 0 };

  // 1. Prender las tarjetas.
  const { data: dueRaw, error } = await admin.rpc('plan_live_due');
  if (error) { console.error('plan-aviso-vivo: plan_live_due', error.message); return json({ error: error.message }, 500); }
  const due = (dueRaw ?? []) as Due[];
  let anyOk = false;
  for (const d of due) {
    const now = Math.floor(Date.now() / 1000);
    const hoursLeft = Math.max(1, Math.round((d.end_ms - Date.now()) / 3600000));
    const channel = await channelFor(d.tz);
    const aps: Record<string, unknown> = {
      timestamp: now,
      event: 'start',
      'content-state': {
        title: streakLine(d.streak),
        subtitle: d.reading ? `Hoy: ${d.reading} · ¡Todavía estás a tiempo!` : '¡Todavía estás a tiempo!',
        timerEndDateInMilliseconds: d.end_ms,
        imageName: 'lamies_icono',
      },
      'attributes-type': 'LiveActivityAttributes',
      attributes: ATTRS,
      'stale-date': Math.floor(d.end_ms / 1000),
      alert: {
        title: hoursLeft === 1 ? '⏳ Te queda 1 hora para la lectura de hoy' : `⏳ Te quedan ${hoursLeft} horas para la lectura de hoy`,
        body: d.reading ? `Hoy: ${d.reading}. Tocá para leer.` : 'Tocá para leer.',
        sound: 'default',
      },
    };
    if (channel) aps['input-push-channel'] = channel;
    const r = await fetch(`https://api.push.apple.com/3/device/${d.token}`, {
      method: 'POST',
      headers: { ...auth, 'apns-topic': `${BUNDLE}.push-type.liveactivity`, 'apns-push-type': 'liveactivity', 'apns-priority': '10', 'content-type': 'application/json' },
      body: JSON.stringify({ aps }),
    }).catch((e) => { console.error('plan-aviso-vivo: envío', String(e)); return null; });
    if (r && r.status === 200) {
      out.started++; anyOk = true;
      await admin.from('bible_plans').update({ live_sent_on: d.today }).eq('profile_id', d.profile_id);
    } else {
      out.failed++;
      const body = r ? (await r.text()).slice(0, 300) : '';
      console.error('plan-aviso-vivo: APNs', r?.status, body);
      // Llave vieja (desinstaló la app o cambió de teléfono): se borra; la app manda otra al abrirse.
      if (r && (r.status === 410 || /BadDeviceToken|Unregistered/.test(body))) await admin.from('plan_live_tokens').delete().eq('profile_id', d.profile_id);
      else await admin.from('bible_plans').update({ live_sent_on: d.today }).eq('profile_id', d.profile_id); // no reintentar todo el día
      if (r && r.status === 403) await setState('apns', { ok: false, why: body.slice(0, 120) });
    }
  }
  // Solo cuando Apple aceptó una tarjeta, la app deja de mandar su aviso común a esa hora (para no avisar dos veces).
  if (anyOk) await setState('apns', { ok: true });

  // 2. Medianoche: apagar las tarjetas del día que terminó (una vez por zona y por día).
  for (const [key, v] of state) {
    if (!key.startsWith('canal:') || !v?.id) continue;
    const tz = key.slice(6);
    const local = new Date(new Date().toLocaleString('en-US', { timeZone: tz }));
    if (local.getHours() !== 0) continue;
    const day = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}`;
    if (state.get(`fin:${tz}`)?.day === day) continue;
    const now = Math.floor(Date.now() / 1000);
    const r = await fetch(`https://api.push.apple.com/4/broadcasts/apps/${BUNDLE}`, {
      method: 'POST',
      headers: { ...auth, 'apns-channel-id': v.id, 'apns-push-type': 'liveactivity', 'apns-priority': '10', 'apns-expiration': String(now + 3 * 3600), 'content-type': 'application/json' },
      body: JSON.stringify({ aps: { timestamp: now, event: 'end', 'dismissal-date': now, 'content-state': { title: '📖 Lectura de hoy', subtitle: 'Mañana seguimos', imageName: 'lamies_icono' } } }),
    }).catch((e) => { console.error('plan-aviso-vivo: fin', String(e)); return null; });
    if (r && r.status === 200) out.ended++;
    else console.error('plan-aviso-vivo: fin', r?.status, r ? (await r.text()).slice(0, 300) : '');
    await setState(`fin:${tz}`, { day });
  }

  return json(out);
});
