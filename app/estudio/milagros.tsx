// Los milagros y las parábolas de Jesús, por tipo, con la cita para leer cada uno.
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Header } from '@/components/Screen';
import { RefChip } from '@/components/AyudasUi';
import { L, MILAGROS, MILAGROS_CAT, MILAGROS_NOTA, PARABOLAS, PARABOLAS_CAT } from '@/lib/ayudasDatos';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

const COLORS = [colors.green, colors.blue, colors.violet, colors.pink];

export default function Milagros() {
  const params = useLocalSearchParams<{ ver?: string }>();
  const [tab, setTab] = useState<'milagros' | 'parabolas'>(params.ver === 'parabolas' ? 'parabolas' : 'milagros');
  const [cat, setCat] = useState<string | null>(null);
  const items = tab === 'milagros' ? MILAGROS : PARABOLAS;
  const cats = tab === 'milagros' ? MILAGROS_CAT : PARABOLAS_CAT;
  const keys = Object.keys(cats);
  const counts = useMemo(() => keys.map((k) => items.filter((x) => x.cat === k).length), [items, keys]);
  const max = Math.max(...counts);
  const shown = cat ? items.filter((x) => x.cat === cat) : items;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('Milagros y parábolas')} subtitle={tx('Lo que Jesús hizo y enseñó')} back />
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center', paddingBottom: 40 }}>
        <View style={{ flexDirection: 'row', padding: 3, borderRadius: 12, backgroundColor: colors.border }}>
          {([['milagros', tx('{n} milagros', { n: MILAGROS.length })], ['parabolas', tx('{n} parábolas', { n: PARABOLAS.length })]] as const).map(([k, s]) => (
            <Pressable key={k} onPress={() => { setTab(k); setCat(null); }} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}
              style={{ flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center', backgroundColor: tab === k ? colors.bg : 'transparent' }}>
              <Text style={{ fontSize: 15, fontWeight: tab === k ? '800' : '600', color: colors.text }}>{s}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ gap: 6, padding: 12, borderRadius: 14, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }}>
          {keys.map((k, i) => (
            <Pressable key={k} onPress={() => setCat(cat === k ? null : k)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, opacity: cat && cat !== k ? 0.45 : 1 }}>
              <Text style={{ width: 150, fontSize: 13, fontWeight: '700', color: colors.text }} numberOfLines={2}>{L(cats[k])}</Text>
              <View style={{ flex: 1, height: 18, borderRadius: 6, backgroundColor: colors.bgSoft }}>
                <View style={{ width: `${(counts[i] / max) * 100}%`, height: 18, borderRadius: 6, backgroundColor: COLORS[i % COLORS.length] }} />
              </View>
              <Text style={{ width: 24, fontSize: 14, fontWeight: '800', color: colors.text, textAlign: 'right' }}>{counts[i]}</Text>
            </Pressable>
          ))}
          <Text style={{ fontSize: 12, color: colors.muted }}>{cat ? tx('Tocá de nuevo para ver todos.') : tx('Tocá una barra para ver solo ese tipo.')}</Text>
        </View>
        {tab === 'milagros' ? <Text style={{ fontSize: 14, color: colors.text, lineHeight: 20 }}>{L(MILAGROS_NOTA)}</Text> : null}
        {shown.map((x) => {
          const i = keys.indexOf(x.cat);
          return (
            <View key={x.ref} style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }}>
              <View style={{ width: 5, borderRadius: 3, backgroundColor: COLORS[i % COLORS.length] }} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{L(x.name)}</Text>
                {x.nota ? <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 18 }}>{L(x.nota)}</Text> : null}
              </View>
              <View style={{ justifyContent: 'center' }}><RefChip r={x.ref} /></View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}
