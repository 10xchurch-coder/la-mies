// Mapa bíblico: los lugares de la Biblia en el mapa. Se puede buscar uno, ver los de un libro, y tocar para leer dónde aparece.
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { MapView, Marker, type Region } from '@/components/map';
import { TRADICION } from '@/data/tradicion';
import { FondoChips, RefChip, Fuentes } from '@/components/AyudasUi';
import { anio, eventoNombre, fitRegion, loadEventos, loadLugares, loadNames, lugarNombre, type Evento, type Lugar } from '@/lib/ayudas';
import { bookName } from '@/lib/bible';
import { fold } from '@/lib/bibleStudy';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';
import { fondoProps, useMapaFondo } from '@/lib/mapaFondo';

const TIPOS: Record<string, () => string> = {
  city: () => tx('Ciudad'), region: () => tx('Región'), landmark: () => tx('Lugar'), mountain: () => tx('Monte'),
  water: () => tx('Mar, río o fuente'), valley: () => tx('Valle'), island: () => tx('Isla'), path: () => tx('Camino'),
};
const TIERRA_SANTA: Region = { latitude: 31.6, longitude: 35.3, latitudeDelta: 6.5, longitudeDelta: 6.5 };

export default function MapaBiblico() {
  const params = useLocalSearchParams<{ lugar?: string; libro?: string }>();
  const { width } = useWindowDimensions();
  const [fondo, setFondo] = useMapaFondo();
  const wide = width >= 900;
  const [all, setAll] = useState<Lugar[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [, setNamesReady] = useState(0);
  const [q, setQ] = useState('');
  const [book, setBook] = useState<number | null>(params.libro != null ? Number(params.libro) : null);
  const [pick, setPick] = useState<number | null>(params.lugar != null ? Number(params.lugar) : null);
  const [books, setBooks] = useState(false);
  const [region, setRegion] = useState<Region>(TIERRA_SANTA);
  const [ev, setEv] = useState<{ e: Evento[]; orden: number[] } | null>(null);

  useEffect(() => {
    loadNames().then(() => setNamesReady((n) => n + 1)).catch(() => {});
    loadLugares().then((d) => (d ? setAll(d) : setFailed(true))).catch(() => setFailed(true));
    loadEventos().then((d) => d && setEv(d)).catch(() => {});
  }, []);
  useEffect(() => {
    if (all && pick != null && all[pick]) setRegion((r) => ({ latitude: all[pick].la, longitude: all[pick].lo, latitudeDelta: Math.min(r.latitudeDelta, 2.2), longitudeDelta: Math.min(r.longitudeDelta, 2.2) }));
  }, [all, pick]);

  const idx = useMemo(() => (all ?? []).map((l, i) => ({ l, i, name: lugarNombre(i, l) })), [all]);
  const shown = useMemo(() => {
    let list = book != null ? idx.filter((x) => x.l.b.includes(book)) : idx.filter((x) => x.l.n >= 8);
    if (pick != null && !list.some((x) => x.i === pick) && idx[pick]) list = [...list, idx[pick]];
    return list;
  }, [idx, book, pick]);
  const found = useMemo(() => {
    const k = fold(q.trim());
    if (!k) return [];
    return idx.filter((x) => fold(x.name).includes(k) || fold(x.l.en).includes(k))
      .sort((a, b) => Number(!fold(a.name).startsWith(k)) - Number(!fold(b.name).startsWith(k)) || b.l.n - a.l.n).slice(0, 40);
  }, [idx, q]);
  useEffect(() => {
    if (book == null || pick != null || !shown.length) return;
    setRegion(fitRegion(shown.map((x) => [x.l.la, x.l.lo])));
  }, [book, shown.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const sel = pick != null && idx[pick] ? idx[pick] : null;

  const [trad, setTrad] = useState<string | null>(null);
  const tradSel = TRADICION.find((t) => t.key === trad) ?? null;
  const choose = (i: number) => { setPick(i); setTrad(null); setQ(''); };

  const map = (
    <View style={{ flex: 1, minHeight: 280, borderRadius: wide ? 16 : 0, overflow: 'hidden', backgroundColor: colors.mapBg }}>
      {all ? (
        <MapView style={{ flex: 1 }} region={region} onRegionChangeComplete={setRegion} {...fondoProps(fondo)}>
          {shown.map(({ l, i, name }) => (
            <Marker key={`${i}-${i === pick}`} coordinate={{ latitude: l.la, longitude: l.lo }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}
              title={name} onPress={() => choose(i)} zIndex={i === pick ? 10 : 1}>
              <View style={{ alignItems: 'center' }}>
                <View style={{ width: i === pick ? 18 : 11, height: i === pick ? 18 : 11, borderRadius: 9, borderWidth: 2, borderColor: '#fff',
                  backgroundColor: i === pick ? colors.red : l.t === 'water' ? colors.blue : l.t === 'mountain' ? colors.amber : colors.green }} />
                {i === pick || (l.n >= 120 && region.latitudeDelta < 9) || (region.latitudeDelta < 2.5 && l.n >= 8) || (book != null && shown.length < 40 && region.latitudeDelta < 9) ? (
                  <Text style={{ marginTop: 2, fontSize: 11, fontWeight: '800', color: '#1A1D1A', backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 4, borderRadius: 4 }}>{name}</Text>
                ) : null}
              </View>
            </Marker>
          ))}
          {book == null || book === 0 ? TRADICION.map((t) => (
            <Marker key={`t-${t.key}-${t.key === trad}`} coordinate={{ latitude: t.la, longitude: t.lo }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}
              title={t.name} onPress={() => { setTrad(t.key); setPick(null); }} zIndex={t.key === trad ? 11 : 3}>
              <View style={{ alignItems: 'center' }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#fff', backgroundColor: t.key === trad ? colors.red : colors.violet, alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name="star" size={12} color="#fff" />
                </View>
                {region.latitudeDelta < 14 || t.key === trad ? (
                  <Text style={{ marginTop: 2, fontSize: 11, fontWeight: '800', color: '#1A1D1A', backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 4, borderRadius: 4 }}>{t.name}</Text>
                ) : null}
              </View>
            </Marker>
          )) : null}
        </MapView>
      ) : failed ? <Text style={{ margin: 20, color: colors.red }}>{tx('No se pudo abrir el mapa. Revisá la conexión.')}</Text> : <ActivityIndicator style={{ marginTop: 40 }} />}
      <FondoChips value={fondo} onChange={setFondo} />
    </View>
  );

  const panel = (
    <View style={{ gap: 12, flex: wide ? 1 : undefined }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, backgroundColor: colors.bg }}>
          <Feather name="search" size={18} color={colors.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder={tx('Buscar un lugar: Belén, Jordán…')} placeholderTextColor={colors.muted}
            style={{ flex: 1, paddingVertical: 11, fontSize: 16, color: colors.text }} />
          {q ? <Pressable onPress={() => setQ('')} accessibilityLabel={tx('Borrar')} hitSlop={8}><Feather name="x" size={18} color={colors.muted} /></Pressable> : null}
        </View>
        <Pressable onPress={() => setBooks(true)} accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 12, backgroundColor: book != null ? colors.green : colors.bgSoft }}>
          <Feather name="book" size={16} color={book != null ? '#fff' : colors.text} />
          <Text style={{ fontSize: 14, fontWeight: '800', color: book != null ? '#fff' : colors.text }} numberOfLines={1}>{book != null ? bookName(book) : tx('Libro')}</Text>
        </Pressable>
      </View>
      {q.trim() ? (
        <View style={{ gap: 6 }}>
          {found.length ? found.map((x) => (
            <Pressable key={x.i} onPress={() => choose(x.i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }}>
              <Feather name="map-pin" size={16} color={colors.green} />
              <Text style={{ flex: 1, fontSize: 16, fontWeight: '700', color: colors.text }}>{x.name}</Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>{x.l.n === 1 ? tx('1 vez') : tx('{n} veces', { n: x.l.n })}</Text>
            </Pressable>
          )) : <Text style={{ color: colors.muted }}>{tx('No encontramos ese lugar.')}</Text>}
        </View>
      ) : tradSel ? (
        <View style={{ gap: 8, backgroundColor: colors.bg, borderRadius: 16, padding: 16, borderWidth: 2, borderColor: colors.violet }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Feather name="star" size={18} color={colors.violet} />
            <Text style={{ flex: 1, fontSize: 20, fontWeight: '800', color: colors.text }}>{tradSel.name}</Text>
            <Pressable onPress={() => setTrad(null)} accessibilityLabel={tx('Cerrar')} hitSlop={10}><Feather name="x" size={20} color={colors.muted} /></Pressable>
          </View>
          <Text style={{ fontSize: 13, fontWeight: '800', color: colors.violet }}>{tx('Ubicación de tradición: no está comprobada')}</Text>
          <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>{tradSel.about}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{tradSel.refs.map((r, k) => <RefChip key={r} r={r} strong={k === 0} />)}</View>
        </View>
      ) : sel ? (
        <View style={{ gap: 10, backgroundColor: colors.bg, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ flex: 1, fontSize: 22, fontWeight: '800', color: colors.text }}>{sel.name}</Text>
            <Pressable onPress={() => setPick(null)} accessibilityLabel={tx('Cerrar')} hitSlop={10}><Feather name="x" size={22} color={colors.muted} /></Pressable>
          </View>
          <Text style={{ fontSize: 14, color: colors.muted }}>
            {[TIPOS[sel.l.t]?.(), sel.l.n === 1 ? tx('Se nombra una vez en la Biblia') : tx('Se nombra {n} veces en la Biblia', { n: sel.l.n })].filter(Boolean).join(' · ')}
          </Text>
          <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>{tx('Dónde aparece')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {(book != null ? sel.l.r.filter((r) => r.startsWith(`${book}.`)) : sel.l.r).slice(0, 18).map((r, k) => <RefChip key={r} r={r} strong={k === 0} />)}
          </View>
          {(() => {
            const aqui = ev ? ev.orden.filter((i) => ev.e[i].l.includes(sel.i)).slice(0, 12) : [];
            return aqui.length ? (
              <View style={{ gap: 6, marginTop: 4 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>{tx('Lo que pasó aquí')}</Text>
                {aqui.map((i) => (
                  <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ width: 78, fontSize: 12, fontWeight: '800', color: colors.muted }}>{anio(ev!.e[i].y)}</Text>
                    <Text style={{ flex: 1, fontSize: 14, color: colors.text }}>{eventoNombre(i, ev!.e[i])}</Text>
                    {ev!.e[i].r[0] ? <RefChip r={ev!.e[i].r[0]} /> : null}
                  </View>
                ))}
              </View>
            ) : null;
          })()}
          {sel.l.r.length < sel.l.n ? <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Mostramos las primeras citas. Usá "Buscar" en la Biblia para verlas todas.')}</Text> : null}
        </View>
      ) : (
        <View style={{ gap: 6, backgroundColor: colors.bg, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border }}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>
            {book != null ? tx('{n} lugares de {book}', { n: shown.length, book: bookName(book) }) : tx('Los {n} lugares más nombrados', { n: shown.length })}
          </Text>
          <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>{tx('Tocá un punto del mapa o buscá un lugar. Verde: ciudades y regiones · azul: mares y ríos · naranja: montes.')}</Text>
          {book != null ? <Pressable onPress={() => setBook(null)}><Text style={{ fontSize: 14, fontWeight: '800', color: colors.blueText }}>{tx('Ver los más nombrados de toda la Biblia')}</Text></Pressable> : null}
        </View>
      )}
      {wide ? <Fuentes /> : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('Mapa bíblico')} subtitle={tx('Los lugares de la Biblia')} back />
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row', gap: 16, padding: 16 }}>
          <ScrollView style={{ width: 380, flexGrow: 0 }} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">{panel}</ScrollView>
          {map}
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {map}
          <ScrollView style={{ maxHeight: '48%', flexGrow: 0 }} contentContainerStyle={{ padding: 12, gap: 12 }} keyboardShouldPersistTaps="handled">{panel}<Fuentes /></ScrollView>
        </View>
      )}
      <Modal visible={books} animationType="slide" transparent onRequestClose={() => setBooks(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={() => setBooks(false)} />
        <View style={{ height: '70%', backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 12 }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text, paddingHorizontal: 18, paddingBottom: 8 }}>{tx('Lugares de un libro')}</Text>
          <FlatList data={[-1, ...Array.from({ length: 66 }, (_, i) => i)]} keyExtractor={(i) => String(i)} numColumns={width >= 700 ? 4 : 2}
            contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 30 }}
            renderItem={({ item }) => (
              <Pressable onPress={() => { setBook(item < 0 ? null : item); setPick(null); setRegion(TIERRA_SANTA); setBooks(false); }}
                style={{ flex: 1, margin: 4, padding: 12, borderRadius: 10, backgroundColor: (item < 0 ? book == null : book === item) ? colors.greenSoft : colors.bgSoft }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }} numberOfLines={1}>{item < 0 ? tx('Los más nombrados') : bookName(item)}</Text>
              </Pressable>
            )} />
        </View>
      </Modal>
    </View>
  );
}
