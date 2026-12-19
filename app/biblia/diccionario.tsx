// Diccionario bíblico (Easton, 1897, en español): buscar una persona, un lugar o una palabra de la Biblia.
// El archivo está en la web de la app (public/diccionario/easton-es.json) y se baja al abrir. Mientras se termina de
// traducir, la pantalla dice "próximamente". Si una entrada no coincide con nuestra doctrina, lleva una "Nota de La Mies".
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { Card } from '@/components/ui';
import { commentaryBase, paragraphs } from '@/lib/commentaries';
import { fold } from '@/lib/bibleStudy';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

type Entry = { en: string; es: string; t: string; n?: string };

export default function Diccionario() {
  const [all, setAll] = useState<Entry[] | null>(null);
  const [state, setState] = useState<'cargando' | 'listo' | 'pronto' | 'error'>('cargando');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Entry | null>(null);

  useEffect(() => {
    fetch(`${commentaryBase()}/diccionario/easton-es.json`)
      .then((r) => (r.ok ? r.text() : ''))
      .then((t) => {
        let d: Entry[] | null = null;
        try { const j = JSON.parse(t); if (Array.isArray(j)) d = j; } catch { /* todavía no está */ }
        if (!d) setState('pronto'); else { setAll(d); setState('listo'); }
      })
      .catch(() => setState('error'));
  }, []);

  const shown = useMemo(() => {
    if (!all) return [];
    const k = fold(q.trim());
    if (!k) return all;
    const starts = all.filter((e) => fold(e.es).startsWith(k) || fold(e.en).startsWith(k));
    const inside = all.filter((e) => !starts.includes(e) && (fold(e.es).includes(k) || fold(e.en).includes(k)));
    return [...starts, ...inside].slice(0, 200);
  }, [all, q]);

  const text = (t: string) => paragraphs(t).map((p, i) => (
    <Text key={i} selectable style={{ fontSize: 17, lineHeight: 27, color: colors.text }}>{p.map((s, k) => <Text key={k} style={s.bold ? { fontWeight: '800' } : null}>{s.t}</Text>)}</Text>
  ));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={open ? open.es || open.en : tx('Diccionario bíblico')} subtitle={tx('Personas, lugares y palabras de la Biblia')} back />
      {state === 'cargando' ? <ActivityIndicator style={{ marginTop: 40 }} />
        : state === 'pronto' ? (
          <View style={{ padding: 20, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
            <Card style={{ gap: 10, backgroundColor: colors.amberSoft }}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: colors.amberText }}>{tx('Próximamente')}</Text>
              <Text style={{ fontSize: 15, color: colors.amberText, lineHeight: 22 }}>{tx('Estamos traduciendo el Diccionario Bíblico de Easton: casi 4.000 personas, lugares y palabras de la Biblia, explicados en español. Va a aparecer acá en cuanto esté listo.')}</Text>
            </Card>
          </View>
        )
        : state === 'error' ? <Text style={{ margin: 20, fontSize: 15, color: colors.red }}>{tx('No se pudo abrir el diccionario. Revisá la conexión.')}</Text>
        : open ? (
          <FlatList data={[open]} keyExtractor={() => 'e'} contentContainerStyle={{ padding: 20, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' }}
            renderItem={({ item }) => (
              <View style={{ gap: 12 }}>
                <Pressable onPress={() => setOpen(null)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}>
                  <Feather name="arrow-left" size={18} color={colors.blueText} />
                  <Text style={{ fontSize: 15, fontWeight: '700', color: colors.blueText }}>{tx('Volver a la lista')}</Text>
                </Pressable>
                <Text style={{ fontSize: 13, color: colors.muted }}>{item.en}</Text>
                {text(item.t)}
                {item.n ? (
                  <View style={{ gap: 6, backgroundColor: colors.blueSoft, borderRadius: 12, padding: 14 }}>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: colors.blueText }}>{tx('NOTA DE LA MIES')}</Text>
                    <Text style={{ fontSize: 15, color: colors.blueText, lineHeight: 22 }}>{item.n}</Text>
                  </View>
                ) : null}
                <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Diccionario Bíblico de M. G. Easton (1897), dominio público. Traducido para La Mies.')}</Text>
              </View>
            )} />
        ) : (
          <FlatList data={shown} keyExtractor={(e, i) => `${e.en}-${i}`} keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 16, gap: 8, maxWidth: 760, width: '100%', alignSelf: 'center' }}
            ListHeaderComponent={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, marginBottom: 6 }}>
                <Feather name="search" size={18} color={colors.muted} />
                <TextInput value={q} onChangeText={setQ} placeholder={tx('Buscar: Abraham, Jerusalén, gracia…')} placeholderTextColor={colors.muted}
                  style={{ flex: 1, paddingVertical: 12, fontSize: 17, color: colors.text }} />
              </View>
            }
            renderItem={({ item }) => (
              <Pressable onPress={() => setOpen(item)} accessibilityRole="button"
                style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, gap: 2 }}>
                <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{item.es || item.en}</Text>
                <Text style={{ fontSize: 13, color: colors.muted }} numberOfLines={2}>{item.t.replace(/\*\*/g, '')}</Text>
              </Pressable>
            )} />
        )}
    </View>
  );
}
