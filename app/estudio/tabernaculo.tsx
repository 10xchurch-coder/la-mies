// El tabernáculo visto desde arriba: tocar cada parte muestra qué era y cómo señala a Cristo.
// El dibujo no está a escala (la tienda se agranda para que se vea todo).
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Svg, { G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { Header } from '@/components/Screen';
import { RefChip } from '@/components/AyudasUi';
import { L, TABERNACULO, TEMPLO } from '@/lib/ayudasDatos';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

export default function Tabernaculo() {
  const { width } = useWindowDimensions();
  const [pick, setPick] = useState('puerta');
  const W = Math.min(width - 24, 900);
  const s = W / 100;
  const p = TABERNACULO.find((x) => x.key === pick)!;
  const order = TABERNACULO.map((x) => x.key);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('El tabernáculo')} subtitle={tx('Cada parte señala a Cristo')} back />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 14, alignItems: 'center', paddingBottom: 40 }}>
        <Text style={{ fontSize: 14, color: colors.muted, maxWidth: 820, lineHeight: 20 }}>
          {tx('Visto desde arriba. Se entraba por el oriente (a la derecha) y se avanzaba hacia la presencia de Dios. Tocá cada parte, o seguí el camino con "Siguiente".')}
        </Text>
        <View style={{ borderRadius: 14, overflow: 'hidden', backgroundColor: '#E9DFC9' }}>
          <Svg width={W} height={W / 2}>
            {/* el atrio: cortinas de lino blanco */}
            <Rect x={1} y={1} width={W - 2} height={W / 2 - 2} fill="#F2EBDD" stroke="#FFFFFF" strokeWidth={4} />
            {/* la tienda */}
            <Rect x={8 * s} y={7 * s} width={37 * s} height={36 * s} fill="#D9C7A6" stroke="#8A6D1F" strokeWidth={1.5} />
            <Rect x={8 * s} y={7 * s} width={14 * s} height={36 * s} fill="#CDB58A" />
            <SvgText x={15 * s} y={10.5 * s} fontSize={Math.max(9, 1.9 * s)} fontWeight="bold" fill="#5B4512" textAnchor="middle">{tx('Lugar Santísimo')}</SvgText>
            <SvgText x={34 * s} y={10.5 * s} fontSize={Math.max(9, 1.9 * s)} fontWeight="bold" fill="#5B4512" textAnchor="middle">{tx('Lugar Santo')}</SvgText>
            <SvgText x={70 * s} y={5 * s} fontSize={Math.max(9, 1.9 * s)} fontWeight="bold" fill="#5B4512" textAnchor="middle">{tx('El atrio')}</SvgText>
            {/* el camino */}
            <Line x1={97 * s} y1={25 * s} x2={16 * s} y2={25 * s} stroke="#8A6D1F" strokeWidth={1.2} strokeDasharray="4 4" opacity={0.6} />
            {TABERNACULO.map((x, i) => {
              const on = x.key === pick;
              return (
                <G key={x.key} onPress={() => setPick(x.key)}>
                  <Rect x={x.x * s} y={x.y * s} width={x.w * s} height={x.h * s} rx={4} fill={x.color} stroke={on ? '#000' : '#fff'} strokeWidth={on ? 3 : 1.5} />
                  <SvgText x={(x.x + x.w / 2) * s} y={(x.y + x.h / 2) * s + 4} fontSize={Math.max(10, 2.2 * s)} fontWeight="bold" fill="#fff" textAnchor="middle">{i + 1}</SvgText>
                </G>
              );
            })}
          </Svg>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', maxWidth: 900 }}>
          {TABERNACULO.map((x, i) => (
            <Pressable key={x.key} onPress={() => setPick(x.key)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999,
              backgroundColor: x.key === pick ? x.color : colors.bg, borderWidth: 1, borderColor: x.key === pick ? x.color : colors.border }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: x.key === pick ? '#fff' : colors.text }}>{i + 1}. {L(x.name)}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ width: '100%', maxWidth: 820, padding: 16, borderRadius: 16, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: p.color, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>{order.indexOf(p.key) + 1}</Text>
            </View>
            <Text style={{ flex: 1, fontSize: 20, fontWeight: '800', color: colors.text }}>{L(p.name)}</Text>
            <RefChip r={p.ref} />
          </View>
          <Text style={{ fontSize: 16, color: colors.text, lineHeight: 23 }}>{L(p.que)}</Text>
          <View style={{ gap: 6, padding: 12, borderRadius: 12, backgroundColor: colors.pinkSoft }}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: colors.pinkText }}>{tx('CÓMO SEÑALA A CRISTO')}</Text>
            <Text style={{ fontSize: 16, color: colors.text, lineHeight: 23 }}>{L(p.cristo)}</Text>
            <View style={{ flexDirection: 'row' }}><RefChip r={p.cristoRef} strong /></View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Pressable disabled={order.indexOf(pick) === 0} onPress={() => setPick(order[order.indexOf(pick) - 1])} style={{ opacity: order.indexOf(pick) === 0 ? 0.3 : 1, padding: 8 }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.blueText }}>{tx('‹ Anterior')}</Text>
            </Pressable>
            <Pressable disabled={order.indexOf(pick) === order.length - 1} onPress={() => setPick(order[order.indexOf(pick) + 1])} style={{ opacity: order.indexOf(pick) === order.length - 1 ? 0.3 : 1, padding: 8 }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.blueText }}>{tx('Siguiente ›')}</Text>
            </Pressable>
          </View>
        </View>
        <View style={{ width: '100%', maxWidth: 820, padding: 16, borderRadius: 16, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, gap: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{tx('Y el templo')}</Text>
          <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>{L(TEMPLO)}</Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}><RefChip r="10.6.1-2" /><RefChip r="57.9.11-12" /></View>
        </View>
        <Text style={{ fontSize: 11, color: colors.muted, maxWidth: 820 }}>{tx('El dibujo no está a escala: el atrio medía 100 × 50 codos y la tienda 30 × 10 (Éxodo 26–27).')}</Text>
      </ScrollView>
    </View>
  );
}
