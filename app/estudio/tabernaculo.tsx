// El tabernáculo (Éxodo 25–40): cómo se veía en 3D (con o sin techo), cómo se armaba paso a paso (Éxodo 40),
// cada pieza dibujada con sus medidas, el sumo sacerdote y el campamento de Israel alrededor (Números 2).
// Las ilustraciones siguen la descripción de la Biblia; nadie sabe con exactitud cómo se veía.
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import Svg, { G, Rect, Text as SvgText } from 'react-native-svg';
import { Header } from '@/components/Screen';
import { RefChip } from '@/components/AyudasUi';
import { IsoScene, type Shape } from '@/components/Iso';
import { PiezaDibujo, tieneDibujo } from '@/components/SantuarioDibujos';
import { L, TABERNACULO } from '@/lib/ayudasDatos';
import { CAMPAMENTO, DETALLE, EXTRAS, PASOS } from '@/lib/santuarios';
import { TAB_PINS, tabernaculo } from '@/lib/santuarioModelos';
import { colors } from '@/theme';
import { getLang, tx } from '@/lib/i18n';

type Vista = 'ver' | 'armar' | 'piezas' | 'campo';
const DENTRO = ['candelero', 'mesa', 'incienso', 'velo', 'arca'];

export default function Tabernaculo() {
  const { width, height } = useWindowDimensions();
  const W = Math.min(width - 24, 980);
  const [vista, setVista] = useState<Vista>('ver');
  const [pick, setPick] = useState<string | null>('puerta');
  const [cut, setCut] = useState(false);
  const [glory, setGlory] = useState(false);
  const [paso, setPaso] = useState(1);

  const elegir = (k: string) => { setPick(k); if (DENTRO.includes(k)) setCut(true); };
  const order = TABERNACULO.map((x) => x.key);

  const shapes = useMemo<Shape[]>(() => {
    if (vista === 'armar') return tabernaculo({ cut: false, glory: false, sel: null, pick: () => {}, step: paso });
    const s = tabernaculo({ cut, glory, sel: pick, pick: elegir });
    TABERNACULO.forEach((p, i) => s.push({ k: 'pin', key: `pin-${p.key}`, at: TAB_PINS[p.key], n: i + 1, c: p.color, sel: pick === p.key, onPress: () => elegir(p.key) }));
    return s;
  }, [vista, paso, cut, glory, pick]); // eslint-disable-line react-hooks/exhaustive-deps

  const tab = (k: Vista, label: string, icon: React.ComponentProps<typeof Feather>['name']) => (
    <Pressable key={k} onPress={() => setVista(k)} accessibilityRole="tab" accessibilityState={{ selected: vista === k }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: vista === k ? colors.green : colors.bg, borderWidth: 1, borderColor: vista === k ? colors.green : colors.border }}>
      <Feather name={icon} size={15} color={vista === k ? '#fff' : colors.text} />
      <Text style={{ fontSize: 14, fontWeight: '800', color: vista === k ? '#fff' : colors.text }}>{label}</Text>
    </Pressable>
  );
  const toggle = (on: boolean, set: (v: boolean) => void, label: string) => (
    <Pressable onPress={() => set(!on)} accessibilityRole="switch" accessibilityState={{ checked: on }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, backgroundColor: on ? colors.amberSoft : colors.bg, borderWidth: 1, borderColor: on ? colors.amber : colors.border }}>
      <Feather name={on ? 'check-square' : 'square'} size={15} color={on ? colors.amberText : colors.muted} />
      <Text style={{ fontSize: 13, fontWeight: '800', color: on ? colors.amberText : colors.text }}>{label}</Text>
    </Pressable>
  );

  const zoom = vista === 'armar' ? paso === 1 || (paso >= 3 && paso <= 6) : vista === 'ver' && cut && !!pick && DENTRO.concat(['tablas']).includes(pick);
  const card = { width: '100%' as const, maxWidth: 820, padding: 16, borderRadius: 16, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, gap: 10 };
  const scene = (
    <View style={{ borderRadius: 16, overflow: 'hidden', backgroundColor: '#EFE6D2', alignItems: 'center' }}>
      <IsoScene shapes={shapes} width={W} maxHeight={Math.max(300, height * 0.55)} focus={zoom ? [8, 18, 42, 32, 11] : undefined} pad={zoom ? 1 : 6} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('El tabernáculo')} subtitle={tx('Cada parte señala a Cristo')} back />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 14, alignItems: 'center', paddingBottom: 40 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxWidth: '100%', flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
          {tab('ver', tx('Así se veía'), 'box')}
          {tab('armar', tx('Cómo se armaba'), 'layers')}
          {tab('piezas', tx('Las piezas'), 'grid')}
          {tab('campo', tx('El campamento'), 'flag')}
        </ScrollView>

        {vista === 'ver' ? (
          <>
            <Text style={{ fontSize: 14, color: colors.muted, maxWidth: 820, lineHeight: 20 }}>
              {tx('Visto desde el sureste: la puerta del atrio mira al oriente. Tocá un número o una parte. Con "Sin techo" ves adentro de la tienda.')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
              {toggle(cut, setCut, tx('Sin techo'))}
              {toggle(glory, setGlory, tx('La nube de gloria'))}
            </View>
            {scene}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', maxWidth: 900 }}>
              {TABERNACULO.map((x, i) => (
                <Pressable key={x.key} onPress={() => elegir(x.key)} style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: x.key === pick ? x.color : colors.bg, borderWidth: 1, borderColor: x.key === pick ? x.color : colors.border }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: x.key === pick ? '#fff' : colors.text }}>{i + 1}. {L(x.name)}</Text>
                </Pressable>
              ))}
            </View>
            {pick ? <Ficha k={pick} width={Math.min(W, 820)} /> : null}
            {pick && order.includes(pick) ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%', maxWidth: 820 }}>
                <Pressable disabled={order.indexOf(pick) <= 0} onPress={() => elegir(order[order.indexOf(pick) - 1])} style={{ opacity: order.indexOf(pick) <= 0 ? 0.3 : 1, padding: 8 }}>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: colors.blueText }}>{tx('‹ Anterior')}</Text>
                </Pressable>
                <Pressable disabled={order.indexOf(pick) === order.length - 1} onPress={() => elegir(order[order.indexOf(pick) + 1])} style={{ opacity: order.indexOf(pick) === order.length - 1 ? 0.3 : 1, padding: 8 }}>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: colors.blueText }}>{tx('Siguiente ›')}</Text>
                </Pressable>
              </View>
            ) : null}
          </>
        ) : null}

        {vista === 'armar' ? (
          <>
            {scene}
            <View style={card}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: '#fff', fontWeight: '900' }}>{paso}</Text>
                </View>
                <Text style={{ flex: 1, fontSize: 20, fontWeight: '800', color: colors.text }}>{L(PASOS[paso - 1].name)}</Text>
                <RefChip r={PASOS[paso - 1].ref} strong />
              </View>
              <Text style={{ fontSize: 16, color: colors.text, lineHeight: 23 }}>{L(PASOS[paso - 1].que)}</Text>
              <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
                {PASOS.map((p) => (
                  <Pressable key={p.n} onPress={() => setPaso(p.n)} accessibilityLabel={L(p.name)}
                    style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: p.n <= paso ? colors.green : colors.bgSoft }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: p.n <= paso ? '#fff' : colors.muted }}>{p.n}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Pressable disabled={paso === 1} onPress={() => setPaso(paso - 1)} style={{ opacity: paso === 1 ? 0.3 : 1, padding: 8 }}>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: colors.blueText }}>{tx('‹ Anterior')}</Text>
                </Pressable>
                <Pressable disabled={paso === PASOS.length} onPress={() => setPaso(paso + 1)} style={{ opacity: paso === PASOS.length ? 0.3 : 1, padding: 8 }}>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: colors.blueText }}>{tx('Siguiente ›')}</Text>
                </Pressable>
              </View>
            </View>
          </>
        ) : null}

        {vista === 'piezas' ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', maxWidth: 900 }}>
              {[...TABERNACULO.map((x) => ({ key: x.key, name: L(x.name) })), ...EXTRAS.map((x) => ({ key: x.key, name: L(x.name) }))].map((x) => (
                <Pressable key={x.key} onPress={() => setPick(x.key)} style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: x.key === pick ? colors.green : colors.bg, borderWidth: 1, borderColor: x.key === pick ? colors.green : colors.border }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: x.key === pick ? '#fff' : colors.text }}>{x.name}</Text>
                </Pressable>
              ))}
            </View>
            <Ficha k={pick ?? 'arca'} width={Math.min(W, 820)} big />
          </>
        ) : null}

        {vista === 'campo' ? <Campamento width={Math.min(W, 820)} /> : null}

        <Pressable onPress={() => router.push('/estudio/templos' as never)} style={[card, { flexDirection: 'row', alignItems: 'center' }]} accessibilityRole="button">
          <Feather name="home" size={22} color={colors.amber} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{tx('Y el templo')}</Text>
            <Text style={{ fontSize: 14, color: colors.muted }}>{tx('El templo de Salomón y el templo que conoció Jesús, en 3D.')}</Text>
          </View>
          <Feather name="chevron-right" size={20} color={colors.muted} />
        </Pressable>
        <Text style={{ fontSize: 11, color: colors.muted, maxWidth: 820, lineHeight: 16 }}>
          {tx('Ilustraciones según la descripción de Éxodo 25–40. Las medidas son de la Biblia (1 codo ≈ 45 cm); los colores y algunos detalles son aproximados. Los querubines se dibujan de forma simbólica.')}
        </Text>
      </ScrollView>
    </View>
  );
}

/** La ficha de una pieza: el dibujo, qué era, sus medidas y cómo señala a Cristo. */
function Ficha({ k, width, big }: { k: string; width: number; big?: boolean }) {
  const p = TABERNACULO.find((x) => x.key === k);
  const e = EXTRAS.find((x) => x.key === k);
  const d = DETALLE[k];
  if (!p && !e) return null;
  const name = L((p ?? e)!.name), ref = (p ?? e)!.ref, que = L((p ?? e)!.que);
  const cristo = p ? L(p.cristo) : e?.cristo ? L(e.cristo) : null;
  const cristoRef = p ? p.cristoRef : e?.cristoRef;
  const medidas = d ? L(d.medidas) : e?.medidas ? L(e.medidas) : null;
  return (
    <View style={{ width: '100%', maxWidth: 820, padding: 16, borderRadius: 16, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {p ? <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: p.color }} /> : null}
        <Text style={{ flex: 1, fontSize: 20, fontWeight: '800', color: colors.text }}>{name}</Text>
        <RefChip r={ref} />
      </View>
      {tieneDibujo(k) ? <View style={{ alignItems: 'center' }}><PiezaDibujo k={k} width={Math.min(width - 32, big ? 640 : 520)} /></View> : null}
      <Text style={{ fontSize: 16, color: colors.text, lineHeight: 23 }}>{que}</Text>
      {medidas ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <Feather name="maximize-2" size={16} color={colors.amberText} style={{ marginTop: 3 }} />
          <Text style={{ flex: 1, fontSize: 15, color: colors.text, lineHeight: 22 }}>{medidas}</Text>
        </View>
      ) : null}
      {d ? <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>{L(d.hecho)}</Text> : null}
      {d?.mas ? <Text style={{ fontSize: 15, color: colors.muted, lineHeight: 22 }}>{L(d.mas)}</Text> : null}
      {cristo ? (
        <View style={{ gap: 6, padding: 12, borderRadius: 12, backgroundColor: colors.pinkSoft }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: colors.pinkText }}>{tx('CÓMO SEÑALA A CRISTO')}</Text>
          <Text style={{ fontSize: 16, color: colors.text, lineHeight: 23 }}>{cristo}</Text>
          {cristoRef ? <View style={{ flexDirection: 'row' }}><RefChip r={cristoRef} strong /></View> : null}
        </View>
      ) : null}
    </View>
  );
}

/** El campamento: las doce tribus en cuatro grupos alrededor del tabernáculo, y los levitas en medio (Números 2–3). */
function Campamento({ width }: { width: number }) {
  const en = getLang() === 'en';
  const fmt = (n: number) => n.toLocaleString(en ? 'en-US' : 'es-AR');
  const pos: Record<string, [number, number]> = { N: [223, 40], S: [223, 330], O: [44, 185], E: [402, 185] };
  const lev: Record<string, [number, number]> = { N: [223, 128], S: [223, 245], O: [133, 185], E: [313, 185] };
  const col: Record<string, string> = { E: '#B3202A', S: '#C9A227', O: '#1F6B45', N: '#2B4C9B' };
  const total = CAMPAMENTO.reduce((a, c) => a + c.tribus.reduce((b, t) => b + t.n, 0), 0);
  return (
    <View style={{ width: '100%', maxWidth: 820, gap: 12 }}>
      <View style={{ padding: 16, borderRadius: 16, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, gap: 10, alignItems: 'center' }}>
        <Svg width={Math.min(width - 32, 560)} height={(Math.min(width - 32, 560) * 400) / 446} viewBox="0 0 446 400" fontFamily="Helvetica, Arial, sans-serif">
          <Rect x={0} y={0} width={446} height={400} rx={14} fill="#EFE3C4" />
          <SvgText x={223} y={14} fontSize={10} fill="#7A6A4A" textAnchor="middle" fontWeight="bold">{tx('NORTE')}</SvgText>
          <SvgText x={440} y={200} fontSize={10} fill="#7A6A4A" textAnchor="end" fontWeight="bold">{tx('ESTE')}</SvgText>
          <Rect x={198} y={165} width={50} height={40} fill="#F4F1E8" stroke="#8A6D1F" />
          <Rect x={203} y={178} width={20} height={14} fill="#6E5B47" />
          <SvgText x={223} y={222} fontSize={9.5} fill="#5B4512" textAnchor="middle" fontWeight="bold">{tx('El tabernáculo')}</SvgText>
          {CAMPAMENTO.map((c) => (
            <G key={c.lado}>
              <Rect x={lev[c.lado][0] - 50} y={lev[c.lado][1] - 13} width={100} height={26} rx={8} fill="#FFFFFF" stroke="#BFAE84" />
              <SvgText x={lev[c.lado][0]} y={lev[c.lado][1] + 4} fontSize={7.4} fill="#3A2F1E" textAnchor="middle">{L(c.levitas)}</SvgText>
              {c.tribus.map((t, i) => {
                const vertical = c.lado === 'E' || c.lado === 'O';
                const [x, y] = pos[c.lado];
                const dx = vertical ? 0 : (i - 1) * 88, dy = vertical ? (i - 1) * 50 : 0;
                return (
                  <G key={i}>
                    <Rect x={x + dx - 40} y={y + dy - 20} width={80} height={40} rx={8} fill={col[c.lado]} opacity={i === 0 ? 1 : 0.78} />
                    <SvgText x={x + dx} y={y + dy - 3} fontSize={11.5} fill="#fff" textAnchor="middle" fontWeight="bold">{L(t.name)}</SvgText>
                    <SvgText x={x + dx} y={y + dy + 12} fontSize={9.5} fill="#fff" textAnchor="middle">{fmt(t.n)}</SvgText>
                  </G>
                );
              })}
            </G>
          ))}
        </Svg>
        <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>{tx('Hombres de guerra, de 20 años arriba. Total: {n}', { n: fmt(total) })}</Text>
      </View>
      <View style={{ padding: 16, borderRadius: 16, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, gap: 8 }}>
        <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>
          {tx('Dios puso su casa en el centro y a todo su pueblo alrededor, cada tribu bajo su bandera. Al este, frente a la puerta, acampaba Judá, la tribu de la que vendría Cristo; y entre el pueblo y el tabernáculo, los levitas. Cuando la nube se levantaba, Judá salía primero.')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}><RefChip r="3.2.1-34" strong /><RefChip r="3.3.23-38" /><RefChip r="3.10.11-28" /></View>
        {CAMPAMENTO.map((c) => (
          <Text key={c.lado} style={{ fontSize: 14, color: colors.text }}>
            <Text style={{ fontWeight: '800' }}>{L(c.bandera)}</Text>{' · '}{c.tribus.map((t) => L(t.name)).join(', ')}
          </Text>
        ))}
        <Text style={{ fontSize: 12, color: colors.muted }}>{tx('La Biblia dice que cada grupo tenía su bandera, pero no dice qué figura llevaba; las figuras son de tradición judía.')}</Text>
      </View>
    </View>
  );
}
