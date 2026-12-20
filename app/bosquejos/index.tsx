// Mis bosquejos: la biblioteca del predicador. Carpetas que se arman solas (por tema, por libro de la Biblia, por serie,
// sin predicar, predicados hace más de un año, compartidos) y un buscador que mira todo el texto, sin acentos.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { Button, Empty, Loading } from '@/components/ui';
import { useAuth } from '@/store/auth';
import { bookLabel, canPreach, carpetas, importBosquejo, inCarpeta, listBosquejos, readWithAi, searchBosquejos, type Bosquejo, type Carpeta, type Hit } from '@/lib/bosquejos';
import { findRefs } from '@/lib/sermonOutline';
import { pickDocument } from '@/lib/files';
import { fmtDateOnly } from '@/lib/format';
import { fold } from '@/lib/bibleStudy';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

const sameCarpeta = (a: Carpeta, b: Carpeta) => JSON.stringify(a) === JSON.stringify(b);

export default function Bosquejos() {
  const router = useRouter();
  const { church, profile, perms } = useAuth();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const me = profile?.id ?? '';
  const [list, setList] = useState<Bosquejo[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [folder, setFolder] = useState<Carpeta>({ kind: 'todos' });
  const [foldersOpen, setFoldersOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => { listBosquejos().then((r) => { setList(r); setFailed(null); }).catch((e) => setFailed(String(e?.message ?? e))); }, []);
  useFocusEffect(load);

  // El buscador: espera a que se deje de escribir y busca en la base (todo el texto, no solo el título).
  useEffect(() => {
    const k = q.trim();
    if (k.length < 2) { setHits(null); return; }
    const t = setTimeout(() => { searchBosquejos(k).then(setHits).catch(() => setHits([])); }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const folders = useMemo(() => carpetas(list ?? []), [list]);
  const shown = useMemo(() => {
    if (!list) return [];
    let rows = list.filter((b) => inCarpeta(b, folder, me));
    const k = q.trim();
    if (k.length >= 2) {
      // Si escribió una cita ("Juan 3", "Ef 2:8"), también los que nombran ese libro.
      const refs = findRefs(k).refs;
      const score = new Map((hits ?? []).map((h) => [h.id, h.score]));
      const local = fold(k);
      rows = rows.filter((b) => score.has(b.id) || refs.some((r) => b.books.includes(r.book)) || fold(b.title).includes(local));
      rows.sort((a, b) => (score.get(b.id) ?? 0.5) - (score.get(a.id) ?? 0.5));
    }
    return rows;
  }, [list, folder, me, q, hits]);
  const snippet = (id: string) => hits?.find((h) => h.id === id)?.snippet ?? null;

  const upload = async () => {
    if (!church || !profile) return;
    const f = await pickDocument('any');
    if (!f) return;
    if (!/\.(pdf|docx|txt|md)$/i.test(f.name)) {
      Alert.alert(tx('Ese archivo no se puede leer'), tx('Subí el bosquejo en PDF, Word (.docx) o texto (.txt). Si es un Word viejo (.doc), abrilo y guardalo como .docx.'));
      return;
    }
    try {
      setBusy(tx('Subiendo {name}…', { name: f.name }));
      const id = await importBosquejo(church.id, profile.id, f);
      setBusy(tx('La IA está leyendo el bosquejo: título, pasaje y temas…'));
      const ok = await readWithAi(id, folders.temas.map(([t]) => t));
      setBusy(null);
      if (!ok) Alert.alert(tx('Se guardó el archivo'), tx('No se pudo leer con IA ahora. Completá el título, el pasaje y los temas a mano, o probá "Leer con IA" más tarde.'));
      router.push({ pathname: '/bosquejos/[id]', params: { id } });
    } catch (e) {
      setBusy(null);
      Alert.alert(tx('No se pudo subir'), String((e as Error)?.message ?? e));
    }
  };

  if (!canPreach(perms)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Header title={tx('Mis bosquejos')} back />
        <Empty icon="lock" title={tx('Es para los que predican')} text={tx('El pastor te puede dar el permiso "Subir prédicas" desde Roles y permisos.')} />
      </View>
    );
  }

  const folderRow = (c: Carpeta, label: string, n: number | null, icon: React.ComponentProps<typeof Feather>['name']) => {
    const on = sameCarpeta(c, folder);
    return (
      <Pressable key={JSON.stringify(c)} onPress={() => { setFolder(c); setFoldersOpen(false); }} accessibilityRole="button" accessibilityState={{ selected: on }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 10, borderRadius: 10, backgroundColor: on ? colors.greenSoft : 'transparent' }}>
        <Feather name={icon} size={16} color={on ? colors.green : colors.muted} />
        <Text style={{ flex: 1, fontSize: 15, fontWeight: on ? '800' : '600', color: colors.text }} numberOfLines={1}>{label}</Text>
        {n != null ? <Text style={{ fontSize: 13, color: colors.muted }}>{n}</Text> : null}
      </Pressable>
    );
  };
  const all = list ?? [];
  const cnt = (c: Carpeta) => all.filter((b) => inCarpeta(b, c, me)).length;
  const sectionTitle = (t: string) => <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted, marginTop: 12, marginBottom: 2, paddingHorizontal: 10 }}>{t}</Text>;
  const folderList = (
    <View style={{ gap: 1 }}>
      {folderRow({ kind: 'todos' }, tx('Todos'), all.length, 'folder')}
      {folderRow({ kind: 'nopredicado' }, tx('Sin predicar'), cnt({ kind: 'nopredicado' }), 'clock')}
      {folderRow({ kind: 'hace' }, tx('Hace más de un año'), cnt({ kind: 'hace' }), 'rotate-ccw')}
      {all.some((b) => b.owner_id !== me) ? folderRow({ kind: 'compartidos' }, tx('Compartidos conmigo'), cnt({ kind: 'compartidos' }), 'users') : null}
      {folders.temas.length ? sectionTitle(tx('POR TEMA')) : null}
      {folders.temas.map(([t, n]) => folderRow({ kind: 'tema', name: t }, t, n, 'tag'))}
      {all.some((b) => !b.topics.length) ? folderRow({ kind: 'sintema' }, tx('Sin tema'), cnt({ kind: 'sintema' }), 'tag') : null}
      {folders.series.length ? sectionTitle(tx('SERIES')) : null}
      {folders.series.map(([s, n]) => folderRow({ kind: 'serie', name: s }, s, n, 'layers'))}
      {folders.libros.length ? sectionTitle(tx('POR LIBRO DE LA BIBLIA')) : null}
      {folders.libros.map(([b, n]) => folderRow({ kind: 'libro', book: b }, bookLabel(b), n, 'book'))}
    </View>
  );
  const folderName = folder.kind === 'todos' ? tx('Todos') : folder.kind === 'tema' || folder.kind === 'serie' ? folder.name
    : folder.kind === 'libro' ? bookLabel(folder.book) : folder.kind === 'sintema' ? tx('Sin tema') : folder.kind === 'compartidos' ? tx('Compartidos conmigo')
    : folder.kind === 'nopredicado' ? tx('Sin predicar') : tx('Hace más de un año');

  const card = (b: Bosquejo) => {
    const last = [...b.preached].sort().pop();
    const snip = snippet(b.id);
    return (
      <Pressable key={b.id} onPress={() => router.push({ pathname: '/bosquejos/[id]', params: { id: b.id } })} accessibilityRole="button"
        style={{ padding: 14, gap: 6, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <Feather name={b.file_name ? (/\.pdf$/i.test(b.file_name) ? 'file' : 'file-text') : 'edit-3'} size={18} color={colors.green} style={{ marginTop: 2 }} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{b.title}</Text>
            <Text style={{ fontSize: 13, color: colors.muted }}>
              {[b.passage, b.series, last ? tx('Predicado el {d}', { d: fmtDateOnly(last) }) : tx('Sin predicar'), b.owner_id !== me ? tx('Compartido') : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>
        {snip ? <Text style={{ fontSize: 14, color: colors.text, lineHeight: 20, backgroundColor: colors.amberSoft, padding: 8, borderRadius: 8 }} numberOfLines={3}>…{snip.replace(/\s+/g, ' ').trim()}…</Text>
          : b.summary ? <Text style={{ fontSize: 14, color: colors.text, lineHeight: 20 }} numberOfLines={2}>{b.summary}</Text> : null}
        {b.topics.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {b.topics.map((t) => <View key={t} style={{ paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999, backgroundColor: colors.blueSoft }}><Text style={{ fontSize: 12, fontWeight: '700', color: colors.blueText }}>{t}</Text></View>)}
          </View>
        ) : null}
      </Pressable>
    );
  };

  const results = (
    <View style={{ flex: 1, gap: 10 }}>
      {!wide ? (
        <Pressable onPress={() => setFoldersOpen(true)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.bgSoft }}>
          <Feather name="folder" size={16} color={colors.green} />
          <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>{folderName}</Text>
          <Feather name="chevron-down" size={16} color={colors.muted} />
        </Pressable>
      ) : <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{folderName}</Text>}
      {list === null ? <Loading /> : !all.length ? (
        <Empty icon="folder" title={tx('Tu biblioteca está vacía')} text={tx('Escribí un bosquejo nuevo o subí los que ya tenés en Word o PDF. La IA les pone el título, el pasaje y los temas, y quedan ordenados solos.')} />
      ) : !shown.length ? (
        <Text style={{ fontSize: 15, color: colors.muted, paddingVertical: 20 }}>{q.trim() ? tx('No encontramos bosquejos con "{q}".', { q: q.trim() }) : tx('No hay bosquejos en esta carpeta.')}</Text>
      ) : shown.map(card)}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgSoft }}>
      <Header title={tx('Mis bosquejos')} subtitle={tx('Tu biblioteca de prédicas')} back />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, width: '100%', maxWidth: 1200, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: 10 }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: 54, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg }}>
            <Feather name="search" size={20} color={colors.muted} />
            <TextInput value={q} onChangeText={setQ} placeholder={tx('Buscar: gracia, Efesios 2, la oveja perdida…')} placeholderTextColor="#8B918C" autoCorrect={false}
              accessibilityLabel={tx('Buscar en mis bosquejos')} style={[{ flex: 1, fontSize: 17, color: colors.text }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]} />
            {q ? <Pressable onPress={() => setQ('')} accessibilityLabel={tx('Borrar')} hitSlop={8}><Feather name="x" size={18} color={colors.muted} /></Pressable> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title={tx('Nuevo')} icon="plus" onPress={() => router.push({ pathname: '/bosquejos/[id]', params: { id: 'nuevo' } })} style={{ flex: wide ? undefined : 1 }} />
            <Button title={tx('Subir Word o PDF')} icon="upload" variant="outline" onPress={upload} style={{ flex: wide ? undefined : 1 }} />
          </View>
        </View>
        {busy ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.blueSoft }}>
            <Feather name="loader" size={18} color={colors.blueText} />
            <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: colors.blueText }}>{busy}</Text>
          </View>
        ) : null}
        {failed ? <Text style={{ color: colors.red }}>{failed}</Text> : null}
        {wide ? (
          <View style={{ flexDirection: 'row', gap: 18, alignItems: 'flex-start' }}>
            <View style={{ width: 280, padding: 8, borderRadius: 14, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }}>{folderList}</View>
            {results}
          </View>
        ) : results}
      </ScrollView>
      <Modal visible={foldersOpen} transparent animationType="slide" onRequestClose={() => setFoldersOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={() => setFoldersOpen(false)} accessibilityLabel={tx('Cerrar')} />
        <View style={{ maxHeight: '75%', backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}>
          <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 6, paddingHorizontal: 10 }}>{tx('Carpetas')}</Text>
            {folderList}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
