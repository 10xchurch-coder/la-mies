// Ayudas de estudio: mapas, viajes, línea de tiempo y árbol genealógico.
// Los datos están en la web de la app (public/ayudas/*.json, armados por scripts/ayudas-build.py) y se bajan una sola vez.
// Fuentes: Theographic Bible Metadata (CC BY-SA 4.0) y OpenBible.info Bible Geocoding (CC BY 4.0).
// Los nombres en español (ortografía de la Reina-Valera) están en nombres-es.json; si todavía no están, se muestra el inglés.
import { commentaryBase } from '@/lib/commentaries';
import { getLang, tx } from '@/lib/i18n';

export type Lugar = { en: string; la: number; lo: number; t: string; n: number; b: number[]; r: string[] };
export type Persona = { en: string; g: string; n: number; r: string[]; pa?: number[]; ma?: number[]; hi?: number[]; es?: number[]; he?: number[]; na?: number; mu?: number };
export type Evento = { en: string; y: number | null; d: string; l: number[]; p: number[]; r: string[]; pt: number[] };
export type Parada = { en: string; la: number; lo: number; r: string };
export type Ref = { book: number; chapter: number; verse: number; to?: number };

const cache = new Map<string, Promise<unknown>>();
function get<T>(name: string): Promise<T> {
  let p = cache.get(name);
  if (!p) {
    p = fetch(`${commentaryBase()}/ayudas/${name}`).then((r) => (r.ok ? r.text() : '')).then((t) => {
      try { return JSON.parse(t); } catch { return null; }
    }).catch((e) => { cache.delete(name); throw e; });
    cache.set(name, p);
  }
  return p as Promise<T>;
}

let names: Record<string, string> = {};
export async function loadNames(): Promise<void> {
  const n = await get<Record<string, string> | null>('nombres-es.json');
  if (n) names = n;
}
/** El nombre en español si ya está traducido (y la app está en español); si no, el inglés. */
export const nombre = (key: string, en: string): string => (getLang() === 'en' ? en : names[key] || en);
export const lugarNombre = (i: number, l: Lugar) => nombre(`l${i}`, l.en);
export const personaNombre = (i: number, p: Persona) => nombre(`p${i}`, p.en);
export const eventoNombre = (i: number, e: Evento) => nombre(`e${i}`, e.en);

export const loadLugares = () => get<Lugar[]>('lugares.json');
export const loadPersonas = () => get<Persona[]>('personas.json');
export const loadEventos = () => get<{ e: Evento[]; orden: number[] }>('eventos.json');
export const loadViajesPablo = () => get<{ rutas: Record<string, [number, number][][]>; mar?: Record<string, number[]>; paradas: Record<string, Parada[]> }>('viajes-pablo.json');

export function parseRef(s: string): Ref | null {
  const [main, to] = s.split('-');
  const [b, c, v] = main.split('.').map(Number);
  return Number.isFinite(b) && c >= 1 ? { book: b, chapter: c, verse: v || 1, to: to ? Number(to) : undefined } : null;
}

/** Año para leer: "1491 a. C." / "30 d. C.". */
export function anio(y: number | null | undefined): string {
  if (y == null) return '';
  return y < 0 ? `${-y} a. C.` : `${y} d. C.`;
}

// ---- Épocas de la línea de tiempo (las fechas siguen la cronología de Theographic: aproximadas)
export type Epoca = { key: string; desde: number; hasta: number; color: string; get name(): string; get about(): string };
export const EPOCAS: Epoca[] = [
  { key: 'comienzos', desde: -99999, hasta: -2300, color: '#7C5CBF', get name() { return tx('La creación y el diluvio'); }, get about() { return tx('Génesis 1–11: la creación, la caída, Noé, el diluvio y Babel.'); } },
  { key: 'patriarcas', desde: -2300, hasta: -1600, color: '#2F7D5B', get name() { return tx('Los patriarcas'); }, get about() { return tx('Abraham, Isaac, Jacob y José.'); } },
  { key: 'exodo', desde: -1600, hasta: -1451, color: '#B5651D', get name() { return tx('Egipto y el éxodo'); }, get about() { return tx('Israel esclavo en Egipto, Moisés, la ley en el Sinaí y el desierto.'); } },
  { key: 'jueces', desde: -1451, hasta: -1095, color: '#8A6D1F', get name() { return tx('La conquista y los jueces'); }, get about() { return tx('Josué entra en Canaán; los jueces; Rut; Samuel.'); } },
  { key: 'reino', desde: -1095, hasta: -975, color: '#1F5FA8', get name() { return tx('El reino unido'); }, get about() { return tx('Saúl, David y Salomón; el templo de Jerusalén.'); } },
  { key: 'dividido', desde: -975, hasta: -586, color: '#A8322D', get name() { return tx('El reino dividido'); }, get about() { return tx('Israel (norte) y Judá (sur), sus reyes y los profetas.'); } },
  { key: 'exilio', desde: -586, hasta: -400, color: '#5B6470', get name() { return tx('El exilio y el regreso'); }, get about() { return tx('Babilonia, Daniel, Ester; Esdras y Nehemías reconstruyen.'); } },
  { key: 'silencio', desde: -400, hasta: -6, color: '#8D8D8D', get name() { return tx('Entre los testamentos'); }, get about() { return tx('Unos 400 años sin profetas, hasta Juan el Bautista.'); } },
  { key: 'jesus', desde: -6, hasta: 31, color: '#C2185B', get name() { return tx('La vida de Jesús'); }, get about() { return tx('Su nacimiento, ministerio, muerte, resurrección y ascensión.'); } },
  { key: 'iglesia', desde: 31, hasta: 9999, color: '#00796B', get name() { return tx('La iglesia primitiva'); }, get about() { return tx('Hechos de los Apóstoles: Pentecostés, Pedro, Pablo y sus viajes.'); } },
];
export function epocaDe(e: Evento): Epoca {
  const ref = e.r[0] ? parseRef(e.r[0]) : null;
  if (ref && ref.book >= 43) return EPOCAS[EPOCAS.length - 1]; // Hechos en adelante: la iglesia
  if (ref && ref.book >= 39 && (e.y ?? 0) >= 30) return EPOCAS[EPOCAS.length - 2]; // los evangelios: hasta la ascensión
  const y = e.y ?? 0;
  return EPOCAS.find((x) => y >= x.desde && y < x.hasta) ?? EPOCAS[0];
}

// ---- Viajes (rutas probables con paradas en orden). Los de Pablo vienen con la ruta real por mar y tierra.
// "via": puntos por donde pasaba el camino ANTES de llegar a esa parada (los caminos antiguos seguían ríos, valles y la costa,
// no cruzaban el desierto ni las montañas en línea recta). Con eso la línea se dibuja suave y realista.
type Pt = [number, number];
export type ParadaFija = { name: string; la: number; lo: number; ref: string; via?: Pt[]; barco?: boolean };
export type Viaje = { key: string; color: string; get name(): string; get about(): string; pablo?: 1 | 2 | 3 | 4; paradas?: ParadaFija[] };

// Caminos de la época que se repiten
const CRECIENTE_A_CANAAN: Pt[] = [[36.6, 38.1], [36.2, 37.16], [35.13, 36.75], [34.55, 36.6], [33.51, 36.29], [33.02, 35.57], [32.62, 35.4]]; // Harán → Alepo → Hamat → Damasco → Hazor
const EUFRATES_ARRIBA: Pt[] = [[31.3, 45.6], [32.0, 44.9], [32.54, 44.42], [33.4, 43.2], [34.0, 42.1], [34.55, 40.89], [35.3, 40.1], [35.95, 39.0], [36.6, 38.6]]; // Ur → Babilonia → Mari → río arriba
const JORDAN_ABAJO: Pt[] = [[32.6, 35.45], [32.5, 35.53], [32.2, 35.55], [31.95, 35.52]]; // del valle de Jezreel por el Jordán hasta Jericó
// Gaza → El Arish → al sur de la laguna de Bardawil → Pelusio: el "camino de la tierra de los filisteos", siempre por tierra.
const COSTA_A_EGIPTO: Pt[] = [[31.48, 34.5], [31.26, 34.27], [31.08, 33.82], [30.98, 33.4], [30.93, 32.95], [30.98, 32.55]];

export const VIAJES: Viaje[] = [
  { key: 'abraham', color: '#2F7D5B', get name() { return tx('El viaje de Abraham'); }, get about() { return tx('De Ur de los caldeos a Canaán, por fe (Génesis 11–13; Hebreos 11:8). Siguió el río Éufrates y la "media luna fértil", no el desierto.'); },
    get paradas(): ParadaFija[] { return [
      { name: tx('Ur de los caldeos'), la: 30.9626, lo: 46.1031, ref: '0.11.31' },
      { name: 'Harán', la: 36.8648, lo: 39.0316, ref: '0.11.31', via: EUFRATES_ARRIBA },
      { name: 'Siquem', la: 32.2137, lo: 35.2817, ref: '0.12.6', via: CRECIENTE_A_CANAAN },
      { name: 'Betel', la: 31.9296, lo: 35.2272, ref: '0.12.8', via: [[32.05, 35.27]] },
      { name: tx('Egipto'), la: 30.8, lo: 31.8, ref: '0.12.10', via: [[31.53, 35.1], [31.24, 34.79], [31.0, 34.2], ...COSTA_A_EGIPTO.slice(2)] },
      { name: 'Betel', la: 31.9296, lo: 35.2272, ref: '0.13.3', via: [...[...COSTA_A_EGIPTO].reverse().slice(0, 4), [31.0, 34.2], [31.24, 34.79], [31.53, 35.1], [31.75, 35.2]] },
      { name: 'Hebrón', la: 31.5326, lo: 35.0998, ref: '0.13.18', via: [[31.75, 35.2]] },
      { name: 'Beerseba', la: 31.2449, lo: 34.8406, ref: '0.21.31', via: [[31.4, 34.98]] },
      { name: tx('Monte Moriah'), la: 31.7781, lo: 35.2354, ref: '0.22.2', via: [[31.4, 34.98], [31.53, 35.1], [31.7, 35.2]] },
    ]; } },
  { key: 'jacob', color: '#0F7F87', get name() { return tx('Los viajes de Jacob'); }, get about() { return tx('Huye de Esaú a Harán, vuelve con su familia veinte años después y termina en Egipto (Génesis 28–46).'); },
    get paradas(): ParadaFija[] { return [
      { name: 'Beerseba', la: 31.2449, lo: 34.8406, ref: '0.28.10' },
      { name: 'Betel', la: 31.9296, lo: 35.2272, ref: '0.28.19', via: [[31.53, 35.1], [31.75, 35.2]] },
      { name: 'Harán', la: 36.8648, lo: 39.0316, ref: '0.29.4', via: [[32.2, 35.28], ...[...CRECIENTE_A_CANAAN].reverse()] },
      { name: 'Mizpa', la: 32.3, lo: 35.85, ref: '0.31.49', via: [[36.6, 38.1], [36.2, 37.16], [35.13, 36.75], [34.55, 36.6], [33.51, 36.29], [32.9, 36.0]] },
      { name: 'Mahanaim', la: 32.19, lo: 35.66, ref: '0.32.2' },
      { name: 'Peniel', la: 32.18, lo: 35.69, ref: '0.32.30' },
      { name: 'Sucot', la: 32.19, lo: 35.6, ref: '0.33.17' },
      { name: 'Siquem', la: 32.2137, lo: 35.2817, ref: '0.33.18', via: [[32.25, 35.45]] },
      { name: 'Betel', la: 31.9296, lo: 35.2272, ref: '0.35.6', via: [[32.05, 35.27]] },
      { name: tx('Efrata (Belén)'), la: 31.7054, lo: 35.2024, ref: '0.35.19', via: [[31.8, 35.22]] },
      { name: 'Hebrón', la: 31.5326, lo: 35.0998, ref: '0.35.27' },
      { name: 'Beerseba', la: 31.2449, lo: 34.8406, ref: '0.46.1', via: [[31.4, 34.98]] },
      { name: tx('Gosén (Egipto)'), la: 30.8, lo: 31.8, ref: '0.46.28', via: [[31.0, 34.2], ...COSTA_A_EGIPTO.slice(2)] },
    ]; } },
  { key: 'exodo', color: '#B5651D', get name() { return tx('El éxodo'); }, get about() { return tx('De Egipto al Sinaí y a la tierra prometida, rodeando Edom (Éxodo 12 – Josué 6). Es la ruta tradicional por la península del Sinaí; otros ubican el cruce en el golfo de Aqaba y el Sinaí en Arabia.'); },
    get paradas(): ParadaFija[] { return [
      { name: 'Ramesés', la: 30.7989, lo: 31.8347, ref: '1.12.37' },
      { name: 'Sucot', la: 30.5525, lo: 32.0994, ref: '1.12.37' },
      { name: 'Etam', la: 30.45, lo: 32.3, ref: '1.13.20' },
      { name: 'Pihahirot', la: 30.05, lo: 32.52, ref: '1.14.2', via: [[30.3, 32.4]] },
      { name: tx('Cruce del mar Rojo'), la: 29.95, lo: 32.6, ref: '1.14.21' },
      { name: 'Mara', la: 29.43, lo: 32.88, ref: '1.15.23', via: [[29.75, 32.72]] },
      { name: 'Elim', la: 29.28, lo: 32.98, ref: '1.15.27' },
      { name: 'Refidim', la: 28.7, lo: 33.62, ref: '1.17.1', via: [[29.1, 33.22], [28.92, 33.38], [28.78, 33.5]] },
      { name: tx('Monte Sinaí'), la: 28.5392, lo: 33.975, ref: '1.19.1', via: [[28.6, 33.8]] },
      { name: 'Haserot', la: 28.98, lo: 34.43, ref: '3.33.17', via: [[28.72, 34.2]] },
      { name: 'Cades', la: 30.6475, lo: 34.4214, ref: '3.13.26', via: [[29.4, 34.55], [29.9, 34.5], [30.3, 34.45]] },
      { name: tx('Monte Hor'), la: 30.317, lo: 35.4078, ref: '3.20.22', via: [[30.55, 34.8], [30.4, 35.15]] },
      { name: 'Ezión-geber', la: 29.55, lo: 34.98, ref: '3.33.35', via: [[30.0, 35.2], [29.75, 35.05]] },
      { name: tx('Rodeando Edom'), la: 30.6, lo: 35.95, ref: '3.21.4', via: [[29.7, 35.3], [30.0, 35.75]] },
      { name: tx('Río Arnón'), la: 31.45, lo: 35.85, ref: '3.21.13', via: [[31.0, 36.0]] },
      { name: tx('Llanuras de Moab'), la: 31.82, lo: 35.62, ref: '3.22.1', via: [[31.65, 35.75]] },
      { name: tx('Monte Nebo'), la: 31.768, lo: 35.7253, ref: '4.34.1' },
      { name: tx('Cruce del Jordán'), la: 31.84, lo: 35.55, ref: '5.3.16' },
      { name: 'Jericó', la: 31.8711, lo: 35.4442, ref: '5.6.2' },
    ]; } },
  { key: 'jonas', color: '#5B6470', get name() { return tx('El viaje de Jonás'); }, get about() { return tx('Huyó en barco hacia Tarsis, el pez lo devolvió a tierra y fue a Nínive, la capital de Asiria (Jonás 1–3). La Biblia no dice en qué playa lo dejó el pez: se marca cerca de Jope.'); },
    get paradas(): ParadaFija[] { return [
      { name: 'Gat-hefer', la: 32.74, lo: 35.32, ref: '11.14.25' },
      { name: 'Jope', la: 32.0544, lo: 34.7522, ref: '31.1.3', via: [[32.5, 35.05], [32.25, 34.95]] },
      { name: tx('Hacia Tarsis (en barco)'), la: 33.2, lo: 32.4, ref: '31.1.4', barco: true, via: [[32.4, 34.0]] },
      { name: tx('El pez lo vomita en tierra'), la: 32.1, lo: 34.82, ref: '31.2.10', barco: true, via: [[32.6, 33.6]] },
      { name: 'Nínive', la: 36.359, lo: 43.153, ref: '31.3.3', via: [[32.6, 35.05], [32.9, 35.25], [33.02, 35.57], [33.51, 36.29], [34.55, 36.6], [35.13, 36.75], [36.2, 37.16], [36.7, 38.3], [36.8, 40.0], [36.6, 41.5], [36.45, 42.5]] },
    ]; } },
  { key: 'regreso', color: '#8A6D1F', get name() { return tx('El regreso de Babilonia'); }, get about() { return tx('Esdras sale de Babilonia con el pueblo y llega a Jerusalén en cuatro meses (Esdras 7–8). Bordearon el desierto siguiendo el Éufrates.'); },
    get paradas(): ParadaFija[] { return [
      { name: 'Babilonia', la: 32.5363, lo: 44.4209, ref: '14.7.9' },
      { name: tx('Río Ahava'), la: 32.9, lo: 43.9, ref: '14.8.15' },
      { name: 'Jerusalén', la: 31.778, lo: 35.2354, ref: '14.8.32', via: [[33.4, 43.2], [34.0, 42.1], [34.55, 40.89], [35.3, 40.1], [35.95, 39.0], [36.2, 37.6], [35.13, 36.75], [34.55, 36.6], [33.51, 36.29], [33.02, 35.57], [32.6, 35.45], [32.2, 35.55], [31.87, 35.44]] },
    ]; } },
  { key: 'jesus', color: '#C2185B', get name() { return tx('La vida de Jesús'); }, get about() { return tx('Los lugares principales de su vida y ministerio, en orden. Para ir de Galilea a Judea muchos bajaban por el valle del Jordán. La Biblia no dice por dónde fueron a Egipto (Mateo 2:14): aquí va por tierra, por el camino de la costa, el más usado.'); },
    get paradas(): ParadaFija[] { return [
      { name: 'Nazaret', la: 32.7019, lo: 35.3033, ref: '41.1.26' },
      { name: 'Belén', la: 31.7054, lo: 35.2024, ref: '41.2.4', via: [...JORDAN_ABAJO, [31.87, 35.44], [31.8, 35.3], [31.77, 35.23]] },
      { name: tx('Egipto'), la: 30.8, lo: 31.8, ref: '39.2.14', via: [[31.6, 34.9], ...COSTA_A_EGIPTO] },
      { name: 'Nazaret', la: 32.7019, lo: 35.3033, ref: '39.2.23', via: [...[...COSTA_A_EGIPTO].reverse(), [31.8, 34.8], [32.3, 34.98], [32.55, 35.08]] },
      { name: tx('Río Jordán (su bautismo)'), la: 31.837, lo: 35.55, ref: '39.3.13', via: [[32.6, 35.45], [32.5, 35.53], [32.2, 35.55]] },
      { name: tx('El desierto (la tentación)'), la: 31.82, lo: 35.4, ref: '39.4.1' },
      { name: 'Caná', la: 32.7469, lo: 35.3392, ref: '42.2.1', via: [[31.95, 35.52], [32.2, 35.55], [32.5, 35.53], [32.7, 35.5]] },
      { name: 'Capernaúm', la: 32.8803, lo: 35.5753, ref: '39.4.13', via: [[32.8, 35.45]] },
      { name: 'Sicar', la: 32.2122, lo: 35.285, ref: '42.4.5', via: [[32.75, 35.55], [32.55, 35.4], [32.4, 35.3]] },
      { name: tx('Mar de Galilea'), la: 32.83, lo: 35.59, ref: '39.14.25', via: [[32.4, 35.3], [32.6, 35.4]] },
      { name: tx('Cesarea de Filipo'), la: 33.2486, lo: 35.6944, ref: '39.16.13', via: [[33.02, 35.6]] },
      { name: 'Betania', la: 31.7714, lo: 35.2617, ref: '42.11.1', via: [[33.02, 35.6], [32.75, 35.6], [32.5, 35.53], [32.2, 35.55], [31.87, 35.44]] },
      { name: 'Jerusalén', la: 31.778, lo: 35.2354, ref: '39.21.10' },
      { name: 'Getsemaní', la: 31.7794, lo: 35.2397, ref: '39.26.36' },
      { name: tx('Gólgota'), la: 31.7785, lo: 35.2296, ref: '42.19.17' },
      { name: tx('Monte de los Olivos (la ascensión)'), la: 31.7784, lo: 35.2441, ref: '43.1.12' },
    ]; } },
  { key: 'p1', color: '#1F5FA8', pablo: 1, get name() { return tx('Primer viaje de Pablo'); }, get about() { return tx('Con Bernabé: Chipre y Galacia (Hechos 13–14).'); } },
  { key: 'p2', color: '#7C5CBF', pablo: 2, get name() { return tx('Segundo viaje de Pablo'); }, get about() { return tx('Con Silas: el evangelio llega a Europa (Hechos 15:36–18:22).'); } },
  { key: 'p3', color: '#00796B', pablo: 3, get name() { return tx('Tercer viaje de Pablo'); }, get about() { return tx('Éfeso, Macedonia y Grecia (Hechos 18:23–21:17).'); } },
  { key: 'p4', color: '#A8322D', pablo: 4, get name() { return tx('El viaje a Roma'); }, get about() { return tx('Preso, en barco, el naufragio en Malta y Roma (Hechos 27–28).'); } },
];

/** Línea suave (Catmull-Rom) que pasa por todos los puntos: así el camino no se ve como líneas rectas quebradas. */
export function curva(pts: Pt[], pasos = 6): Pt[] {
  if (pts.length < 3) return pts;
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < pasos; k++) {
      const t = k / pasos, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** El camino de un viaje (sin los de Pablo): tramos por tierra y tramos en barco, con sus curvas. */
export function caminoDe(paradas: ParadaFija[]): { pts: Pt[]; barco: boolean }[] {
  const tramos: { pts: Pt[]; barco: boolean }[] = [];
  for (let i = 1; i < paradas.length; i++) {
    const a = paradas[i - 1], b = paradas[i];
    tramos.push({ pts: curva([[a.la, a.lo], ...(b.via ?? []), [b.la, b.lo]]), barco: !!b.barco });
  }
  return tramos;
}

// ---- El linaje de Jesús (Mateo 1 y Lucas 3), con los nombres de la Reina-Valera.
export const LINAJE: { name: string; ref: string; nota?: string }[] = [
  { name: 'Adán', ref: '41.3.38' }, { name: 'Set', ref: '41.3.38' }, { name: 'Enós', ref: '41.3.38' }, { name: 'Cainán', ref: '41.3.37' },
  { name: 'Mahalaleel', ref: '41.3.37' }, { name: 'Jared', ref: '41.3.37' }, { name: 'Enoc', ref: '41.3.37' }, { name: 'Matusalén', ref: '41.3.37' },
  { name: 'Lamec', ref: '41.3.36' }, { name: 'Noé', ref: '41.3.36' }, { name: 'Sem', ref: '41.3.36' }, { name: 'Arfaxad', ref: '41.3.36' },
  { name: 'Cainán', ref: '41.3.36' }, { name: 'Sala', ref: '41.3.35' }, { name: 'Heber', ref: '41.3.35' }, { name: 'Peleg', ref: '41.3.35' },
  { name: 'Reu', ref: '41.3.35' }, { name: 'Serug', ref: '41.3.35' }, { name: 'Nacor', ref: '41.3.34' }, { name: 'Taré', ref: '41.3.34' },
  { name: 'Abraham', ref: '39.1.2' }, { name: 'Isaac', ref: '39.1.2' }, { name: 'Jacob', ref: '39.1.2' }, { name: 'Judá', ref: '39.1.2' },
  { name: 'Fares', ref: '39.1.3' }, { name: 'Esrom', ref: '39.1.3' }, { name: 'Aram', ref: '39.1.3' }, { name: 'Aminadab', ref: '39.1.4' },
  { name: 'Naasón', ref: '39.1.4' }, { name: 'Salmón', ref: '39.1.4' }, { name: 'Boaz', ref: '39.1.5' }, { name: 'Obed', ref: '39.1.5' },
  { name: 'Isaí', ref: '39.1.5' }, { name: 'David', ref: '39.1.6' },
  { name: 'Salomón', ref: '39.1.6', get nota() { return tx('Desde aquí, Mateo sigue la línea real (por Salomón) y Lucas la de Natán, otro hijo de David.'); } },
  { name: 'Roboam', ref: '39.1.7' }, { name: 'Abías', ref: '39.1.7' }, { name: 'Asa', ref: '39.1.7' }, { name: 'Josafat', ref: '39.1.8' },
  { name: 'Joram', ref: '39.1.8' }, { name: 'Ozías', ref: '39.1.8' }, { name: 'Jotam', ref: '39.1.9' }, { name: 'Acaz', ref: '39.1.9' },
  { name: 'Ezequías', ref: '39.1.9' }, { name: 'Manasés', ref: '39.1.10' }, { name: 'Amón', ref: '39.1.10' }, { name: 'Josías', ref: '39.1.10' },
  { name: 'Jeconías', ref: '39.1.11' }, { name: 'Salatiel', ref: '39.1.12' }, { name: 'Zorobabel', ref: '39.1.12' }, { name: 'Abiud', ref: '39.1.13' },
  { name: 'Eliaquim', ref: '39.1.13' }, { name: 'Azor', ref: '39.1.13' }, { name: 'Sadoc', ref: '39.1.14' }, { name: 'Aquim', ref: '39.1.14' },
  { name: 'Eliud', ref: '39.1.14' }, { name: 'Eleazar', ref: '39.1.15' }, { name: 'Matán', ref: '39.1.15' }, { name: 'Jacob', ref: '39.1.15' },
  { name: 'José', ref: '39.1.16', get nota() { return tx('"Marido de María, de la cual nació Jesús." Jesús no fue hijo de José por sangre: fue concebido por el Espíritu Santo (Mateo 1:18-25).'); } },
  { name: 'Jesús', ref: '39.1.16', get nota() { return tx('El Hijo de Dios hecho hombre, hijo de David e hijo de Abraham (Mateo 1:1).'); } },
];

/** La región del mapa que muestra todos estos puntos [lat, lon]. */
export function fitRegion(pts: [number, number][]): { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number } {
  const la = pts.map((p) => p[0]), lo = pts.map((p) => p[1]);
  const [a, b, c, d] = [Math.min(...la), Math.max(...la), Math.min(...lo), Math.max(...lo)];
  return { latitude: (a + b) / 2, longitude: (c + d) / 2, latitudeDelta: Math.max(1.2, (b - a) * 1.3), longitudeDelta: Math.max(1.2, (d - c) * 1.3) };
}
