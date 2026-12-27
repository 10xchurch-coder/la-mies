// Lee la foto de un recibo (total, comercio, fecha, categoría) o la captura del banco (saldo disponible).
// Solo para quien puede cargar finanzas. Necesita el secreto ANTHROPIC_API_KEY; sin él responde { error: 'sin_clave' } y la app sigue sin leer.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return json({ error: 'sin_clave' });
  const url = Deno.env.get('SUPABASE_URL')!;
  const auth = req.headers.get('Authorization') ?? '';
  const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: level } = await user.rpc('finance_level');
  if (!level || Number(level) < 2) return json({ error: 'sin_permiso' }, 403);
  // La iglesia de ejemplo no lee recibos: cada lectura cuesta plata y a la demostración entra cualquiera.
  const { data: demo } = await user.rpc('is_demo_user');
  if (demo) return json({ error: 'demo' }, 403);

  const body = await req.json().catch(() => ({}));
  const path = String(body.path ?? '');
  const mode = body.mode === 'bank' ? 'bank' : 'receipt';
  const categories: string[] = Array.isArray(body.categories) ? body.categories.slice(0, 80).map(String) : [];
  const { data: churchId } = await user.rpc('current_church_id');
  if (!churchId || !path.startsWith(`finance/${churchId}/`) || /\.pdf$/i.test(path)) return json({ error: 'archivo' }, 400);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: file, error } = await admin.storage.from('finance').download(path);
  if (error || !file) return json({ error: 'archivo' }, 404);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > 8_000_000) return json({ error: 'archivo', detalle: 'muy_grande' }, 413);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const b64 = btoa(bin);

  const ask = mode === 'bank'
    ? 'Esta es una captura de la app de un banco de Argentina. Devolvé SOLO un JSON: {"balance": número o null, "currency": "ARS" o "USD" o null}. "balance" es el saldo disponible de la cuenta en pesos (si hay varias, la cuenta en pesos principal). Usá punto decimal y sin separador de miles. Si no se ve el saldo, null.'
    : `Este es un ticket, factura o recibo de Argentina. Devolvé SOLO un JSON: {"total": número o null, "currency": "ARS" o "USD" o null, "vendor": "nombre del comercio" o null, "date": "AAAA-MM-DD" o null, "category": una de [${categories.map((c) => JSON.stringify(c)).join(', ')}] o null}. "total" es el importe total pagado (no el subtotal). Usá punto decimal y sin separador de miles.`;

  // Se pregunta hasta dos veces: a veces la IA no devuelve el JSON (foto rara, respuesta vacía) y la segunda sale bien.
  const askAI = async (extra: string, maxTokens: number) => {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('RECEIPT_MODEL') ?? 'claude-haiku-5-5',
        max_tokens: maxTokens,
        system: 'Leés fotos de tickets y capturas de bancos de Argentina. Respondés siempre con un único objeto JSON, sin texto antes ni después. Si algo no se ve, ponés null.',
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: file.type && file.type.startsWith('image/') ? file.type : 'image/jpeg', data: b64 } },
          { type: 'text', text: ask + extra },
        ] }],
      }),
    });
    if (!r.ok) {
      // Se guarda el motivo para poder ver qué pasó (falta de saldo en la cuenta de la IA, clave vencida, foto rechazada…).
      const detalle = (await r.text().catch(() => '')).slice(0, 400);
      console.error('leer-recibo: la IA respondió', r.status, detalle);
      return { error: json({ error: 'lectura', status: r.status, detalle }, 502) };
    }
    const out = await r.json();
    const blocks: { type: string; text?: string }[] = Array.isArray(out?.content) ? out.content : [];
    const text = blocks.filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n');
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) console.error('leer-recibo: respuesta sin JSON', JSON.stringify({ stop: out?.stop_reason, tipos: blocks.map((b) => b.type), texto: text.slice(0, 300) }));
    return { m };
  };
  let res = await askAI('', 400);
  if (res.error) return res.error;
  if (!res.m) {
    res = await askAI(' Respondé solo con el JSON, aunque la foto se vea mal (con null donde no se lea).', 800);
    if (res.error) return res.error;
  }
  const m = res.m;
  if (!m) return json({ error: 'lectura', detalle: 'sin_json' }, 502);
  try {
    const p = JSON.parse(m[0]);
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
    if (mode === 'bank') return json({ balance: num(p.balance), currency: p.currency === 'USD' ? 'USD' : p.currency === 'ARS' ? 'ARS' : null });
    return json({
      total: num(p.total), currency: p.currency === 'USD' ? 'USD' : p.currency === 'ARS' ? 'ARS' : null,
      vendor: typeof p.vendor === 'string' ? p.vendor.slice(0, 120) : null,
      date: typeof p.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : null,
      category: typeof p.category === 'string' && categories.includes(p.category) ? p.category : null,
    });
  } catch { return json({ error: 'lectura' }, 502); }
});
