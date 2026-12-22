// Viajes de la Biblia en el mapa: Abraham, el éxodo, la vida de Jesús y los cuatro viajes de Pablo, parada por parada.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Header } from '@/components/Screen';
import { MapView, Marker, Polyline, type Region } from '@/components/map';
import { FondoChips, RefChip, Fuentes } from '@/components/AyudasUi';
import { VIAJES, caminoDe, curva, fitRegion, loadNames, loadViajesPablo, nombre } from '@/lib/ayudas';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';
import { fondoProps, useMapaFondo } from '@/lib/mapaFondo';
import { refLabel } from '@/components/AyudasUi';
import { speakAvailable, speakParts, stopSpeaking } from '@/lib/speak';

type Stop = { name: string; la: number; lo: number; ref: string };

export default function Viajes() {
  const params = useLocalSearchParams<{ viaje?: string }>();
  const { width } = useWindowDimensions();
  const [fondo, setFondo] = useMapaFondo();
  const wide = width >= 900;
  const [key, setKey] = useState(params.viaje && VIAJES.some((v) => v.key === params.viaje) ? params.viaje : 'abraham');
  const [pablo, setPablo] = useState<Awaited<ReturnType<typeof loadViajesPablo>> | null>(null);
  const [, setNames] = useState(0);
  const [focus, setFocus] = useState<number | null>(null);
  const v = VIAJES.find((x) => x.key === key)!;

  useEffect(() => {
    loadNames().then(() => setNames((n) => n + 1)).catch(() => {});
    loadViajesPablo().then(setPablo).catch(() => {});
  }, []);

  const stops: Stop[] = useMemo(() => {
    if (!v.pablo) return (v.paradas ?? []).map((p) => ({ ...p, name: tx(p.name) }));
    const ps = pablo?.paradas[String(v.pablo)] ?? [];
    return ps.map((p, j) => ({ name: nombre(`v${v.pablo}-${j}`, p.en), la: p.la, lo: p.lo, ref: p.r }));
  }, [v, pablo]);
  const lines: { c: { latitude: number; longitude: number }[]; barco: boolean }[] = useMemo(() => {
    const ll = (pts: [number, number][]) => pts.map(([la, lo]) => ({ latitude: la, longitude: lo }));
    if (!v.pablo) return caminoDe(v.paradas ?? []).map((t) => ({ c: ll(t.pts), barco: t.barco }));
    // Los tramos por mar (en barco) van punteados, como en los demás viajes.
    const mar = pablo?.mar?.[String(v.pablo)] ?? [];
    return (pablo?.rutas[String(v.pablo)] ?? []).map((seg, i) => ({ c: ll(curva(seg as [number, number][], 3)), barco: mar[i] === 1 }));
  }, [v, pablo]);

  const [region, setRegion] = useState<Region>({ latitude: 31.6, longitude: 35.3, latitudeDelta: 8, longitudeDelta: 8 });
  useEffect(() => {
    setFocus(null);
    const pts = lines.flatMap((l) => l.c).map((p) => [p.latitude, p.longitude] as [number, number]);
    if (pts.length) setRegion(fitRegion(pts));
  }, [key, lines.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // ---- Ver el viaje: la línea se va dibujando parada por parada y una voz dice dónde están.
  const [play, setPlay] = useState<{ step: number; frac: number } | null>(null);
  const run = useRef(0);
  const [voz, setVoz] = useState(true);
  const stopPlay = () => { run.current++; stopSpeaking(); setPlay(null); };
  useEffect(() => () => { run.current++; stopSpeaking(); }, []);
  useEffect(() => { stopPlay(); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const say = (t: string) => new Promise<void>((res) => {
    let done = false;
    const end = () => { if (!done) { done = true; res(); } };
    speakParts([t], (i) => { if (i === -1) end(); }).catch(end);
    setTimeout(end, 9000);
  });
  const startPlay = async () => {
    const me = ++run.current;
    const n = stops.length;
    if (!n) return;
    const z = Math.min(region.latitudeDelta, 6);
    const look = (i: number) => setRegion({ latitude: stops[i].la, longitude: stops[i].lo, latitudeDelta: z, longitudeDelta: z });
    for (let step = 0; step < n; step++) {
      if (me !== run.current) return;
      if (step > 0) {
        // El tramo se dibuja de a poco (más o menos un segundo y medio).
        const t0 = Date.now();
        for (;;) {
          if (me !== run.current) return;
          const frac = Math.min(1, (Date.now() - t0) / 1500);
          setPlay({ step, frac });
          if (frac >= 1) break;
          await wait(40);
        }
      } else setPlay({ step: 0, frac: 1 });
      setFocus(step); look(step);
      const s = stops[step];
      const texto = `${step === 0 ? tx('Empieza en') : step === n - 1 ? tx('Termina en') : tx('Llega a')} ${s.name}. ${s.ref ? refLabel(s.ref) : ''}`;
      if (voz && speakAvailable) await say(texto); else await wait(2200);
    }
    if (me === run.current) { setPlay(null); const pts = lines.flatMap((l) => l.c).map((q) => [q.latitude, q.longitude] as [number, number]); if (pts.length) setRegion(fitRegion(pts)); }
  };
  // Lo dibujado hasta ahora (en los viajes de Pablo los tramos no van uno por parada: se reparten en proporción).
  const shown = useMemo(() => {
    if (!play) return lines;
    if (!v.pablo) {
      return lines.slice(0, play.step).map((l, i) => (i === play.step - 1 && play.frac < 1 ? { ...l, c: l.c.slice(0, Math.max(2, Math.ceil(l.c.length * play.frac))) } : l));
    }
    const k = stops.length > 1 ? (play.step - 1 + play.frac) / (stops.length - 1) : 1;
    return lines.slice(0, Math.round(lines.length * Math.max(0, k)));
  }, [play, lines, v.pablo, stops.length]);

  const goTo = (i: number) => { setFocus(i); setRegion((r) => ({ latitude: stops[i].la, longitude: stops[i].lo, latitudeDelta: r.latitudeDelta, longitudeDelta: r.longitudeDelta })); };

  // Una sola marca por lugar (Betel o Nazaret pueden repetirse): con todos los números de parada.
  const pins = useMemo(() => {
    const m = new Map<string, { s: Stop; n: number[] }>();
    stops.forEach((s, i) => { const k = `${s.la},${s.lo}`; const e = m.get(k); if (e) e.n.push(i + 1); else m.set(k, { s, n: [i + 1] }); });
    return [...m.values()];
  }, [stops]);

  const map = (
    <View style={{ flex: 1, minHeight: 300, borderRadius: wide ? 16 : 0, overflow: 'hidden', backgroundColor: colors.mapBg }}>
      {v.pablo && !pablo ? <ActivityIndicator style={{ marginTop: 40 }} /> : (
        <MapView style={{ flex: 1 }} region={region} onRegionChangeComplete={setRegion} {...fondoProps(fondo)}>
          {play ? lines.map((l, i) => <Polyline key={`f-${key}-${i}`} coordinates={l.c} strokeColor={v.color} strokeWidth={2} lineDashPattern={[2, 6]} />) : null}
          {shown.map((l, i) => <Polyline key={`${key}-${i}-${play ? `${play.step}-${i === shown.length - 1 ? l.c.length : 'x'}` : 'all'}`} coordinates={l.c} strokeColor={v.color} strokeWidth={4} lineDashPattern={l.barco ? [8, 8] : undefined} />)}
          {pins.map(({ s, n }) => (
            <Marker key={`${key}-${s.la}-${s.lo}-${focus}`} coordinate={{ latitude: s.la, longitude: s.lo }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}
              onPress={() => goTo(n[0] - 1)} zIndex={focus != null && n.includes(focus + 1) ? 10 : 1}>
              <View style={{ alignItems: 'center' }}>
                <View style={{ minWidth: 24, height: 24, paddingHorizontal: 5, borderRadius: 12, backgroundColor: focus != null && n.includes(focus + 1) ? colors.red : v.color, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{n.join(',')}</Text>
                </View>
                {(focus != null && n.includes(focus + 1)) || region.latitudeDelta < 4.5 || n[0] === 1 || n.includes(stops.length) ? (
                  <Text style={{ marginTop: 2, fontSize: 11, fontWeight: '800', color: '#1A1D1A', backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 4, borderRadius: 4 }}>{s.name}</Text>
                ) : null}
              </View>
            </Marker>
          ))}
        </MapView>
      )}
      <FondoChips value={fondo} onChange={setFondo} />
    </View>
  );

  const list = (
    <View style={{ gap: 10 }}>
      <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{v.name}</Text>
      <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>{v.about}</Text>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Pressable onPress={play ? stopPlay : startPlay} accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, height: 44, borderRadius: 22, backgroundColor: play ? colors.red : v.color }}>
          <Feather name={play ? 'square' : 'play'} size={18} color="#fff" />
          <Text style={{ fontSize: 15, fontWeight: '800', color: '#fff' }}>{play ? tx('Parar') : tx('Ver el viaje')}</Text>
        </Pressable>
        {speakAvailable ? (
          <Pressable onPress={() => setVoz((x) => !x)} accessibilityRole="switch" accessibilityState={{ checked: voz }} accessibilityLabel={tx('Con voz')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 44, borderRadius: 22, backgroundColor: colors.bgSoft }}>
            <Feather name={voz ? 'volume-2' : 'volume-x'} size={18} color={colors.text} />
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{voz ? tx('Con voz') : tx('Sin voz')}</Text>
          </Pressable>
        ) : null}
      </View>
      {stops.map((s, i) => (
        <Pressable key={`${i}-${s.name}`} onPress={() => goTo(i)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 10, borderRadius: 12,
          backgroundColor: focus === i ? colors.redSoft : colors.bg, borderWidth: 1, borderColor: colors.border }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: focus === i ? colors.red : v.color, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>{i + 1}</Text>
          </View>
          <Text style={{ flex: 1, fontSize: 16, fontWeight: '700', color: colors.text }}>{s.name}</Text>
          {s.ref ? <RefChip r={s.ref} /> : null}
        </Pressable>
      ))}
      <Fuentes />
    </View>
  );

  const chips = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingVertical: 10 }}>
      {VIAJES.map((x) => (
        <Pressable key={x.key} onPress={() => setKey(x.key)} accessibilityRole="tab" accessibilityState={{ selected: x.key === key }}
          style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: x.key === key ? x.color : colors.bg, borderWidth: 1, borderColor: x.key === key ? x.color : colors.border }}>
          <Text style={{ fontSize: 14, fontWeight: '800', color: x.key === key ? '#fff' : colors.text }}>{x.name}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('Viajes')} subtitle={tx('Paso a paso en el mapa')} back />
      {chips}
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row', gap: 16, paddingHorizontal: 16, paddingBottom: 16 }}>
          <ScrollView style={{ width: 380, flexGrow: 0 }} contentContainerStyle={{ gap: 10 }}>{list}</ScrollView>
          {map}
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {map}
          <ScrollView style={{ maxHeight: '45%', flexGrow: 0 }} contentContainerStyle={{ padding: 12, gap: 10 }}>{list}</ScrollView>
        </View>
      )}
    </View>
  );
}
