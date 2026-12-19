// Línea de tiempo horizontal: los años de izquierda a derecha, con las épocas arriba, las vidas como barras
// (así se ve quién vivió al mismo tiempo que quién: Adán alcanzó a conocer a Lamec, Sem vivió hasta los días de Abraham…)
// y los hechos como puntos. Se acerca o se aleja con − / +, o tocando una época.
import React, { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { RefChip } from '@/components/AyudasUi';
import { EPOCAS, anio, epocaDe, eventoNombre, lugarNombre, personaNombre, type Evento, type Lugar, type Persona } from '@/lib/ayudas';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

const MIN = -4100, MAX = 100;
const ZOOMS = [0.35, 0.6, 1, 1.6, 2.5, 4, 7, 12, 20, 35, 60];
const ROW = 24, GAP = 4;

type Bar = { x: number; w: number; lane: number };
function pack<T>(items: T[], start: (t: T) => number, end: (t: T) => number): number[] {
  const ends: number[] = [];
  return items.map((t) => {
    const s = start(t);
    let k = ends.findIndex((e) => e + 6 <= s);
    if (k < 0) { k = ends.length; ends.push(end(t)); } else ends[k] = end(t);
    return k;
  });
}

export function TimelineH({ eventos, orden, personas, lugares }: { eventos: Evento[]; orden: number[]; personas: Persona[]; lugares: Lugar[] }) {
  const { width } = useWindowDimensions();
  const [zi, setZi] = useState(2);
  const [range, setRange] = useState<[number, number]>([MIN, MAX]);
  const [sel, setSel] = useState<number | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const px = ZOOMS[zi];
  const W = Math.max(width, (range[1] - range[0]) * px);
  const X = (y: number) => (y - range[0]) * px;

  // Las vidas con nacimiento y muerte conocidos (cronología de Theographic).
  const vidas = useMemo(() => {
    const v = personas.map((p, i) => ({ p, i })).filter(({ p }) => p.na != null && p.mu != null && p.mu > p.na!)
      .filter(({ p }) => p.mu! >= range[0] && p.na! <= range[1]).sort((a, b) => a.p.na! - b.p.na!);
    const label = (i: number, p: Persona) => `${p.en === 'Israel' ? tx('Jacob (Israel)') : personaNombre(i, p)} · ${tx('{n} años', { n: p.mu! - p.na! })}`;
    const lanes = pack(v, (x) => X(x.p.na!), (x) => Math.max(X(x.p.mu!), Math.max(0, X(x.p.na!)) + label(x.i, x.p).length * 6.6 + 14) + (X(x.p.mu!) - Math.max(0, X(x.p.na!)) < label(x.i, x.p).length * 6.6 + 12 ? label(x.i, x.p).length * 6.6 + 10 : 0));
    return v.map((x, k) => ({ ...x, lane: lanes[k], label: label(x.i, x.p) }));
  }, [personas, range, px]); // eslint-disable-line react-hooks/exhaustive-deps
  const hechos = useMemo(() => {
    const v = orden.map((i) => ({ i, e: eventos[i] })).filter(({ e }) => e.y != null && e.y >= range[0] && e.y <= range[1] && !/^Lifetime of /.test(e.en)); // las vidas ya están arriba
    const name = (i: number, e: Evento) => eventoNombre(i, e);
    const lanes = pack(v, (x) => X(x.e.y!) - 5, (x) => X(x.e.y!) + name(x.i, x.e).length * 6.4 + 18);
    return v.map((x, k) => ({ ...x, lane: lanes[k], name: name(x.i, x.e) }));
  }, [eventos, orden, range, px]); // eslint-disable-line react-hooks/exhaustive-deps

  const vidasH = (Math.max(-1, ...vidas.map((v) => v.lane)) + 1) * (ROW + GAP);
  const hechosH = (Math.max(-1, ...hechos.map((v) => v.lane)) + 1) * (ROW + GAP);
  const step = [1, 5, 10, 25, 50, 100, 250, 500].find((s) => s * px >= 70) ?? 1000;
  const ticks: number[] = [];
  for (let y = Math.ceil(range[0] / step) * step; y <= range[1]; y += step) ticks.push(y);

  const zoomTo = (a: number, b: number) => {
    const want = (width - 40) / Math.max(1, b - a);
    let k = 0; ZOOMS.forEach((z, i) => { if (z <= want) k = i; });
    setZi(k); setRange([a, b]); setTimeout(() => scroll.current?.scrollTo({ x: 0, animated: false }), 0);
  };
  const e = sel != null ? eventos[sel] : null;
  const label = (s: string, c: string) => <Text style={{ fontSize: 12, fontWeight: '800', color: c, marginLeft: 12, marginTop: 8, marginBottom: 4 }}>{s}</Text>;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, flexWrap: 'wrap' }}>
        <Pressable onPress={() => setZi((z) => Math.max(0, z - 1))} accessibilityLabel={tx('Alejar')} style={btn}><Feather name="minus" size={18} color={colors.text} /></Pressable>
        <Pressable onPress={() => setZi((z) => Math.min(ZOOMS.length - 1, z + 1))} accessibilityLabel={tx('Acercar')} style={btn}><Feather name="plus" size={18} color={colors.text} /></Pressable>
        <Pressable onPress={() => zoomTo(MIN, MAX)} style={[btn, { paddingHorizontal: 12, width: undefined }]}><Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }} numberOfLines={1}>{tx('Toda la Biblia')}</Text></Pressable>
        <Text style={{ fontSize: 12, color: colors.muted, flexShrink: 1 }}>{tx('Tocá una época para verla de cerca. Deslizá para los costados.')}</Text>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }}>
        <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator>
          <View style={{ width: W + 40, paddingHorizontal: 20 }}>
            {/* las épocas */}
            <View style={{ height: 34, marginTop: 4 }}>
              {EPOCAS.map((ep) => {
                const a = Math.max(ep.desde, range[0]), b = Math.min(ep.hasta, range[1]);
                if (b <= a) return null;
                return (
                  <Pressable key={ep.key} onPress={() => zoomTo(Math.max(MIN, ep.desde === -99999 ? MIN : ep.desde - 20), Math.min(MAX, ep.hasta === 9999 ? MAX : ep.hasta + 20))}
                    style={{ position: 'absolute', left: X(a), width: Math.max(2, X(b) - X(a)), top: 0, height: 34, backgroundColor: ep.color, borderRightWidth: 1, borderRightColor: '#fff', justifyContent: 'center', paddingHorizontal: 6, overflow: 'hidden' }}>
                    <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }} numberOfLines={1}>{ep.name}</Text>
                  </Pressable>
                );
              })}
            </View>
            {/* los años */}
            <View style={{ height: 22 }}>
              {ticks.map((y) => (
                <View key={y} style={{ position: 'absolute', left: X(y), top: 0, alignItems: 'flex-start' }}>
                  <View style={{ width: 1, height: 6, backgroundColor: colors.muted }} />
                  <Text style={{ fontSize: 10, color: colors.muted, marginLeft: -2 }}>{anio(y === 0 ? 1 : y)}</Text>
                </View>
              ))}
            </View>
            {label(tx('VIDAS (CUÁNTO VIVIÓ CADA UNO)'), colors.pinkText)}
            <View style={{ height: vidasH }}>
              {ticks.map((y) => <View key={y} style={{ position: 'absolute', left: X(y), top: 0, bottom: 0, width: 1, backgroundColor: colors.border }} />)}
              {vidas.map(({ p, i, lane, label: l }) => {
                const x0 = X(p.na!), x1 = X(p.mu!);
                const lx = Math.max(x0, 0); // si la vida empezó antes de lo que se ve, el nombre queda a la vista
                const fits = x1 - lx > l.length * 6.6 + 12;
                return (
                  <Pressable key={i} onPress={() => router.push(`/estudio/familia?persona=${i}`)} accessibilityRole="button" accessibilityLabel={l}
                    style={{ position: 'absolute', left: x0, top: lane * (ROW + GAP), height: ROW, width: Math.max(x1 - x0, 4) }}>
                    <View style={{ position: 'absolute', left: 0, width: Math.max(4, x1 - x0), height: ROW, borderRadius: 6, backgroundColor: epocaDe({ y: p.na!, r: [], en: '', d: '', l: [], p: [], pt: [] }).color, opacity: 0.85 }} />
                    <Text style={{ position: 'absolute', left: lx - x0 + (fits ? 6 : Math.max(4, x1 - lx) + 4), top: 4, fontSize: 12, fontWeight: '800', color: fits ? '#fff' : colors.text, width: 400 }} numberOfLines={1}>{l}</Text>
                  </Pressable>
                );
              })}
            </View>
            {label(tx('HECHOS'), colors.blueText)}
            <View style={{ height: hechosH }}>
              {ticks.map((y) => <View key={y} style={{ position: 'absolute', left: X(y), top: 0, bottom: 0, width: 1, backgroundColor: colors.border }} />)}
              {hechos.map(({ e: ev, i, lane, name }) => {
                const c = epocaDe(ev).color;
                return (
                  <Pressable key={i} onPress={() => setSel(i)} accessibilityRole="button" accessibilityLabel={name}
                    style={{ position: 'absolute', left: X(ev.y!) - 5, top: lane * (ROW + GAP), height: ROW, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c, borderWidth: sel === i ? 2 : 0, borderColor: '#000' }} />
                    <Text style={{ fontSize: 12, fontWeight: sel === i ? '800' : '600', color: colors.text }} numberOfLines={1}>{name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ScrollView>
      </ScrollView>
      {e && sel != null ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg, padding: 14, gap: 8, maxHeight: '45%' }}>
          <ScrollView contentContainerStyle={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: epocaDe(e).color }}>{anio(e.y)}</Text>
              <Text style={{ flex: 1, fontSize: 17, fontWeight: '800', color: colors.text }}>{eventoNombre(sel, e)}</Text>
              <Pressable onPress={() => setSel(null)} hitSlop={10} accessibilityLabel={tx('Cerrar')}><Feather name="x" size={20} color={colors.muted} /></Pressable>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {e.r.filter((r, k) => k === 0 || r !== e.r[0]).map((r, k) => <RefChip key={r} r={r} strong={k === 0} />)}
              {e.p.slice(0, 8).map((p) => personas[p] ? (
                <Pressable key={`p${p}`} onPress={() => router.push(`/estudio/familia?persona=${p}`)} style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: colors.pinkSoft }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.pinkText }}>{personaNombre(p, personas[p])}</Text>
                </Pressable>
              ) : null)}
              {e.l.map((l) => lugares[l] ? (
                <Pressable key={`l${l}`} onPress={() => router.push(`/estudio/mapa?lugar=${l}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: colors.greenSoft }}>
                  <Feather name="map-pin" size={12} color={colors.greenText} />
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.greenText }}>{lugarNombre(l, lugares[l])}</Text>
                </Pressable>
              ) : null)}
            </View>
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

const btn = { width: 38, height: 34, borderRadius: 10, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, alignItems: 'center' as const, justifyContent: 'center' as const };
