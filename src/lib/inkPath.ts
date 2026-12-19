// La hoja de notas: tipos y cuentas sin conexión (se pueden probar sin la app).
/** Un trazo a mano: color, grosor y los puntos (x, y, x, y, ...) en píxeles de una hoja de ancho `w`. */
export type InkStroke = { c: string; s: number; p: number[] };
export type Ink = { w: number; strokes: InkStroke[] };
export type BiblePage = { book: number; chapter: number; body: string; ink: Ink | null; updated_at?: string };

export const INK_COLORS = ['#1F2328', '#1D5FBF', '#C62828', '#1F6B45', '#E0A100'];
export const INK_SIZES = [2.5, 5, 10];

export function isEmptyPage(p: Pick<BiblePage, 'body' | 'ink'>): boolean {
  return !p.body.trim() && !(p.ink && p.ink.strokes.length);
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
