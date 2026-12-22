// Tamaño real: las medidas de la Biblia al lado de cosas de hoy (una persona, un colectivo, una cancha, un edificio).
// Codo = 45 cm (el codo común). Todo dibujado a la misma escala dentro de cada tarjeta.
import React, { useState } from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { Header } from '@/components/Screen';
import { RefChip } from '@/components/AyudasUi';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

type Shape =
  | { t: 'caja'; w: number; h: number; label: string; color: string; biblia?: boolean }
  | { t: 'persona'; h: number; label: string; color: string; biblia?: boolean }
  | { t: 'colectivo'; label: string }
  | { t: 'edificio'; pisos: number; label: string };
type Item = { key: string; ref: string; vista?: string; get title(): string; get medida(): string; get nota(): string; shapes: () => Shape[] };

const COD = 0.45;
const ITEMS: Item[] = [
  { key: 'arca', ref: '0.6.15', get title() { return tx('El arca de Noé'); },
    get medida() { return tx('300 × 50 × 30 codos ≈ 135 m de largo, 22 m de ancho y 13 m de alto'); },
    get nota() { return tx('Más larga que una cancha de fútbol y alta como un edificio de 4 pisos. Tenía lugar para los animales y la comida de todo un año.'); },
    shapes: () => [{ t: 'caja', w: 300 * COD, h: 30 * COD, label: tx('El arca'), color: '#8B5A2B', biblia: true }, { t: 'caja', w: 105, h: 1.2, label: tx('Cancha de fútbol (105 m)'), color: '#2E9E4F' }, { t: 'colectivo', label: tx('Colectivo') }] },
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
    shapes: () => [{ t: 'caja', w: 100 * COD, h: 5 * COD, label: tx('Cerca del atrio (largo)'), color: '#E8E1C9', biblia: true }, { t: 'caja', w: 28, h: 0.8, label: tx('Cancha de básquet (28 m)'), color: '#E07B1F' }, { t: 'persona', h: 1.75, label: tx('Persona'), color: '#5B6470' }] },
  { key: 'estatua', ref: '26.3.1', get title() { return tx('La estatua de oro de Nabucodonosor'); },
    get medida() { return tx('60 codos de alto y 6 de ancho ≈ 27 × 2,7 metros'); },
    get nota() { return tx('Alta como un edificio de 9 pisos. Sadrac, Mesac y Abed-nego no se arrodillaron ante ella.'); },
    shapes: () => [{ t: 'caja', w: 6 * COD, h: 60 * COD, label: tx('La estatua'), color: '#E0A100', biblia: true }, { t: 'edificio', pisos: 9, label: tx('Edificio de 9 pisos') }, { t: 'persona', h: 1.75, label: tx('Persona'), color: '#5B6470' }] },
  { key: 'og', ref: '4.3.11', get title() { return tx('La cama del rey Og'); },
    get medida() { return tx('9 × 4 codos ≈ 4 × 1,8 metros'); },
    get nota() { return tx('Og era de los gigantes de Basán. Su cama era más del doble de larga que una cama de dos plazas.'); },
    shapes: () => [{ t: 'caja', w: 9 * COD, h: 0.6, label: tx('La cama de Og'), color: '#6D4C41', biblia: true }, { t: 'caja', w: 1.9, h: 0.5, label: tx('Cama de 2 plazas'), color: '#8A8F98' }, { t: 'persona', h: 1.75, label: tx('Persona'), color: '#5B6470' }] },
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
    <Svg width={width} height={H}>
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
            <Dibujo shapes={it.shapes()} width={w} />
            <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>{it.nota}</Text>
            <View style={{ flexDirection: 'row' }}><RefChip r={it.ref} strong /></View>
          </View>
        ))}
        <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>{tx('Usamos el codo común de unos 45 cm. Había también un codo "largo" de unos 52 cm (Ezequiel 40:5), así que algunas medidas pudieron ser un poco más grandes.')}</Text>
      </ScrollView>
    </View>
  );
}
