// Arriba de cada capítulo, una fila chiquita para entender el contexto:
//  • "En este tiempo": la época y quién gobernaba (lleva al Atlas en esa época).
//  • Las personas del capítulo: al tocar una, su ficha (familia, cuándo vivió, dónde aparece).
// Las personas se encuentran por su nombre en el texto (de la lista de Theographic con nombres de la Reina-Valera).
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { RefChip } from '@/components/AyudasUi';
import { anio, loadEventos, loadNames, loadPersonas, personaNombre, type Evento, type Persona } from '@/lib/ayudas';
import { fold } from '@/lib/bibleStudy';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';
import ATLAS from '@/data/atlas.json';

type Look = { bg: string; text: string; muted: string; accent: string; line: string; dark: boolean };
type Era = { key: string; name: string; desde: number; hasta: number; reinos: { name: string }[] };
const ERAS = ATLAS as unknown as Era[];

// No son personas que haga falta explicar en cada capítulo (o son palabras comunes con mayúscula).
const SKIP = new Set(['dios', 'jehova', 'senor', 'god', 'lord', 'cristo', 'christ', 'espiritu', 'israel', 'juda', 'judah', 'egipto', 'egypt', 'efrain', 'ephraim', 'benjamin', 'manases', 'manasseh', 'levi', 'asi', 'he', 'aun']);

let index: Map<string, number[]> | null = null;
function buildIndex(ps: Persona[]): Map<string, number[]> {
  const m = new Map<string, number[]>();
  ps.forEach((p, i) => {
    if (p.n < 2) return;
    for (const nm of new Set([personaNombre(i, p), p.en])) {
      const k = fold(nm);
      if (!k || k.includes(' ') || SKIP.has(k)) continue;
      m.set(k, [...(m.get(k) ?? []), i]);
    }
  });
  return m;
}

/** La época del capítulo según los hechos de la línea de tiempo que pasan en él (o en los capítulos de al lado). */
function eraOf(book: number, chapter: number, ev: { e: Evento[] } | null): Era | null {
  if (book >= 43) return ERAS.find((e) => e.key === 'iglesia') ?? null;
  if (book >= 39) return ERAS.find((e) => e.key === 'jesus') ?? null;
  if (!ev) return null;
  for (let d = 0; d <= 8; d++) {
    const ys: number[] = [];
    for (const c of d ? [chapter - d, chapter + d] : [chapter]) {
      const pre = `${book}.${c}.`;
      for (const e of ev.e) if (e.y != null && e.r.some((r) => r.startsWith(pre))) ys.push(e.y);
    }
    if (ys.length) {
      ys.sort((a, b) => a - b);
      const y = ys[Math.floor(ys.length / 2)];
      return ERAS.find((e) => y >= e.desde && y < e.hasta) ?? (y < ERAS[0].desde ? ERAS[0] : null);
    }
  }
  return null;
}

export function ChapterExtras({ book, chapter, verses, look, english }: { book: number; chapter: number; verses: string[]; look: Look; english: boolean }) {
  const [ps, setPs] = useState<Persona[] | null>(null);
  const [ev, setEv] = useState<{ e: Evento[]; orden: number[] } | null>(null);
  const [, setNames] = useState(0);
  const [card, setCard] = useState<number | null>(null);
  const [hist, setHist] = useState<number[]>([]);

  useEffect(() => {
    // Un ratito después de abrir: que primero aparezca el texto.
    const t = setTimeout(() => {
      loadNames().then(() => { index = null; setNames((n) => n + 1); }).catch(() => {});
      loadPersonas().then((d) => d && setPs(d)).catch(() => {});
      loadEventos().then((d) => d && setEv(d)).catch(() => {});
    }, 600);
    return () => clearTimeout(t);
  }, []);

  const era = useMemo(() => eraOf(book, chapter, ev), [book, chapter, ev]);

  const people = useMemo(() => {
    if (!ps || !verses.length) return [] as { i: number; n: number }[];
    if (!index) index = buildIndex(ps);
    const count = new Map<number, number>();
    const words = verses.join(' ').match(/\p{Lu}[\p{L}]+/gu) ?? [];
    for (const w of words) {
      const cands = index.get(fold(w));
      if (!cands) continue;
      const here = cands.filter((i) => ps[i].r.some((r) => r.startsWith(`${book}.`)));
      const pool = here.length ? here : cands;
      const best = pool.reduce((a, b) => (ps[b].n > ps[a].n ? b : a));
      count.set(best, (count.get(best) ?? 0) + 1);
    }
    return [...count.entries()].map(([i, n]) => ({ i, n })).sort((a, b) => b.n - a.n).slice(0, 12);
  }, [ps, verses, book]);

  if (!era && !people.length) return null;
  const p = card != null && ps ? ps[card] : null;
  const nm = (i: number) => (ps?.[i] ? (english ? ps[i].en : personaNombre(i, ps[i])) : '');
  const open = (i: number) => { if (card != null) setHist((h) => [...h, card]); setCard(i); };
  const chip = (key: string, icon: React.ComponentProps<typeof Feather>['name'], label: string, onPress: () => void, tint: string) => (
    <Pressable key={key} onPress={onPress} accessibilityRole="button"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: look.dark ? '#FFFFFF12' : '#00000008', borderWidth: 1, borderColor: look.line }}>
      <Feather name={icon} size={13} color={tint} />
      <Text style={{ fontSize: 13, fontWeight: '700', color: look.text }} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
  const fam = (label: string, list?: number[]) => (list?.length ? (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {list.slice(0, 14).map((i) => (
          <Pressable key={i} onPress={() => open(i)} accessibilityRole="button" style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: colors.pinkSoft }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{nm(i)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  ) : null);

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12, marginHorizontal: -4 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 4 }}>
        {era ? chip('era', 'globe', tx('En este tiempo: {era}', { era: tx(era.name) }), () => router.push({ pathname: '/estudio/atlas', params: { epoca: era.key } } as never), colors.violet) : null}
        {people.map(({ i }) => chip(`p${i}`, 'user', nm(i), () => { setHist([]); setCard(i); }, colors.pink))}
      </ScrollView>
      <Modal visible={p != null} transparent animationType="fade" onRequestClose={() => setCard(null)}>
        <Pressable onPress={() => setCard(null)} accessibilityLabel={tx('Cerrar')} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          {p && card != null ? (
            <Pressable onPress={() => undefined} style={{ width: '100%', maxWidth: 460, maxHeight: '85%', backgroundColor: colors.bg, borderRadius: 20, padding: 18 }}>
              <ScrollView contentContainerStyle={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {hist.length ? (
                    <Pressable onPress={() => { const h = [...hist]; const last = h.pop()!; setHist(h); setCard(last); }} accessibilityRole="button" accessibilityLabel={tx('Volver')} hitSlop={10}>
                      <Feather name="arrow-left" size={22} color={colors.text} />
                    </Pressable>
                  ) : null}
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name="user" size={18} color={colors.pink} />
                  </View>
                  <Text style={{ flex: 1, fontSize: 22, fontWeight: '800', color: colors.text }}>{nm(card)}</Text>
                  <Pressable onPress={() => setCard(null)} accessibilityRole="button" accessibilityLabel={tx('Cerrar')} hitSlop={10}><Feather name="x" size={22} color={colors.muted} /></Pressable>
                </View>
                <Text style={{ fontSize: 14, color: colors.muted }}>
                  {[p.na != null ? (p.mu != null ? tx('Vivió del {a} al {b}', { a: anio(p.na), b: anio(p.mu) }) : tx('Nació hacia el {a}', { a: anio(p.na) })) : null,
                    p.n === 1 ? tx('Se nombra una vez en la Biblia') : tx('Se nombra {n} veces en la Biblia', { n: p.n })].filter(Boolean).join(' · ')}
                </Text>
                {fam(tx('PADRES'), [...(p.pa ?? []), ...(p.ma ?? [])])}
                {fam(p.g === 'F' ? tx('ESPOSO') : tx('ESPOSA'), p.es)}
                {fam(tx('HIJOS'), p.hi)}
                {fam(tx('HERMANOS'), p.he)}
                <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted }}>{tx('DÓNDE APARECE')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{p.r.slice(0, 8).map((r, k) => <RefChip key={r} r={r} strong={k === 0} />)}</View>
                <Pressable onPress={() => { setCard(null); router.push({ pathname: '/estudio/familia', params: { persona: String(card) } } as never); }} accessibilityRole="button"
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
                  <Feather name="users" size={18} color={colors.pink} />
                  <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{tx('Ver en el árbol genealógico')}</Text>
                </Pressable>
              </ScrollView>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </>
  );
}
