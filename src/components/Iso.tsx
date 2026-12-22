// Dibujos en 3D "isométricos" (como un plano visto desde una esquina, arriba): el tabernáculo y los templos.
// Las medidas van en codos (o metros): x = de oeste (0) a este, y = de norte (0) a sur, z = altura.
// Se mira desde el sureste, así la entrada (al este) queda de frente. Se dibuja de atrás hacia adelante.
import React, { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Text as SvgText } from 'react-native-svg';

export type P3 = [number, number, number];
type Base = { key?: string; layer?: number; op?: number; onPress?: () => void; sel?: boolean };
export type Shape =
  | (Base & { k: 'box'; x: number; y: number; z?: number; w: number; d: number; h: number; c: string; top?: string; lines?: 'v' | 'h' })
  | (Base & { k: 'cyl'; x: number; y: number; z?: number; r: number; h: number; c: string; top?: string })
  | (Base & { k: 'poly'; pts: P3[]; c: string; stroke?: string; depth?: number })
  | (Base & { k: 'stripes'; a: P3; b: P3; h: number; cols: string[] })
  | (Base & { k: 'pin'; at: P3; n: string | number; c: string });

const C30 = Math.cos(Math.PI / 6), S30 = 0.5;
export const proj = (x: number, y: number, z: number): [number, number] => [(x - y) * C30, (x + y) * S30 - z];

function shade(hex: string, f: number): string {
  const n = hex.replace('#', '');
  const ch = (i: number) => Math.max(0, Math.min(255, Math.round(parseInt(n.slice(i, i + 2), 16) * f)));
  return `rgb(${ch(0)},${ch(2)},${ch(4)})`;
}
const pts = (a: P3[]) => a.map((p) => proj(...p).map((v) => v.toFixed(2)).join(',')).join(' ');

function depth(s: Shape): number {
  switch (s.k) {
    case 'box': return s.x + s.w / 2 + s.y + s.d / 2 + (s.z ?? 0) * 0.01;
    case 'cyl': return s.x + s.y + (s.z ?? 0) * 0.01;
    case 'poly': return s.depth ?? s.pts.reduce((a, p) => a + p[0] + p[1], 0) / s.pts.length;
    case 'stripes': return (s.a[0] + s.b[0] + s.a[1] + s.b[1]) / 2;
    case 'pin': return 1e6;
  }
}

function bounds(shapes: Shape[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x: number, y: number, z: number) => { const [a, b] = proj(x, y, z); x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); };
  for (const s of shapes) {
    if (s.k === 'box') for (const dx of [0, s.w]) for (const dy of [0, s.d]) for (const dz of [0, s.h]) add(s.x + dx, s.y + dy, (s.z ?? 0) + dz);
    else if (s.k === 'cyl') { for (const dz of [0, s.h]) { add(s.x - s.r, s.y + s.r, (s.z ?? 0) + dz); add(s.x + s.r, s.y - s.r, (s.z ?? 0) + dz); add(s.x + s.r, s.y + s.r, (s.z ?? 0) + dz); add(s.x - s.r, s.y - s.r, (s.z ?? 0) + dz); } }
    else if (s.k === 'poly') s.pts.forEach((p) => add(...p));
    else if (s.k === 'stripes') { add(...s.a); add(...s.b); add(s.a[0], s.a[1], s.a[2] + s.h); add(s.b[0], s.b[1], s.b[2] + s.h); }
  }
  return [x0, y0, x1, y1];
}

function Draw({ s, unit }: { s: Shape; unit: number }) {
  const sw = (s.sel ? 2.4 : 0.6) * unit;
  const stroke = s.sel ? '#111' : 'rgba(0,0,0,0.35)';
  const press = (s.onPress ? { onPress: s.onPress } : {}) as { onPress?: () => void };
  if (s.k === 'box') {
    const z = s.z ?? 0, { x, y, w, d, h } = s;
    const top: P3[] = [[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]];
    const east: P3[] = [[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]];
    const south: P3[] = [[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]];
    const lines: React.ReactNode[] = [];
    if (s.lines === 'v') {
      // tablas: rayitas verticales cada 1,5 codos
      for (let a = 1.5; a < w; a += 1.5) { const [p, q] = [proj(x + a, y + d, z), proj(x + a, y + d, z + h)]; lines.push(<Line key={`s${a}`} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke="rgba(0,0,0,0.25)" strokeWidth={0.4 * unit} />); }
      for (let a = 1.5; a < d; a += 1.5) { const [p, q] = [proj(x + w, y + a, z), proj(x + w, y + a, z + h)]; lines.push(<Line key={`e${a}`} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke="rgba(0,0,0,0.25)" strokeWidth={0.4 * unit} />); }
    }
    return (
      <G opacity={s.op ?? 1} {...press}>
        <Polygon points={pts(south)} fill={shade(s.c, 0.78)} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        <Polygon points={pts(east)} fill={shade(s.c, 0.92)} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        <Polygon points={pts(top)} fill={s.top ?? shade(s.c, 1.08)} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        {lines}
      </G>
    );
  }
  if (s.k === 'cyl') {
    const z = s.z ?? 0, rx = s.r * C30 * Math.SQRT2, ry = s.r * S30 * Math.SQRT2;
    const [bx, by] = proj(s.x, s.y, z), [tx, ty] = proj(s.x, s.y, z + s.h);
    return (
      <G opacity={s.op ?? 1} {...press}>
        <Path d={`M${bx - rx},${by} L${tx - rx},${ty} L${tx + rx},${ty} L${bx + rx},${by} A${rx},${ry} 0 0 1 ${bx - rx},${by} Z`} fill={shade(s.c, 0.85)} stroke={stroke} strokeWidth={sw} />
        <Ellipse cx={tx} cy={ty} rx={rx} ry={ry} fill={s.top ?? shade(s.c, 1.1)} stroke={stroke} strokeWidth={sw} />
      </G>
    );
  }
  if (s.k === 'poly') return <Polygon points={pts(s.pts)} fill={s.c} opacity={s.op ?? 1} stroke={s.stroke ?? stroke} strokeWidth={sw} strokeLinejoin="round" {...press} />;
  if (s.k === 'stripes') {
    const n = s.cols.length;
    return (
      <G opacity={s.op ?? 1} {...press}>
        {s.cols.map((c, i) => {
          const f0 = i / n, f1 = (i + 1) / n;
          const at = (f: number, dz: number): P3 => [s.a[0] + (s.b[0] - s.a[0]) * f, s.a[1] + (s.b[1] - s.a[1]) * f, s.a[2] + dz];
          return <Polygon key={i} points={pts([at(f0, 0), at(f1, 0), at(f1, s.h), at(f0, s.h)])} fill={c} />;
        })}
        <Polygon points={pts([s.a, s.b, [s.b[0], s.b[1], s.b[2] + s.h], [s.a[0], s.a[1], s.a[2] + s.h]])} fill="none" stroke={stroke} strokeWidth={sw} />
      </G>
    );
  }
  // pin: un número para tocar
  const [px, py] = proj(...s.at);
  const r = 9 * unit;
  return (
    <G {...press}>
      <Line x1={px} y1={py} x2={px} y2={py - 2.2 * r} stroke="#fff" strokeWidth={1.4 * unit} />
      <Circle cx={px} cy={py - 2.2 * r} r={r} fill={s.c} stroke={s.sel ? '#111' : '#fff'} strokeWidth={(s.sel ? 3 : 2) * unit} />
      <SvgText x={px} y={py - 2.2 * r + 4 * unit} fontSize={11 * unit} fontWeight="bold" fill="#fff" textAnchor="middle">{String(s.n)}</SvgText>
    </G>
  );
}

/** Dibuja las formas ordenadas (capa, después de atrás hacia adelante) y ajustadas al ancho. */
export function IsoScene({ shapes, width, maxHeight, bg = 'transparent', pad = 6, focus }: { shapes: Shape[]; width: number; maxHeight?: number; bg?: string; pad?: number; focus?: [number, number, number, number, number] }) {
  const sorted = useMemo(() => [...shapes].sort((a, b) => (a.layer ?? 1) - (b.layer ?? 1) || depth(a) - depth(b)), [shapes]);
  // focus = [x0, y0, x1, y1, alto]: encuadra solo esa parte (por ejemplo, la tienda por dentro)
  const [x0, y0, x1, y1] = useMemo(() => focus
    ? bounds([{ k: 'box', x: focus[0], y: focus[1], w: focus[2] - focus[0], d: focus[3] - focus[1], h: focus[4], c: '#000' }])
    : bounds(shapes.filter((s) => s.k !== 'pin')), [shapes, focus]);
  const head = focus ? 4 : 30;
  const vw = x1 - x0 + pad * 2, vh = y1 - y0 + pad * 2 + head;
  let w = width, h = (width * vh) / vw;
  if (maxHeight && h > maxHeight) { h = maxHeight; w = (h * vw) / vh; }
  const unit = vw / w; // 1 px de pantalla en unidades del dibujo
  return (
    <View style={{ width: w, height: h, backgroundColor: bg, overflow: 'hidden' }}>
      <Svg width={w} height={h} viewBox={`${x0 - pad} ${y0 - pad - head} ${vw} ${vh}`} style={{ width: w, height: h }}>
        {sorted.map((s, i) => <Draw key={s.key ?? i} s={s} unit={unit} />)}
      </Svg>
    </View>
  );
}
