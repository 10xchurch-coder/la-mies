// Comentarios del versículo (o del capítulo): pestañas por autor y el texto con párrafos.
// En inglés (King James) se ven en inglés. En las Biblias en español, el autor ya traducido sale en español;
// los que todavía no, se ven en inglés con un aviso.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { COMMENTARIES, SPANISH_READY, entriesFor, loadCommentary, paragraphs, type CommentaryEntry, type CommentaryId } from '@/lib/commentaries';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

type Props = { visible: boolean; onClose: () => void; english: boolean; bookName: string; book: number; chapter: number; verses: number[] };

export function BibleCommentarySheet({ visible, onClose, english, bookName, book, chapter, verses }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [author, setAuthor] = useState<CommentaryId>('mh');
  const [rows, setRows] = useState<CommentaryEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [whole, setWhole] = useState(false);
  const spanish = !english && SPANISH_READY.includes(author);
  const lang = spanish ? 'es' : 'en';
  const vkey = verses.join(',');
  useEffect(() => { setWhole(false); }, [vkey, book, chapter]);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setRows(null); setFailed(false);
    loadCommentary(author, lang, book, chapter)
      .then((r) => alive && setRows(r))
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [visible, author, lang, book, chapter]);

  const shown = rows ? entriesFor(rows, whole ? [] : verses) : [];
  const range = verses.length ? (Math.min(...verses) === Math.max(...verses) ? `:${verses[0]}` : `:${Math.min(...verses)}-${Math.max(...verses)}`) : '';
  const meta = COMMENTARIES.find((c) => c.id === author)!;
  const label = (a: number, b: number) => (a === 0 ? tx('Introducción') : a === b || !b ? `${bookName} ${chapter}:${a}` : `${bookName} ${chapter}:${a}-${b}`);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={onClose} accessibilityLabel={tx('Cerrar')} />
      <View style={{ height: '86%', backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}>
        <View style={{ width: '100%', maxWidth: 820, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Feather name="book-open" size={20} color={colors.blueText} />
            <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.text }} numberOfLines={1}>{tx('Comentario · {ref}', { ref: `${bookName} ${chapter}${range}` })}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={tx('Cerrar')} hitSlop={10}><Feather name="x" size={24} color={colors.muted} /></Pressable>
          </View>
          <View style={{ flexDirection: 'row', padding: 3, borderRadius: 12, backgroundColor: colors.border }}>
            {COMMENTARIES.map((c) => (
              <Pressable key={c.id} onPress={() => setAuthor(c.id)} accessibilityRole="tab" accessibilityState={{ selected: author === c.id }}
                style={{ flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center', backgroundColor: author === c.id ? colors.bg : 'transparent' }}>
                <Text style={{ fontSize: 14, fontWeight: author === c.id ? '800' : '600', color: colors.text }} numberOfLines={1}>{width >= 600 ? c.name : c.short}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={{ fontSize: 13, color: colors.muted }}>{`${meta.name} (${meta.years}). ${meta.about()}`}</Text>
          {!english && !spanish ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: colors.amberSoft, borderRadius: 10, padding: 10 }}>
              <Feather name="globe" size={16} color={colors.amberText} />
              <Text style={{ flex: 1, fontSize: 13, color: colors.amberText }}>{tx('Este comentario todavía está en inglés. La traducción al español está en camino.')}</Text>
            </View>
          ) : null}
        </View>
        <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 820, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 12, paddingBottom: insets.bottom + 24, gap: 18 }}>
          {verses.length ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[{ on: !whole, t: tx('Estos versículos'), go: () => setWhole(false) }, { on: whole, t: tx('Todo el capítulo'), go: () => setWhole(true) }].map((o) => (
                <Pressable key={o.t} onPress={o.go} accessibilityRole="button" accessibilityState={{ selected: o.on }}
                  style={{ paddingVertical: 7, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: o.on ? colors.blue : colors.border, backgroundColor: o.on ? colors.blueSoft : colors.bg }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: o.on ? colors.blueText : colors.text }}>{o.t}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {failed ? <Text style={{ fontSize: 15, color: colors.red }}>{tx('No se pudo abrir el comentario. Revisá la conexión.')}</Text>
            : !rows ? <ActivityIndicator style={{ marginTop: 30 }} />
            : !shown.length ? <Text style={{ fontSize: 15, color: colors.muted }}>{tx('Este autor no tiene un comentario aparte para estos versículos. Tocá "Todo el capítulo" para ver lo que escribió del capítulo.')}</Text>
            : shown.map(([a, b, t], i) => (
              <View key={`${a}-${b}-${i}`} style={{ gap: 8 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.blueText }}>{label(a, b).toUpperCase()}</Text>
                {paragraphs(t).map((p, j) => (
                  <Text key={j} selectable style={{ fontSize: 17, lineHeight: 27, color: colors.text }}>
                    {p.map((s, k) => <Text key={k} style={s.bold ? { fontWeight: '800' } : null}>{s.t}</Text>)}
                  </Text>
                ))}
              </View>
            ))}
          <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>{tx('Obra de dominio público.')}</Text>
        </ScrollView>
      </View>
    </Modal>
  );
}
