// La hoja de notas: tipos y cuentas sin conexión (se pueden probar sin la app).
/** Un trazo a mano: color, grosor y los puntos (x, y, x, y, ...) en píxeles de una hoja de ancho `w`. */
export type InkStroke = { c: string; s: number; p: number[]; /** Con qué se escribió (si falta, pluma). */ t?: InkTool };
export type InkTool = 'pluma' | 'lapiz' | 'marcador' | 'resaltador';
/** pk: el dibujo de Apple (PencilKit, en base64) hecho en iPad; img: su foto en el almacenamiento, para verlo en otros aparatos. */
export type Ink = { w: number; strokes: InkStroke[]; pk?: string; img?: string; iw?: number; ih?: number; sobre?: Sobre };
export const hasInk = (i: Ink | null | undefined) => !!i && (i.strokes.length > 0 || !!i.pk || !!i.sobre?.strokes.length || !!i.sobre?.pk);

/** El cuaderno: lo escrito encima del texto. Cada capítulo guarda cómo estaba armada la página cuando se escribió (versión, letra,
 *  espacio entre renglones, margen, espacio al final), así lo escrito nunca se corre de las palabras. Medidas en una página de 800 de ancho. */
export type Lay = { v: string; f: number; lh: number; m: number; e: number; /** ancho de la página en que se escribió (antes 800) */ pw?: number; /** tipo de letra */ fo?: string };
/** pk: lo escrito con el Apple Pencil (PencilKit, base64) en una hoja de ancho pw; img: su foto para verlo en otros aparatos. */
export type Sobre = { lay: Lay; strokes: InkStroke[]; pk?: string; img?: string; iw?: number; ih?: number };
export type BiblePage = { book: number; chapter: number; body: string; ink: Ink | null; updated_at?: string };

export const INK_COLORS = ['#1F2328', '#1D5FBF', '#C62828', '#1F6B45', '#E0A100', '#7B3FA0', '#E86A1A', '#8A8F98'];
export const INK_SIZES = [2, 3.5, 6, 10];
/** El resaltador viene en colores claros que dejan ver lo escrito abajo. */
export const HIGHLIGHT_COLORS = ['#FFE24A', '#7EE07A', '#6FC8FF', '#FF8FC8', '#FFB054'];

/** Cómo se dibuja cada herramienta: ancho (por el grosor elegido), transparencia y punta. */
export function toolStyle(t: InkTool | undefined, size: number): { width: number; opacity: number; cap: 'round' | 'butt' } {
  switch (t) {
    case 'lapiz': return { width: Math.max(1.2, size * 0.8), opacity: 0.72, cap: 'round' };
    case 'marcador': return { width: size * 2.2, opacity: 0.95, cap: 'round' };
    case 'resaltador': return { width: Math.max(14, size * 4), opacity: 0.38, cap: 'butt' };
    default: return { width: size, opacity: 1, cap: 'round' };
  }
}

/** La hoja: líneas, espacio entre líneas y color de fondo. */
export type PaperLines = 'nada' | 'renglones' | 'puntos' | 'cuadros';
export type Paper = { lines: PaperLines; gap: number; bg: string };
export const PAPER_GAPS = [26, 34, 46];
export const PAPER_COLORS = [
  { id: '#FFFFFF', label: 'Blanco', rule: '#E3E5E8' },
  { id: '#FFFDF7', label: 'Crema', rule: '#E6E1D3' },
  { id: '#FFF7C7', label: 'Amarilla', rule: '#E8DC9A' },
  { id: '#EEF6FF', label: 'Celeste', rule: '#C9DCF0' },
  { id: '#F1F1F1', label: 'Gris', rule: '#D9D9D9' },
  { id: '#24282D', label: 'Oscura', rule: '#3A3F45' },
];
export const DEFAULT_PAPER: Paper = { lines: 'renglones', gap: 34, bg: '#FFFDF7' };
export function cleanPaper(p: unknown): Paper {
  const o = (p ?? {}) as Partial<Paper>;
  return {
    lines: (['nada', 'renglones', 'puntos', 'cuadros'] as const).includes(o.lines as PaperLines) ? (o.lines as PaperLines) : DEFAULT_PAPER.lines,
    gap: PAPER_GAPS.includes(o.gap as number) ? (o.gap as number) : DEFAULT_PAPER.gap,
    bg: PAPER_COLORS.some((c) => c.id === o.bg) ? (o.bg as string) : DEFAULT_PAPER.bg,
  };
}

export function isEmptyPage(p: Pick<BiblePage, 'body' | 'ink'>): boolean {
  return !p.body.trim() && !hasInk(p.ink);
}

/** Un trazo como camino SVG suave (curvas entre los puntos del medio), escalado a la hoja de ancho `w`. */
export function strokePath(p: number[], k = 1): string {
  if (p.length < 2) return '';
  const x = (i: number) => +(p[i * 2] * k).toFixed(1);
  const y = (i: number) => +(p[i * 2 + 1] * k).toFixed(1);
  const n = p.length / 2;
  if (n === 1) return `M${x(0)} ${y(0)} l0.1 0.1`;
  let d = `M${x(0)} ${y(0)}`;
  for (let i = 1; i < n - 1; i++) {
    const mx = (x(i) + x(i + 1)) / 2, my = (y(i) + y(i + 1)) / 2;
    d += ` Q${x(i)} ${y(i)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  return d + ` L${x(n - 1)} ${y(n - 1)}`;
}
