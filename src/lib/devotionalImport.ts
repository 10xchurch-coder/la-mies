// Leer devocionales desde un archivo: una planilla (Excel, Numbers, Google Sheets, CSV) con una fila por día,
// o un texto (Word, .txt) con un bloque por día y renglones con nombre ("Cita:", "Versículo:", "Devocional:"…).
import { norm, parseDelimited } from './importSmart';

export type DevField = 'date' | 'day' | 'reference' | 'verse' | 'message' | 'devotional' | 'study' | 'prayer';
export type DevDay = { on_date?: string; day?: number; reference: string; verse: string; message?: string; devotional?: string; study?: string; prayer?: string };

const NAMES: Record<DevField, string[]> = {
  date: ['fecha', 'date', 'el dia', 'dia del ano'],
  day: ['dia', 'day', 'n', 'nro', 'numero', 'no', '#'],
  reference: ['cita', 'referencia', 'reference', 'pasaje', 'texto biblico', 'versiculo cita', 'libro'],
  verse: ['versiculo', 'verse', 'texto', 'versiculo completo', 'texto del versiculo', 'versiculo rv1960'],
  message: ['frase', 'mensaje', 'message', 'frase corta', 'titulo', 'tema'],
  devotional: ['devocional', 'lectura', 'devotional', 'reflexion', 'resumen', 'meditacion'],
  study: ['estudio', 'study', 'estudio completo', 'profundizar'],
  prayer: ['oracion', 'prayer', 'oracion breve'],
};

export function devFieldOf(header: string): DevField | null {
  const h = norm(header).replace(/[:()]/g, '').trim();
  if (!h) return null;
  for (const f of Object.keys(NAMES) as DevField[]) if (NAMES[f].includes(h)) return f;
  for (const f of ['reference', 'verse', 'devotional', 'study', 'prayer', 'message', 'date'] as DevField[]) {
    if (NAMES[f].some((n) => n.length > 3 && h.startsWith(n))) return f;
  }
  return null;
}

/** "15/03/2026", "15-3-26", "2026-03-15" → "2026-03-15". Si no es una fecha, undefined. */
export function parseAnyDate(text: string): string | undefined {
  const s = text.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) return iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  return undefined;
}
function iso(y: number, mo: number, d: number): string | undefined {
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return undefined;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function finish(d: Partial<DevDay> & { raw?: Record<string, string> }): DevDay | null {
  const reference = (d.reference ?? '').trim(), verse = (d.verse ?? '').trim();
  if (!reference || !verse) return null;
  const out: DevDay = { reference, verse };
  for (const k of ['message', 'devotional', 'study', 'prayer'] as const) { const v = (d[k] ?? '').trim(); if (v) out[k] = v; }
  if (d.on_date) out.on_date = d.on_date;
  if (d.day) out.day = d.day;
  return out;
}

/** Una planilla: busca la fila de títulos y lee una fila por día. */
export function devFromTable(table: string[][]): { days: DevDay[]; skipped: number; missing: DevField[] } {
  let head = -1, fields: (DevField | null)[] = [];
  for (let i = 0; i < Math.min(table.length, 10); i++) {
    const f = table[i].map(devFieldOf);
    if (f.includes('reference') && f.includes('verse')) { head = i; fields = f; break; }
  }
  if (head < 0) return { days: [], skipped: table.length, missing: ['reference', 'verse'] };
  const days: DevDay[] = [];
  let skipped = 0;
  for (const row of table.slice(head + 1)) {
    const d: Partial<DevDay> = {};
    row.forEach((cell, i) => {
      const f = fields[i];
      const v = String(cell ?? '').trim();
      if (!f || !v) return;
      if (f === 'date') { const x = parseAnyDate(v); if (x) d.on_date = x; else if (/^\d+$/.test(v)) d.day = +v; }
      else if (f === 'day') { if (/^\d+$/.test(v)) d.day = +v; else { const x = parseAnyDate(v); if (x) d.on_date = x; } }
      else d[f] = v.replace(/\r\n/g, '\n');
    });
    const ok = finish(d);
    if (ok) days.push(ok); else if (row.some((c) => String(c).trim())) skipped++;
  }
  return { days, skipped, missing: [] };
}

const LABEL = /^\s*(fecha|d[ií]a|cita|referencia|pasaje|vers[ií]culo|texto|frase|mensaje|t[ií]tulo|tema|devocional|lectura|reflexi[oó]n|estudio(?: completo)?|oraci[oó]n(?: breve)?)\s*(?:\d+\s*)?[:\-–]\s*(.*)$/i;

/** Un texto (Word, .txt): cada día empieza con "Fecha:" o "Día:" (o con la "Cita:" si no hay fecha). */
export function devFromText(text: string): { days: DevDay[]; skipped: number } {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const days: DevDay[] = [];
  let cur: Partial<DevDay> = {}, field: DevField | null = null, skipped = 0;
  const flush = () => { if (Object.keys(cur).length) { const ok = finish(cur); if (ok) days.push(ok); else skipped++; } cur = {}; field = null; };
  for (const line of lines) {
    const m = line.match(LABEL);
    if (m) {
      const f = devFieldOf(m[1]) ?? (/^d[ií]a$/i.test(m[1]) ? 'day' : null);
      const v = m[2].trim();
      if (!f) continue;
      const starts = f === 'date' || f === 'day' || (f === 'reference' && cur.reference !== undefined);
      if (starts && (cur.reference !== undefined || cur.verse !== undefined)) flush();
      if (f === 'date' || f === 'day') {
        const x = parseAnyDate(v);
        if (x) cur.on_date = x; else if (/^\d+/.test(v)) cur.day = parseInt(v, 10);
        field = null;
      } else { cur[f] = v; field = f; }
      continue;
    }
    if (field) {
      const prev = (cur[field] as string | undefined) ?? '';
      cur[field] = prev ? `${prev}\n${line}` : line;
    }
  }
  flush();
  // Saca los renglones vacíos del final de cada parte, y deja un solo renglón en blanco entre párrafos.
  for (const d of days) for (const k of ['verse', 'message', 'devotional', 'study', 'prayer'] as const) {
    if (d[k]) d[k] = (d[k] as string).replace(/\n{3,}/g, '\n\n').trim();
  }
  return { days, skipped };
}

/** El texto de un .docx (Word): los párrafos de word/document.xml, uno por renglón. */
export function docxText(documentXml: string): string {
  return documentXml
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

/** Pone fecha a los días que no la traen: el día 1 (o el primero) cae en `start`, y siguen uno atrás del otro. */
export function withDates(days: DevDay[], start: string): DevDay[] {
  const base = new Date(`${start}T12:00:00Z`).getTime();
  return days.map((d, i) => {
    if (d.on_date) return d;
    const n = d.day && d.day > 0 ? d.day - 1 : i;
    const t = new Date(base + n * 86400000);
    return { ...d, on_date: t.toISOString().slice(0, 10) };
  });
}

/** Una planilla o un texto escrito a mano: lo que sirva. */
export function devFromAny(text: string): { days: DevDay[]; skipped: number } {
  const table = parseDelimited(text);
  const t = devFromTable(table);
  if (t.days.length) return t;
  return devFromText(text);
}

export const DEV_TEMPLATE_HEADERS = ['Fecha', 'Cita', 'Versículo', 'Frase', 'Devocional', 'Estudio', 'Oración'];
export function devTemplateCsv(): string {
  const rows = [DEV_TEMPLATE_HEADERS, ['01/01/2027', 'Juan 3:16', 'Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.', 'Dios te ama de verdad', 'Escribí acá la lectura del día…', '', 'Señor, gracias por tu amor…']];
  return rows.map((r) => r.map((c) => (/[",\n;]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');
}
