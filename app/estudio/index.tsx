// Ayudas de estudio: la Biblia en mapas, viajes, una línea de tiempo y el árbol de las familias.
import React from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Fuentes } from '@/components/AyudasUi';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

type Tile = { icon: React.ComponentProps<typeof Feather>['name']; color: string; soft: string; title: string; text: string; go?: string };

export default function AyudasEstudio() {
  const { width } = useWindowDimensions();
  const cols = width >= 900 ? 3 : width >= 560 ? 2 : 1;
  const listos: Tile[] = [
    { icon: 'map', color: colors.green, soft: colors.greenSoft, title: tx('Mapa bíblico'), text: tx('Más de 1.200 lugares de la Biblia. Tocá uno y mirá dónde aparece.'), go: '/estudio/mapa' },
    { icon: 'navigation', color: colors.blue, soft: colors.blueSoft, title: tx('Viajes'), text: tx('Abraham, el éxodo, la vida de Jesús y los viajes de Pablo, paso a paso en el mapa.'), go: '/estudio/viajes' },
    { icon: 'clock', color: colors.violet, soft: colors.violetSoft, title: tx('Línea de tiempo'), text: tx('Desde la creación hasta la iglesia primitiva: 500 hechos en orden, por épocas.'), go: '/estudio/linea' },
    { icon: 'users', color: colors.pink, soft: colors.pinkSoft, title: tx('Árbol genealógico'), text: tx('Padres, hijos y hermanos de más de 3.000 personas, y el linaje de Jesús.'), go: '/estudio/familia' },
  ];
  const pronto: Tile[] = [
    { icon: 'award', color: colors.amber, soft: colors.amberSoft, title: tx('Reyes y profetas'), text: tx('Quién reinaba cuando hablaba cada profeta.') },
    { icon: 'home', color: colors.amber, soft: colors.amberSoft, title: tx('El tabernáculo y el templo'), text: tx('Cada parte, qué era y cómo señala a Cristo.') },
    { icon: 'calendar', color: colors.amber, soft: colors.amberSoft, title: tx('Las fiestas de Israel'), text: tx('Las siete fiestas y su cumplimiento en Cristo.') },
    { icon: 'star', color: colors.amber, soft: colors.amberSoft, title: tx('Milagros y parábolas'), text: tx('Todos los milagros y parábolas de Jesús, con sus citas.') },
    { icon: 'sunrise', color: colors.amber, soft: colors.amberSoft, title: tx('Profecía y los últimos tiempos'), text: tx('Las 70 semanas de Daniel, el arrebatamiento y el milenio.') },
  ];
  const card = (t: Tile, ready: boolean) => (
    <Pressable key={t.title} disabled={!ready} onPress={() => t.go && router.push(t.go as never)} accessibilityRole="button"
      style={({ pressed }) => ({ width: cols === 1 ? '100%' : `${(100 - 2 * (cols - 1)) / cols - 0.5}%` as `${number}%`, minHeight: 120, padding: 16, borderRadius: 16,
        borderWidth: 1, borderColor: colors.border, backgroundColor: pressed ? colors.bgSoft : colors.bg, gap: 8, opacity: ready ? 1 : 0.75 })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name={t.icon} size={20} color={t.color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{t.title}</Text>
          {ready ? null : <Text style={{ fontSize: 12, fontWeight: '800', color: colors.amberText }}>{tx('Próximamente')}</Text>}
        </View>
        {ready ? <Feather name="chevron-right" size={20} color={colors.muted} /> : null}
      </View>
      <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>{t.text}</Text>
    </Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('Ayudas de estudio')} subtitle={tx('La Biblia en mapas, fechas y familias')} back />
      <Screen>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'flex-start' }}>{listos.map((t) => card(t, true))}</View>
        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text, marginTop: 8 }}>{tx('Lo que viene')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'flex-start' }}>{pronto.map((t) => card(t, false))}</View>
        <Fuentes />
      </Screen>
    </View>
  );
}
