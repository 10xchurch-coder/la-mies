// Elegir el archivo de devocionales en el teléfono o la computadora y leerlo.
// Sirven: Excel (.xlsx, .xls), OpenDocument (.ods), CSV o texto, y Word (.docx).
// Numbers y Pages se exportan primero (Archivo → Exportar a → Excel o Word).
import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as XLSX from 'xlsx';
import { sheetRows } from './importFile';
import { devFromAny, devFromTable, devFromText, docxText, type DevDay } from './devotionalImport';
import { tx } from './i18n';

export type DevFileResult = { name: string; days: DevDay[]; skipped: number };

/** UTF-8 → texto (sin depender de TextDecoder, que no está en todos los teléfonos). */
export function utf8(b: Uint8Array): string {
  let out = '', i = 0;
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) i = 3;
  while (i < b.length) {
    const c = b[i++];
    if (c < 0x80) out += String.fromCharCode(c);
    else if (c < 0xe0) out += String.fromCharCode(((c & 0x1f) << 6) | (b[i++] & 0x3f));
    else if (c < 0xf0) out += String.fromCharCode(((c & 0x0f) << 12) | ((b[i++] & 0x3f) << 6) | (b[i++] & 0x3f));
    else { const cp = ((c & 0x07) << 18) | ((b[i++] & 0x3f) << 12) | ((b[i++] & 0x3f) << 6) | (b[i++] & 0x3f); out += String.fromCodePoint(cp); }
  }
  return out;
}

async function bytesOf(uri: string): Promise<Uint8Array> {
  const buf = Platform.OS === 'web' ? await (await fetch(uri)).arrayBuffer() : await new File(uri).arrayBuffer();
  return new Uint8Array(buf);
}

export async function pickDevotionalFile(): Promise<DevFileResult | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  return readDevotionalFile(a.uri, a.name);
}

export async function readDevotionalFile(uri: string, name: string): Promise<DevFileResult> {
  const n = name.toLowerCase();
  if (/\.(numbers|pages|key)$/.test(n)) {
    throw new Error(tx('Los archivos de Numbers y Pages no se pueden leer directo. Abrilo en tu Mac o iPhone y tocá Archivo → Exportar a → Excel (para Numbers) o Word (para Pages). Después subí ese archivo.'));
  }
  if (/\.doc$/.test(n)) throw new Error(tx('Es un Word viejo (.doc). Abrilo y guardalo como .docx, y subí ese.'));
  const bytes = await bytesOf(uri);
  if (/\.(xlsx|xlsm|xls|ods)$/.test(n)) {
    const r = devFromTable(sheetRows(bytes));
    if (!r.days.length) throw new Error(tx('No encontré las columnas. La planilla necesita al menos "Cita" y "Versículo" en la primera fila.'));
    return { name, days: r.days, skipped: r.skipped };
  }
  if (/\.docx$/.test(n)) {
    const zip = XLSX.CFB.read(bytes, { type: 'array' });
    const i = zip.FullPaths.findIndex((p: string) => /word\/document\.xml$/.test(p));
    if (i < 0) throw new Error(tx('No se pudo abrir el Word.'));
    const xml = utf8(zip.FileIndex[i].content as Uint8Array);
    const r = devFromText(docxText(xml));
    if (!r.days.length) throw new Error(tx('No encontré días en el Word. Cada día necesita un renglón "Cita: …" y otro "Versículo: …".'));
    return { name, days: r.days, skipped: r.skipped };
  }
  const text = utf8(bytes);
  const r = devFromAny(text);
  if (!r.days.length) throw new Error(tx('No encontré días en el archivo. Usá la planilla modelo o escribí cada día con "Cita:" y "Versículo:".'));
  return { name, days: r.days, skipped: r.skipped };
}
