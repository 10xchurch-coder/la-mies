// Línea de tiempo de la Biblia: unos 500 hechos en orden, agrupados por épocas, con sus fechas aproximadas.
// Tocar un hecho muestra quiénes estuvieron, dónde pasó y la cita para leerlo.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { RefChip, Fuentes } from '@/components/AyudasUi';
import { TimelineH } from '@/components/TimelineH';
import { EPOCAS, anio, epocaDe, eventoNombre, loadEventos, loadLugares, loadNames, loadPersonas, lugarNombre, personaNombre, type Evento, type Lugar, type Persona } from '@/lib/ayudas';
import { fold } from '@/lib/bibleStudy';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

type Row = { i: number; e: Evento; name: string };

export default function LineaDeTiempo() {
  const { width } = useWindowDimensions();
  const [data, setData] = useState<{ e: Evento[]; orden: number[] } | null>(null);
  const [lugares, setLugares] = useState<Lugar[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [failed, setFailed] = useState(false);
  const [, setNames] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [q, setQ] = useState('');
  const [modo, setModo] = useState<'h' | 'v'>('h');
  const list = useRef<SectionList<Row>>(null);

  useEffect(() => {
    loadNames().then(() => setNames((n) => n + 1)).catch(() => {});
    loadEventos().then((d) => (d ? setData(d) : setFailed(true))).catch(() => setFailed(true));
    loadLugares().then((d) => d && setLugares(d)).catch(() => {});
    loadPersonas().then((d) => d && setPersonas(d)).catch(() => {});
  }, []);

  const sections = useMemo(() => {
    if (!data) return [];
    const k = fold(q.trim());
    const by = new Map<string, Row[]>();
    for (const i of data.orden) {
      const e = data.e[i];
      const name = eventoNombre(i, e);
      if (k && !fold(name).includes(k) && !fold(e.en).includes(k)) continue;
      const ep = epocaDe(e);
      if (!by.has(ep.key)) by.set(ep.key, []);
      by.get(ep.key)!.push({ i, e, name });
    }
    return EPOCAS.filter((ep) => by.has(ep.key)).map((ep) => ({ ep, data: by.get(ep.key)! }));
  }, [data, q]);

  const jump = (key: string) => {
    const s = sections.findIndex((x) => x.ep.key === key);
    if (s >= 0) list.current?.scrollToLocation({ sectionIndex: s, itemIndex: 0, viewOffset: 0, animated: true });
  };

  const bar = (
    <View style={{ flexDirection: 'row', height: 46, marginHorizontal: 12, marginTop: 10, borderRadius: 12, overflow: 'hidden' }}>
      {EPOCAS.map((ep) => (
        <Pressable key={ep.key} onPress={() => jump(ep.key)} accessibilityRole="button" accessibilityLabel={ep.name}
          style={{ flex: 1, backgroundColor: ep.color, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, borderRightWidth: 1, borderRightColor: 'rgba(255,255,255,0.5)' }}>
          {width >= 760 ? <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800', textAlign: 'center' }} numberOfLines={2}>{ep.name}</Text> : null}
        </Pressable>
      ))}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('Línea de tiempo')} subtitle={tx('La historia de la Biblia en orden')} back />
      <View style={{ flexDirection: 'row', margin: 12, marginBottom: 0, padding: 3, borderRadius: 12, backgroundColor: colors.border, maxWidth: 460, width: '94%', alignSelf: 'center' }}>
        {([['h', tx('Horizontal'), 'arrow-right'], ['v', tx('Vertical (lista)'), 'arrow-down']] as const).map(([k, t, ic]) => (
          <Pressable key={k} onPress={() => setModo(k)} accessibilityRole="tab" accessibilityState={{ selected: modo === k }}
            style={{ flex: 1, flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center', paddingVertical: 8, borderRadius: 10, backgroundColor: modo === k ? colors.bg : 'transparent' }}>
            <Feather name={ic} size={15} color={colors.text} />
            <Text style={{ fontSize: 14, fontWeight: modo === k ? '800' : '600', color: colors.text }}>{t}</Text>
          </Pressable>
        ))}
      </View>
      {modo === 'h' ? (data ? <TimelineH eventos={data.e} orden={data.orden} personas={personas} lugares={lugares} /> : failed ? <Text style={{ margin: 20, color: colors.red }}>{tx('No se pudo abrir la línea de tiempo. Revisá la conexión.')}</Text> : <ActivityIndicator style={{ marginTop: 40 }} />) : <>
      {bar}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginTop: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, backgroundColor: colors.bg }}>
        <Feather name="search" size={18} color={colors.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder={tx('Buscar: diluvio, éxodo, David, cruz…')} placeholderTextColor={colors.muted}
          style={{ flex: 1, paddingVertical: 10, fontSize: 16, color: colors.text }} />
      </View>
      {failed ? <Text style={{ margin: 20, color: colors.red }}>{tx('No se pudo abrir la línea de tiempo. Revisá la conexión.')}</Text>
        : !data ? <ActivityIndicator style={{ marginTop: 40 }} /> : (
          <SectionList ref={list} sections={sections} keyExtractor={(r) => String(r.i)} stickySectionHeadersEnabled
            contentContainerStyle={{ paddingBottom: 40, maxWidth: 820, width: '100%', alignSelf: 'center' }}
            onScrollToIndexFailed={() => {}}
            renderSectionHeader={({ section }) => (
              <View style={{ backgroundColor: colors.bgPage, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: section.ep.color }} />
                  <Text style={{ fontSize: 19, fontWeight: '800', color: section.ep.color }}>{section.ep.name}</Text>
                </View>
                <Text style={{ fontSize: 13, color: colors.muted, marginLeft: 22 }}>{section.ep.about}</Text>
              </View>
            )}
            renderItem={({ item, section }) => {
              const on = open === item.i;
              const e = item.e;
              return (
                <View style={{ flexDirection: 'row', paddingHorizontal: 16 }}>
                  <View style={{ width: 22, alignItems: 'center' }}>
                    <View style={{ position: 'absolute', top: 0, bottom: 0, width: 3, backgroundColor: section.ep.color, opacity: 0.35 }} />
                    <View style={{ marginTop: 16, width: 12, height: 12, borderRadius: 6, backgroundColor: section.ep.color, borderWidth: 2, borderColor: colors.bgPage }} />
                  </View>
                  <Pressable onPress={() => setOpen(on ? null : item.i)} accessibilityRole="button"
                    style={{ flex: 1, marginVertical: 4, marginLeft: 8, padding: 12, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1, borderColor: on ? section.ep.color : colors.border, gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ minWidth: 74, fontSize: 12, fontWeight: '800', color: section.ep.color }}>{anio(e.y)}</Text>
                      <Text style={{ flex: 1, fontSize: 16, fontWeight: '700', color: colors.text }}>{item.name}</Text>
                      <Feather name={on ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
                    </View>
                    {on ? (
                      <View style={{ gap: 10, marginTop: 4 }}>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {e.r.filter((r, k) => k === 0 || r !== e.r[0]).map((r, k) => <RefChip key={r} r={r} strong={k === 0} />)}
                        </View>
                        {e.p.length && personas.length ? (
                          <View style={{ gap: 6 }}>
                            <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted }}>{tx('QUIÉNES')}</Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                              {e.p.map((p) => personas[p] ? (
                                <Pressable key={p} onPress={() => router.push(`/estudio/familia?persona=${p}`)} style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: colors.pinkSoft }}>
                                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.pinkText }}>{personaNombre(p, personas[p])}</Text>
                                </Pressable>
                              ) : null)}
                            </View>
                          </View>
                        ) : null}
                        {e.l.length && lugares.length ? (
                          <View style={{ gap: 6 }}>
                            <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted }}>{tx('DÓNDE')}</Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                              {e.l.map((l) => lugares[l] ? (
                                <Pressable key={l} onPress={() => router.push(`/estudio/mapa?lugar=${l}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: colors.greenSoft }}>
                                  <Feather name="map-pin" size={12} color={colors.greenText} />
                                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.greenText }}>{lugarNombre(l, lugares[l])}</Text>
                                </Pressable>
                              ) : null)}
                            </View>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </Pressable>
                </View>
              );
            }}
            ListFooterComponent={<View style={{ padding: 16 }}><Fuentes /></View>} />
        )}
      </>}
    </View>
  );
}
