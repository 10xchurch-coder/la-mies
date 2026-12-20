// Un bosquejo: la ficha (título, pasaje, serie, temas, resumen, cuándo se predicó) y el bosquejo en sí.
// Si vino de un archivo, se puede abrir el archivo y volver a leerlo con IA. "nuevo" = uno en blanco.
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { Button, Card, Field, Loading, Toggle } from '@/components/ui';
import { useAuth } from '@/store/auth';
import { TEMAS_SUGERIDOS, createBosquejo, deleteBosquejo, fileUrl, getBosquejo, listBosquejos, readWithAi, saveBosquejo, type Bosquejo } from '@/lib/bosquejos';
import { findRefs } from '@/lib/sermonOutline';
import { fmtDateOnly } from '@/lib/format';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export default function BosquejoScreen() {
  const params = useLocalSearchParams<{ id: string; titulo?: string; pasaje?: string; texto?: string }>();
  const router = useRouter();
  const { profile } = useAuth();
  const isNew = params.id === 'nuevo';
  const [b, setB] = useState<Bosquejo | null>(null);
  const [title, setTitle] = useState(params.titulo ?? '');
  const [passage, setPassage] = useState(params.pasaje ?? '');
  const [series, setSeries] = useState('');
  const [summary, setSummary] = useState('');
  const [body, setBody] = useState(params.texto ?? '');
  const [topics, setTopics] = useState<string[]>([]);
  const [preached, setPreached] = useState<string[]>([]);
  const [shared, setShared] = useState(false);
  const [newTopic, setNewTopic] = useState('');
  const [known, setKnown] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const [dirty, setDirty] = useState(false);

  const fill = (r: Bosquejo) => {
    setB(r); setTitle(r.title); setPassage(r.passage ?? ''); setSeries(r.series ?? ''); setSummary(r.summary ?? ''); setBody(r.body ?? '');
    setTopics(r.topics); setPreached(r.preached); setShared(r.shared); setDirty(false);
  };
  useEffect(() => {
    if (!isNew) getBosquejo(params.id).then((r) => r && fill(r)).catch(() => undefined);
    listBosquejos().then((all) => setKnown([...new Set(all.flatMap((x) => x.topics))])).catch(() => undefined);
  }, [params.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const mine = isNew || b?.owner_id === profile?.id;
  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); setDirty(true); };
  const suggestions = useMemo(() => {
    const k = newTopic.trim().toLowerCase();
    return [...new Set([...known, ...TEMAS_SUGERIDOS()])].filter((t) => !topics.includes(t) && (!k || t.toLowerCase().includes(k))).slice(0, 12);
  }, [known, topics, newTopic]);
  const ref = findRefs(passage).refs[0];

  const save = async (leave = false) => {
    setSaving(true);
    try {
      const patch = { title: title.trim() || tx('Bosquejo sin título'), passage: passage.trim() || null, series: series.trim() || null, summary: summary.trim() || null, body, topics, preached, shared };
      if (isNew) {
        const id = await createBosquejo(patch);
        router.replace({ pathname: '/bosquejos/[id]', params: { id } });
      } else if (b) {
        await saveBosquejo(b.id, patch, b);
        setDirty(false);
        if (leave) router.back();
      }
    } catch (e) {
      Alert.alert(tx('No se pudo guardar'), String((e as Error)?.message ?? e));
    } finally { setSaving(false); }
  };
  const remove = () => {
    if (!b) return;
    Alert.alert(tx('¿Borrar este bosquejo?'), tx('Se borra "{t}" y su archivo. No se puede deshacer.', { t: b.title }), [
      { text: tx('Cancelar'), style: 'cancel' },
      { text: tx('Borrar'), style: 'destructive', onPress: () => { deleteBosquejo(b).then(() => router.back()).catch((e) => Alert.alert(tx('No se pudo borrar'), String(e?.message ?? e))); } },
    ]);
  };
  const reread = async () => {
    if (!b) return;
    setReading(true);
    const ok = await readWithAi(b.id, known);
    setReading(false);
    if (ok) { const r = await getBosquejo(b.id); if (r) fill(r); }
    else Alert.alert(tx('No se pudo leer con IA'), tx('Probá de nuevo en un rato.'));
  };
  const openFile = async () => {
    if (!b?.file_path) return;
    const u = await fileUrl(b.file_path);
    if (!u) return;
    if (Platform.OS === 'web') window.open(u, '_blank'); else Linking.openURL(u);
  };
  const addTopic = (t: string) => { const v = t.trim(); if (v && !topics.includes(v)) edit(setTopics)([...topics, v]); setNewTopic(''); };

  if (!isNew && !b) return <View style={{ flex: 1, backgroundColor: colors.bg }}><Header title={tx('Bosquejo')} back /><Loading /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgSoft }}>
      <Header title={isNew ? tx('Bosquejo nuevo') : title || tx('Bosquejo')} subtitle={b?.passage ?? undefined} back
        right={mine ? <Button small title={dirty || isNew ? tx('Guardar') : tx('Guardado')} icon="check" onPress={() => save()} loading={saving} disabled={!dirty && !isNew} /> : undefined} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, width: '100%', maxWidth: 900, alignSelf: 'center', paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {!mine ? <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Este bosquejo lo compartió otro predicador: lo podés leer pero no cambiar.')}</Text> : null}
        {b?.ai_read ? (
          <View style={{ flexDirection: 'row', gap: 8, padding: 10, borderRadius: 10, backgroundColor: colors.blueSoft }}>
            <Feather name="cpu" size={16} color={colors.blueText} />
            <Text style={{ flex: 1, fontSize: 13, color: colors.blueText }}>{tx('La IA leyó el archivo y completó el título, el pasaje, los temas y el resumen. Revisá que esté bien.')}</Text>
          </View>
        ) : null}
        <Card style={{ gap: 12 }}>
          <Field label={tx('Título')} value={title} onChangeText={edit(setTitle)} editable={mine} placeholder={tx('Ej.: Cántaros vacíos')} />
          <Field label={tx('Pasaje principal')} value={passage} onChangeText={edit(setPassage)} editable={mine} placeholder={tx('Ej.: Juan 4:1-30')} />
          {ref ? (
            <Pressable onPress={() => router.push(`/biblia/leer?libro=${ref.book}&cap=${ref.chapter}&ver=${ref.from}` as never)} accessibilityRole="link" style={{ marginTop: -4 }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: colors.blueText }}>{tx('Abrir el pasaje en la Biblia')}</Text>
            </Pressable>
          ) : null}
          <Field label={tx('Serie')} hint={tx('(opcional)')} value={series} onChangeText={edit(setSeries)} editable={mine} placeholder={tx('Ej.: Proverbios 31')} />
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{tx('Temas')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {topics.map((t) => (
                <Pressable key={t} disabled={!mine} onPress={() => edit(setTopics)(topics.filter((x) => x !== t))} accessibilityLabel={tx('Quitar el tema {t}', { t })}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 11, borderRadius: 999, backgroundColor: colors.blue }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#fff' }}>{t}</Text>
                  {mine ? <Feather name="x" size={13} color="#fff" /> : null}
                </Pressable>
              ))}
              {!topics.length ? <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Sin temas todavía.')}</Text> : null}
            </View>
            {mine ? (
              <>
                <TextInput value={newTopic} onChangeText={setNewTopic} onSubmitEditing={() => addTopic(newTopic)} placeholder={tx('Agregar un tema y Enter')} placeholderTextColor="#8B918C"
                  style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 15, color: colors.text, backgroundColor: colors.bg }} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {suggestions.map((t) => (
                    <Pressable key={t} onPress={() => addTopic(t)} style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.border }}>
                      <Text style={{ fontSize: 13, color: colors.text }}>+ {t}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
          </View>
          <Field label={tx('Resumen')} hint={tx('(una o dos frases)')} value={summary} onChangeText={edit(setSummary)} editable={mine} multiline />
        </Card>

        <Card style={{ gap: 10 }}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{tx('El bosquejo')}</Text>
          <TextInput value={body} onChangeText={edit(setBody)} editable={mine} multiline placeholder={tx('Escribí o pegá el bosquejo: título, puntos, citas, ilustraciones…')} placeholderTextColor="#8B918C"
            style={{ minHeight: 360, textAlignVertical: 'top', fontSize: 16, lineHeight: 24, color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, backgroundColor: colors.bg }} />
          {b?.file_name ? (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="paperclip" size={16} color={colors.muted} />
                <Text style={{ flex: 1, fontSize: 14, color: colors.text }} numberOfLines={1}>{b.file_name}</Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Button small title={tx('Abrir el archivo')} icon="external-link" variant="outline" onPress={openFile} />
                {mine ? <Button small title={tx('Leer con IA otra vez')} icon="cpu" variant="outline" onPress={reread} loading={reading} /> : null}
              </View>
            </View>
          ) : null}
        </Card>

        <Card style={{ gap: 10 }}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{tx('Cuándo lo prediqué')}</Text>
          {preached.length ? [...preached].sort().reverse().map((d) => (
            <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Feather name="calendar" size={15} color={colors.muted} />
              <Text style={{ flex: 1, fontSize: 15, color: colors.text }}>{fmtDateOnly(d)}</Text>
              {mine ? <Pressable onPress={() => edit(setPreached)(preached.filter((x) => x !== d))} accessibilityLabel={tx('Quitar')} hitSlop={8}><Feather name="x" size={16} color={colors.muted} /></Pressable> : null}
            </View>
          )) : <Text style={{ fontSize: 14, color: colors.muted }}>{tx('Todavía no lo predicaste.')}</Text>}
          {mine && !preached.includes(today()) ? <Button small title={tx('Lo prediqué hoy')} icon="check" variant="outline" onPress={() => edit(setPreached)([...preached, today()])} style={{ alignSelf: 'flex-start' }} /> : null}
        </Card>

        {mine ? (
          <Card style={{ gap: 10 }}>
            <Toggle label={tx('Compartir con los que predican en la iglesia')} hint={tx('Lo pueden leer (no cambiar) los demás predicadores y el equipo de la iglesia.')} value={shared} onChange={edit(setShared)} />
          </Card>
        ) : null}
        {mine ? <Button title={tx('Guardar')} icon="check" onPress={() => save()} loading={saving} disabled={!dirty && !isNew} /> : null}
        {mine && b ? <Button title={tx('Borrar el bosquejo')} icon="trash-2" variant="danger" onPress={remove} /> : null}
      </ScrollView>
    </View>
  );
}
