// Dibujos dentro del comentario: un mapa chico con los lugares del capítulo (o del libro, en la introducción),
// en qué época de la historia de la Biblia pasa, y las ayudas de estudio que tienen que ver (viajes, tabernáculo, fiestas…).
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { MapView, Marker } from '@/components/map';
import { EPOCAS, VIAJES, fitRegion, loadLugares, loadNames, lugarNombre, type Lugar } from '@/lib/ayudas';
import { fondoProps, useMapaFondo } from '@/lib/mapaFondo';
import { useFeatures } from '@/lib/useFeatures';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

type IconName = React.ComponentProps<typeof Feather>['name'];

/** La época de la historia bíblica en que pasa un capítulo (aproximada, para ubicarse). */
export function epocaDeCapitulo(book: number, chapter: number): string {
  if (book === 0) return chapter <= 11 ? 'comienzos' : 'patriarcas';
  if (book <= 4) return 'exodo';
  if (book <= 7) return 'jueces';
  if (book === 8) return chapter <= 7 ? 'jueces' : 'reino';
  if (book === 9 || book === 12) return 'reino';
  if (book === 10) return chapter <= 11 ? 'reino' : 'dividido';
  if (book === 11) return 'dividido';
  if (book === 13) return chapter <= 9 ? 'reino' : 'dividido';
  if (book <= 16) return 'exilio';
  if (book === 17) return 'patriarcas';
  if (book <= 21) return 'reino';
  if (book <= 23) return 'dividido';
  if (book <= 26) return 'exilio';
  if (book <= 35) return 'dividido';
  if (book <= 38) return 'exilio';
  if (book <= 42) return 'jesus';
  return 'iglesia';
}

const PABLO: Record<string, [number, number]> = { p1: [13, 14], p2: [15, 18], p3: [18, 21], p4: [27, 28] };

type Ayuda = { key: string; icon: IconName; color: string; title: string; go: string };

/** Las ayudas de estudio que tienen que ver con este capítulo (o con el libro). */
function ayudasDe(book: number, chapter: number, whole: boolean): Ayuda[] {
  const out: Ayuda[] = [];
  const inCh = (b: number, a: number, z: number) => book === b && (whole || (chapter >= a && chapter <= z));
  for (const v of VIAJES) {
    const p = PABLO[v.key];
    const hit = p ? inCh(43, p[0], p[1])
      : v.key === 'jesus' ? book >= 39 && book <= 42
      : (v.paradas ?? []).some((x) => { const [b, c] = x.ref.split('.').map(Number); return b === book && (whole || c === chapter); });
    if (hit) out.push({ key: `v-${v.key}`, icon: 'navigation', color: v.color, title: v.name, go: `/estudio/viajes?viaje=${v.key}` });
  }
  if (inCh(1, 25, 40) || inCh(57, 8, 10)) out.push({ key: 'tab', icon: 'home', color: colors.orange, title: tx('El tabernáculo'), go: '/estudio/tabernaculo' });
  if (inCh(2, 23, 23) || inCh(3, 28, 29) || inCh(4, 16, 16)) out.push({ key: 'fie', icon: 'calendar', color: colors.teal, title: tx('Las fiestas de Israel'), go: '/estudio/fiestas' });
  if ((book >= 10 && book <= 13) || (book >= 22 && book <= 38 && book !== 24)) out.push({ key: 'rey', icon: 'award', color: colors.amber, title: tx('Reyes y profetas'), go: '/estudio/reyes' });
  if (inCh(0, 4, 5) || inCh(0, 10, 11) || inCh(0, 25, 25) || inCh(0, 36, 36) || inCh(12, 1, 9) || inCh(39, 1, 1) || inCh(41, 3, 3) || inCh(7, 4, 4))
    out.push({ key: 'fam', icon: 'users', color: colors.pink, title: tx('Árbol genealógico'), go: '/estudio/familia' });
  if (book >= 39 && book <= 42) out.push({ key: 'mil', icon: 'star', color: colors.green, title: tx('Milagros y parábolas'), go: '/estudio/milagros' });
  if (book === 26 || book === 65 || inCh(39, 24, 25) || inCh(40, 13, 13) || inCh(41, 21, 21) || inCh(51, 4, 5) || inCh(52, 2, 2))
    out.push({ key: 'pro', icon: 'sunrise', color: colors.red, title: tx('Profecía y los últimos tiempos'), go: '/estudio/profecia' });
  return out;
}

export function CommentaryHelps({ book, chapter, whole }: { book: number; chapter: number; whole: boolean }) {
  const { on } = useFeatures();
  const allowed = on('biblia_ayudas');
  const [lugares, setLugares] = useState<Lugar[] | null>(null);
  const [, setNames] = useState(0);
  const [fondo] = useMapaFondo();
  const [boxW, setBoxW] = useState(0); // el mapa se dibuja cuando ya se sabe el tamaño (si no, en la web queda muy lejos)
  useEffect(() => {
    if (!allowed) return;
    loadNames().then(() => setNames((n) => n + 1)).catch(() => {});
    loadLugares().then((d) => d && setLugares(d)).catch(() => {});
  }, [allowed]);

  // Los lugares que se nombran en este capítulo (o en el libro): los más nombrados primero, hasta 25.
  const pins = useMemo(() => {
    if (!lugares) return [];
    const pre = whole ? `${book}.` : `${book}.${chapter}.`;
    return lugares.map((l, i) => ({ l, i, n: l.r.filter((r) => r.startsWith(pre)).length }))
      .filter((x) => x.n > 0).sort((a, b) => b.n - a.n || b.l.n - a.l.n).slice(0, 25);
  }, [lugares, book, chapter, whole]);
  // El mapa es ancho y bajo: el encuadre se calcula sobre los lugares (sin cuadrarlo), así quedan cerca.
  const region = useMemo(() => (pins.length ? fitRegion(pins.map((x) => [x.l.la, x.l.lo])) : null), [pins]);

  if (!allowed) return null;
  const era = EPOCAS.find((e) => e.key === epocaDeCapitulo(book, chapter)) ?? EPOCAS[0];
  const ayudas = ayudasDe(book, chapter, whole);

  return (
    <View style={{ gap: 14 }}>
      {pins.length && region ? (
        <View style={{ gap: 6 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted }}>{whole ? tx('LOS LUGARES DE ESTE LIBRO') : tx('LOS LUGARES DE ESTE CAPÍTULO')}</Text>
          <View onLayout={(e) => setBoxW(Math.round(e.nativeEvent.layout.width))} style={{ height: 230, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.mapBg, borderWidth: 1, borderColor: colors.border }}>
            {boxW > 0 ? <MapView key={`${book}-${chapter}-${whole}-${boxW}`} style={{ flex: 1 }} region={region} scrollEnabled={false} zoomEnabled={false} toolbarEnabled={false} {...fondoProps(fondo)}>
              {pins.map(({ l, i }, k) => (
                <Marker key={i} coordinate={{ latitude: l.la, longitude: l.lo }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}
                  onPress={() => router.push(`/estudio/mapa?lugar=${i}` as never)}>
                  <View style={{ alignItems: 'center' }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: '#fff', backgroundColor: l.t === 'water' ? colors.blue : l.t === 'mountain' ? colors.amber : colors.green }} />
                    {k < 10 ? <Text style={{ marginTop: 1, fontSize: 10, fontWeight: '800', color: '#1A1D1A', backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 3, borderRadius: 3 }}>{lugarNombre(i, l)}</Text> : null}
                  </View>
                </Marker>
              ))}
            </MapView> : null}
          </View>
          <Pressable onPress={() => router.push(`/estudio/mapa?libro=${book}` as never)} accessibilityRole="link" hitSlop={6}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: colors.blueText }}>{tx('Abrir en el mapa grande')}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* En qué época pasa: la línea de las épocas con la de este capítulo marcada. */}
      <Pressable onPress={() => router.push('/estudio/linea' as never)} accessibilityRole="button" accessibilityLabel={tx('Época: {name}', { name: era.name })} style={{ gap: 6 }}>
        <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted }}>{tx('EN LA HISTORIA DE LA BIBLIA')}</Text>
        <View style={{ flexDirection: 'row', gap: 2, height: 14 }}>
          {EPOCAS.map((e) => <View key={e.key} style={{ flex: 1, borderRadius: 3, backgroundColor: e.color, opacity: e.key === era.key ? 1 : 0.25 }} />)}
        </View>
        <Text style={{ fontSize: 14, color: colors.text }}><Text style={{ fontWeight: '800', color: era.color }}>{era.name}</Text>{' · '}{era.about}</Text>
      </Pressable>

      {ayudas.length ? (
        <View style={{ gap: 6 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted }}>{tx('PARA VER MÁS')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {ayudas.map((a) => (
              <Pressable key={a.key} onPress={() => router.push(a.go as never)} accessibilityRole="button"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg }}>
                <View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: a.color, alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name={a.icon} size={14} color="#fff" />
                </View>
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{a.title}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
