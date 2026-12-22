// Los templos en 3D: el de Salomón (1 Reyes 6–7) y el de Herodes, el que conoció Jesús.
// Tocá un número o una parte para ver qué era, sus medidas y dónde aparece en la Biblia.
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { RefChip } from '@/components/AyudasUi';
import { IsoScene, type Shape } from '@/components/Iso';
import { L } from '@/lib/ayudasDatos';
import { HERODES, SALOMON, type Parte } from '@/lib/santuarios';
import { HER_PINS, SAL_PINS, herodes, salomon } from '@/lib/santuarioModelos';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

type Cual = 'salomon' | 'herodes';
const COLS = ['#1F5FA8', '#B5651D', '#7C2D3A', '#2F8F5B', '#C9A227', '#6D4BC3', '#0F7F87', '#C2387A', '#B3261E', '#555555'];

export default function Templos() {
  const { width, height } = useWindowDimensions();
  const W = Math.min(width - 24, 980);
  const [cual, setCual] = useState<Cual>('salomon');
  const [cut, setCut] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const partes: Parte[] = cual === 'salomon' ? SALOMON : HERODES;
  const pins = cual === 'salomon' ? SAL_PINS : HER_PINS;
  const DENTRO = cual === 'salomon' ? ['santisimo', 'santo'] : [];
  const elegir = (k: string) => { setPick(k); if (DENTRO.includes(k)) setCut(true); };

  const shapes = useMemo<Shape[]>(() => {
    const s = (cual === 'salomon' ? salomon : herodes)({ cut, sel: pick, pick: elegir });
    partes.forEach((p, i) => pins[p.key] && s.push({ k: 'pin', key: `pin-${p.key}`, at: pins[p.key], n: p.n, c: COLS[i % COLS.length], sel: pick === p.key, onPress: () => elegir(p.key) }));
    return s;
  }, [cual, cut, pick]); // eslint-disable-line react-hooks/exhaustive-deps

  const parte = partes.find((p) => p.key === pick) ?? null;
  const chip = (on: boolean, label: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: on }}
      style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: on ? colors.green : colors.bg, borderWidth: 1, borderColor: on ? colors.green : colors.border }}>
      <Text style={{ fontSize: 14, fontWeight: '800', color: on ? '#fff' : colors.text }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('Los templos')} subtitle={tx('El de Salomón y el que conoció Jesús')} back />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 14, alignItems: 'center', paddingBottom: 40 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
          {chip(cual === 'salomon', tx('Templo de Salomón'), () => { setCual('salomon'); setPick(null); setCut(false); })}
          {chip(cual === 'herodes', tx('Templo de Herodes'), () => { setCual('herodes'); setPick(null); setCut(false); })}
        </View>
        <Text style={{ fontSize: 14, color: colors.muted, maxWidth: 820, lineHeight: 20 }}>
          {cual === 'salomon'
            ? tx('Hacia el 960 a. C. Salomón lo edificó en siete años en el monte Moriah, donde Abraham había ofrecido a Isaac (2 Crónicas 3:1). Babilonia lo destruyó en el 586 a. C.')
            : tx('El templo que reconstruyó Zorobabel, agrandado por Herodes desde el 20 a. C. Jesús enseñó en sus atrios. Roma lo destruyó en el año 70; hoy queda la explanada y el Muro Occidental.')}
        </Text>
        <Pressable onPress={() => setCut(!cut)} accessibilityRole="switch" accessibilityState={{ checked: cut }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, backgroundColor: cut ? colors.amberSoft : colors.bg, borderWidth: 1, borderColor: cut ? colors.amber : colors.border }}>
          <Feather name={cut ? 'check-square' : 'square'} size={15} color={cut ? colors.amberText : colors.muted} />
          <Text style={{ fontSize: 13, fontWeight: '800', color: cut ? colors.amberText : colors.text }}>{cual === 'salomon' ? tx('Ver por dentro') : tx('Muros bajos')}</Text>
        </Pressable>
        <View style={{ borderRadius: 16, overflow: 'hidden', backgroundColor: '#EFE6D2', alignItems: 'center' }}>
          <IsoScene shapes={shapes} width={W} maxHeight={Math.max(320, height * 0.58)} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', maxWidth: 900 }}>
          {partes.map((p, i) => (
            <Pressable key={p.key} onPress={() => elegir(p.key)} style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: p.key === pick ? COLS[i % COLS.length] : colors.bg, borderWidth: 1, borderColor: p.key === pick ? COLS[i % COLS.length] : colors.border }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: p.key === pick ? '#fff' : colors.text }}>{p.n}. {L(p.name)}</Text>
            </Pressable>
          ))}
        </View>
        {parte ? (
          <View style={{ width: '100%', maxWidth: 820, padding: 16, borderRadius: 16, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ flex: 1, fontSize: 20, fontWeight: '800', color: colors.text }}>{L(parte.name)}</Text>
              <RefChip r={parte.ref} strong />
            </View>
            <Text style={{ fontSize: 16, color: colors.text, lineHeight: 23 }}>{L(parte.que)}</Text>
            {parte.medidas ? (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                <Feather name="maximize-2" size={16} color={colors.amberText} style={{ marginTop: 3 }} />
                <Text style={{ flex: 1, fontSize: 15, color: colors.text, lineHeight: 22 }}>{L(parte.medidas)}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        <Pressable onPress={() => router.push({ pathname: '/estudio/recorridos', params: { r: 'semana' } } as never)} accessibilityRole="button"
          style={{ width: '100%', maxWidth: 820, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, borderRadius: 16, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }}>
          <Feather name="map-pin" size={22} color={colors.red} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{tx('Jerusalén, antes y hoy')}</Text>
            <Text style={{ fontSize: 14, color: colors.muted }}>{tx('Recorré la última semana de Jesús en el mapa, con la ciudad de su tiempo y la foto de hoy.')}</Text>
          </View>
          <Feather name="chevron-right" size={20} color={colors.muted} />
        </Pressable>
        <Text style={{ fontSize: 11, color: colors.muted, maxWidth: 820, lineHeight: 16 }}>
          {cual === 'salomon'
            ? tx('Según 1 Reyes 6–7 y 2 Crónicas 3–4 (1 codo ≈ 45 cm). La Biblia no da el tamaño de los atrios ni todos los detalles; el dibujo es una reconstrucción aproximada.')
            : tx('Reconstrucción aproximada según la arqueología y los escritores de la época (Josefo y la Misná). Medidas en metros; la explanada medía unos 480 × 300 m.')}
        </Text>
      </ScrollView>
    </View>
  );
}
