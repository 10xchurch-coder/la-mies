// Comentarios del versículo (o del capítulo): pestañas por autor y el texto con párrafos.
// En las Biblias en español: primero "La Mies" (lo básico y, al tocar, el estudio a fondo); Henry, JFB y Gill dicen
// "próximamente en español" y se pueden leer en inglés mientras tanto. En la King James: Henry, JFB y Gill en inglés.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { COMMENTARIES, SPANISH_READY, entriesFor, loadCommentary, paragraphs, type CommentaryEntry, type CommentaryId } from '@/lib/commentaries';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';
import { CommentaryHelps } from './CommentaryHelps';

type Props = { visible: boolean; onClose: () => void; english: boolean; bookName: string; book: number; chapter: number; verses: number[] };
type ViewProps = Omit<Props, 'visible'> & { active: boolean; panel?: boolean; text?: string };

function Paras({ text, size = 17 }: { text: string; size?: number }) {
  return (
    <>
      {paragraphs(text).map((p, j) => (
        <Text key={j} selectable style={{ fontSize: size, lineHeight: Math.round(size * 1.6), color: colors.text }}>
          {p.map((s, k) => <Text key={k} style={s.bold ? { fontWeight: '800' } : null}>{s.t}</Text>)}
        </Text>
      ))}
    </>
  );
}

/** El comentario en sí: lo usan la hoja que sube desde abajo y el panel al lado de la Biblia (vista "Biblia y comentario"). */
function CommentaryView({ active: visible, onClose, english, bookName, book, chapter, verses, panel, text }: ViewProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const list = COMMENTARIES.filter((c) => !(english && c.spanishOnly));
  const [author, setAuthor] = useState<CommentaryId>(english ? 'mh' : 'lamies');
  const [rows, setRows] = useState<CommentaryEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [whole, setWhole] = useState(false);
  const [deep, setDeep] = useState(false);
  const [readEnglish, setReadEnglish] = useState(false);
  // La introducción al libro (comentario La Mies): está guardada como el "capítulo 0".
  const [intro, setIntro] = useState(false);
  const showIntro = intro && author === 'lamies' && !english;
  // En español: se busca el capítulo traducido; si todavía no está, "próximamente" con la opción de leerlo en inglés.
  const lang = english || readEnglish ? 'en' : 'es';
  const soon = !english && !readEnglish && author !== 'lamies' && rows !== null && !failed && rows.length === 0;
  const vkey = verses.join(',');
  useEffect(() => { setWhole(false); }, [vkey, book, chapter]);
  useEffect(() => { setAuthor(english ? 'mh' : 'lamies'); }, [english]);
  useEffect(() => { setReadEnglish(false); }, [author]);
  useEffect(() => { setIntro(false); }, [book]);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setRows(null); setFailed(false);
    loadCommentary(author, lang, book, showIntro ? 0 : chapter)
      .then((r) => alive && setRows(r))
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [visible, author, lang, book, chapter, showIntro]);

  const shown = rows ? (showIntro ? rows : entriesFor(rows, whole ? [] : verses)) : [];
  const range = verses.length ? (Math.min(...verses) === Math.max(...verses) ? `:${verses[0]}` : `:${Math.min(...verses)}-${Math.max(...verses)}`) : '';
  const meta = COMMENTARIES.find((c) => c.id === author)!;
  const label = (a: number, b: number) => (showIntro ? tx('Introducción a {name}', { name: bookName }) : a === 0 ? tx('Introducción') : a === b || !b ? `${bookName} ${chapter}:${a}` : `${bookName} ${chapter}:${a}-${b}`);
  const twoLevels = author === 'lamies';
  const chip = (on: boolean, t: string, go: () => void) => (
    <Pressable key={t} onPress={go} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingVertical: 7, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: on ? colors.blue : colors.border, backgroundColor: on ? colors.blueSoft : colors.bg }}>
      <Text style={{ fontSize: 13, fontWeight: '700', color: on ? colors.blueText : colors.text }}>{t}</Text>
    </Pressable>
  );

  const fg = text ?? colors.text;
  return (
      <>
        <View style={{ width: '100%', maxWidth: 820, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Feather name="book-open" size={20} color={colors.blueText} />
            <Text style={{ flex: 1, fontSize: panel ? 16 : 18, fontWeight: '800', color: fg }} numberOfLines={1}>{showIntro ? tx('Introducción a {name}', { name: bookName }) : tx('Comentario · {ref}', { ref: `${bookName} ${chapter}${range}` })}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={panel ? tx('Cerrar el comentario') : tx('Cerrar')} hitSlop={10}><Feather name="x" size={24} color={colors.muted} /></Pressable>
          </View>
          <View style={{ flexDirection: 'row', padding: 3, borderRadius: 12, backgroundColor: colors.border }}>
            {list.map((c) => {
              const later = !english && !SPANISH_READY.includes(c.id) && c.id !== 'mh';
              return (
                <Pressable key={c.id} onPress={() => setAuthor(c.id)} accessibilityRole="tab" accessibilityState={{ selected: author === c.id }}
                  style={{ flex: 1, paddingVertical: 7, borderRadius: 10, alignItems: 'center', backgroundColor: author === c.id ? colors.bg : 'transparent' }}>
                  <Text style={{ fontSize: 14, fontWeight: author === c.id ? '800' : '600', color: colors.text }} numberOfLines={1}>{width >= 700 ? c.name : c.short}</Text>
                  {later ? <Text style={{ fontSize: 10, fontWeight: '700', color: colors.amberText }}>{tx('Próximamente')}</Text> : null}
                </Pressable>
              );
            })}
          </View>
          <Text style={{ fontSize: 13, color: colors.muted }}>{author === 'lamies' ? meta.about() : `${meta.name} (${meta.years}). ${meta.about()}`}</Text>
        </View>
        <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 820, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 12, paddingBottom: (panel ? 0 : insets.bottom) + 24, gap: 18 }}>
          {soon ? (
            <View style={{ gap: 12, alignItems: 'flex-start', backgroundColor: colors.amberSoft, borderRadius: 14, padding: 16 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: colors.amberText }}>{tx('Próximamente en español')}</Text>
              <Text style={{ fontSize: 15, color: colors.amberText, lineHeight: 21 }}>{tx('Este capítulo del comentario de {name} todavía no está traducido. Mientras tanto, podés leerlo en inglés.', { name: meta.name })}</Text>
              <Pressable onPress={() => setReadEnglish(true)} accessibilityRole="button"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.bg }}>
                <Feather name="globe" size={16} color={colors.text} />
                <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>{tx('Leer en inglés')}</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {verses.length || twoLevels ? (
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {twoLevels && !english ? chip(showIntro, tx('Introducción al libro'), () => setIntro(!intro)) : null}
                  {verses.length && !showIntro ? [chip(!whole, tx('Estos versículos'), () => setWhole(false)), chip(whole, tx('Todo el capítulo'), () => setWhole(true))] : null}
                  {twoLevels ? [chip(!deep, tx('Lo básico'), () => setDeep(false)), chip(deep, tx('Estudio a fondo'), () => setDeep(true))] : null}
                </View>
              ) : null}
              {/* El mapa del capítulo (o del libro) y las ayudas: arriba cuando se lee todo; abajo cuando se eligieron versículos. */}
              {!english && (showIntro || whole || !verses.length) ? <CommentaryHelps book={book} chapter={chapter} whole={showIntro} /> : null}
              {failed ? <Text style={{ fontSize: 15, color: colors.red }}>{tx('No se pudo abrir el comentario. Revisá la conexión.')}</Text>
                : !rows ? <ActivityIndicator style={{ marginTop: 30 }} />
                : !rows.length && author === 'lamies' ? (
                  <View style={{ gap: 8, backgroundColor: colors.blueSoft, borderRadius: 14, padding: 16 }}>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: colors.blueText }}>{tx('Se está escribiendo')}</Text>
                    <Text style={{ fontSize: 15, color: colors.blueText, lineHeight: 21 }}>{showIntro ? tx('La introducción a este libro todavía no está lista. Va a aparecer acá en cuanto se termine.') : tx('El comentario de este capítulo todavía no está listo. Va a aparecer acá en cuanto se termine.')}</Text>
                  </View>
                )
                : !shown.length ? <Text style={{ fontSize: 15, color: colors.muted }}>{tx('Este autor no tiene un comentario aparte para estos versículos. Tocá "Todo el capítulo" para ver lo que escribió del capítulo.')}</Text>
                : shown.map((r, i) => (
                  <View key={`${r[0]}-${r[1]}-${i}`} style={{ gap: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: colors.blueText }}>{label(r[0], r[1]).toUpperCase()}</Text>
                    <Paras text={r[2]} />
                    {r.length > 3 && deep ? (
                      <View style={{ gap: 8, borderLeftWidth: 3, borderLeftColor: colors.blue, paddingLeft: 12, marginTop: 2 }}>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted }}>{tx('ESTUDIO A FONDO')}</Text>
                        <Paras text={r[3] as string} />
                      </View>
                    ) : null}
                  </View>
                ))}
              {!english && !showIntro && !whole && verses.length ? <CommentaryHelps book={book} chapter={chapter} whole={false} /> : null}
              <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>{author === 'lamies' ? tx('Comentario La Mies · Iglesia Bautista Victoria.') : lang === 'es' ? tx('Obra de dominio público, traducida al español para La Mies con ayuda de inteligencia artificial y revisada.') : tx('Obra de dominio público.')}</Text>
            </>
          )}
        </ScrollView>
      </>
  );
}

export function BibleCommentarySheet({ visible, ...rest }: Props) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={rest.onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={rest.onClose} accessibilityLabel={tx('Cerrar')} />
      <View style={{ height: '86%', backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}>
        <CommentaryView active={visible} {...rest} />
      </View>
    </Modal>
  );
}

/** El comentario como una página al lado del capítulo (o abajo, en el teléfono). Sigue los versículos que se tocan. */
export function BibleCommentaryPanel(props: Omit<Props, 'visible'>) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <CommentaryView active panel {...props} />
    </View>
  );
}
