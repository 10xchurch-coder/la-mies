// Reyes y profetas: una tabla en el tiempo con los reyes de Israel (norte) y de Judá (sur), y los profetas al lado.
// Verde: hizo lo recto ante Jehová · rojo: hizo lo malo · naranja: mezclado. Tocar uno muestra su historia y la cita.
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Header } from '@/components/Screen';
import { RefChip } from '@/components/AyudasUi';
import { ISRAEL, JUDA, L, PROFETAS, REINO_UNIDO, type Profeta, type Rey } from '@/lib/ayudasDatos';
import { getLang, tx } from '@/lib/i18n';
import { colors } from '@/theme';

const TOP = 1060, BOTTOM = 410;
const HITOS: { y: number; es: string; en: string }[] = [
  // i18n-skip-next
  { y: 931, es: 'El reino se divide', en: 'The kingdom divides' },
  // i18n-skip-next
  { y: 722, es: 'Cae Samaria (Asiria)', en: 'Samaria falls (Assyria)' },
  // i18n-skip-next
  { y: 586, es: 'Cae Jerusalén (Babilonia)', en: 'Jerusalem falls (Babylon)' },
  // i18n-skip-next
  { y: 538, es: 'Decreto de Ciro: el regreso', en: "Cyrus' decree: the return" },
];
const A_COLOR: Record<Profeta['a'], string> = { israel: '#1F5FA8', juda: '#7C5CBF', naciones: '#0F7F87', exilio: '#5B6470', regreso: '#2F7D5B' };

type Sel = { kind: 'rey'; r: Rey; reino: string } | { kind: 'profeta'; p: Profeta };

function lanes<T extends { desde: number; hasta: number }>(list: T[]): number[] {
  const ends: number[] = [];
  return list.map((x) => {
    let k = ends.findIndex((e) => e > x.desde + 0.5);
    if (k < 0) { k = ends.length; ends.push(x.hasta); } else ends[k] = x.hasta;
    return k;
  });
}

export default function Reyes() {
  const { width } = useWindowDimensions();
  const [sel, setSel] = useState<Sel | null>(null);
  const en = getLang() === 'en';
  const pxYear = width >= 900 ? 3.2 : 2.6;
  const y = (anio: number) => (TOP - anio) * pxYear;
  const H = (TOP - BOTTOM) * pxYear;
  const colW = Math.min(240, Math.max(96, (Math.min(width, 1000) - 70) / 3));
  const lj = useMemo(() => lanes(JUDA), []);
  const li = useMemo(() => lanes(ISRAEL), []);
  const lp = useMemo(() => lanes([...PROFETAS].sort((a, b) => b.desde - a.desde)), []);
  const profs = useMemo(() => [...PROFETAS].sort((a, b) => b.desde - a.desde), []);
  const tone = (b: boolean | null) => (b === true ? colors.green : b === false ? colors.red : colors.amber);

  const bar = (key: string, top: number, h: number, left: number, w: number, color: string, label: string, onPress: () => void, on: boolean) => (
    <Pressable key={key} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={{ position: 'absolute', top, left, width: w, height: Math.max(h, 18), borderRadius: 6, backgroundColor: color, opacity: on ? 1 : 0.88,
        borderWidth: on ? 2 : 1, borderColor: on ? '#000' : 'rgba(255,255,255,0.7)', paddingHorizontal: 4, justifyContent: 'center', overflow: 'hidden' }}>
      <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }} numberOfLines={h > 30 ? 2 : 1}>{label}</Text>
    </Pressable>
  );
  const isOn = (n: string) => (sel?.kind === 'rey' ? sel.r.name === n : sel?.kind === 'profeta' ? sel.p.name === n : false);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('Reyes y profetas')} subtitle={tx('Quién reinaba cuando hablaba cada profeta')} back />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 16, paddingTop: 10 }}>
        {[[colors.green, tx('Hizo lo recto')], [colors.red, tx('Hizo lo malo')], [colors.amber, tx('Mezclado')]].map(([c, s]) => (
          <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: c }} /><Text style={{ fontSize: 13, color: colors.text }}>{s}</Text></View>
        ))}
      </View>
      {sel ? (
        <View style={{ margin: 12, padding: 14, borderRadius: 14, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ flex: 1, fontSize: 19, fontWeight: '800', color: colors.text }}>
              {sel.kind === 'rey' ? (en ? sel.r.nameEn : sel.r.name) : (en ? sel.p.nameEn : sel.p.name)}
            </Text>
            <Pressable onPress={() => setSel(null)} hitSlop={10}><Text style={{ fontSize: 15, fontWeight: '800', color: colors.muted }}>✕</Text></Pressable>
          </View>
          <Text style={{ fontSize: 14, color: colors.muted }}>
            {sel.kind === 'rey'
              ? `${sel.reino} · ${sel.r.desde === sel.r.hasta ? tx('{y} a. C.', { y: sel.r.desde }) : tx('{a}–{b} a. C.', { a: sel.r.desde, b: sel.r.hasta })} · ${sel.r.bueno === true ? tx('Hizo lo recto ante Jehová') : sel.r.bueno === false ? tx('Hizo lo malo ante Jehová') : tx('Mezclado')}`
              : `${tx('Profeta')} · ${tx('{a}–{b} a. C.', { a: sel.p.desde, b: sel.p.hasta })}${sel.p.libro ? '' : ` · ${tx('no escribió un libro')}`}`}
          </Text>
          {sel.kind === 'rey' && sel.r.nota ? <Text style={{ fontSize: 15, color: colors.text, lineHeight: 21 }}>{L(sel.r.nota)}</Text> : null}
          {sel.kind === 'profeta' ? <Text style={{ fontSize: 15, color: colors.text, lineHeight: 21 }}>{L(sel.p.nota)}</Text> : null}
          <View style={{ flexDirection: 'row' }}><RefChip r={sel.kind === 'rey' ? sel.r.ref : sel.p.ref} strong /></View>
        </View>
      ) : <Text style={{ marginHorizontal: 16, marginTop: 8, fontSize: 13, color: colors.muted }}>{tx('Tocá un rey o un profeta. Las fechas son aproximadas (a. C.).')}</Text>}
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={{ flexDirection: 'row', paddingHorizontal: 8, paddingTop: 8, alignSelf: 'center' }}>
          <View style={{ width: 48 }} />
          {[tx('Israel (norte)'), tx('Judá (sur)'), tx('Profetas')].map((h) => (
            <Text key={h} style={{ width: colW, textAlign: 'center', fontSize: 14, fontWeight: '800', color: colors.text }}>{h}</Text>
          ))}
        </View>
        <View style={{ height: H + 20, width: 48 + colW * 3 + 16, alignSelf: 'center', marginTop: 6 }}>
          {Array.from({ length: Math.floor((TOP - BOTTOM) / 50) + 1 }, (_, k) => TOP - 10 - k * 50).map((a) => (
            <View key={a} style={{ position: 'absolute', top: y(a), left: 0, right: 0, flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ width: 46, fontSize: 10, color: colors.muted, textAlign: 'right', paddingRight: 4 }}>{a}</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
            </View>
          ))}
          {REINO_UNIDO.map((r) => bar(`u-${r.name}`, y(r.desde), (r.desde - r.hasta) * pxYear, 50, colW * 2 - 4, tone(r.bueno), `${en ? r.nameEn : r.name} · ${tx('reino unido')}`, () => setSel({ kind: 'rey', r, reino: tx('Reino unido') }), isOn(r.name)))}
          {ISRAEL.map((r, k) => {
            const w = (colW - 6) / (Math.max(...li) + 1);
            return bar(`i-${r.name}-${k}`, y(r.desde), (r.desde - r.hasta) * pxYear, 50 + li[k] * w, w - 2, tone(r.bueno), en ? r.nameEn : r.name, () => setSel({ kind: 'rey', r, reino: tx('Israel (norte)') }), isOn(r.name));
          })}
          {JUDA.map((r, k) => {
            const w = (colW - 6) / (Math.max(...lj) + 1);
            return bar(`j-${r.name}-${k}`, y(r.desde), (r.desde - r.hasta) * pxYear, 50 + colW + lj[k] * w, w - 2, tone(r.bueno), en ? r.nameEn : r.name, () => setSel({ kind: 'rey', r, reino: tx('Judá (sur)') }), isOn(r.name));
          })}
          {profs.map((p, k) => {
            const w = (colW - 6) / (Math.max(...lp) + 1);
            return bar(`p-${p.name}`, y(p.desde), (p.desde - p.hasta) * pxYear, 50 + colW * 2 + lp[k] * w, w - 2, A_COLOR[p.a], en ? p.nameEn : p.name, () => setSel({ kind: 'profeta', p }), isOn(p.name));
          })}
          {HITOS.map((h) => (
            <View key={h.y} style={{ position: 'absolute', top: y(h.y), left: 48, right: 0 }} pointerEvents="none">
              <View style={{ height: 2, backgroundColor: colors.text, opacity: 0.5 }} />
              <Text style={{ position: 'absolute', right: 0, top: 2, fontSize: 10, fontWeight: '800', color: colors.text, backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 4 }}>{en ? h.en : h.es}</Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16, marginTop: 6, maxWidth: 820, alignSelf: 'center' }}>
          {([['israel', tx('a Israel')], ['juda', tx('a Judá')], ['naciones', tx('a otras naciones')], ['exilio', tx('en el exilio')], ['regreso', tx('después del regreso')]] as const).map(([k, s]) => (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: A_COLOR[k] }} /><Text style={{ fontSize: 12, color: colors.text }}>{tx('Profetas {x}', { x: s })}</Text></View>
          ))}
          <Text style={{ fontSize: 11, color: colors.muted, lineHeight: 16 }}>{tx('Fechas según la cronología de E. R. Thiele; algunos reinados se superponen porque padre e hijo reinaron juntos un tiempo. Las fechas de Abdías y Joel son inciertas.')}</Text>
        </View>
      </ScrollView>
    </View>
  );
}
