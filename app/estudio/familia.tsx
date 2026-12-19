// Árbol genealógico: padres, pareja, hermanos e hijos de cada persona de la Biblia (tocar uno para seguir el árbol),
// y el linaje de Jesús de Adán en adelante (Mateo 1 y Lucas 3).
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { RefChip, Fuentes, refLabel } from '@/components/AyudasUi';
import { LINAJE, anio, loadNames, loadPersonas, personaNombre, type Persona } from '@/lib/ayudas';
import { fold } from '@/lib/bibleStudy';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

export default function Familia() {
  const params = useLocalSearchParams<{ persona?: string }>();
  const [all, setAll] = useState<Persona[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [, setNames] = useState(0);
  const [tab, setTab] = useState<'persona' | 'jesus'>(params.persona != null ? 'persona' : 'jesus');
  const [who, setWho] = useState<number | null>(params.persona != null ? Number(params.persona) : null);
  const [hist, setHist] = useState<number[]>([]);
  const [q, setQ] = useState('');

  useEffect(() => {
    loadNames().then(() => setNames((n) => n + 1)).catch(() => {});
    loadPersonas().then((d) => (d ? setAll(d) : setFailed(true))).catch(() => setFailed(true));
  }, []);

  const name = (i: number) => (all?.[i] ? personaNombre(i, all[i]) : '');
  const hint = (i: number) => {
    const p = all?.[i];
    if (!p) return '';
    const f = p.pa?.[0] ?? p.ma?.[0];
    return f != null ? (p.g === 'F' ? tx('hija de {x}', { x: name(f) }) : tx('hijo de {x}', { x: name(f) })) : p.r[0] ? refLabel(p.r[0]) : '';
  };
  const go = (i: number) => { if (who != null) setHist((h) => [...h, who]); setWho(i); setQ(''); setTab('persona'); };
  const back = () => { const h = [...hist]; const last = h.pop(); setHist(h); if (last != null) setWho(last); };

  const found = useMemo(() => {
    const k = fold(q.trim());
    if (!all || !k) return [];
    return all.map((p, i) => ({ p, i, n: personaNombre(i, p) }))
      .filter((x) => fold(x.n).includes(k) || fold(x.p.en).includes(k))
      .sort((a, b) => Number(!fold(a.n).startsWith(k)) - Number(!fold(b.n).startsWith(k)) || b.p.n - a.p.n).slice(0, 40);
  }, [all, q]);

  const chip = (i: number, tone: 'pink' | 'blue' | 'green' | 'violet') => {
    const bg = { pink: colors.pinkSoft, blue: colors.blueSoft, green: colors.greenSoft, violet: colors.violetSoft }[tone];
    const fg = { pink: colors.pinkText, blue: colors.blueText, green: colors.greenText, violet: colors.violetText }[tone];
    return (
      <Pressable key={i} onPress={() => go(i)} accessibilityRole="button"
        style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: bg, minWidth: 90, alignItems: 'center' }}>
        <Text style={{ fontSize: 15, fontWeight: '800', color: fg }}>{name(i)}</Text>
      </Pressable>
    );
  };
  const group = (label: string, ids: number[] | undefined, tone: 'pink' | 'blue' | 'green' | 'violet') => ids?.length ? (
    <View style={{ gap: 8, alignItems: 'center' }}>
      <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>{ids.map((i) => chip(i, tone))}</View>
    </View>
  ) : null;
  const line = <View style={{ width: 3, height: 18, backgroundColor: colors.border, alignSelf: 'center' }} />;

  const p = who != null && all ? all[who] : null;
  const padres = [...(p?.pa ?? []), ...(p?.ma ?? [])];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPage }}>
      <Header title={tx('Árbol genealógico')} subtitle={tx('Las familias de la Biblia')} back />
      <View style={{ flexDirection: 'row', margin: 12, padding: 3, borderRadius: 12, backgroundColor: colors.border, maxWidth: 520, alignSelf: 'center', width: '94%' }}>
        {([['jesus', tx('El linaje de Jesús')], ['persona', tx('Buscar una persona')]] as const).map(([k, t]) => (
          <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}
            style={{ flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center', backgroundColor: tab === k ? colors.bg : 'transparent' }}>
            <Text style={{ fontSize: 14, fontWeight: tab === k ? '800' : '600', color: colors.text }}>{t}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center', paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {tab === 'jesus' ? (
          <>
            <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>{tx('De Adán a Jesús: {n} generaciones. Tocá una cita para leerla.', { n: LINAJE.length })}</Text>
            {LINAJE.map((x, k) => (
              <View key={`${k}-${x.name}`}>
                {k ? line : null}
                <View style={{ alignSelf: 'center', width: '100%', maxWidth: 460, padding: 12, borderRadius: 14, gap: 6,
                  backgroundColor: k === LINAJE.length - 1 ? colors.pinkSoft : ['David', 'Abraham', 'Adán'].includes(x.name) ? colors.amberSoft : colors.bg,
                  borderWidth: 1, borderColor: colors.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text style={{ width: 26, fontSize: 12, fontWeight: '800', color: colors.muted, textAlign: 'right' }}>{k + 1}</Text>
                    <Text style={{ flex: 1, fontSize: 17, fontWeight: '800', color: colors.text }}>{tx(x.name)}</Text>
                    <RefChip r={x.ref} />
                  </View>
                  {x.nota ? <Text style={{ fontSize: 13, color: colors.text, lineHeight: 19, marginLeft: 36 }}>{x.nota}</Text> : null}
                </View>
              </View>
            ))}
          </>
        ) : failed ? <Text style={{ color: colors.red }}>{tx('No se pudo abrir el árbol. Revisá la conexión.')}</Text>
          : !all ? <ActivityIndicator style={{ marginTop: 30 }} /> : (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, backgroundColor: colors.bg }}>
                <Feather name="search" size={18} color={colors.muted} />
                <TextInput value={q} onChangeText={setQ} placeholder={tx('Buscar: Abraham, Rut, Pedro…')} placeholderTextColor={colors.muted}
                  style={{ flex: 1, paddingVertical: 11, fontSize: 16, color: colors.text }} />
              </View>
              {q.trim() ? found.map((x) => (
                <Pressable key={x.i} onPress={() => go(x.i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }}>
                  <Feather name="user" size={16} color={colors.pink} />
                  <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{x.n}</Text>
                  <Text style={{ flex: 1, fontSize: 13, color: colors.muted }} numberOfLines={1}>{hint(x.i)}</Text>
                </Pressable>
              )) : p && who != null ? (
                <View style={{ gap: 4 }}>
                  {hist.length ? (
                    <Pressable onPress={back} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginBottom: 6 }}>
                      <Feather name="arrow-left" size={16} color={colors.blueText} />
                      <Text style={{ fontSize: 14, fontWeight: '700', color: colors.blueText }}>{tx('Volver a {x}', { x: name(hist[hist.length - 1]) })}</Text>
                    </Pressable>
                  ) : null}
                  {group(tx('PADRES'), padres, 'blue')}
                  {padres.length ? line : null}
                  <View style={{ alignSelf: 'center', alignItems: 'center', gap: 8, padding: 16, borderRadius: 16, backgroundColor: colors.bg, borderWidth: 2, borderColor: colors.pink, minWidth: 240, maxWidth: 520 }}>
                    <Text style={{ fontSize: 24, fontWeight: '800', color: colors.text }}>{name(who)}</Text>
                    <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>
                      {[p.na != null ? tx('Nació: {y}', { y: anio(p.na) }) : '', p.mu != null ? tx('Murió: {y}', { y: anio(p.mu) }) : '', p.n === 1 ? tx('Se nombra una vez') : tx('Se nombra {n} veces', { n: p.n })].filter(Boolean).join(' · ')}
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
                      {p.r.slice(0, 6).map((r, k) => <RefChip key={r} r={r} strong={k === 0} />)}
                    </View>
                  </View>
                  {p.es?.length ? <>{line}{group(p.g === 'F' ? tx('ESPOSO') : tx('ESPOSA O ESPOSAS'), p.es, 'violet')}</> : null}
                  {p.he?.length ? <>{line}{group(tx('HERMANOS'), p.he, 'green')}</> : null}
                  {p.hi?.length ? <>{line}{group(tx('HIJOS'), p.hi, 'pink')}</> : null}
                  {!padres.length && !p.hi?.length && !p.es?.length && !p.he?.length ? (
                    <Text style={{ textAlign: 'center', color: colors.muted, marginTop: 8 }}>{tx('La Biblia no nombra a la familia de esta persona.')}</Text>
                  ) : null}
                </View>
              ) : (
                <Text style={{ fontSize: 15, color: colors.muted, lineHeight: 21 }}>{tx('Escribí un nombre para ver su familia: padres, pareja, hermanos e hijos. Tocá cualquiera para seguir el árbol.')}</Text>
              )}
            </>
          )}
        <Fuentes />
      </ScrollView>
    </View>
  );
}
