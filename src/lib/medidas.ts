// Medidas, monedas y horas de la Biblia: se marcan en el texto y al tocarlas se ve cuánto es hoy.
// Valores aproximados (los más usados en diccionarios bíblicos). Las monedas se explican en días de trabajo,
// no en pesos: así no quedan viejas con la inflación.
import { tx } from './i18n';
import { PATRONES } from '@/data/medidasPatrones';

export type MedidaKind = 'largo' | 'peso' | 'volumen' | 'moneda' | 'hora';
type Def = {
  id: string; kind: MedidaKind;
  needsNumber?: boolean;   // palabras que también significan otra cosa ("blancas", "minas"): solo con un número antes
  unit?: number;           // en metros, kilos o litros (según kind)
  get name(): string; get about(): string;
  per?: (n: number) => string; // texto para "n unidades" en monedas y horas
};

const fmt = (n: number, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('es-AR');

export const MEDIDAS: Def[] = [
  { id: 'codo', kind: 'largo', unit: 0.45,
    get name() { return tx('Codo'); }, get about() { return tx('Del codo a la punta de los dedos: unos 45 cm.'); } },
  { id: 'palmomenor', kind: 'largo', unit: 0.075,
    get name() { return tx('Palmo menor'); }, get about() { return tx('El ancho de la mano con los cuatro dedos juntos: unos 7,5 cm.'); } },
  { id: 'palmo', kind: 'largo', unit: 0.225,
    get name() { return tx('Palmo'); }, get about() { return tx('Con la mano abierta, del pulgar a la punta del meñique: medio codo, unos 22 cm.'); } },
  { id: 'braza', kind: 'largo', unit: 1.85,
    get name() { return tx('Braza'); }, get about() { return tx('Los dos brazos abiertos: unos 1,85 m. Se usaba para medir lo hondo del mar.'); } },
  { id: 'estadio', kind: 'largo', unit: 185,
    get name() { return tx('Estadio'); }, get about() { return tx('Unos 185 metros: casi dos canchas de fútbol.'); } },
  { id: 'milla', kind: 'largo', unit: 1480,
    get name() { return tx('Milla romana'); }, get about() { return tx('Mil pasos de un soldado romano: unos 1,5 km.'); } },
  { id: 'sabado', kind: 'largo', unit: 1000,
    get name() { return tx('Camino de un día de reposo'); }, get about() { return tx('Lo que se podía caminar el sábado sin quebrar la ley: un poco menos de 1 km (unas 10 cuadras).'); } },
  { id: 'siclo', kind: 'peso', unit: 0.0114,
    get name() { return tx('Siclo'); }, get about() { return tx('Una pesa de unos 11 gramos. En plata, era como el pago de cuatro días de trabajo.'); } },
  { id: 'gera', kind: 'peso', unit: 0.00057,
    get name() { return tx('Gera'); }, get about() { return tx('La pesa más chica: la vigésima parte de un siclo, medio gramo.'); } },
  { id: 'talento', kind: 'peso', unit: 34,
    get name() { return tx('Talento'); }, get about() { return tx('La pesa más grande: unos 34 kilos. Un talento de plata valía unos 6.000 denarios: el sueldo de unos 20 años de trabajo.'); } },
  { id: 'mina', kind: 'peso', needsNumber: true, unit: 0.57,
    get name() { return tx('Mina'); }, get about() { return tx('Unos 570 gramos, 50 siclos. En dinero, 100 denarios: unos tres meses de trabajo.'); } },
  { id: 'denario', kind: 'moneda', needsNumber: false,
    get name() { return tx('Denario'); }, get about() { return tx('Una moneda de plata romana: lo que ganaba un obrero por un día de trabajo (Mateo 20:2).'); },
    per: (n) => (n === 1 ? tx('Un día de trabajo') : tx('{n} días de trabajo', { n: fmt(n, 0) })) },
  { id: 'dracma', kind: 'moneda', needsNumber: false,
    get name() { return tx('Dracma'); }, get about() { return tx('Una moneda griega de plata: más o menos lo mismo que un denario, un día de trabajo.'); },
    per: (n) => (n === 1 ? tx('Un día de trabajo') : tx('{n} días de trabajo', { n: fmt(n, 0) })) },
  { id: 'blanca', kind: 'moneda', needsNumber: true,
    get name() { return tx('Blanca'); }, get about() { return tx('La moneda más chica que había, de cobre: un poco más de un cuarto de hora de trabajo. La viuda dio dos: todo lo que tenía (Marcos 12:42).'); } },
  { id: 'cuadrante', kind: 'moneda',
    get name() { return tx('Cuadrante'); }, get about() { return tx('Una moneda de cobre que valía dos blancas: unos minutos de trabajo.'); } },
  { id: 'efa', kind: 'volumen', unit: 22,
    get name() { return tx('Efa'); }, get about() { return tx('Para granos: unos 22 litros, como un balde grande.'); } },
  { id: 'gomer', kind: 'volumen', unit: 2.2,
    get name() { return tx('Gomer'); }, get about() { return tx('La décima parte de un efa: unos 2,2 litros. Era el maná para una persona por día (Éxodo 16:16).'); } },
  { id: 'homer', kind: 'volumen', unit: 220,
    get name() { return tx('Homer'); }, get about() { return tx('La carga de un burro: unos 220 litros.'); } },
  { id: 'bato', kind: 'volumen', unit: 22,
    get name() { return tx('Bato'); }, get about() { return tx('Para líquidos: unos 22 litros.'); } },
  { id: 'hin', kind: 'volumen', unit: 3.7,
    get name() { return tx('Hin'); }, get about() { return tx('Para aceite o vino: unos 3,7 litros.'); } },
  { id: 'tercera', kind: 'hora',
    get name() { return tx('La hora tercera'); }, get about() { return tx('Las horas se contaban desde la salida del sol (6 de la mañana): la hora tercera eran las 9 de la mañana.'); } },
  { id: 'sexta', kind: 'hora',
    get name() { return tx('La hora sexta'); }, get about() { return tx('Las horas se contaban desde la salida del sol: la hora sexta era el mediodía.'); } },
  { id: 'novena', kind: 'hora',
    get name() { return tx('La hora novena'); }, get about() { return tx('Las 3 de la tarde: la hora de la oración y del sacrificio de la tarde.'); } },
  { id: 'decima', kind: 'hora',
    get name() { return tx('La hora décima'); }, get about() { return tx('Las 4 de la tarde.'); } },
  { id: 'undecima', kind: 'hora',
    get name() { return tx('La hora undécima'); }, get about() { return tx('Las 5 de la tarde: la última hora de trabajo del día.'); } },
  { id: 'vigilia', kind: 'hora',
    get name() { return tx('La cuarta vigilia'); }, get about() { return tx('La noche se dividía en cuatro guardias: la cuarta era de 3 a 6 de la mañana.'); } },
];

// ---- Números escritos con letras (para "trescientos codos")
const UNI: Record<string, number> = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
  trece: 13, catorce: 14, quince: 15, dieciséis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiún: 21, veintiuno: 21,
  veintidós: 22, veintitrés: 23, veinticuatro: 24, veinticinco: 25, veintiséis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100,
  doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500,
  seiscientos: 600, seiscientas: 600, setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900,
  mil: 1000, medio: 0.5, media: 0.5,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, thirty: 30,
  forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000, half: 0.5,
};
const NUM_WORD = Object.keys(UNI).sort((a, b) => b.length - a.length).join('|');
const NUM = `(?:\\d[\\d.]*|(?:(?:${NUM_WORD})(?:\\s+(?:y\\s+|and\\s+)?(?:${NUM_WORD}))*))`;

/** "trescientos", "ciento veinte", "dos mil", "120" → número. */
export function parseNumber(s: string): number | null {
  const t = s.trim().toLowerCase();
  if (/^\d/.test(t)) { const n = Number(t.replace(/\./g, '')); return Number.isFinite(n) ? n : null; }
  let total = 0, cur = 0, any = false;
  for (const w of t.split(/\s+/)) {
    if (w === 'y' || w === 'and') continue;
    const v = UNI[w];
    if (v == null) return null;
    any = true;
    if (v === 1000) { total += (cur || 1) * 1000; cur = 0; }
    else if (v === 100 && (w === 'hundred')) cur = (cur || 1) * 100;
    else cur += v;
  }
  return any ? total + cur : null;
}

export type Trozo = { text: string; medida?: { def: Def; n: number | null } };

const cache: Record<string, RegExp> = {};
function re(lang: 'es' | 'en'): RegExp {
  if (cache[lang]) return cache[lang];
  const alts = MEDIDAS.map((d) => `(?:(${NUM})\\s+(?:de\\s+|of\\s+)?)?(${PATRONES[d.id][lang]})`);
  cache[lang] = new RegExp(`\\b(?:${alts.join('|')})\\b`, 'giu');
  return cache[lang];
}

/** Corta el texto en trozos; los que son medidas traen su definición y el número (si hay). */
export function medidasEn(text: string, lang: 'es' | 'en' = 'es'): Trozo[] {
  const out: Trozo[] = [];
  const r = re(lang);
  r.lastIndex = 0;
  let last = 0;
  for (let m = r.exec(text); m; m = r.exec(text)) {
    // Cada medida usa dos grupos: (número)(palabra).
    let def: Def | null = null, num: string | undefined;
    for (let i = 0; i < MEDIDAS.length; i++) if (m[2 + i * 2]) { def = MEDIDAS[i]; num = m[1 + i * 2]; break; }
    if (!def) continue;
    const n = num ? parseNumber(num) : null;
    if (def.needsNumber && n == null) continue;
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[0], medida: { def, n } });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** Lo que dice la ventanita: "300 codos ≈ 135 metros". */
export function cuantoEs(def: Def, n: number | null): string | null {
  const k = n ?? 1;
  if (def.kind === 'moneda' && def.per) return def.per(k);
  if (!def.unit || def.kind === 'hora') return null;
  const v = def.unit * k;
  if (def.kind === 'largo') return v >= 1000 ? tx('≈ {n} km', { n: fmt(v / 1000) }) : v >= 1 ? tx('≈ {n} metros', { n: fmt(v) }) : tx('≈ {n} cm', { n: fmt(v * 100, 0) });
  if (def.kind === 'peso') return v >= 1 ? tx('≈ {n} kilos', { n: fmt(v) }) : tx('≈ {n} gramos', { n: fmt(v * 1000, v < 0.01 ? 1 : 0) });
  return tx('≈ {n} litros', { n: fmt(v) });
}

/** Para que se entienda el tamaño: canchas de fútbol, pisos de un edificio, colectivos. */
export function comparacion(def: Def, n: number | null): string | null {
  if (def.kind !== 'largo' || !def.unit) return null;
  const v = def.unit * (n ?? 1);
  if (v >= 60 && v < 5000) return tx('Como {n} canchas de fútbol puestas una detrás de otra.', { n: fmt(v / 105) });
  if (v >= 8 && v < 60) return tx('Como un edificio de {n} pisos de alto.', { n: fmt(v / 3, 0) });
  if (v >= 2 && v < 8) return tx('Como {n} personas paradas una arriba de la otra.', { n: fmt(v / 1.7) });
  return null;
}
