// Feriados que se muestran de fondo (en gris) en el calendario de la iglesia.
// Nacionales de Argentina (Ley 27.399) para las iglesias con hora de Argentina, y los locales según la ciudad.
// Los días "con fines turísticos" (puentes) y el traslado del 20 de noviembre de 2027 todavía no salieron por
// decreto (diciembre 2026): cuando salgan, se agregan acá.

import { tx } from './i18n';

export type Holiday = { date: string; name: string; local?: boolean };

const AR: Record<string, string> = {
  // 2026
  '2026-12-08': 'Inmaculada Concepción',
  '2026-12-25': 'Navidad',
  // 2027
  '2027-01-01': 'Año Nuevo',
  '2027-02-08': 'Carnaval',
  '2027-02-09': 'Carnaval',
  '2027-03-24': 'Día de la Memoria',
  '2027-03-25': 'Jueves Santo (no laborable)',
  '2027-03-26': 'Viernes Santo',
  '2027-04-02': 'Día de Malvinas',
  '2027-05-01': 'Día del Trabajador',
  '2027-05-25': 'Revolución de Mayo',
  '2027-06-20': 'Día de la Bandera',
  '2027-06-21': 'Paso a la Inmortalidad de Güemes',
  '2027-07-09': 'Día de la Independencia',
  '2027-08-16': 'Paso a la Inmortalidad de San Martín',
  '2027-10-11': 'Día de la Diversidad Cultural',
  '2027-11-20': 'Día de la Soberanía Nacional',
  '2027-12-08': 'Inmaculada Concepción',
  '2027-12-25': 'Navidad',
};

// Locales: por ciudad (en minúsculas, sin acentos). La provincia va con cada ciudad que la usa.
const MISIONES: Record<string, string> = {
  '2026-11-30': 'Día de Andresito (Misiones)',
  '2027-11-30': 'Día de Andresito (Misiones)',
};
const LOCAL: Record<string, Record<string, string>> = {
  posadas: { ...MISIONES, '2027-03-19': 'San José, patrono de Posadas' },
  candelaria: MISIONES,
  garupa: MISIONES,
  obera: MISIONES,
};

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/** Feriados de esa iglesia, por fecha (AAAA-MM-DD). */
export function holidaysFor(church: { timezone?: string | null; city?: string | null } | null | undefined): Map<string, Holiday> {
  const out = new Map<string, Holiday>();
  if (!church) return out;
  if ((church.timezone ?? '').startsWith('America/Argentina')) {
    for (const [date, name] of Object.entries(AR)) out.set(date, { date, name: tx(name) });
  }
  const local = LOCAL[norm(church.city ?? '')] ?? {};
  for (const [date, name] of Object.entries(local)) {
    const prev = out.get(date);
    out.set(date, prev ? { date, name: `${prev.name} · ${tx(name)}` } : { date, name: tx(name), local: true });
  }
  return out;
}
