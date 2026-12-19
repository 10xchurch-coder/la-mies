// Puente hacia la "Batch API" de Anthropic para los trabajos grandes de la Biblia (traducir comentarios, diccionarios).
// Lo llama solo el flujo de GitHub "Lotes de IA" del repositorio de la app: GitHub firma un pase (OIDC) que dice de qué
// repositorio y de qué flujo viene, y acá se verifica con las llaves públicas de GitHub. La clave de Anthropic nunca sale de acá.
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5.9.6';

const JWKS = createRemoteJWKSet(new URL('https://token.actions.githubusercontent.com/.well-known/jwks'));
const REPO = '10xchurch-coder/la-mies';

const API = 'https://api.anthropic.com/v1/messages/batches';
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'metodo' }, 405);
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return json({ error: 'sin_clave' }, 500);
  try {
    const { payload } = await jwtVerify(req.headers.get('x-lote-token') ?? '', JWKS, { issuer: 'https://token.actions.githubusercontent.com', audience: 'lote-ia' });
    const wf = String(payload.job_workflow_ref ?? payload.workflow_ref ?? '');
    if (payload.repository !== REPO || !wf.startsWith(`${REPO}/.github/workflows/lotes.yml@refs/heads/main`)) return json({ error: 'sin_permiso' }, 403);
  } catch {
    return json({ error: 'sin_permiso' }, 403);
  }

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
