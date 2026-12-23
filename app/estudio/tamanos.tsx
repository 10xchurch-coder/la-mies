// Tamaño real: las medidas de la Biblia al lado de cosas de hoy (una persona, un colectivo, una cancha, un edificio).
// Codo = 45 cm (el codo común). Todo dibujado a la misma escala dentro de cada tarjeta.
import React, { useState } from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { Header } from '@/components/Screen';
import { RefChip } from '@/components/AyudasUi';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

type Shape =
  | { t: 'caja'; w: number; h: number; label: string; color: string; biblia?: boolean }
  | { t: 'persona'; h: number; label: string; color: string; biblia?: boolean }
  | { t: 'colectivo'; label: string }
  | { t: 'edificio'; pisos: number; label: string };
// Vista desde arriba: cada cosa en su propia fila, una debajo de la otra, alineadas a la izquierda y a la misma escala.
type Fila = { w: number; d: number; label: string; kind: 'arca' | 'cancha' | 'basquet' | 'colectivo' | 'atrio' | 'cama' | 'camaog' | 'persona' };
type Item = { key: string; ref: string; vista?: string; get title(): string; get medida(): string; get nota(): string; shapes: () => Shape[]; planta?: () => Fila[] };

const COD = 0.45;
const ITEMS: Item[] = [
  { key: 'arca', ref: '0.6.15', get title() { return tx('El arca de Noé'); },
    get medida() { return tx('300 × 50 × 30 codos ≈ 135 m de largo, 22 m de ancho y 13 m de alto'); },
    get nota() { return tx('Más larga que una cancha de fútbol y alta como un edificio de 4 pisos. Tenía lugar para los animales y la comida de todo un año.'); },
    shapes: () => [{ t: 'caja', w: 300 * COD, h: 30 * COD, label: tx('El arca'), color: '#8B5A2B', biblia: true }, { t: 'caja', w: 105, h: 1.2, label: tx('Cancha de fútbol (105 m)'), color: '#2E9E4F' }, { t: 'colectivo', label: tx('Colectivo') }],
    planta: () => [{ w: 135, d: 22.5, label: tx('El arca (135 m)'), kind: 'arca' }, { w: 105, d: 68, label: tx('Cancha de fútbol (105 m)'), kind: 'cancha' }, { w: 12, d: 2.5, label: tx('Colectivo (12 m)'), kind: 'colectivo' }] },
  { key: 'goliat', ref: '8.17.4', get title() { return 'Goliat'; },
    get medida() { return tx('Seis codos y un palmo ≈ 2,9 metros'); },
    get nota() { return tx('Casi el doble de un hombre de hoy. Una puerta común le llegaba al pecho. Su armadura pesaba unos 57 kilos (1 Samuel 17:5).'); },
    shapes: () => [{ t: 'persona', h: 6 * COD + 0.225, label: 'Goliat', color: '#A8322D', biblia: true }, { t: 'persona', h: 1.75, label: tx('Hombre (1,75 m)'), color: '#5B6470' }, { t: 'caja', w: 0.9, h: 2.05, label: tx('Puerta'), color: '#B8964E' }] },
  { key: 'templo', ref: '10.6.2', get title() { return tx('El templo de Salomón'); },
    get medida() { return tx('60 × 20 codos, 30 de alto ≈ 27 m de largo, 9 de ancho y 13,5 de alto'); },
    get nota() { return tx('No era enorme: más o menos como una iglesia de barrio grande. Lo impresionante era el oro y la piedra que lo cubrían.'); },
    shapes: () => [{ t: 'caja', w: 60 * COD, h: 30 * COD, label: tx('El templo'), color: '#C9A227', biblia: true }, { t: 'caja', w: 10, h: 5, label: tx('Casa de una planta'), color: '#8A8F98' }, { t: 'persona', h: 1.75, label: tx('Persona'), color: '#5B6470' }] },
  { key: 'atrio', ref: '1.27.18', get title() { return tx('El atrio del tabernáculo'); },
    get medida() { return tx('100 × 50 codos ≈ 45 × 22,5 metros'); },
    get nota() { return tx('Una cerca de tela de unos 2,25 m de alto rodeaba un patio del tamaño de una cancha y media de básquet.'); },
    shapes: () => [{ t: 'caja', w: 100 * COD, h: 5 * COD, label: tx('Cerca del atrio (largo)'), color: '#E8E1C9', biblia: true }, { t: 'caja', w: 28, h: 0.8, label: tx('Cancha de básquet (28 m)'), color: '#E07B1F' }, { t: 'persona', h: 1.75, label: tx('Persona'), color: '#5B6470' }],
    planta: () => [{ w: 45, d: 22.5, label: tx('El atrio (45 × 22,5 m)'), kind: 'atrio' }, { w: 28, d: 15, label: tx('Cancha de básquet (28 × 15 m)'), kind: 'basquet' }, { w: 12, d: 2.5, label: tx('Colectivo (12 m)'), kind: 'colectivo' }] },
  { key: 'estatua', ref: '26.3.1', get title() { return tx('La estatua de oro de Nabucodonosor'); },
    get medida() { return tx('60 codos de alto y 6 de ancho ≈ 27 × 2,7 metros'); },
    get nota() { return tx('Alta como un edificio de 9 pisos. Sadrac, Mesac y Abed-nego no se arrodillaron ante ella.'); },
    shapes: () => [{ t: 'caja', w: 6 * COD, h: 60 * COD, label: tx('La estatua'), color: '#E0A100', biblia: true }, { t: 'edificio', pisos: 9, label: tx('Edificio de 9 pisos') }, { t: 'persona', h: 1.75, label: tx('Persona'), color: '#5B6470' }] },
  { key: 'og', ref: '4.3.11', get title() { return tx('La cama del rey Og'); },
    get medida() { return tx('9 × 4 codos ≈ 4 × 1,8 metros'); },
    get nota() { return tx('Og era de los gigantes de Basán. Su cama era más del doble de larga que una cama de dos plazas.'); },
    shapes: () => [{ t: 'caja', w: 9 * COD, h: 0.6, label: tx('La cama de Og'), color: '#6D4C41', biblia: true }, { t: 'caja', w: 1.9, h: 0.5, label: tx('Cama de 2 plazas'), color: '#8A8F98' }, { t: 'persona', h: 1.75, label: tx('Persona'), color: '#5B6470' }],
    planta: () => [{ w: 4, d: 1.8, label: tx('La cama de Og (4 × 1,8 m)'), kind: 'camaog' }, { w: 1.9, d: 1.4, label: tx('Cama de 2 plazas (1,90 × 1,40 m)'), kind: 'cama' }, { w: 1.75, d: 0.5, label: tx('Persona acostada (1,75 m)'), kind: 'persona' }] },
  { key: 'arcapacto', ref: '1.25.10', get title() { return tx('El arca del pacto'); },
    get medida() { return tx('2,5 × 1,5 × 1,5 codos ≈ 1,1 m de largo y 70 cm de alto'); },
    get nota() { return tx('Un cofre de madera cubierto de oro, más chico de lo que muchos imaginan: le llegaba a la cintura a un hombre.'); },
    shapes: () => [{ t: 'caja', w: 2.5 * COD, h: 1.5 * COD, label: tx('El arca'), color: '#C9A227', biblia: true }, { t: 'persona', h: 1.75, label: tx('Persona'), color: '#5B6470' }] },
];

function sizeOf(s: Shape): { w: number; h: number } {
  if (s.t === 'caja') return { w: s.w, h: s.h };
  if (s.t === 'persona') return { w: s.h * 0.32, h: s.h };
  if (s.t === 'colectivo') return { w: 12, h: 3.2 };
  return { w: 14, h: s.pisos * 3 };
}

/** Todo a la misma escala, apoyado en el piso. Cada cosa tiene su lugar con su nombre abajo, sin que se pisen. */
function Dibujo({ shapes, width }: { shapes: Shape[]; width: number }) {
  const H = 200, floor = H - 34;
  const dims = shapes.map(sizeOf);
  const labW = shapes.map((s) => Math.min(150, s.label.length * 6.4 + 10));
  const maxH = Math.max(...dims.map((d) => d.h));
  let k = (floor - 20) / maxH;
  const fit = () => dims.reduce((a, d, i) => a + Math.max(d.w * k, labW[i]), 0) + 10 * (shapes.length - 1) + 8;
  while (fit() > width && k > 0.01) k *= 0.93;
  let x = 4;
  return (
    <Svg width={width} height={H} fontFamily="Helvetica, Arial, sans-serif">
      <Line x1={0} x2={width} y1={floor} y2={floor} stroke={colors.border} strokeWidth={2} />
      {shapes.map((s, i) => {
        const d = dims[i]; const w = d.w * k, h = d.h * k;
        const slot = Math.max(w, labW[i]); const cx = x + slot / 2; const x0 = cx - w / 2; x += slot + 10;
        const label = <SvgText x={cx} y={floor + 16} fontSize={11} fontWeight="700" fill={colors.text} textAnchor="middle">{s.label}</SvgText>;
        if (s.t === 'persona') {
          const head = Math.max(1.5, h * 0.12);
          return (
            <G key={i}>
              <Circle cx={cx} cy={floor - h + head} r={head} fill={s.color} />
              <Rect x={cx - Math.max(1, w * 0.45)} y={floor - h + head * 2.1} width={Math.max(2, w * 0.9)} height={h - head * 2.1} rx={Math.max(1, w * 0.3)} fill={s.color} />
              {label}
            </G>
          );
        }
        if (s.t === 'colectivo') return (
          <G key={i}>
            <Rect x={x0} y={floor - h} width={Math.max(3, w)} height={Math.max(2, h)} rx={Math.min(4, h * 0.2)} fill="#1F5FA8" />
            {h > 6 ? <Rect x={x0 + w * 0.08} y={floor - h * 0.85} width={w * 0.84} height={h * 0.3} fill="#BFD7F2" /> : null}
            {label}
          </G>
        );
        if (s.t === 'edificio') return (
          <G key={i}>
            <Rect x={x0} y={floor - h} width={w} height={h} fill="#8A8F98" />
            {Array.from({ length: s.pisos }, (_, p) => <Line key={p} x1={x0} x2={x0 + w} y1={floor - (h / s.pisos) * p} y2={floor - (h / s.pisos) * p} stroke="#FFFFFF" strokeWidth={1} />)}
            {label}
          </G>
        );
        return (
          <G key={i}>
            <Rect x={x0} y={floor - Math.max(2, h)} width={Math.max(2, w)} height={Math.max(2, h)} fill={s.color} stroke={s.biblia ? '#1A1D1A' : 'none'} strokeWidth={s.biblia ? 1.5 : 0} rx={2} />
            {label}
          </G>
        );
      })}
    </Svg>
  );
}

/** Desde arriba: una fila por cosa, alineadas a la izquierda, todas a la misma escala. */
function Planta({ filas, width }: { filas: Fila[]; width: number }) {
  const k = (width - 4) / Math.max(...filas.map((f) => f.w));
  const gap = 26;
  let y = 4;
  const rows = filas.map((f) => { const r = { f, y: y + 16, w: f.w * k, h: Math.max(4, f.d * k) }; y += 16 + r.h + gap - 14; return r; });
  return (
    <Svg width={width} height={y + 4} fontFamily="Helvetica, Arial, sans-serif">
      {rows.map(({ f, y, w, h }, i) => (
        <G key={i}>
          <SvgText x={2} y={y - 5} fontSize={12} fontWeight="800" fill={colors.text}>{f.label}</SvgText>
          {f.kind === 'arca' ? (
            <G>
              <Rect x={2} y={y} width={w} height={h} rx={h * 0.25} fill="#8B5A2B" stroke="#1A1D1A" strokeWidth={1.5} />
              {Array.from({ length: 5 }, (_, p) => <Line key={p} x1={2} x2={2 + w} y1={y + (h / 6) * (p + 1)} y2={y + (h / 6) * (p + 1)} stroke="#6B4320" strokeWidth={1} />)}
              <Rect x={2 + w * 0.47} y={y + h * 0.35} width={w * 0.06} height={h * 0.3} fill="#5A3818" />
            </G>
          ) : f.kind === 'cancha' ? (
            <G>
              <Rect x={2} y={y} width={w} height={h} fill="#2E9E4F" />
              <Rect x={4} y={y + 2} width={w - 4} height={h - 4} fill="none" stroke="#fff" strokeWidth={1.2} />
              <Line x1={2 + w / 2} x2={2 + w / 2} y1={y + 2} y2={y + h - 2} stroke="#fff" strokeWidth={1.2} />
              <Circle cx={2 + w / 2} cy={y + h / 2} r={h * 0.13} fill="none" stroke="#fff" strokeWidth={1.2} />
              <Rect x={4} y={y + h * 0.3} width={w * 0.16} height={h * 0.4} fill="none" stroke="#fff" strokeWidth={1.2} />
              <Rect x={w - w * 0.16 + 2 - 2} y={y + h * 0.3} width={w * 0.16} height={h * 0.4} fill="none" stroke="#fff" strokeWidth={1.2} />
            </G>
          ) : f.kind === 'basquet' ? (
            <G>
              <Rect x={2} y={y} width={w} height={h} fill="#E9A45B" />
              <Rect x={4} y={y + 2} width={w - 4} height={h - 4} fill="none" stroke="#fff" strokeWidth={1.2} />
              <Line x1={2 + w / 2} x2={2 + w / 2} y1={y + 2} y2={y + h - 2} stroke="#fff" strokeWidth={1.2} />
              <Circle cx={2 + w / 2} cy={y + h / 2} r={h * 0.12} fill="none" stroke="#fff" strokeWidth={1.2} />
            </G>
          ) : f.kind === 'atrio' ? (
            <G>
              <Rect x={2} y={y} width={w} height={h} fill="#EFE6CF" stroke="#BDB39A" strokeWidth={3} />
              <Rect x={2 + w * 0.1} y={y + h * 0.4} width={w * 0.3} height={h * 0.2} fill="#6E5B47" />
              <Rect x={2 + w * 0.66} y={y + h * 0.45} width={w * 0.05} height={h * 0.1} fill="#A86B32" />
              <Rect x={w - 1} y={y + h * 0.3} width={3} height={h * 0.4} fill="#2B4C9B" />
            </G>
          ) : f.kind === 'colectivo' ? (
            <G>
              <Rect x={2} y={y} width={w} height={h} rx={Math.min(3, h / 3)} fill="#1F5FA8" />
              <Rect x={2 + w * 0.06} y={y + h * 0.25} width={w * 0.88} height={h * 0.5} fill="#BFD7F2" />
            </G>
          ) : f.kind === 'persona' ? (
            <G>
              <Circle cx={2 + w * 0.07} cy={y + h / 2} r={h * 0.42} fill="#C98F63" />
              <Ellipse cx={2 + w * 0.36} cy={y + h / 2} rx={w * 0.22} ry={h * 0.5} fill="#5B6470" />
              <Rect x={2 + w * 0.55} y={y + h * 0.12} width={w * 0.45} height={h * 0.32} rx={h * 0.15} fill="#3B4048" />
              <Rect x={2 + w * 0.55} y={y + h * 0.56} width={w * 0.45} height={h * 0.32} rx={h * 0.15} fill="#3B4048" />
            </G>
          ) : (
            <G>
              <Rect x={2} y={y} width={w} height={h} rx={6} fill={f.kind === 'camaog' ? '#6D4C41' : '#8A8F98'} stroke="#1A1D1A" strokeWidth={f.kind === 'camaog' ? 1.5 : 0} />
              <Rect x={2 + w * 0.03} y={y + h * 0.06} width={w * 0.94} height={h * 0.88} rx={5} fill={f.kind === 'camaog' ? '#E8DCC4' : '#EEF0F3'} />
              <Rect x={2 + w * 0.05} y={y + h * 0.12} width={Math.min(w * 0.12, 0.45 * k)} height={h * 0.76} rx={4} fill="#FFFFFF" stroke="#C9CDD3" />
            </G>
          )}
        </G>
      ))}
    </Svg>
  );
}

export default function Tamanos() {
  const { width } = useWindowDimensions();
  const [w, setW] = useState(Math.min(width - 32, 760) - 32);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('Tamaño real')} subtitle={tx('Las medidas de la Biblia al lado de cosas de hoy')} back />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        {ITEMS.map((it) => (
          <View key={it.key} onLayout={(e) => setW(e.nativeEvent.layout.width - 32)} style={{ backgroundColor: colors.bg, borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: colors.border }}>
            <Text style={{ fontSize: 19, fontWeight: '800', color: colors.text }}>{it.title}</Text>
            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.greenText }}>{it.medida}</Text>
            {it.planta ? (
              <>
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.muted }}>{tx('Visto desde arriba, todo a la misma escala:')}</Text>
                <Planta filas={it.planta()} width={w} />
              </>
            ) : <Dibujo shapes={it.shapes()} width={w} />}
            <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>{it.nota}</Text>
            <View style={{ flexDirection: 'row' }}><RefChip r={it.ref} strong /></View>
          </View>
        ))}
        <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>{tx('Usamos el codo común de unos 45 cm. Había también un codo "largo" de unos 52 cm (Ezequiel 40:5), así que algunas medidas pudieron ser un poco más grandes.')}</Text>
      </ScrollView>
    </View>
  );
}
