// Recorridos por los Evangelios: el mapa va de parada en parada, con la historia, la cita y qué hay hoy en ese lugar.
// En Jerusalén se puede ver "Entonces" (el muro y los lugares del tiempo de Jesús) o "Hoy" (foto de satélite y lo que hay ahora).
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { MapView, Marker, Polygon, Polyline, type Region } from '@/components/map';
import { FondoChips, RefChip } from '@/components/AyudasUi';
import { L } from '@/lib/ayudasDatos';
import { EXPLANADA, HITOS_ANTES, HITOS_HOY, MURO_JESUS, RECORRIDOS, type Hito } from '@/lib/recorridos';
import { fondoProps, useMapaFondo } from '@/lib/mapaFondo';
import { speakAvailable, speakParts, stopSpeaking } from '@/lib/speak';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

const ll = ([la, lo]: [number, number]) => ({ latitude: la, longitude: lo });

export default function Recorridos() {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const params = useLocalSearchParams<{ r?: string }>();
  const [key, setKey] = useState(RECORRIDOS.some((r) => r.key === params.r) ? params.r! : 'semana');
  const rec = RECORRIDOS.find((r) => r.key === key)!;
  const [i, setI] = useState(0);
  const p = rec.paradas[i];
  const [fondo, setFondo] = useMapaFondo();
  const [hoy, setHoy] = useState(false);
  const [region, setRegion] = useState<Region>({ latitude: p.la, longitude: p.lo, latitudeDelta: p.z, longitudeDelta: p.z });
  const [playing, setPlaying] = useState(false);
  const run = useRef(0);

  useEffect(() => { setI(0); setHoy(false); stop(); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setRegion({ latitude: p.la, longitude: p.lo, latitudeDelta: p.z, longitudeDelta: p.z }); }, [i, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { run.current++; stopSpeaking(); }, []);

  function stop() { run.current++; stopSpeaking(); setPlaying(false); }
  const decir = (text: string) => new Promise<void>((res) => {
    let done = false;
    const end = () => { if (!done) { done = true; res(); } };
    speakParts([text], (k) => { if (k === -1) end(); }).catch(end);
    setTimeout(end, 30000);
  });
  async function play() {
    const me = ++run.current;
    setPlaying(true);
    for (let k = i; k < rec.paradas.length; k++) {
      if (me !== run.current) return;
      setI(k);
      const s = rec.paradas[k];
      if (speakAvailable) await decir(`${L(s.name)}. ${L(s.que)}`);
      else await new Promise((r) => setTimeout(r, 6000));
      if (me !== run.current) return;
      await new Promise((r) => setTimeout(r, 900));
    }
    if (me === run.current) setPlaying(false);
  }

  const hitos: Hito[] = rec.jerusalen ? (hoy ? HITOS_HOY : HITOS_ANTES) : [];
  // En la web el relieve no se acerca más que una región: para ver una ciudad se usa el mapa simple.
  const fp = rec.jerusalen && hoy ? fondoProps('satelite')
    : Platform.OS === 'web' && (fondo === 'relieve' || fondo === 'fisico') && p.z < 0.2 ? { mapType: 'mutedStandard' as const } : fondoProps(fondo);

  const map = (
    <View style={{ flex: 1, minHeight: 320, borderRadius: wide ? 16 : 0, overflow: 'hidden', backgroundColor: colors.mapBg }}>
      <MapView style={{ flex: 1 }} region={region} onRegionChangeComplete={setRegion} {...fp}>
        {rec.jerusalen && !hoy ? (
          <>
            <Polygon coordinates={MURO_JESUS.map(ll)} strokeColor="#7A5A2A" strokeWidth={3} fillColor="rgba(201,162,39,0.12)" />
            <Polygon coordinates={EXPLANADA.map(ll)} strokeColor="#C9A227" strokeWidth={2} fillColor="rgba(201,162,39,0.35)" />
          </>
        ) : null}
        <Polyline coordinates={rec.paradas.map((s) => ({ latitude: s.la, longitude: s.lo }))} strokeColor={colors.red} strokeWidth={2.5} lineDashPattern={[6, 6]} />
        {hitos.map((h) => (
          <Marker key={`h-${hoy}-${L(h.name)}`} coordinate={{ latitude: h.la, longitude: h.lo }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <Text numberOfLines={1} style={{ width: Math.round(L(h.name).length * 6.6) + 10, textAlign: 'center', fontSize: 11, fontWeight: '800', color: hoy ? '#fff' : '#5B4512', backgroundColor: hoy ? 'rgba(0,0,0,0.55)' : 'rgba(255,248,230,0.9)', paddingHorizontal: 4, borderRadius: 4, overflow: 'hidden' }}>{L(h.name)}</Text>
          </Marker>
        ))}
        {rec.paradas.map((s, k) => (
          <Marker key={`p-${key}-${k}-${k === i}`} coordinate={{ latitude: s.la, longitude: s.lo }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} zIndex={k === i ? 20 : 5} onPress={() => { stop(); setI(k); }}>
            <View style={{ width: k === i ? 30 : 24, height: k === i ? 30 : 24, borderRadius: 15, borderWidth: 2, borderColor: '#fff', backgroundColor: k === i ? colors.red : '#1A1D1A', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontWeight: '900', fontSize: 12 }}>{k + 1}</Text>
            </View>
          </Marker>
        ))}
      </MapView>
      {rec.jerusalen && hoy ? null : <FondoChips value={fondo} onChange={setFondo} />}
      {rec.jerusalen ? (
        <View style={{ position: 'absolute', left: 10, top: 10, zIndex: 1001, flexDirection: 'row', padding: 3, gap: 2, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.94)' }}>
          {[false, true].map((v) => (
            <Pressable key={String(v)} onPress={() => setHoy(v)} accessibilityRole="button" accessibilityState={{ selected: hoy === v }}
              style={{ paddingVertical: 7, paddingHorizontal: 12, borderRadius: 9, backgroundColor: hoy === v ? colors.red : 'transparent' }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: hoy === v ? '#fff' : '#1A1D1A' }}>{v ? tx('Hoy') : tx('Entonces')}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );

  const panel = (
    <View style={{ gap: 12 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {RECORRIDOS.map((r) => (
          <Pressable key={r.key} onPress={() => setKey(r.key)} accessibilityRole="tab" accessibilityState={{ selected: r.key === key }}
            style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: r.key === key ? colors.green : colors.bg, borderWidth: 1, borderColor: r.key === key ? colors.green : colors.border }}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: r.key === key ? '#fff' : colors.text }}>{L(r.name)}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>{L(rec.about)}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable onPress={() => { stop(); setI(Math.max(0, i - 1)); }} disabled={i === 0} accessibilityLabel={tx('Parada anterior')}
          style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgSoft, opacity: i === 0 ? 0.4 : 1 }}>
          <Feather name="chevron-left" size={22} color={colors.text} />
        </Pressable>
        <Pressable onPress={() => (playing ? stop() : play())} accessibilityRole="button" style={{ flex: 1, height: 42, borderRadius: 21, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: playing ? colors.red : colors.green }}>
          <Feather name={playing ? 'pause' : 'play'} size={18} color="#fff" />
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{playing ? tx('Parar') : speakAvailable ? tx('Hacer el recorrido con voz') : tx('Hacer el recorrido')}</Text>
        </Pressable>
        <Pressable onPress={() => { stop(); setI(Math.min(rec.paradas.length - 1, i + 1)); }} disabled={i === rec.paradas.length - 1} accessibilityLabel={tx('Parada siguiente')}
          style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgSoft, opacity: i === rec.paradas.length - 1 ? 0.4 : 1 }}>
          <Feather name="chevron-right" size={22} color={colors.text} />
        </Pressable>
      </View>
      <View style={{ gap: 10, padding: 16, borderRadius: 16, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontWeight: '900' }}>{i + 1}</Text>
          </View>
          <Text style={{ flex: 1, fontSize: 20, fontWeight: '800', color: colors.text }}>{L(p.name)}</Text>
          <RefChip r={p.ref} strong />
        </View>
        {p.trad ? <Text style={{ fontSize: 12, fontWeight: '800', color: colors.violetText }}>{tx('Lugar de tradición: no está comprobado')}</Text> : null}
        <Text style={{ fontSize: 16, color: colors.text, lineHeight: 23 }}>{L(p.que)}</Text>
        <View style={{ gap: 4, padding: 12, borderRadius: 12, backgroundColor: colors.blueSoft }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: colors.blueText }}>{tx('HOY')}</Text>
          <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>{L(p.hoy)}</Text>
        </View>
      </View>
      {rec.jerusalen ? (
        <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>
          {tx('"Entonces" muestra el muro de la ciudad y la explanada del templo en tiempos de Jesús (aproximado). "Hoy" muestra la foto de satélite.')}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('Recorridos')} subtitle={tx('Los Evangelios, lugar por lugar')} back />
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row', gap: 16, padding: 16 }}>
          <ScrollView style={{ width: 420, flexGrow: 0 }} contentContainerStyle={{ gap: 12 }}>{panel}</ScrollView>
          {map}
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {map}
          <ScrollView style={{ maxHeight: '50%', flexGrow: 0 }} contentContainerStyle={{ padding: 12, gap: 12 }}>{panel}</ScrollView>
        </View>
      )}
    </View>
  );
}
