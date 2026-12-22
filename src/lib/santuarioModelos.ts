// Los modelos en 3D del tabernáculo y de los templos, hechos con formas simples (cajas, cilindros, paños).
// Medidas: tabernáculo y templo de Salomón en codos; templo de Herodes en metros (aproximado, según la arqueología).
import type { P3, Shape } from '@/components/Iso';

export const COL = {
  lino: '#F4F1E8', bronce: '#A86B32', oro: '#D4A72C', plata: '#C9C6BE', azul: '#2B4C9B', purpura: '#6B2D7B', carmesi: '#B3202A',
  tejon: '#6E5B47', arena: '#E6D5AE', desierto: '#D9C48F', piedra: '#E9E1CF', cedro: '#9C6B3C', agua: '#7FB3D5', fuego: '#F08A24',
};
const TELA = [COL.azul, COL.purpura, COL.carmesi, COL.lino];

type Pick = (k: string) => void;

/** Una cortina (pared delgada) de a pedazos, para que se dibuje bien detrás y delante de las cosas. */
function cortina(out: Shape[], a: [number, number], b: [number, number], h: number, c: string, layer: number, step = 5) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.round(len / step));
  for (let i = 0; i < n; i++) {
    const f0 = i / n, f1 = (i + 1) / n;
    const p0: [number, number] = [a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0];
    const p1: [number, number] = [a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1];
    out.push({ k: 'poly', layer, c, op: 0.96, pts: [[p0[0], p0[1], 0], [p1[0], p1[1], 0], [p1[0], p1[1], h], [p0[0], p0[1], h]] });
  }
}

export type TabOpts = { cut: boolean; glory: boolean; sel: string | null; pick: Pick; step?: number };

/** El tabernáculo (Éxodo 25–40). x: oeste→este (0–100), y: norte→sur (0–50). La puerta mira al este. */
export function tabernaculo({ cut, glory, sel, pick, step }: TabOpts): Shape[] {
  const out: Shape[] = [];
  const has = (n: number) => step == null || step >= n;
  // en "Cómo se armaba": se ve adentro mientras se ponen las cosas (pasos 3 a 6) y en el paso 1 (solo el armazón)
  const open = step == null ? cut : step === 1 || (step >= 3 && step <= 6);
  const roof = step == null ? !cut : step === 2 || step >= 7;
  const S = (k: string) => sel === k;

  // el suelo
  out.push({ k: 'poly', layer: -3, c: COL.desierto, pts: [[-5, -5, 0], [105, -5, 0], [105, 55, 0], [-5, 55, 0]] });
  if (has(10)) out.push({ k: 'poly', layer: -2, c: COL.arena, pts: [[0, 0, 0], [100, 0, 0], [100, 50, 0], [0, 50, 0]] });

  // el atrio: 60 columnas y cortinas de lino de 5 codos de alto
  if (has(10)) {
    cortina(out, [0, 0], [100, 0], 5, COL.lino, 0);
    cortina(out, [0, 0], [0, 50], 5, COL.lino, 0);
    cortina(out, [0, 50], [100, 50], 5, COL.lino, 4);
    cortina(out, [100, 0], [100, 15], 5, COL.lino, 4);
    cortina(out, [100, 35], [100, 50], 5, COL.lino, 4);
    out.push({ k: 'stripes', key: 'gate', layer: 4, a: [100, 15, 0], b: [100, 35, 0], h: 5, cols: [...TELA, ...TELA, ...TELA, ...TELA], onPress: () => pick('puerta'), sel: S('puerta') });
    for (let x = 0; x <= 100; x += 5) for (const y of [0, 50]) out.push({ k: 'box', layer: y ? 4 : 0, x: x - 0.25, y: y - 0.25, w: 0.5, d: 0.5, h: 5.3, c: COL.bronce, top: COL.plata });
    for (let y = 5; y < 50; y += 5) for (const x of [0, 100]) out.push({ k: 'box', layer: x ? 4 : 0, x: x - 0.25, y: y - 0.25, w: 0.5, d: 0.5, h: 5.3, c: COL.bronce, top: COL.plata });
  }

  // la tienda: 30 × 10 × 10 codos (x 10–40, y 20–30)
  if (has(1)) {
    if (roof) {
      out.push({ k: 'box', key: 'tienda', x: 10, y: 20, w: 30, d: 10, h: 10, c: COL.tejon, top: '#5C4B39', onPress: () => pick('cubiertas'), sel: S('cubiertas') });
      // la piel de carnero roja asoma abajo
      out.push({ k: 'poly', c: '#8E2B22', depth: 56, pts: [[10, 30.02, 0], [40, 30.02, 0], [40, 30.02, 0.7], [10, 30.02, 0.7]] });
      out.push({ k: 'poly', c: '#8E2B22', depth: 70, pts: [[40.02, 20, 0], [40.02, 30, 0], [40.02, 30, 0.7], [40.02, 20, 0.7]] });
    }
    if (open) {
      out.push({ k: 'poly', layer: 0, c: '#C9B27A', pts: [[10, 20, 0.05], [40, 20, 0.05], [40, 30, 0.05], [10, 30, 0.05]] });
      out.push({ k: 'box', key: 'pared-n', layer: 0, x: 10, y: 19.4, w: 30, d: 0.6, h: 10, c: COL.oro, lines: 'v', onPress: () => pick('tablas'), sel: S('tablas') });
      out.push({ k: 'box', key: 'pared-o', layer: 0, x: 9.4, y: 19.4, w: 0.6, d: 11.2, h: 10, c: COL.oro, lines: 'v', onPress: () => pick('tablas') });
      // la pared sur, cortada a media altura para ver adentro
      out.push({ k: 'box', key: 'pared-s', layer: 2, x: 10, y: 30, w: 30, d: 0.6, h: 1.2, c: COL.oro, lines: 'v', onPress: () => pick('tablas') });
      for (let x = 10; x < 40; x += 1.5) out.push({ k: 'box', layer: 2, x: x + 0.1, y: 30.62, w: 1.3, d: 0.25, h: 0.5, c: COL.plata });
    }
    // las 5 columnas de la entrada
    for (let y = 20.6; y <= 29.5; y += 2.2) out.push({ k: 'cyl', x: 40.35, y, r: 0.22, h: 10, c: COL.oro, op: open ? 0.9 : 1 });
  }
  if (has(7)) out.push({ k: 'stripes', key: 'puerta-tienda', a: [40.5, 20, 0], b: [40.5, 30, 0], h: 10, cols: [...TELA, ...TELA], op: open ? 0.45 : 1 });

  if (open) {
    // el velo, con querubines (aquí se ve como tela de colores)
    if (has(3)) out.push({ k: 'stripes', key: 'velo', a: [20, 20, 0], b: [20, 30, 0], h: 10, cols: [COL.azul, COL.purpura, COL.carmesi, COL.azul, COL.purpura, COL.carmesi], op: 0.5, onPress: () => pick('velo'), sel: S('velo') });
    if (has(3)) {
      // el arca: 2,5 × 1,5 × 1,5, a lo largo norte–sur, con las varas, el propiciatorio y los querubines
      out.push({ k: 'box', key: 'arca', x: 14.25, y: 23.75, w: 1.5, d: 2.5, h: 1.5, c: COL.oro, onPress: () => pick('arca'), sel: S('arca') });
      out.push({ k: 'box', x: 13.95, y: 22.6, w: 0.15, d: 4.8, h: 0.15, z: 0.6, c: '#B8862B' });
      out.push({ k: 'box', x: 15.9, y: 22.6, w: 0.15, d: 4.8, h: 0.15, z: 0.6, c: '#B8862B' });
      for (const y of [23.9, 25.6]) out.push({ k: 'poly', c: '#E8C048', stroke: '#8A6D1F', depth: 15 + y + 0.5, pts: [[14.4, y, 1.5], [15.6, y, 1.5], [15.6, y + 0.5, 2.6], [14.4, y + 0.5, 2.6]] });
    }
    if (has(4)) {
      out.push({ k: 'box', key: 'mesa', x: 29, y: 21.5, w: 2, d: 1, h: 1.5, c: COL.oro, onPress: () => pick('mesa'), sel: S('mesa') });
      out.push({ k: 'box', x: 29.15, y: 21.65, w: 0.75, d: 0.7, h: 0.55, z: 1.5, c: '#E3C99A' });
      out.push({ k: 'box', x: 30.1, y: 21.65, w: 0.75, d: 0.7, h: 0.55, z: 1.5, c: '#E3C99A' });
    }
    if (has(5)) {
      // el candelero: caña central y tres brazos a cada lado (de frente, mirando al norte)
      const cx = 30, cy = 28.5;
      out.push({ k: 'cyl', key: 'candelero', x: cx, y: cy, r: 0.35, h: 0.3, c: COL.oro, onPress: () => pick('candelero'), sel: S('candelero') });
      out.push({ k: 'box', x: cx - 0.06, y: cy - 0.06, w: 0.12, d: 0.12, h: 2.4, c: COL.oro, onPress: () => pick('candelero') });
      for (let i = 1; i <= 3; i++) {
        const z0 = 1.65 - i * 0.28;
        out.push({ k: 'box', x: cx - 0.4 * i, y: cy - 0.05, w: 0.8 * i, d: 0.1, h: 0.1, z: z0, c: COL.oro });
        for (const s of [-1, 1]) out.push({ k: 'box', x: cx + s * 0.4 * i - 0.05, y: cy - 0.05, w: 0.1, d: 0.1, h: 2.4 - z0, z: z0, c: COL.oro });
      }
      for (let i = -3; i <= 3; i++) out.push({ k: 'poly', c: COL.fuego, stroke: '#C25A00', depth: 1000, layer: 2, pts: [[cx + 0.4 * i - 0.1, cy, 2.45], [cx + 0.4 * i + 0.1, cy, 2.45], [cx + 0.4 * i, cy, 2.85]] });
    }
    if (has(6)) {
      out.push({ k: 'box', key: 'incienso', x: 21.5, y: 24.5, w: 1, d: 1, h: 2, c: COL.oro, onPress: () => pick('incienso'), sel: S('incienso') });
      out.push({ k: 'poly', c: '#FFFFFF', op: 0.55, depth: 1000, layer: 2, pts: [[21.9, 25, 2.05], [22.1, 25, 2.05], [22.5, 25, 3.2], [21.9, 25, 4.2], [21.4, 25, 3.2]] });
    }
  }
  if (has(8)) {
    // el altar de bronce: 5 × 5 × 3, con cuernos y fuego
    out.push({ k: 'box', key: 'altar', x: 67.5, y: 22.5, w: 5, d: 5, h: 3, c: COL.bronce, top: '#3A2A1A', onPress: () => pick('altar'), sel: S('altar') });
    for (const [x, y] of [[67.5, 22.5], [72, 22.5], [67.5, 27], [72, 27]]) out.push({ k: 'box', x, y, w: 0.5, d: 0.5, h: 0.6, z: 3, c: COL.bronce });
    out.push({ k: 'poly', c: COL.fuego, op: 0.9, stroke: '#C25A00', depth: 96, pts: [[69, 25, 3], [71, 25, 3], [70.6, 25, 4.3], [70, 25, 3.7], [69.5, 25, 4.6]] });
    out.push({ k: 'box', x: 70 - 0.1, y: 21.2, w: 0.2, d: 7.6, h: 0.2, z: 1.2, c: '#7A4A1E' });
  }
  if (has(9)) {
    out.push({ k: 'cyl', key: 'fuente', x: 55, y: 25, r: 0.7, h: 1, c: COL.bronce, onPress: () => pick('fuente'), sel: S('fuente') });
    out.push({ k: 'cyl', x: 55, y: 25, z: 1, r: 1.6, h: 0.9, c: COL.bronce, top: COL.agua, onPress: () => pick('fuente') });
  }
  if (glory || (step != null && step >= 11)) {
    out.push({ k: 'cyl', layer: 6, x: 25, y: 25, z: 10, r: 7, h: 26, c: '#FFFFFF', top: '#FFFFFF', op: 0.5 });
    out.push({ k: 'cyl', layer: 6, x: 25, y: 25, z: 14, r: 4.5, h: 20, c: '#FFF4D6', top: '#FFFFFF', op: 0.45 });
  }
  return out;
}

/** Dónde va cada número (para tocar). */
export const TAB_PINS: Record<string, P3> = {
  puerta: [100, 25, 5.5], altar: [70, 25, 4.4], fuente: [55, 25, 2.2], candelero: [30, 28.5, 3], mesa: [30, 22, 2.2],
  incienso: [22, 25, 2.4], velo: [20, 25, 10.5], arca: [15, 25, 2.8],
};

export type TemOpts = { cut: boolean; sel: string | null; pick: Pick };

/** El templo de Salomón (1 Reyes 6–7). x: oeste→este, y: norte→sur, en codos. La casa por dentro: x 30–90, y 25–45. */
export function salomon({ cut, sel, pick }: TemOpts): Shape[] {
  const out: Shape[] = [];
  const S = (k: string) => sel === k;
  out.push({ k: 'poly', layer: -3, c: '#CDBF9F', pts: [[-15, -15, 0], [175, -15, 0], [175, 85, 0], [-15, 85, 0]] });
  out.push({ k: 'poly', layer: -2, c: '#E8DFC8', key: 'atrio', pts: [[0, 0, 0.02], [160, 0, 0.02], [160, 70, 0.02], [0, 70, 0.02]], onPress: () => pick('atrio'), sel: S('atrio') });
  // muro del atrio: piedra con una hilera de cedro
  for (const [a, b, layer] of [[[0, 0], [160, 0], 0], [[0, 0], [0, 70], 0], [[0, 70], [160, 70], 4], [[160, 0], [160, 28], 4], [[160, 42], [160, 70], 4]] as [[number, number], [number, number], number][]) {
    cortina(out, a, b, 4, COL.piedra, layer, 10);
  }
  // las cámaras de tres pisos (norte, sur y oeste)
  const camC = '#D8CCB0';
  if (cut) {
    out.push({ k: 'box', key: 'cam-n', layer: 0, x: 23, y: 18, w: 67, d: 7, h: 17, c: camC, onPress: () => pick('camaras'), sel: S('camaras') });
    out.push({ k: 'box', layer: 0, x: 23, y: 25, w: 7, d: 20, h: 17, c: camC, onPress: () => pick('camaras') });
    out.push({ k: 'box', layer: 0, x: 30, y: 25, w: 60, d: 0.8, h: 30, c: '#E3D8BE' });
    out.push({ k: 'poly', layer: 0, c: '#C9A64A', pts: [[30, 25, 0.1], [90, 25, 0.1], [90, 45, 0.1], [30, 45, 0.1]] });
    out.push({ k: 'box', key: 'santisimo', layer: 1, x: 30, y: 25.8, w: 20, d: 19.2, h: 0.3, c: COL.oro, onPress: () => pick('santisimo'), sel: S('santisimo') });
    // el muro entre el Santo y el Santísimo, con puertas de olivo
    out.push({ k: 'box', layer: 1, x: 50, y: 25.8, w: 0.8, d: 19.2, h: 20, c: COL.oro, op: 0.55 });
    // los dos querubines (10 codos) y el arca
    out.push({ k: 'box', x: 39, y: 34, w: 1.5, d: 2.5, h: 1.5, c: COL.oro, onPress: () => pick('santisimo') });
    for (const y of [28, 39]) out.push({ k: 'box', x: 38.5, y, w: 3, d: 3, h: 10, c: '#E2B83A', onPress: () => pick('santisimo') });
    out.push({ k: 'poly', c: '#EFCB55', op: 0.85, depth: 80, pts: [[39.5, 25.8, 10], [40.5, 25.8, 10], [40.5, 45, 10], [39.5, 45, 10]] });
    // diez candeleros y diez mesas, el altar de oro
    for (let i = 0; i < 5; i++) {
      out.push({ k: 'box', key: `cand${i}`, x: 60 + i * 5.5, y: 42.5, w: 0.3, d: 0.3, h: 3, c: COL.oro, onPress: () => pick('santo'), sel: S('santo') });
      out.push({ k: 'box', x: 59.2 + i * 5.5, y: 42.6, w: 1.9, d: 0.1, h: 0.12, z: 2.4, c: COL.oro });
      out.push({ k: 'box', x: 60 + i * 5.5, y: 27, w: 2, d: 1, h: 1.5, c: COL.oro, onPress: () => pick('santo') });
    }
    out.push({ k: 'box', x: 53, y: 34.5, w: 1, d: 1, h: 2, c: COL.oro, onPress: () => pick('santo') });
    out.push({ k: 'box', layer: 2, x: 23, y: 45, w: 67, d: 7, h: 4, c: camC, onPress: () => pick('camaras') });
  } else {
    out.push({ k: 'box', key: 'cam-n', x: 23, y: 18, w: 67, d: 7, h: 17, c: camC, onPress: () => pick('camaras'), sel: S('camaras') });
    out.push({ k: 'box', x: 23, y: 25, w: 7, d: 20, h: 17, c: camC, onPress: () => pick('camaras') });
    out.push({ k: 'box', key: 'casa', x: 30, y: 25, w: 60, d: 20, h: 30, c: COL.piedra, top: '#C9BBA0', onPress: () => pick('casa'), sel: S('casa') });
    out.push({ k: 'box', x: 23, y: 45, w: 67, d: 7, h: 17, c: camC, onPress: () => pick('camaras') });
    // ventanas altas
    for (let x = 34; x < 88; x += 6) out.push({ k: 'poly', c: '#4A3B2A', depth: 300, layer: 2, pts: [[x, 45.02, 22], [x + 2, 45.02, 22], [x + 2, 45.02, 26], [x, 45.02, 26]] });
  }
  // el pórtico (20 × 10) y las columnas
  out.push({ k: 'box', key: 'portico', x: 90, y: 25, w: 10, d: 20, h: 30, c: '#EFE7D4', top: '#CDBFA2', op: cut ? 0.35 : 1, onPress: () => pick('portico'), sel: S('portico') });
  if (!cut) out.push({ k: 'poly', c: '#6B4B2A', depth: 200, layer: 2, pts: [[100.02, 31, 0], [100.02, 39, 0], [100.02, 39, 14], [100.02, 31, 14]] });
  for (const y of [28, 42]) {
    out.push({ k: 'cyl', key: `col${y}`, layer: 3, x: 103, y, r: 1.9, h: 18, c: COL.bronce, onPress: () => pick('columnas'), sel: S('columnas') });
    out.push({ k: 'cyl', layer: 3, x: 103, y, z: 18, r: 2.4, h: 5, c: '#B97A3C', onPress: () => pick('columnas') });
  }
  // el altar de bronce (20 × 20 × 10)
  out.push({ k: 'box', key: 'altar', x: 118, y: 25, w: 20, d: 20, h: 10, c: COL.bronce, top: '#3A2A1A', onPress: () => pick('altar'), sel: S('altar') });
  out.push({ k: 'poly', c: COL.fuego, op: 0.9, stroke: '#C25A00', depth: 400, layer: 2, pts: [[123, 35, 10], [133, 35, 10], [131, 35, 14], [128, 35, 12], [126, 35, 15]] });
  // el mar de bronce sobre 12 bueyes (al sureste)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    out.push({ k: 'box', x: 108 + Math.cos(a) * 4 - 0.7, y: 58 + Math.sin(a) * 4 - 0.7, w: 1.4, d: 1.4, h: 2.5, c: '#8E5A2A' });
  }
  out.push({ k: 'cyl', key: 'mar', x: 108, y: 58, z: 2.5, r: 5, h: 5, c: COL.bronce, top: COL.agua, onPress: () => pick('mar'), sel: S('mar') });
  // las diez fuentes con ruedas
  for (let i = 0; i < 5; i++) for (const y of [9, 61]) {
    if (y === 61 && i === 4) continue;
    out.push({ k: 'box', key: `f${i}${y}`, x: 40 + i * 10, y: y - 2, w: 4, d: 4, h: 3, c: COL.bronce, onPress: () => pick('fuentes'), sel: S('fuentes') });
    out.push({ k: 'cyl', x: 42 + i * 10, y, z: 3, r: 1.6, h: 1.2, c: COL.bronce, top: COL.agua, onPress: () => pick('fuentes') });
  }
  return out;
}
export const SAL_PINS: Record<string, P3> = {
  casa: [60, 35, 31], portico: [95, 35, 31], columnas: [103, 28, 24], camaras: [56, 50, 18], santisimo: [40, 35, 11], santo: [70, 35, 4],
  mar: [108, 58, 8], fuentes: [52, 9, 5], altar: [128, 35, 11], atrio: [145, 60, 1],
};

/** El templo de Herodes, en metros (aproximado). x: oeste→este (0–300), y: norte→sur (0–480). */
export function herodes({ cut, sel, pick }: TemOpts): Shape[] {
  const out: Shape[] = [];
  const S = (k: string) => sel === k;
  const pl = 0; // la explanada: el dibujo pone su piso en 0 y los muros de contención hacia abajo
  out.push({ k: 'poly', layer: -4, c: '#BDAE8E', pts: [[-40, -40, -30], [340, -40, -30], [340, 520, -30], [-40, 520, -30]] });
  // muros de contención (se ven al sur y al este)
  out.push({ k: 'poly', layer: -3, c: '#D9CCB0', pts: [[0, 480, -30], [300, 480, -30], [300, 480, pl], [0, 480, pl]] });
  out.push({ k: 'poly', layer: -3, c: '#E3D7BC', pts: [[300, 0, -30], [300, 480, -30], [300, 480, pl], [300, 0, pl]] });
  for (let x = 10; x < 300; x += 12) out.push({ k: 'poly', layer: -3, c: 'rgba(0,0,0,0.08)', pts: [[x, 480.1, -30], [x + 0.6, 480.1, -30], [x + 0.6, 480.1, pl], [x, 480.1, pl]] });
  out.push({ k: 'poly', key: 'gentiles', layer: -2, c: '#EDE4CE', pts: [[0, 0, pl], [300, 0, pl], [300, 480, pl], [0, 480, pl]], onPress: () => pick('gentiles'), sel: S('gentiles') });
  // pórticos (galerías de columnas) alrededor
  out.push({ k: 'box', key: 'port-n', layer: 0, x: 0, y: 0, w: 300, d: 14, h: 14, c: '#E8DFC6', top: '#B8A27A' });
  out.push({ k: 'box', layer: 0, x: 0, y: 0, w: 14, d: 480, h: 14, c: '#E8DFC6', top: '#B8A27A' });
  out.push({ k: 'box', key: 'portico', layer: 3, x: 286, y: 0, w: 14, d: 445, h: 14, c: '#EFE7D2', top: '#B8A27A', onPress: () => pick('portico'), sel: S('portico') });
  out.push({ k: 'box', key: 'real', layer: 3, x: 0, y: 445, w: 300, d: 35, h: 30, c: '#F1EAD8', top: '#A88E62', onPress: () => pick('real'), sel: S('real') });
  // el pináculo (esquina sureste)
  out.push({ k: 'box', key: 'pinaculo', layer: 4, x: 284, y: 445, w: 16, d: 35, h: 36, c: '#F4EEDF', top: '#A88E62', onPress: () => pick('pinaculo'), sel: S('pinaculo') });
  // la torre Antonia (noroeste)
  out.push({ k: 'box', key: 'antonia', layer: 1, x: -10, y: -90, w: 120, d: 88, h: 22, c: '#D6C7A6', top: '#B9A47E', onPress: () => pick('antonia'), sel: S('antonia') });
  for (const [x, y, h] of [[-10, -90, 34], [92, -90, 34], [-10, -20, 34], [86, -26, 45]] as [number, number, number][]) out.push({ k: 'box', layer: 1, x, y, w: 18, d: 18, h, c: '#D0BF9B', top: '#AF9971', onPress: () => pick('antonia') });
  // el soreg y la plataforma interior
  const ix0 = 105, ix1 = 245, iy0 = 70, iy1 = 230;
  cortina(out, [ix0 - 10, iy0 - 10], [ix1 + 10, iy0 - 10], 1.5, '#F6F1E4', 1, 10);
  cortina(out, [ix0 - 10, iy0 - 10], [ix0 - 10, iy1 + 10], 1.5, '#F6F1E4', 1, 10);
  cortina(out, [ix0 - 10, iy1 + 10], [ix1 + 10, iy1 + 10], 1.5, '#F6F1E4', 2, 10);
  cortina(out, [ix1 + 10, iy0 - 10], [ix1 + 10, iy1 + 10], 1.5, '#F6F1E4', 2, 10);
  out.push({ k: 'poly', key: 'soreg', layer: 2, c: 'rgba(179,38,30,0.001)', pts: [[ix0 - 10, iy1 + 10, 0], [ix1 + 10, iy1 + 10, 0], [ix1 + 10, iy1 + 10, 1.5], [ix0 - 10, iy1 + 10, 1.5]], onPress: () => pick('soreg'), sel: S('soreg') });
  // atrio de Israel/sacerdotes (oeste) y atrio de las mujeres (este)
  const wall = (x: number, y: number, w: number, d: number, h: number, key: string, layerFront = 2) => {
    if (cut) {
      out.push({ k: 'box', layer: 1, x, y, w, d: 2, h, c: '#E2D5B6' });
      out.push({ k: 'box', layer: 1, x, y, w: 2, d, h, c: '#E2D5B6' });
      out.push({ k: 'box', layer: layerFront, x, y: y + d - 2, w, d: 2, h: 3, c: '#E2D5B6', onPress: () => pick(key) });
      out.push({ k: 'box', layer: layerFront, x: x + w - 2, y, w: 2, d, h: 3, c: '#E2D5B6', onPress: () => pick(key) });
    } else {
      for (const [a, b, l] of [[[x, y], [x + w, y], 1], [[x, y], [x, y + d], 1], [[x, y + d], [x + w, y + d], layerFront], [[x + w, y], [x + w, y + d], layerFront]] as [[number, number], [number, number], number][]) cortina(out, a, b, h, '#E2D5B6', l, 20);
    }
  };
  out.push({ k: 'poly', key: 'israel', layer: 0, c: '#E6DAB8', pts: [[ix0, iy0 + 25, 0.2], [200, iy0 + 25, 0.2], [200, iy1 - 25, 0.2], [ix0, iy1 - 25, 0.2]], onPress: () => pick('israel'), sel: S('israel') });
  out.push({ k: 'poly', key: 'mujeres', layer: 0, c: '#EDE1C2', pts: [[200, iy0 + 50, 0.2], [ix1 + 5, iy0 + 50, 0.2], [ix1 + 5, iy1 - 50, 0.2], [200, iy1 - 50, 0.2]], onPress: () => pick('mujeres'), sel: S('mujeres') });
  wall(ix0, iy0 + 25, 95, iy1 - iy0 - 50, 12, 'israel');
  wall(200, iy0 + 50, ix1 + 5 - 200, iy1 - iy0 - 100, 12, 'mujeres');
  // el altar (unos 15 × 15 m)
  out.push({ k: 'box', key: 'altar', x: 170, y: 142, w: 15, d: 15, h: 5, c: '#D9D0BD', top: '#5A4A3A', onPress: () => pick('israel') });
  // el santuario: fachada de 45 × 45 m, cuerpo de 27 de ancho
  const sx = 120, sy = 150;
  out.push({ k: 'box', key: 'santuario', x: sx, y: sy - 13.5, w: 40, d: 27, h: 40, c: '#F7F3EA', top: '#D4A72C', onPress: () => pick('santuario'), sel: S('santuario') });
  out.push({ k: 'box', key: 'fachada', x: sx + 40, y: sy - 22.5, w: 6, d: 45, h: 45, c: '#FBF8F1', top: '#D4A72C', onPress: () => pick('santuario') });
  out.push({ k: 'poly', c: '#C9A227', depth: sx + 46 + sy + 5, layer: 1, pts: [[sx + 46.05, sy - 5, 0], [sx + 46.05, sy + 5, 0], [sx + 46.05, sy + 5, 18], [sx + 46.05, sy - 5, 18]] });
  out.push({ k: 'poly', key: 'velo', c: COL.purpura, depth: sx + 46 + sy + 6, layer: 1, pts: [[sx + 46.1, sy - 3.5, 0], [sx + 46.1, sy + 3.5, 0], [sx + 46.1, sy + 3.5, 15], [sx + 46.1, sy - 3.5, 15]], onPress: () => pick('velo'), sel: S('velo') });
  // escalinatas del sur
  out.push({ k: 'box', layer: 5, x: 60, y: 480, w: 80, d: 20, h: 0.1, z: -30, c: '#CFC2A3' });
  return out;
}
export const HER_PINS: Record<string, P3> = {
  santuario: [140, 150, 42], velo: [166, 150, 16], israel: [180, 120, 2], mujeres: [225, 150, 13], gentiles: [70, 330, 1],
  soreg: [175, 240, 2], portico: [293, 220, 15], real: [150, 462, 31], antonia: [50, -46, 23], pinaculo: [292, 462, 37],
};
