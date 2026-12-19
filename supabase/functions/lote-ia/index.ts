// Puente hacia la "Batch API" de Anthropic para los trabajos grandes de la Biblia (traducir comentarios, diccionarios).
// Lo llama solo el flujo de GitHub "Lotes de IA": manda la clave del lote (x-lote-token), que está en la tabla
// ia_lote_token (sin acceso desde la app). La clave de Anthropic nunca sale de acá.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

const API = 'https://api.anthropic.com/v1/messages/batches';
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'metodo' }, 405);
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return json({ error: 'sin_clave' }, 500);
  const token = req.headers.get('x-lote-token') ?? '';
  if (token.length < 32) return json({ error: 'sin_permiso' }, 403);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: ok } = await admin.from('ia_lote_token').select('token').eq('token', token).maybeSingle();
  if (!ok) return json({ error: 'sin_permiso' }, 403);

  const op = new URL(req.url).searchParams.get('op') ?? '';
  const id = (new URL(req.url).searchParams.get('id') ?? '').replace(/[^a-zA-Z0-9_]/g, '');
  const head = { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' };

  if (op === 'crear') {
    // El cuerpo ya es {"requests": [...]} y se pasa tal cual, sin leerlo entero en memoria.
    const r = await fetch(API, { method: 'POST', headers: head, body: req.body, duplex: 'half' } as RequestInit);
    return new Response(r.body, { status: r.status, headers: { 'Content-Type': 'application/json' } });
  }
  if (op === 'estado' && id) {
    const r = await fetch(`${API}/${id}`, { headers: head });
    return new Response(r.body, { status: r.status, headers: { 'Content-Type': 'application/json' } });
  }
  if (op === 'resultados' && id) {
    const r = await fetch(`${API}/${id}/results`, { headers: head });
    return new Response(r.body, { status: r.status, headers: { 'Content-Type': 'application/x-jsonl' } });
  }
  if (op === 'cancelar' && id) {
    const r = await fetch(`${API}/${id}/cancel`, { method: 'POST', headers: head });
    return new Response(r.body, { status: r.status, headers: { 'Content-Type': 'application/json' } });
  }
  return json({ error: 'op' }, 400);
});
