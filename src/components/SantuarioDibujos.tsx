// Dibujos de frente de cada pieza del tabernáculo, con sus medidas. Son ilustraciones según la descripción de Éxodo 25–30:
// nadie sabe con exactitud cómo se veían.
import React from 'react';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { PIEDRAS } from '@/lib/santuarios';
import { getLang, tx } from '@/lib/i18n';

const ORO = 'url(#oro)', BRONCE = 'url(#bronce)';
const AZ = '#2B4C9B', PU = '#6B2D7B', CA = '#B3202A', LI = '#F4F1E8';

function Grad() {
  return (
    <Defs>
      <LinearGradient id="oro" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#F6D66B" /><Stop offset="0.55" stopColor="#D4A72C" /><Stop offset="1" stopColor="#9C7616" /></LinearGradient>
      <LinearGradient id="bronce" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#D49A5A" /><Stop offset="0.6" stopColor="#A86B32" /><Stop offset="1" stopColor="#6E4219" /></LinearGradient>
      <LinearGradient id="cielo" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FBF7EE" /><Stop offset="1" stopColor="#EDE3CC" /></LinearGradient>
    </Defs>
  );
}

/** Una cota: línea con flechitas y el texto. */
function Cota({ x1, y1, x2, y2, label, side = 1 }: { x1: number; y1: number; x2: number; y2: number; label: string; side?: number }) {
  const v = x1 === x2;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  return (
    <G>
      <Line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#5B4A2E" strokeWidth={1} />
      <Line x1={v ? x1 - 4 : x1} y1={v ? y1 : y1 - 4} x2={v ? x1 + 4 : x1} y2={v ? y1 : y1 + 4} stroke="#5B4A2E" strokeWidth={1} />
      <Line x1={v ? x2 - 4 : x2} y1={v ? y2 : y2 - 4} x2={v ? x2 + 4 : x2} y2={v ? y2 : y2 + 4} stroke="#5B4A2E" strokeWidth={1} />
      <SvgText x={v ? mx + 6 * side : mx} y={v ? my + 4 : my + 14 * side - (side < 0 ? 4 : 0)} fontSize={11} fontWeight="bold" fill="#5B4A2E" textAnchor={v ? (side > 0 ? 'start' : 'end') : 'middle'}>{label}</SvgText>
    </G>
  );
}
const codos = (n: string) => tx('{n} codos', { n });

/** Un querubín de perfil, arrodillado, con las alas hacia adelante (dir 1 = mira a la derecha). Dibujo simbólico. */
function Querubin({ x, y, dir, s = 1, fill = ORO }: { x: number; y: number; dir: 1 | -1; s?: number; fill?: string }) {
  const f = (dx: number) => x + dx * dir * s;
  const g = (dy: number) => y + dy * s;
  return (
    <G>
      <Path d={`M${f(0)},${g(0)} L${f(0)},${g(-22)} Q${f(2)},${g(-34)} ${f(10)},${g(-36)} L${f(14)},${g(-30)} L${f(12)},${g(-12)} L${f(18)},${g(0)} Z`} fill={fill} stroke="#7A5A10" strokeWidth={0.8} />
      <Circle cx={f(12)} cy={g(-42)} r={6 * s} fill={fill} stroke="#7A5A10" strokeWidth={0.8} />
      <Path d={`M${f(4)},${g(-30)} Q${f(10)},${g(-70)} ${f(52)},${g(-58)} Q${f(30)},${g(-48)} ${f(14)},${g(-26)} Z`} fill={fill} stroke="#7A5A10" strokeWidth={0.8} />
      <Path d={`M${f(8)},${g(-48)} L${f(40)},${g(-56)} M${f(9)},${g(-42)} L${f(32)},${g(-48)}`} stroke="#7A5A10" strokeWidth={0.6} />
    </G>
  );
}

function Arca() {
  return (
    <G>
      <Querubin x={78} y={92} dir={1} s={1.05} />
      <Querubin x={242} y={92} dir={-1} s={1.05} />
      <Rect x={60} y={92} width={200} height={9} rx={2} fill={ORO} stroke="#7A5A10" />
      <Rect x={64} y={101} width={192} height={6} fill="#B8862B" />
      <Rect x={66} y={107} width={188} height={76} fill={ORO} stroke="#7A5A10" />
      {[90, 160, 230].map((x) => <Rect key={x} x={x - 22} y={120} width={44} height={48} rx={3} fill="none" stroke="#9C7616" strokeWidth={1.2} />)}
      <Rect x={18} y={160} width={284} height={8} rx={4} fill="#B8862B" stroke="#7A5A10" />
      {[74, 246].map((x) => <Circle key={x} cx={x} cy={164} r={7} fill="none" stroke="#7A5A10" strokeWidth={2.5} />)}
      <Rect x={70} y={183} width={10} height={6} fill="#9C7616" /><Rect x={240} y={183} width={10} height={6} fill="#9C7616" />
      <Cota x1={66} y1={200} x2={254} y2={200} label={codos('2,5')} />
      <Cota x1={278} y1={101} x2={278} y2={183} label={codos('1,5')} />
      <SvgText x={160} y={88} fontSize={10} fill="#7A5A10" textAnchor="middle" fontWeight="bold">{tx('El propiciatorio')}</SvgText>
    </G>
  );
}

function Candelero() {
  const cx = 160, top = 48, base = 186;
  const brazos = [34, 66, 98];
  const copas = (x: number, y0: number, y1: number) => [0, 1, 2].map((i) => <Ellipse key={i} cx={x} cy={y0 + ((y1 - y0) * (i + 0.5)) / 3} rx={4.5} ry={3} fill="#F2CE58" stroke="#7A5A10" strokeWidth={0.7} />);
  return (
    <G>
      {brazos.map((d) => (
        <G key={d}>
          {[-1, 1].map((s) => <Path key={s} d={`M${cx},${150 - d * 0.55} Q${cx + s * d},${150 - d * 0.55} ${cx + s * d},${top + 6}`} fill="none" stroke={ORO} strokeWidth={6} strokeLinecap="round" />)}
          {[-1, 1].map((s) => <G key={`c${s}`}>{copas(cx + s * d, top + 12, 110 - d * 0.4)}</G>)}
          <Ellipse cx={cx} cy={150 - d * 0.55} rx={6} ry={4} fill="#F2CE58" stroke="#7A5A10" strokeWidth={0.7} />
        </G>
      ))}
      <Rect x={cx - 4} y={top + 4} width={8} height={base - top - 10} fill={ORO} />
      {copas(cx, top + 10, 92)}
      <Path d={`M${cx - 30},${base} Q${cx},${base - 26} ${cx + 30},${base} Z`} fill={ORO} stroke="#7A5A10" />
      {[cx, ...brazos.flatMap((d) => [cx - d, cx + d])].map((x) => (
        <G key={x}>
          <Path d={`M${x - 8},${top + 6} Q${x},${top + 14} ${x + 8},${top + 6} Z`} fill={ORO} stroke="#7A5A10" strokeWidth={0.7} />
          <Path d={`M${x},${top - 12} Q${x + 5},${top - 2} ${x},${top + 4} Q${x - 5},${top - 2} ${x},${top - 12} Z`} fill="#F08A24" />
          <Path d={`M${x},${top - 5} Q${x + 2},${top} ${x},${top + 3} Q${x - 2},${top} ${x},${top - 5} Z`} fill="#FFE08A" />
        </G>
      ))}
      <SvgText x={160} y={208} fontSize={11} fill="#5B4A2E" textAnchor="middle" fontWeight="bold">{tx('Un talento de oro puro, labrado a martillo')}</SvgText>
    </G>
  );
}

function Mesa() {
  const pan = (x: number, y: number) => <Ellipse cx={x} cy={y} rx={28} ry={5.5} fill="#E3C99A" stroke="#A07A40" strokeWidth={0.8} />;
  return (
    <G>
      {[0, 1, 2, 3, 4, 5].map((i) => <G key={i}>{pan(115, 86 - i * 9)}{pan(205, 86 - i * 9)}</G>)}
      <Path d="M160,40 Q166,28 160,18 M156,40 Q150,30 156,22" stroke="#BBB" strokeWidth={2} fill="none" opacity={0.8} />
      <Ellipse cx={160} cy={86} rx={10} ry={4} fill={ORO} />
      <Rect x={70} y={92} width={180} height={7} fill="#B8862B" stroke="#7A5A10" />
      <Rect x={66} y={99} width={188} height={10} fill={ORO} stroke="#7A5A10" />
      <Rect x={74} y={109} width={172} height={12} fill={ORO} stroke="#7A5A10" />
      {[80, 232].map((x) => <Rect key={x} x={x} y={121} width={9} height={64} fill={ORO} stroke="#7A5A10" />)}
      <Rect x={20} y={150} width={280} height={7} rx={3.5} fill="#B8862B" stroke="#7A5A10" />
      <Cota x1={66} y1={200} x2={254} y2={200} label={codos('2')} />
      <Cota x1={278} y1={99} x2={278} y2={185} label={codos('1,5')} />
      <SvgText x={160} y={30} fontSize={10} fill="#7A5A10" textAnchor="end" dx={-20}>{tx('12 panes')}</SvgText>
    </G>
  );
}

function Incienso() {
  return (
    <G>
      <Path d="M160,58 Q150,40 162,26 Q174,12 160,0" stroke="#C9C1B5" strokeWidth={5} fill="none" opacity={0.7} strokeLinecap="round" />
      <Path d="M168,56 Q178,42 170,30" stroke="#DDD6CB" strokeWidth={3} fill="none" opacity={0.7} strokeLinecap="round" />
      {[118, 196].map((x) => <Path key={x} d={`M${x},68 L${x + 3},52 L${x + 6},68 Z`} fill={ORO} stroke="#7A5A10" />)}
      <Rect x={112} y={66} width={96} height={8} fill="#B8862B" stroke="#7A5A10" />
      <Rect x={116} y={74} width={88} height={112} fill={ORO} stroke="#7A5A10" />
      <Rect x={112} y={92} width={96} height={6} fill="#B8862B" />
      <Rect x={60} y={120} width={200} height={6} rx={3} fill="#B8862B" stroke="#7A5A10" />
      <Cota x1={116} y1={200} x2={204} y2={200} label={codos('1')} />
      <Cota x1={226} y1={74} x2={226} y2={186} label={codos('2')} />
    </G>
  );
}

function AltarBronce() {
  return (
    <G>
      <Path d="M130,64 Q140,30 150,50 Q160,20 172,48 Q184,28 190,64 Z" fill="#F08A24" stroke="#C25A00" />
      <Path d="M146,64 Q156,44 162,58 Q170,42 176,64 Z" fill="#FFD15A" />
      {[72, 236].map((x) => <Path key={x} d={`M${x},66 Q${x + 2},48 ${x + 12},46 Q${x + 8},56 ${x + 12},66 Z`} fill={BRONCE} stroke="#5A3410" />)}
      <Rect x={70} y={64} width={180} height={122} fill={BRONCE} stroke="#5A3410" />
      <Rect x={70} y={120} width={180} height={18} fill="#6E4219" />
      {Array.from({ length: 18 }, (_, i) => <Line key={i} x1={74 + i * 10} y1={120} x2={74 + i * 10} y2={138} stroke="#C58A4A" strokeWidth={1} />)}
      <Line x1={70} y1={129} x2={250} y2={129} stroke="#C58A4A" />
      <Rect x={22} y={140} width={276} height={7} rx={3.5} fill="#8A5428" stroke="#5A3410" />
      <Cota x1={70} y1={200} x2={250} y2={200} label={codos('5')} />
      <Cota x1={268} y1={64} x2={268} y2={186} label={codos('3')} />
      <SvgText x={160} y={154} dy={-20} fontSize={10} fill="#F6E3C6" textAnchor="middle" fontWeight="bold">{tx('enrejado')}</SvgText>
    </G>
  );
}

function Fuente() {
  return (
    <G>
      <Ellipse cx={160} cy={78} rx={92} ry={14} fill="#7FB3D5" stroke="#5A3410" strokeWidth={1.5} />
      <Path d="M68,78 Q74,128 160,132 Q246,128 252,78 Q246,92 160,92 Q74,92 68,78 Z" fill={BRONCE} stroke="#5A3410" />
      <Path d="M148,132 L144,166 L176,166 L172,132 Z" fill={BRONCE} stroke="#5A3410" />
      <Path d="M112,186 Q160,158 208,186 Z" fill={BRONCE} stroke="#5A3410" />
      <SvgText x={160} y={208} fontSize={11} fill="#5B4A2E" textAnchor="middle" fontWeight="bold">{tx('La Biblia no da sus medidas')}</SvgText>
    </G>
  );
}

function Telon({ querubines }: { querubines: boolean }) {
  const x0 = querubines ? 70 : 20, w = querubines ? 180 : 280, h = querubines ? 150 : 90, y0 = querubines ? 28 : 78;
  const cols = [AZ, PU, CA, LI];
  const n = querubines ? 12 : 16;
  const cols4 = querubines ? 4 : 4;
  const posts = Array.from({ length: cols4 }, (_, i) => x0 + (w * i) / (cols4 - 1));
  return (
    <G>
      {Array.from({ length: n }, (_, i) => <Rect key={i} x={x0 + (w / n) * i} y={y0} width={w / n + 0.5} height={h} fill={cols[i % 4]} />)}
      {querubines ? (
        <G opacity={0.9}>
          <Querubin x={110} y={140} dir={1} s={1} fill="none" />
          <Querubin x={210} y={140} dir={-1} s={1} fill="none" />
          <G>{[0, 1, 2].map((i) => <Path key={i} d={`M${100 + i * 60},${190} q15,-18 30,0`} stroke="#E8C048" fill="none" strokeWidth={1.5} />)}</G>
        </G>
      ) : null}
      {posts.map((x) => <Rect key={x} x={x - 4} y={y0 - 6} width={8} height={h + 6} fill={querubines ? ORO : BRONCE} stroke="#5A3410" strokeWidth={0.6} />)}
      {posts.map((x) => <Rect key={`b${x}`} x={x - 7} y={y0 + h} width={14} height={8} fill={querubines ? '#C9C6BE' : '#8A5428'} />)}
      <Cota x1={x0} y1={y0 + h + 20} x2={x0 + w} y2={y0 + h + 20} label={codos(querubines ? '10' : '20')} />
      <Cota x1={x0 + w + 14} y1={y0} x2={x0 + w + 14} y2={y0 + h} label={codos(querubines ? '10' : '5')} />
    </G>
  );
}

function Tablas() {
  return (
    <G>
      {Array.from({ length: 10 }, (_, i) => (
        <G key={i}>
          <Rect x={30 + i * 26} y={30} width={25} height={140} fill={ORO} stroke="#7A5A10" strokeWidth={0.8} />
          <Rect x={31 + i * 26} y={170} width={11} height={14} fill="#C9C6BE" stroke="#8C877C" strokeWidth={0.6} />
          <Rect x={43 + i * 26} y={170} width={11} height={14} fill="#C9C6BE" stroke="#8C877C" strokeWidth={0.6} />
        </G>
      ))}
      {[52, 92, 148].map((y) => <Rect key={y} x={24} y={y} width={y === 92 ? 272 : 132} height={5} rx={2.5} fill="#B8862B" stroke="#7A5A10" strokeWidth={0.6} />)}
      {[52, 148].map((y) => <Rect key={`r${y}`} x={164} y={y} width={132} height={5} rx={2.5} fill="#B8862B" stroke="#7A5A10" strokeWidth={0.6} />)}
      <Cota x1={30} y1={200} x2={55} y2={200} label={codos('1,5')} />
      <Cota x1={300} y1={30} x2={300} y2={170} label={codos('10')} side={-1} />
      <SvgText x={160} y={22} fontSize={10.5} fill="#5B4A2E" textAnchor="middle" fontWeight="bold">{tx('Tablas de oro sobre basas de plata, unidas por barras')}</SvgText>
    </G>
  );
}

function Cubiertas() {
  const capas = [
    { c: '#6E5B47', name: tx('4. Tejones') },
    { c: '#8E2B22', name: tx('3. Carneros (rojo)') },
    { c: '#3B3532', name: tx('2. Pelo de cabra') },
    { c: AZ, name: tx('1. Lino, querubines') },
  ];
  return (
    <G>
      <G transform="scale(0.86) translate(0, 30)">
      {capas.map((k, i) => {
        const pad = (3 - i) * 7;
        return <Path key={i} d={`M${30 - pad},${190} L${30 - pad},${70 - pad} Q${120},${50 - pad * 1.6} ${210 + pad},${70 - pad} L${210 + pad},${190}`} fill="none" stroke={k.c} strokeWidth={7} />;
      })}
      <Path d="M40,190 L40,74 L200,74 L200,190" fill="none" stroke="#D4A72C" strokeWidth={4} />
      <Rect x={44} y={78} width={152} height={112} fill="#F1E3B8" opacity={0.5} />
      <SvgText x={120} y={140} fontSize={10} fill="#7A5A10" textAnchor="middle">{tx('Por dentro: oro y lino')}</SvgText>
      </G>
      {capas.map((k, i) => (
        <G key={`l${i}`}>
          <Rect x={214} y={70 + i * 26} width={12} height={12} rx={2} fill={k.c} />
          <SvgText x={230} y={80 + i * 26} fontSize={9} fill="#3A2F1E" fontWeight="bold">{k.name}</SvgText>
        </G>
      ))}
    </G>
  );
}

function Sacerdote() {
  const en = getLang() === 'en';
  return (
    <G>
      {/* manto azul con campanillas y granadas */}
      <Path d="M120,70 L200,70 L222,196 L98,196 Z" fill={AZ} stroke="#1B2F63" />
      {Array.from({ length: 12 }, (_, i) => (
        <G key={i}>{i % 2 ? <Circle cx={104 + i * 10} cy={199} r={3.2} fill="#E8C048" stroke="#7A5A10" strokeWidth={0.5} /> : <Circle cx={104 + i * 10} cy={199} r={3.6} fill={CA} />}</G>
      ))}
      {/* efod */}
      <Path d="M122,80 L198,80 L204,150 L116,150 Z" fill={ORO} stroke="#7A5A10" />
      {[0, 1, 2, 3].map((i) => <Rect key={i} x={122 + i * 2} y={110 + i * 9} width={76 - i * 4} height={4} fill={[AZ, PU, CA, LI][i]} opacity={0.85} />)}
      <Rect x={116} y={150} width={88} height={8} fill="url(#oro)" stroke="#7A5A10" />
      {/* hombros con ónices */}
      <Circle cx={126} cy={76} r={6} fill="#2B2B2B" stroke="#E8C048" strokeWidth={2} />
      <Circle cx={194} cy={76} r={6} fill="#2B2B2B" stroke="#E8C048" strokeWidth={2} />
      {/* pectoral 4 × 3 */}
      <Rect x={136} y={84} width={48} height={60} fill="#E8C048" stroke="#7A5A10" />
      {PIEDRAS.map((p, i) => <Rect key={i} x={140 + (i % 3) * 14.5} y={88 + Math.floor(i / 3) * 14} width={11} height={11} rx={2} fill={p.c} stroke="#7A5A10" strokeWidth={0.6} />)}
      {/* cabeza, mitra y lámina */}
      <Rect x={150} y={52} width={20} height={20} fill="#C98F63" />
      <Circle cx={160} cy={44} r={15} fill="#C98F63" />
      <Path d="M143,40 Q160,8 177,40 Z" fill={LI} stroke="#BDB4A2" />
      <Rect x={150} y={34} width={20} height={6} fill="#E8C048" stroke="#7A5A10" strokeWidth={0.5} />
      {/* rótulos */}
      <G>
        <Line x1={184} y1={110} x2={232} y2={104} stroke="#5B4A2E" />
        <SvgText x={234} y={102} fontSize={10} fill="#3A2F1E" fontWeight="bold">{tx('Pectoral:')}</SvgText>
        <SvgText x={234} y={114} fontSize={10} fill="#3A2F1E" fontWeight="bold">{tx('12 piedras')}</SvgText>
        <Line x1={170} y1={37} x2={232} y2={34} stroke="#5B4A2E" />
        <SvgText x={234} y={32} fontSize={10} fill="#3A2F1E" fontWeight="bold">{en ? 'HOLINESS' : 'SANTIDAD'}</SvgText>
        <SvgText x={234} y={44} fontSize={10} fill="#3A2F1E" fontWeight="bold">{en ? 'TO THE LORD' : 'A JEHOVÁ'}</SvgText>
        <Line x1={132} y1={76} x2={70} y2={60} stroke="#5B4A2E" />
        <SvgText x={68} y={56} fontSize={10} fill="#3A2F1E" fontWeight="bold" textAnchor="end">{tx('Ónices')}</SvgText>
        <Line x1={118} y1={130} x2={70} y2={130} stroke="#5B4A2E" />
        <SvgText x={68} y={133} fontSize={10} fill="#3A2F1E" fontWeight="bold" textAnchor="end">{tx('Efod')}</SvgText>
        <Line x1={108} y1={196} x2={70} y2={180} stroke="#5B4A2E" />
        <SvgText x={68} y={180} fontSize={10} fill="#3A2F1E" fontWeight="bold" textAnchor="end">{tx('Campanillas')}</SvgText>
      </G>
    </G>
  );
}

const DIB: Record<string, () => React.ReactElement> = {
  arca: Arca, candelero: Candelero, mesa: Mesa, incienso: Incienso, altar: AltarBronce, fuente: Fuente,
  puerta: () => <Telon querubines={false} />, velo: () => <Telon querubines />, tablas: Tablas, cubiertas: Cubiertas, sacerdote: Sacerdote,
};
export const tieneDibujo = (k: string) => k in DIB;

export function PiezaDibujo({ k, width }: { k: string; width: number }) {
  const D = DIB[k];
  if (!D) return null;
  return (
    <Svg width={width} height={(width * 220) / 320} viewBox="0 0 320 220">
      <Grad />
      <Rect x={0} y={0} width={320} height={220} rx={12} fill="url(#cielo)" />
      <G fontFamily="Helvetica, Arial, sans-serif"><D /></G>
    </Svg>
  );
}
