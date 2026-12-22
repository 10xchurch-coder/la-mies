// Atlas bíblico: elegí una época y mirá en el mapa qué reinos e imperios gobernaban, y qué pasó en la Biblia en ese tiempo.
// Los reinos (src/data/atlas.json, armado por scripts/atlas-build.py) están dibujados a mano y son aproximados.
// Los hechos de cada época salen de la línea de tiempo (eventos.json) que ya usa la app.
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { MapView, Marker, Polygon, type Region } from '@/components/map';
import { FondoChips, RefChip } from '@/components/AyudasUi';
import { anio, eventoNombre, loadEventos, loadLugares, loadNames, lugarNombre, type Evento, type Lugar } from '@/lib/ayudas';
import { fondoProps, useMapaFondo } from '@/lib/mapaFondo';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';
import ATLAS from '@/data/atlas.json';

type Reino = { key: string; name: string; color: string; about: string; parts: [number, number][][]; label?: [number, number] };
type Epoca = { key: string; name: string; year: number; desde: number; hasta: number; about: string; refs: string[]; view: [number, number, number, number]; viajes?: boolean; reinos: Reino[] };
const EPOCAS = ATLAS as unknown as Epoca[];

const regionOf = (e: Epoca): Region => ({ latitude: e.view[0], longitude: e.view[1], latitudeDelta: e.view[2], longitudeDelta: e.view[3] });
const fill = (hex: string, a: number) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
/** En el mapa, el nombre sin lo que va entre paréntesis. */
const shortName = (n: string) => n.replace(/\s*\(.*\)\s*$/, '');
const anioCorto = (y: number) => (y < 0 ? tx('{n} a. C.', { n: -y }) : tx('{n} d. C.', { n: y }));

export default function Atlas() {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [fondo, setFondo] = useMapaFondo();
  const { epoca } = useLocalSearchParams<{ epoca?: string }>();
  const [i, setI] = useState(() => Math.max(0, EPOCAS.findIndex((e) => e.key === epoca)));
  const ep = EPOCAS[i];
  const [region, setRegion] = useState<Region>(regionOf(EPOCAS[Math.max(0, EPOCAS.findIndex((e) => e.key === epoca))]));
  const [pick, setPick] = useState<string | null>(null);
  const [evPick, setEvPick] = useState<number | null>(null);
  const [lug, setLug] = useState<Lugar[] | null>(null);
  const [ev, setEv] = useState<{ e: Evento[]; orden: number[] } | null>(null);
  const [, setNames] = useState(0);

  useEffect(() => {
    loadNames().then(() => setNames((n) => n + 1)).catch(() => {});
    loadLugares().then((d) => d && setLug(d)).catch(() => {});
    loadEventos().then((d) => d && setEv(d)).catch(() => {});
  }, []);
  useEffect(() => { setRegion(regionOf(ep)); setPick(null); setEvPick(null); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  // Los hechos de esta época que tienen lugar en el mapa (uno por lugar, el primero).
  const hechos = useMemo(() => {
    if (!ev || !lug) return [] as { k: number; e: Evento; l: Lugar; li: number }[];
    const seen = new Set<number>();
    const out: { k: number; e: Evento; l: Lugar; li: number }[] = [];
    for (const k of ev.orden) {
      const e = ev.e[k];
      if (e.y == null || e.y < ep.desde || e.y >= ep.hasta) continue;
      const li = e.l.find((x) => lug[x]);
      if (li == null || seen.has(li)) continue;
      seen.add(li);
      out.push({ k, e, l: lug[li], li });
    }
    return out.slice(0, 40);
  }, [ev, lug, ep]);

  const reino = ep.reinos.find((r) => r.key + r.name === pick) ?? null;
  const hecho = evPick != null ? hechos.find((h) => h.k === evPick) ?? null : null;

  const map = (
    <View style={{ flex: 1, minHeight: 300, borderRadius: wide ? 16 : 0, overflow: 'hidden', backgroundColor: colors.mapBg }}>
      <MapView style={{ flex: 1 }} region={region} onRegionChangeComplete={setRegion} {...fondoProps(fondo)}>
        {ep.reinos.flatMap((r) => r.parts.map((p, n) => (
          <Polygon key={`${ep.key}-${r.key}-${r.name}-${n}`} coordinates={p.map(([la, lo]) => ({ latitude: la, longitude: lo }))}
            strokeColor={r.color} strokeWidth={pick === r.key + r.name ? 3 : 1.5} fillColor={fill(r.color, pick === r.key + r.name ? 0.5 : 0.32)}
            tappable onPress={() => { setPick(r.key + r.name); setEvPick(null); }} />
        )))}
        {ep.reinos.filter((r) => r.label).map((r) => (
          <Marker key={`l-${ep.key}-${r.key}-${r.name}`} coordinate={{ latitude: r.label![0], longitude: r.label![1] }} anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={false} onPress={() => { setPick(r.key + r.name); setEvPick(null); }}>
            <Text numberOfLines={1} style={{ width: Math.round(shortName(tx(r.name)).length * 7.4) + 12, textAlign: 'center', fontSize: 12, fontWeight: '900', color: '#1A1D1A', backgroundColor: 'rgba(255,255,255,0.8)', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5, overflow: 'hidden' }}>{shortName(tx(r.name))}</Text>
          </Marker>
        ))}
        {hechos.map((h) => (
          <Marker key={`e-${ep.key}-${h.k}-${h.k === evPick}`} coordinate={{ latitude: h.l.la, longitude: h.l.lo }} anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={false} zIndex={h.k === evPick ? 10 : 2} onPress={() => { setEvPick(h.k); setPick(null); }}>
            <View style={{ width: h.k === evPick ? 18 : 12, height: h.k === evPick ? 18 : 12, borderRadius: 9, borderWidth: 2, borderColor: '#fff', backgroundColor: h.k === evPick ? colors.red : '#1A1D1A' }} />
          </Marker>
        ))}
      </MapView>
      <FondoChips value={fondo} onChange={setFondo} />
    </View>
  );

  // La línea de las épocas: tocás una y el mapa cambia.
  const timeline = (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable onPress={() => setI((n) => Math.max(0, n - 1))} disabled={i === 0} accessibilityLabel={tx('Época anterior')}
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgSoft, opacity: i === 0 ? 0.4 : 1 }}>
          <Feather name="chevron-left" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('Hacia el {y}', { y: anioCorto(ep.year) })}</Text>
          <Text style={{ fontSize: 19, fontWeight: '900', color: colors.text, textAlign: 'center' }} numberOfLines={1}>{tx(ep.name)}</Text>
        </View>
        <Pressable onPress={() => setI((n) => Math.min(EPOCAS.length - 1, n + 1))} disabled={i === EPOCAS.length - 1} accessibilityLabel={tx('Época siguiente')}
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, opacity: i === EPOCAS.length - 1 ? 0.4 : 1 }}>
          <Feather name="chevron-right" size={22} color="#fff" />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, paddingVertical: 2 }}>
        {EPOCAS.map((e, n) => (
          <Pressable key={e.key} onPress={() => setI(n)} accessibilityRole="button" accessibilityState={{ selected: n === i }}
            style={{ alignItems: 'center', width: 74, paddingVertical: 6, borderRadius: 10, backgroundColor: n === i ? colors.green : colors.bgSoft }}>
            <View style={{ flexDirection: 'row', gap: 2, height: 8, marginBottom: 4 }}>
              {e.reinos.slice(0, 4).map((r) => <View key={r.key + r.name} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: r.color }} />)}
            </View>
            <Text style={{ fontSize: 11, fontWeight: '800', color: n === i ? '#fff' : colors.text }}>{anioCorto(e.year)}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );

  const panel = (
    <View style={{ gap: 12 }}>
      {hecho ? (
        <View style={{ gap: 8, backgroundColor: colors.bg, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.text }}>{eventoNombre(hecho.k, hecho.e)}</Text>
            <Pressable onPress={() => setEvPick(null)} accessibilityLabel={tx('Cerrar')} hitSlop={10}><Feather name="x" size={20} color={colors.muted} /></Pressable>
          </View>
          <Text style={{ fontSize: 14, color: colors.muted }}>{[anio(hecho.e.y), lugarNombre(hecho.li, hecho.l)].filter(Boolean).join(' · ')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{hecho.e.r.slice(0, 6).map((r, k) => <RefChip key={r} r={r} strong={k === 0} />)}</View>
        </View>
      ) : reino ? (
        <View style={{ gap: 8, backgroundColor: colors.bg, borderRadius: 16, padding: 16, borderWidth: 2, borderColor: reino.color }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: reino.color }} />
            <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.text }}>{tx(reino.name)}</Text>
            <Pressable onPress={() => setPick(null)} accessibilityLabel={tx('Cerrar')} hitSlop={10}><Feather name="x" size={20} color={colors.muted} /></Pressable>
          </View>
          {reino.about ? <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>{tx(reino.about)}</Text> : null}
        </View>
      ) : null}
      <View style={{ gap: 8, backgroundColor: colors.bg, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border }}>
        <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>{tx(ep.about)}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{ep.refs.map((r) => <RefChip key={r} r={r} strong />)}</View>
        <View style={{ gap: 6, marginTop: 4 }}>
          {ep.reinos.map((r) => (
            <Pressable key={r.key + r.name} onPress={() => { setPick(r.key + r.name); setEvPick(null); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="button">
              <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: fill(r.color, 0.6), borderWidth: 1.5, borderColor: r.color }} />
              <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: colors.text }}>{tx(r.name)}</Text>
            </Pressable>
          ))}
        </View>
        {ep.viajes ? (
          <Pressable onPress={() => router.push('/estudio/viajes' as never)} accessibilityRole="button">
            <Text style={{ fontSize: 14, fontWeight: '800', color: colors.blueText }}>{tx('Ver los viajes de Pablo')}</Text>
          </Pressable>
        ) : null}
      </View>
      {hechos.length ? (
        <View style={{ gap: 6, backgroundColor: colors.bg, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>{tx('Lo que pasó en este tiempo')}</Text>
          {hechos.slice(0, 15).map((h) => (
            <Pressable key={h.k} onPress={() => { setEvPick(h.k); setPick(null); setRegion({ latitude: h.l.la, longitude: h.l.lo, latitudeDelta: 4, longitudeDelta: 4 }); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="button">
              <Text style={{ width: 74, fontSize: 12, fontWeight: '800', color: colors.muted }}>{anio(h.e.y)}</Text>
              <Text style={{ flex: 1, fontSize: 14, color: colors.text }}>{eventoNombre(h.k, h.e)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>
        {tx('Las fronteras son aproximadas y las fechas son las de la cronología bíblica tradicional. Sirven para ver quién gobernaba en cada tiempo.')}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('Atlas bíblico')} subtitle={tx('Los reinos de cada época')} back />
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row', gap: 16, padding: 16 }}>
          <ScrollView style={{ width: 400, flexGrow: 0 }} contentContainerStyle={{ gap: 12 }}>{timeline}{panel}</ScrollView>
          {map}
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {map}
          <View style={{ paddingHorizontal: 12, paddingTop: 10, backgroundColor: colors.bgPage }}>{timeline}</View>
          <ScrollView style={{ maxHeight: '38%', flexGrow: 0 }} contentContainerStyle={{ padding: 12, gap: 12 }}>{panel}</ScrollView>
        </View>
      )}
    </View>
  );
}
