// Profecía y los últimos tiempos: las 70 semanas de Daniel y el orden de los hechos que vienen,
// en el cielo y en la tierra (arrebatamiento antes de la tribulación, segunda venida y reino milenial).
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { RefChip } from '@/components/AyudasUi';
import { L, SETENTA, ULTIMOS, type Etapa } from '@/lib/ayudasDatos';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

export default function Profecia() {
  const { width } = useWindowDimensions();
  const [sem, setSem] = useState(1);
  const [et, setEt] = useState('arrebatamiento');
  const e = ULTIMOS.find((x) => x.key === et)!;
  const by = (k: string) => ULTIMOS.find((x) => x.key === k)!;
  const narrow = width < 640;

  const block = (x: Etapa, extra?: object) => (
    <Pressable key={x.key} onPress={() => setEt(x.key)} accessibilityRole="button" accessibilityLabel={L(x.name)}
      style={[{ padding: 8, borderRadius: 10, backgroundColor: x.color, borderWidth: et === x.key ? 3 : 0, borderColor: '#000', justifyContent: 'center', minHeight: 64 }, extra]}>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: narrow ? 11 : 13 }} numberOfLines={3}>{L(x.name)}</Text>
      <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: narrow ? 10 : 11 }} numberOfLines={2}>{L(x.when)}</Text>
    </Pressable>
  );
  const arrow = (up: boolean, x: Etapa) => (
    <Pressable key={x.key} onPress={() => setEt(x.key)} style={{ flex: 0.8, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={L(x.name)}>
      <Feather name={up ? 'arrow-up-circle' : 'arrow-down-circle'} size={24} color={x.color} />
      <Text style={{ fontSize: 10, fontWeight: '800', color: x.color, textAlign: 'center' }} numberOfLines={2}>{L(x.name)}</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('Profecía')} subtitle={tx('Las 70 semanas y los últimos tiempos')} back />
      <ScrollView contentContainerStyle={{ padding: 14, gap: 14, maxWidth: 900, width: '100%', alignSelf: 'center', paddingBottom: 40 }}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>{tx('Las 70 semanas de Daniel')}</Text>
        <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>{tx('Daniel 9:24-27. Cada "semana" son 7 años: 70 × 7 = 490 años para Israel. Tocá cada parte.')}</Text>
        <View style={{ flexDirection: 'row', height: 70, borderRadius: 12, overflow: 'hidden' }}>
          {SETENTA.map((x, i) => (
            <Pressable key={i} onPress={() => setSem(i)} style={{ flex: x.flex, backgroundColor: x.color, padding: 4, justifyContent: 'center', borderWidth: sem === i ? 3 : 0, borderColor: '#000',
              ...(i === 2 ? { opacity: 0.85 } : null) }}>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 11 }} numberOfLines={2}>{L(x.name)}</Text>
              <Text style={{ color: '#fff', fontSize: 10 }} numberOfLines={1}>{L(x.anios)}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ padding: 14, borderRadius: 14, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, gap: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: SETENTA[sem].color }}>{L(SETENTA[sem].name)} · {L(SETENTA[sem].anios)}</Text>
          <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>{L(SETENTA[sem].text)}</Text>
          <View style={{ flexDirection: 'row' }}><RefChip r={SETENTA[sem].ref} strong /></View>
        </View>

        <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text, marginTop: 8 }}>{tx('Los últimos tiempos, en orden')}</Text>
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: colors.blueText }}>{tx('EN EL CIELO')}</Text>
          <View style={{ flexDirection: 'row', gap: 4, minHeight: 72 }}>
            <View style={{ flex: 1.2 }} />
            <View style={{ flex: 0.8 }} />
            {block(by('tribunal'), { flex: 1.6 })}
            <View style={{ flex: 0.8 }} />
            <View style={{ flex: 1.6 }} />
            <View style={{ flex: 1.1 }} />
            {block(by('nuevo'), { flex: 1.3 })}
          </View>
          <View style={{ flexDirection: 'row', gap: 4, height: 58 }}>
            <View style={{ flex: 1.2 }} />
            {arrow(true, by('arrebatamiento'))}
            <View style={{ flex: 1.6 }} />
            {arrow(false, by('venida'))}
            <View style={{ flex: 1.6 }} />
            <View style={{ flex: 1.1 }} />
            <View style={{ flex: 1.3, alignItems: 'center' }}><View style={{ width: 4, flex: 1, backgroundColor: by('nuevo').color, borderRadius: 2 }} /></View>
          </View>
          <View style={{ flexDirection: 'row', gap: 4, minHeight: 72 }}>
            {block(by('iglesia'), { flex: 1.2 })}
            <View style={{ flex: 0.8 }} />
            {block(by('tribulacion'), { flex: 1.6 })}
            <View style={{ flex: 0.8 }} />
            {block(by('milenio'), { flex: 1.6 })}
            {block(by('trono'), { flex: 1.1 })}
            {block(by('nuevo'), { flex: 1.3 })}
          </View>
          <Text style={{ fontSize: 12, fontWeight: '800', color: colors.greenText }}>{tx('EN LA TIERRA')}</Text>
        </View>
        <View style={{ padding: 14, borderRadius: 14, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: e.color }} />
            <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.text }}>{L(e.name)}</Text>
          </View>
          <Text style={{ fontSize: 13, color: colors.muted }}>{L(e.when)}</Text>
          <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>{L(e.text)}</Text>
          <View style={{ flexDirection: 'row' }}><RefChip r={e.ref} strong /></View>
        </View>
        <View style={{ gap: 6 }}>
          {ULTIMOS.map((x, i) => (
            <Pressable key={x.key} onPress={() => setEt(x.key)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12,
              backgroundColor: et === x.key ? colors.bgSoft : colors.bg, borderWidth: 1, borderColor: colors.border }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: x.color, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>{i + 1}</Text></View>
              <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: colors.text }}>{L(x.name)}</Text>
              <Text style={{ fontSize: 12, color: colors.muted }} numberOfLines={1}>{L(x.when)}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
