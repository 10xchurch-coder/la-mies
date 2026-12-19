// Las fiestas de Israel (Levítico 23) en el año judío, y su cumplimiento en Cristo:
// las de primavera ya se cumplieron en su primera venida; las de otoño señalan lo que viene.
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Header } from '@/components/Screen';
import { RefChip } from '@/components/AyudasUi';
import { FIESTAS, FIESTAS_NOTA, L } from '@/lib/ayudasDatos';
import { colors } from '@/theme';
import { getLang, tx } from '@/lib/i18n';

// i18n-skip-next
const MESES = ['Nisán', 'Iyar', 'Siván', 'Tamuz', 'Av', 'Elul', 'Tisri', 'Hesván', 'Quisleu', 'Tebet', 'Sebat', 'Adar'];
// i18n-skip-next
const MESES_EN = ['Nisan', 'Iyar', 'Sivan', 'Tammuz', 'Av', 'Elul', 'Tishri', 'Heshvan', 'Chislev', 'Tebeth', 'Shebat', 'Adar'];

export default function Fiestas() {
  const [pick, setPick] = useState(0);
  const en = getLang() === 'en';
  const f = FIESTAS[pick];
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('Las fiestas de Israel')} subtitle={tx('Levítico 23: sombra de Cristo')} back />
      <ScrollView contentContainerStyle={{ padding: 14, gap: 14, maxWidth: 860, width: '100%', alignSelf: 'center', paddingBottom: 40 }}>
        <View style={{ padding: 14, borderRadius: 14, backgroundColor: colors.amberSoft }}>
          <Text style={{ fontSize: 15, color: colors.amberText, lineHeight: 22 }}>{L(FIESTAS_NOTA)}</Text>
        </View>
        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{tx('El año judío')}</Text>
        <View style={{ flexDirection: 'row', borderRadius: 12, overflow: 'hidden' }}>
          {MESES.map((m, i) => {
            const here = FIESTAS.map((x, k) => ({ x, k })).filter(({ x }) => x.mes === i + 1);
            return (
              <View key={m} style={{ flex: 1, minHeight: 92, backgroundColor: i < 6 ? '#E4F1E8' : '#F7EBDD', borderRightWidth: 1, borderRightColor: '#fff', alignItems: 'center', paddingVertical: 6, gap: 4 }}>
                <Text style={{ fontSize: 10, fontWeight: '800', color: colors.muted }} numberOfLines={1}>{(en ? MESES_EN : MESES)[i]}</Text>
                {here.map(({ x, k }) => (
                  <Pressable key={k} onPress={() => setPick(k)} accessibilityLabel={L(x.name)}
                    style={{ width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
                      backgroundColor: x.cumplida ? colors.green : colors.amber, borderWidth: k === pick ? 3 : 0, borderColor: '#000' }}>
                    <Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>{k + 1}</Text>
                  </Pressable>
                ))}
              </View>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: colors.green }} /><Text style={{ fontSize: 13 }}>{tx('Primavera: cumplidas en su primera venida')}</Text></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: colors.amber }} /><Text style={{ fontSize: 13 }}>{tx('Otoño: señalan lo que viene')}</Text></View>
        </View>
        {FIESTAS.map((x, k) => {
          const on = k === pick;
          return (
            <Pressable key={k} onPress={() => setPick(k)} style={{ padding: 14, borderRadius: 14, backgroundColor: colors.bg, borderWidth: on ? 2 : 1, borderColor: on ? (x.cumplida ? colors.green : colors.amber) : colors.border, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: x.cumplida ? colors.green : colors.amber, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: '#fff', fontWeight: '800' }}>{k + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{L(x.name)}</Text>
                  <Text style={{ fontSize: 13, color: colors.muted }}>{L(x.fecha)}</Text>
                </View>
                <RefChip r={x.ref} />
              </View>
              {on ? (
                <View style={{ gap: 8 }}>
                  <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>{L(x.que)}</Text>
                  <View style={{ gap: 6, padding: 12, borderRadius: 12, backgroundColor: x.cumplida ? colors.greenSoft : colors.amberSoft }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: x.cumplida ? colors.greenText : colors.amberText }}>{x.cumplida ? tx('CUMPLIDA EN CRISTO') : tx('LO QUE SEÑALA')}</Text>
                    <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>{L(x.cristo)}</Text>
                    <View style={{ flexDirection: 'row' }}><RefChip r={x.cristoRef} strong /></View>
                  </View>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
