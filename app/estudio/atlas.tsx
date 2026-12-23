// Atlas bíblico: deslizá por la línea del tiempo y mirá quién gobernaba cada tierra, desde la creación hasta el año 70.
// Israel rey por rey (Saúl, David, Salomón, el reino dividido…) y los imperios (Egipto, Asiria, Babilonia, Persia, Grecia, Roma).
// Los reinos salen de src/data/atlas.json (scripts/atlas-build.py): fronteras aproximadas que siguen las costas.
// Los hechos de cada época son los de la línea de tiempo (eventos.json) que pasan en sus capítulos de la Biblia.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { MapView, Marker, Polygon, type Region } from '@/components/map';
import { FondoChips, RefChip } from '@/components/AyudasUi';
import { anio, eventoNombre, loadEventos, loadLugares, loadNames, lugarNombre, type Evento, type Lugar } from '@/lib/ayudas';
import { fondoProps, useMapaFondo } from '@/lib/mapaFondo';
import { TRADICION } from '@/data/tradicion';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';
import ATLAS from '@/data/atlas.json';

type Reino = { key: string; name: string; color: string; about: string; parts: [number, number][][]; label: [number, number] };
type Epoca = { key: string; name: string; year: number; desde: number; hasta: number; about: string; refs: string[]; caps: string[];
  view: [number, number, number, number]; viajes?: boolean; puntos?: string[]; reinos: Reino[] };
const EPOCAS = ATLAS as unknown as Epoca[];

const regionOf = (e: Epoca): Region => ({ latitude: e.view[0], longitude: e.view[1], latitudeDelta: e.view[2], longitudeDelta: e.view[3] });
const fill = (hex: string, a: number) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
const anioCorto = (y: number) => (y < 0 ? tx('{n} a. C.', { n: -y }) : tx('{n} d. C.', { n: y }));
const shortName = (n: string) => n.replace(/\s*\(.*\)\s*$/, '');

/** ¿La cita "libro.cap.vers" cae en alguno de los capítulos de la época ("libro.desde-hasta")? */
function enCaps(ref: string, caps: string[]): boolean {
  const [b, c] = ref.split('.').map(Number);
  return caps.some((k) => { const [bb, rr] = k.split('.'); const [a, z] = rr.split('-').map(Number); return Number(bb) === b && c >= a && c <= z; });
}

export default function Atlas() {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [fondo, setFondo] = useMapaFondo();
  const { epoca } = useLocalSearchParams<{ epoca?: string }>();
  const first = Math.max(0, EPOCAS.findIndex((e) => e.key === epoca));
  // t: posición en la línea del tiempo (0 = la primera época, 1 = la segunda…), con decimales: entre dos épocas
  // los reinos que cambian se funden poco a poco de una a la otra; los que no cambian quedan quietos.
  const [t, setT] = useState(first);
  const i = Math.round(t);
  const ep = EPOCAS[i];
  const [region, setRegion] = useState<Region>(epoca ? regionOf(EPOCAS[first]) : { latitude: 32.5, longitude: 38.5, latitudeDelta: 18, longitudeDelta: 22 });
  const [pick, setPick] = useState<string | null>(null);
  const [evPick, setEvPick] = useState<number | null>(null);
  const [tradPick, setTradPick] = useState<string | null>(null);
  const [lug, setLug] = useState<Lugar[] | null>(null);
  const [ev, setEv] = useState<{ e: Evento[]; orden: number[] } | null>(null);
  const [, setNames] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [follow, setFollow] = useState(false);

  useEffect(() => {
    loadNames().then(() => setNames((n) => n + 1)).catch(() => {});
    loadLugares().then((d) => d && setLug(d)).catch(() => {});
    loadEventos().then((d) => d && setEv(d)).catch(() => {});
  }, []);
  useEffect(() => { if (follow) setRegion(regionOf(ep)); setPick(null); setEvPick(null); setTradPick(null); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Ver la historia": avanza solo y sin saltos, unos 3 segundos por época.
  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = Date.now();
    const step = () => {
      const now = Date.now(), dt = Math.min(0.2, (now - last) / 1000);
      last = now;
      let end = false;
      setT((v) => { const n = v + dt / 3; if (n >= EPOCAS.length - 1) { end = true; return EPOCAS.length - 1; } return n; });
      if (end) { setPlaying(false); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  // Lo que se dibuja: la época de antes (A) y la de después (B), mezcladas según dónde está el dedo.
  const A = Math.min(EPOCAS.length - 1, Math.floor(t)), B = Math.min(EPOCAS.length - 1, A + 1);
  const frac = t - A;
  const mix = Math.max(0, Math.min(1, (frac - 0.15) / 0.7)); // cerca de cada puntito la época se ve entera
  const f = mix * mix * (3 - 2 * mix);
  const capas = useMemo(() => {
    const sig = (r: Reino) => r.key + '|' + r.parts.length + '|' + JSON.stringify(r.parts[0]?.slice(0, 6));
    const enB = new Map(EPOCAS[B].reinos.map((r) => [sig(r), r]));
    const enA = new Set(EPOCAS[A].reinos.map(sig));
    const out: { r: Reino; w: number; id: string }[] = [];
    for (const r of EPOCAS[A].reinos) out.push({ r, w: A !== B && !enB.has(sig(r)) ? 1 - f : 1, id: `${EPOCAS[A].key}-${sig(r)}` });
    if (A !== B) for (const r of EPOCAS[B].reinos) if (!enA.has(sig(r))) out.push({ r, w: f, id: `${EPOCAS[B].key}-${sig(r)}` });
    return out.filter((c) => c.w > 0.02);
  }, [A, B, f]);
  const anioAhora = Math.round((EPOCAS[A].year + (EPOCAS[B].year - EPOCAS[A].year) * frac) / 10) * 10;

  // Los hechos de esta época que tienen lugar en el mapa (uno por lugar).
  const hechos = useMemo(() => {
    if (!ev || !lug) return [] as { k: number; e: Evento; l: Lugar; li: number }[];
    const seen = new Set<number>();
    const out: { k: number; e: Evento; l: Lugar; li: number }[] = [];
    for (const k of ev.orden) {
      const e = ev.e[k];
      const inside = ep.caps.length ? e.r.some((r) => enCaps(r, ep.caps)) : e.y != null && e.y >= ep.desde && e.y < ep.hasta;
      if (!inside) continue;
      const li = e.l.find((x) => lug[x]);
      if (li == null || seen.has(li)) continue;
      seen.add(li);
      out.push({ k, e, l: lug[li], li });
    }
    return out.slice(0, 40);
  }, [ev, lug, ep]);

  const puntos = TRADICION.filter((t) => ep.puntos?.includes(t.key));
  const reino = ep.reinos.find((r) => r.key + r.name === pick) ?? null;
  const hecho = evPick != null ? hechos.find((h) => h.k === evPick) ?? null : null;
  const trad = puntos.find((t) => t.key === tradPick) ?? null;

  // ---- La línea del tiempo que se arrastra con el dedo
  const [trackW, setTrackW] = useState(0);
  const trackRef = useRef({ w: 0, x0: 0 });
  trackRef.current.w = trackW;
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => { setPlaying(false); trackRef.current.x0 = e.nativeEvent.pageX - e.nativeEvent.locationX; moveTo(e.nativeEvent.locationX); },
    onPanResponderMove: (e) => moveTo(e.nativeEvent.pageX - trackRef.current.x0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);
  function moveTo(x: number) {
    const w = trackRef.current.w;
    if (!w) return;
    const f = Math.max(0, Math.min(1, (x - 12) / (w - 24)));
    setT(f * (EPOCAS.length - 1));
  }
  const posOf = (n: number) => 12 + (n / (EPOCAS.length - 1)) * Math.max(0, trackW - 24);

  const map = (
    <View style={{ flex: 1, minHeight: 300, borderRadius: wide ? 16 : 0, overflow: 'hidden', backgroundColor: colors.mapBg }}>
      <MapView style={{ flex: 1 }} region={region} onRegionChangeComplete={setRegion} {...fondoProps(fondo)}>
        {capas.flatMap(({ r, w, id }) => r.parts.map((p, n) => (
          <Polygon key={`${id}-${n}`} coordinates={p.map(([la, lo]) => ({ latitude: la, longitude: lo }))}
            strokeColor={fill(r.color, w)} strokeWidth={pick === r.key + r.name ? 3 : 1.5} fillColor={fill(r.color, (pick === r.key + r.name ? 0.55 : 0.36) * w)}
            tappable onPress={() => { setPick(r.key + r.name); setEvPick(null); setTradPick(null); }} />
        )))}
        {ep.reinos.map((r) => (
          <Marker key={`l-${ep.key}-${r.key}-${r.name}`} coordinate={{ latitude: r.label[0], longitude: r.label[1] }} anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={false} onPress={() => { setPick(r.key + r.name); setEvPick(null); setTradPick(null); }}>
            <Text numberOfLines={1} style={{ width: Math.round(shortName(tx(r.name)).length * 7.4) + 12, textAlign: 'center', fontSize: 12, fontWeight: '900', color: '#1A1D1A', backgroundColor: 'rgba(255,255,255,0.82)', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5, overflow: 'hidden' }}>{shortName(tx(r.name))}</Text>
          </Marker>
        ))}
        {hechos.map((h) => (
          <Marker key={`e-${ep.key}-${h.k}-${h.k === evPick}`} coordinate={{ latitude: h.l.la, longitude: h.l.lo }} anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={false} zIndex={h.k === evPick ? 10 : 2} onPress={() => { setEvPick(h.k); setPick(null); setTradPick(null); }}>
            <View style={{ width: h.k === evPick ? 18 : 12, height: h.k === evPick ? 18 : 12, borderRadius: 9, borderWidth: 2, borderColor: '#fff', backgroundColor: h.k === evPick ? colors.red : '#1A1D1A' }} />
          </Marker>
        ))}
        {puntos.map((t) => (
          <Marker key={`t-${t.key}-${t.key === tradPick}`} coordinate={{ latitude: t.la, longitude: t.lo }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}
            onPress={() => { setTradPick(t.key); setPick(null); setEvPick(null); }} zIndex={11}>
            <View style={{ alignItems: 'center' }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#fff', backgroundColor: t.key === tradPick ? colors.red : colors.violet, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="star" size={13} color="#fff" />
              </View>
              <Text numberOfLines={1} style={{ width: Math.round(shortName(t.name).length * 6.8) + 10, textAlign: 'center', marginTop: 2, fontSize: 11, fontWeight: '800', color: '#1A1D1A', backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 4, borderRadius: 4, overflow: 'hidden' }}>{shortName(t.name)}</Text>
            </View>
          </Marker>
        ))}
      </MapView>
      <FondoChips value={fondo} onChange={setFondo} />
    </View>
  );

  const timeline = (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable onPress={() => { setPlaying(false); setT((n) => Math.max(0, Math.ceil(n - 0.01) - 1)); }} disabled={i === 0} accessibilityLabel={tx('Época anterior')}
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgSoft, opacity: i === 0 ? 0.4 : 1 }}>
          <Feather name="chevron-left" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('Hacia el {y}', { y: anioCorto(anioAhora) })}</Text>
          <Text style={{ fontSize: 19, fontWeight: '900', color: colors.text, textAlign: 'center' }} numberOfLines={1}>{tx(ep.name)}</Text>
        </View>
        <Pressable onPress={() => { if (playing) setPlaying(false); else { if (t >= EPOCAS.length - 1.01) setT(0); setPlaying(true); } }} accessibilityRole="button"
          accessibilityLabel={playing ? tx('Parar') : tx('Ver la historia')}
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: playing ? colors.red : colors.green }}>
          <Feather name={playing ? 'pause' : 'play'} size={18} color="#fff" />
        </Pressable>
        <Pressable onPress={() => { setPlaying(false); setT((n) => Math.min(EPOCAS.length - 1, Math.floor(n + 0.01) + 1)); }} disabled={i === EPOCAS.length - 1} accessibilityLabel={tx('Época siguiente')}
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgSoft, opacity: i === EPOCAS.length - 1 ? 0.4 : 1 }}>
          <Feather name="chevron-right" size={22} color={colors.text} />
        </Pressable>
      </View>
      {/* La línea: arrastrá el dedo y el mapa va cambiando. Cada puntito es una época. */}
      <View onLayout={(e) => setTrackW(e.nativeEvent.layout.width)} {...pan.panHandlers} accessibilityRole="adjustable" accessibilityLabel={tx('Línea del tiempo')}
        accessibilityValue={{ text: `${tx(ep.name)}, ${anioCorto(ep.year)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => setT((n) => Math.max(0, Math.min(EPOCAS.length - 1, Math.round(n) + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}
        style={{ height: 46, justifyContent: 'center' }}>
        <View style={{ position: 'absolute', left: 12, right: 12, height: 6, borderRadius: 3, backgroundColor: colors.border }} />
        <View style={{ position: 'absolute', left: 12, width: Math.max(0, posOf(t) - 12), height: 6, borderRadius: 3, backgroundColor: colors.green }} />
        {trackW ? EPOCAS.map((e, n) => (
          <View key={e.key} style={{ position: 'absolute', left: posOf(n) - 3, width: 6, height: 6, borderRadius: 3, backgroundColor: n <= t ? '#fff' : colors.muted }} />
        )) : null}
        {trackW ? (
          <View style={{ position: 'absolute', left: posOf(t) - 13, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.green, borderWidth: 3, borderColor: '#fff',
            shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 3 }} />
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 }}>
        <Text style={{ fontSize: 11, color: colors.muted }}>{tx('La creación')}</Text>
        <Text style={{ fontSize: 11, color: colors.muted }}>{tx('David')}</Text>
        <Text style={{ fontSize: 11, color: colors.muted }}>{tx('El exilio')}</Text>
        <Text style={{ fontSize: 11, color: colors.muted }}>{tx('Jesús')}</Text>
      </View>
    </View>
  );

  const panel = (
    <View style={{ gap: 12 }}>
      {trad ? (
        <View style={{ gap: 8, backgroundColor: colors.bg, borderRadius: 16, padding: 16, borderWidth: 2, borderColor: colors.violet }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Feather name="star" size={18} color={colors.violet} />
            <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.text }}>{trad.name}</Text>
            <Pressable onPress={() => setTradPick(null)} accessibilityLabel={tx('Cerrar')} hitSlop={10}><Feather name="x" size={20} color={colors.muted} /></Pressable>
          </View>
          <Text style={{ fontSize: 13, fontWeight: '800', color: colors.violet }}>{tx('Ubicación de tradición: no está comprobada')}</Text>
          <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>{trad.about}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{trad.refs.map((r, k) => <RefChip key={r} r={r} strong={k === 0} />)}</View>
        </View>
      ) : hecho ? (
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
            <Pressable key={r.key + r.name} onPress={() => { setPick(r.key + r.name); setEvPick(null); setTradPick(null); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="button">
              <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: fill(r.color, 0.6), borderWidth: 1.5, borderColor: r.color }} />
              <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: colors.text }}>{tx(r.name)}</Text>
            </Pressable>
          ))}
          {puntos.map((t) => (
            <Pressable key={t.key} onPress={() => { setTradPick(t.key); setPick(null); setEvPick(null); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="button">
              <Feather name="star" size={14} color={colors.violet} />
              <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: colors.text }}>{t.name}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable onPress={() => setFollow((f) => !f)} accessibilityRole="switch" accessibilityState={{ checked: follow }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <Feather name={follow ? 'check-square' : 'square'} size={18} color={colors.text} />
          <Text style={{ fontSize: 14, color: colors.text }}>{tx('Mover el mapa a cada época')}</Text>
        </Pressable>
        {ep.viajes ? (
          <Pressable onPress={() => router.push({ pathname: '/estudio/viajes', params: { viaje: 'p1' } } as never)} accessibilityRole="button">
            <Text style={{ fontSize: 14, fontWeight: '800', color: colors.blueText }}>{tx('Ver los viajes de Pablo')}</Text>
          </Pressable>
        ) : null}
      </View>
      {hechos.length ? (
        <View style={{ gap: 6, backgroundColor: colors.bg, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>{tx('Lo que pasó en este tiempo')}</Text>
          {hechos.slice(0, 15).map((h) => (
            <Pressable key={h.k} onPress={() => { setEvPick(h.k); setPick(null); setTradPick(null); setRegion({ latitude: h.l.la, longitude: h.l.lo, latitudeDelta: 4, longitudeDelta: 4 }); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="button">
              <Text style={{ width: 74, fontSize: 12, fontWeight: '800', color: colors.muted }}>{anio(h.e.y)}</Text>
              <Text style={{ flex: 1, fontSize: 14, color: colors.text }}>{eventoNombre(h.k, h.e)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>
        {tx('Las fronteras son aproximadas. Los años de los reyes siguen la cronología más usada (David hacia el 1010 a. C.); los hechos de la línea de tiempo pueden usar otra.')}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('Atlas bíblico')} subtitle={tx('Quién gobernaba en cada tiempo')} back />
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row', gap: 16, padding: 16 }}>
          <ScrollView style={{ width: 420, flexGrow: 0 }} contentContainerStyle={{ gap: 12 }}>{timeline}{panel}</ScrollView>
          {map}
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {map}
          <View style={{ paddingHorizontal: 12, paddingTop: 8, backgroundColor: colors.bgPage }}>{timeline}</View>
          <ScrollView style={{ maxHeight: '36%', flexGrow: 0 }} contentContainerStyle={{ padding: 12, gap: 12 }}>{panel}</ScrollView>
        </View>
      )}
    </View>
  );
}
