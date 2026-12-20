// Lee un bosquejo subido (PDF, Word o texto) y completa la ficha: título, pasaje, temas, serie, resumen y el texto para buscar.
// Solo para quien predica (can_preach). Usa el secreto ANTHROPIC_API_KEY (sin él: { error: 'sin_clave' }) y OUTLINE_MODEL (opcional).
// Guarda lo leído en la fila con el pase de la persona (las reglas de la base valen igual).
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { unzipSync, strFromU8 } from 'npm:fflate@0.8.2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, '&');

/** El texto de un .docx: cada párrafo en su renglón. */
function docxText(bytes: Uint8Array): string {
  const files = unzipSync(bytes, { filter: (f) => f.name === 'word/document.xml' });
  const xml = files['word/document.xml'];
  if (!xml) return '';
  const s = strFromU8(xml);
  return decode(s
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, ''))
    .replace(/\n{3,}/g, '\n\n').trim();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  const url = Deno.env.get('SUPABASE_URL')!;
  const auth = req.headers.get('Authorization') ?? '';
  const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: ok } = await user.rpc('can_preach');
  if (!ok) return json({ error: 'sin_permiso' }, 403);
  const { data: demo } = await user.rpc('is_demo_user');
  if (demo) return json({ error: 'demo' }, 403);

  const body = await req.json().catch(() => ({}));
  const id = String(body.id ?? '');
  const topics: string[] = Array.isArray(body.topics) ? body.topics.slice(0, 120).map(String) : [];
  const { data: row } = await user.from('sermon_outlines').select('id, title, file_path, file_name, file_type, body').eq('id', id).maybeSingle();
  if (!row || !row.file_path) return json({ error: 'archivo' }, 404);

  const { data: file, error } = await user.storage.from('bosquejos').download(row.file_path);
  if (error || !file) return json({ error: 'archivo' }, 404);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > 15_000_000) return json({ error: 'archivo', detalle: 'muy_grande' }, 413);
  const name = String(row.file_name ?? '').toLowerCase();
  const isPdf = name.endsWith('.pdf') || bytes[0] === 0x25 && bytes[1] === 0x50;
  const isDocx = name.endsWith('.docx') || (bytes[0] === 0x50 && bytes[1] === 0x4b);

  let text = '';
  if (isDocx && !isPdf) { try { text = docxText(bytes); } catch { text = ''; } }
  else if (!isPdf) text = new TextDecoder().decode(bytes).slice(0, 200_000);

  // Sin clave de IA: si es Word o texto, igual se guarda el texto (para buscar); el resto lo completa la persona.
  if (!key) {
    if (text) await user.from('sermon_outlines').update({ body: text }).eq('id', id);
    return json(text ? { body: text, ai: false } : { error: 'sin_clave' });
  }

  const ask = `Este es el bosquejo de un sermón de un pastor bautista (en español o en inglés). Respondé SOLO con estas marcas, nada más:
<titulo>el título del sermón</titulo>
<pasaje>el pasaje principal, ej. Juan 4:1-30 (nombres de libros en español), o vacío</pasaje>
<temas>2 a 5 temas cortos en español, separados por punto y coma</temas>
<serie>nombre de la serie si lo dice, o vacío</serie>
<resumen>de qué trata, en 1 o 2 frases</resumen>${isPdf ? '\n<texto>TODO el texto del bosquejo, completo y tal cual, con un renglón por línea</texto>' : ''}
Para los temas, usá primero los que ya tiene esta persona si alguno corresponde: ${topics.join('; ') || '(ninguno todavía)'}. Si no, temas
nuevos simples (Evangelio, Familia, Oración, Fe, Navidad, Santidad, Ganar almas…). No inventes datos que no están.`;

  const content = isPdf
    ? [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b64(bytes) } }, { type: 'text', text: ask }]
    : [{ type: 'text', text: `${ask}\n\nBOSQUEJO:\n${text.slice(0, 60_000)}` }];
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: Deno.env.get('OUTLINE_MODEL') ?? 'claude-haiku-5-5', max_tokens: isPdf ? 12000 : 800, messages: [{ role: 'user', content }] }),
  });
  if (!r.ok) {
    const detalle = (await r.text().catch(() => '')).slice(0, 400);
    console.error('leer-bosquejo: la IA respondió', r.status, detalle);
    if (text) await user.from('sermon_outlines').update({ body: text }).eq('id', id);
    return json({ error: 'lectura', status: r.status, body: text || null }, 502);
  }
  const out = await r.json();
  const said: string = out?.content?.find((c: { type: string }) => c.type === 'text')?.text ?? '';
  const tag = (k: string) => { const mm = said.match(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`)); return mm ? mm[1].trim() : ''; };
  const p = { titulo: tag('titulo'), pasaje: tag('pasaje'), temas: tag('temas').split(/[;\n]+/), serie: tag('serie'), resumen: tag('resumen'), texto: tag('texto') || (said.split('<texto>')[1] ?? '').trim() };  // si se cortó, lo que llegó
  const str = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
  const keepTitle = row.title && row.title.trim() && row.title !== String(row.file_name ?? '').replace(/\.[a-z0-9]+$/i, '');
  const patch = {
    title: keepTitle ? row.title : (str(p.titulo, 200) ?? row.title),
    passage: str(p.pasaje, 120),
    topics: Array.isArray(p.temas) ? (p.temas as unknown[]).map((t) => str(t, 40)).filter(Boolean).slice(0, 6) : [],
    series: str(p.serie, 120),
    summary: str(p.resumen, 600),
    body: isPdf ? (str(p.texto, 200_000) ?? row.body) : text,
    ai_read: true,
  };
  const { error: upErr } = await user.from('sermon_outlines').update(patch).eq('id', id);
  if (upErr) return json({ error: 'guardar', detalle: upErr.message }, 500);
  return json({ ...patch, ai: true });
});

function b64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
