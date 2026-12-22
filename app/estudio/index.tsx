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
    { icon: 'globe', color: colors.red, soft: colors.redSoft, title: tx('Atlas bíblico'), text: tx('Elegí una época y mirá qué reinos e imperios gobernaban: Egipto, Asiria, Babilonia, Persia, Grecia y Roma.'), go: '/estudio/atlas' },
    { icon: 'navigation', color: colors.blue, soft: colors.blueSoft, title: tx('Viajes'), text: tx('Abraham, Jacob, el éxodo, Jonás, el regreso de Babilonia, la vida de Jesús y los viajes de Pablo, por los caminos de la época.'), go: '/estudio/viajes' },
    { icon: 'clock', color: colors.violet, soft: colors.violetSoft, title: tx('Línea de tiempo'), text: tx('Horizontal o en lista: épocas, hechos y cuánto vivió cada uno, para ver quién vivió al mismo tiempo que quién.'), go: '/estudio/linea' },
    { icon: 'users', color: colors.pink, soft: colors.pinkSoft, title: tx('Árbol genealógico'), text: tx('Padres, hijos y hermanos de más de 3.000 personas, y el linaje de Jesús.'), go: '/estudio/familia' },
  ];
  const mas: Tile[] = [
    { icon: 'maximize', color: colors.green, soft: colors.greenSoft, title: tx('Tamaño real'), text: tx('El arca de Noé, Goliat, el templo y más, al lado de cosas de hoy.'), go: '/estudio/tamanos' },
    { icon: 'award', color: colors.amber, soft: colors.amberSoft, title: tx('Reyes y profetas'), text: tx('Quién reinaba cuando hablaba cada profeta.'), go: '/estudio/reyes' },
    { icon: 'home', color: colors.orange, soft: colors.amberSoft, title: tx('El tabernáculo'), text: tx('En 3D, cómo se armaba, cada pieza dibujada y el campamento de Israel.'), go: '/estudio/tabernaculo' },
    { icon: 'columns', color: colors.amber, soft: colors.amberSoft, title: tx('Los templos'), text: tx('El templo de Salomón y el que conoció Jesús, en 3D, parte por parte.'), go: '/estudio/templos' },
    { icon: 'map-pin', color: colors.red, soft: colors.redSoft, title: tx('Recorridos'), text: tx('La última semana de Jesús en Jerusalén (antes y hoy), Galilea y la Navidad, parada por parada y con voz.'), go: '/estudio/recorridos' },
    { icon: 'calendar', color: colors.teal, soft: colors.tealSoft, title: tx('Las fiestas de Israel'), text: tx('Las siete fiestas y su cumplimiento en Cristo.'), go: '/estudio/fiestas' },
    { icon: 'star', color: colors.green, soft: colors.greenSoft, title: tx('Milagros y parábolas'), text: tx('Todos los milagros y parábolas de Jesús, con sus citas.'), go: '/estudio/milagros' },
    { icon: 'sunrise', color: colors.red, soft: colors.redSoft, title: tx('Profecía y los últimos tiempos'), text: tx('Las 70 semanas de Daniel, el arrebatamiento y el milenio.'), go: '/estudio/profecia' },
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
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'flex-start' }}>{mas.map((t) => card(t, true))}</View>
        <Fuentes />
      </Screen>
    </View>
  );
}
