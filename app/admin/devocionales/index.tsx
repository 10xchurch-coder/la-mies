// Cargar el versículo y el devocional de cada día (pastor o secretaría).
// Si un día no tiene nada cargado, la app muestra un versículo general.
import React, { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { BACKGROUNDS, BACKGROUND_NAMES, VerseCard } from '@/components/VerseCard';
import { Button, Card, Choice, Field, Loading, SectionTitle, Segmented } from '@/components/ui';
import { deleteDailyContent, deleteDailyMany, listDailyContent, saveDailyContent } from '@/lib/api';
import { pickAndUploadPhoto } from '@/lib/files';
import { addDays, fmtDateShort, isoDate } from '@/lib/format';
import { useAuth } from '@/store/auth';
import { colors, themed } from '@/theme';
import type { DailyContent } from '@/types';
import { tx } from '@/lib/i18n';

const EMPTY = (d: string): Partial<DailyContent> => ({ on_date: d, reference: '', verse: '', message: '', devotional: '', study: '', prayer: '', background: 'auto' });

export default function Devocionales() {
  const router = useRouter();
  const { church } = useAuth();
  const [rows, setRows] = useState<DailyContent[] | null>(null);
  const [editing, setEditing] = useState<Partial<DailyContent> | null>(null);
  const [busy, setBusy] = useState(false);
  // "Todo lo cargado": todos los días que tienen algo, para elegir varios (o todos) y borrarlos juntos.
  const [all, setAll] = useState(false);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const today = new Date();
  const from = all ? '2000-01-01' : isoDate(addDays(today, -3));
  const to = all ? '2100-12-31' : isoDate(addDays(today, 30));

  const load = useCallback(() => {
    listDailyContent(from, to).then((r) => setRows(r.filter((x) => x.church_id))).catch(() => setRows([]));
  }, [from, to]);
  const togglePick = (id: string) => setPicked((old) => { const n = new Set(old); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const removePicked = () => {
    const ids = [...picked];
    if (!ids.length) return;
    const go = () => { setBusy(true); deleteDailyMany(ids).then(() => { setPicked(new Set()); setPicking(false); load(); }).catch((e) => Alert.alert(tx('No se pudo'), e instanceof Error ? e.message : '')).finally(() => setBusy(false)); };
    const text = tx('Se borran {n} días cargados. Esos días se va a mostrar un versículo general. No se puede deshacer.', { n: ids.length });
    if (Platform.OS === 'web') { if (typeof window !== 'undefined' && window.confirm(text)) go(); return; }
    Alert.alert(tx('¿Borrar {n} días?', { n: ids.length }), text, [{ text: tx('Cancelar'), style: 'cancel' }, { text: tx('Borrar'), style: 'destructive', onPress: go }]);
  };
  useFocusEffect(load);

  const save = async () => {
    if (!editing?.reference?.trim() || !editing.verse?.trim()) {
      Alert.alert(tx('Faltan datos'), tx('Poné la cita (ej. Juan 3:16) y el texto completo del versículo.'));
      return;
    }
    setBusy(true);
    try {
      await saveDailyContent({
        id: editing.id,
        on_date: editing.on_date as string,
        reference: editing.reference.trim(),
        verse: editing.verse.trim(),
        message: editing.message?.trim() || null,
        devotional: editing.devotional?.trim() || null,
        study: editing.study?.trim() || null,
        prayer: editing.prayer?.trim() || null,
        background: editing.background || 'auto',
      });
      setEditing(null);
      load();
    } catch (e) {
      Alert.alert(tx('No se pudo guardar'), e instanceof Error ? e.message : tx('Probá de nuevo'));
    } finally {
      setBusy(false);
    }
  };

  const remove = (row: DailyContent) =>
    Alert.alert(tx('Borrar'), tx('¿Borrar lo cargado para el {fmtDateShort}? Ese día se mostrará un versículo general.', { fmtDateShort: fmtDateShort(row.on_date) }), [
      { text: tx('Cancelar'), style: 'cancel' },
      { text: tx('Borrar'), style: 'destructive', onPress: () => deleteDailyContent(row.id).then(load).catch((e) => Alert.alert(tx('No se pudo'), e instanceof Error ? e.message : '')) },
    ]);

  // Si ese día tiene una foto elegida para el versículo ("u:<id>"), se ofrece para poder volver a ella.
  const saved = editing?.id ? rows?.find((r) => r.id === editing.id)?.background : null;
  const versePhoto = saved && saved.startsWith('u:') ? saved : editing?.background?.startsWith('u:') ? editing.background : null;

  const choosePhoto = async () => {
    if (!church || !editing) return;
    try {
      const p = await pickAndUploadPhoto(church.id);
      if (p) setEditing({ ...editing, background: p });
    } catch (e) {
      Alert.alert(tx('No se pudo subir la foto'), e instanceof Error ? e.message : '');
    }
  };

  if (!rows) return <Loading />;

  if (editing) {
    const preview: DailyContent = {
      id: editing.id ?? 'x', church_id: church?.id ?? null, on_date: editing.on_date as string, reference: editing.reference || 'Juan 3:16',
      verse: editing.verse || 'El texto del versículo va a aparecer acá.', message: editing.message || null, devotional: editing.devotional || null, study: editing.study || null, prayer: editing.prayer || null,
      background: editing.background || 'auto', created_by: null, created_at: '',
    };
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Header title={editing.id ? tx('Editar devocional') : tx('Nuevo devocional')} subtitle={fmtDateShort(editing.on_date as string)} back />
        <Screen>
          <VerseCard item={preview} church={church?.name} compact />
          <Field label={tx('Cita')} hint={tx('(ej. Juan 3:16)')} value={editing.reference ?? ''} onChangeText={(t) => setEditing({ ...editing, reference: t })} autoCapitalize="words" />
          <Field label={tx('Versículo completo (RV1960)')} value={editing.verse ?? ''} onChangeText={(t) => setEditing({ ...editing, verse: t })} multiline style={{ minHeight: 110 }} />
          <Field label={tx('Frase corta para la tarjeta')} hint={tx('(opcional)')} value={editing.message ?? ''} onChangeText={(t) => setEditing({ ...editing, message: t })} />
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.label }}>{tx('Fondo de la tarjeta')}</Text>
            <Choice
              options={[
                ...(versePhoto ? [{ value: versePhoto, label: tx('Foto del versículo') }] : []),
                { value: 'auto', label: tx('Foto del día') },
                ...BACKGROUND_NAMES.map((n) => ({ value: n, label: BACKGROUNDS[n].label })),
                { value: '__photo', label: tx('Mi foto…') },
              ]}
              value={!editing.background || editing.background === 'auto' ? 'auto' : BACKGROUNDS[editing.background] || editing.background === versePhoto ? editing.background : '__photo'}
              onChange={(v) => (v === '__photo' ? choosePhoto() : setEditing({ ...editing, background: v }))}
            />
          </View>
          <Field label={tx('Devocional (lectura del día)')} hint={tx('(1 o 2 párrafos; separalos con una línea en blanco)')} value={editing.devotional ?? ''} onChangeText={(t) => setEditing({ ...editing, devotional: t })} multiline style={{ minHeight: 160 }} />
          <Field label={tx('Estudio completo')} hint={tx('(opcional, 5–10 min; pasajes en texto completo; un título va entre ** **, ej. **Para hoy**)')} value={editing.study ?? ''} onChangeText={(t) => setEditing({ ...editing, study: t })} multiline style={{ minHeight: 160 }} />
          <Field label={tx('Oración breve')} hint={tx('(opcional; cierra el estudio a pantalla completa)')} value={editing.prayer ?? ''} onChangeText={(t) => setEditing({ ...editing, prayer: t })} multiline style={{ minHeight: 80 }} />
          <Button title={tx('Guardar')} onPress={save} loading={busy} />
          <Button title={tx('Cancelar')} variant="ghost" onPress={() => setEditing(null)} />
        </Screen>
      </View>
    );
  }

  const days = all ? rows.map((r) => r.on_date) : Array.from({ length: 34 }, (_, i) => isoDate(addDays(today, i - 3)));
  const byDate = new Map(rows.map((r) => [r.on_date, r]));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Devocionales')} subtitle={tx('Un versículo y una lectura por día')} back />
      <Screen>
        <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Feather name="info" size={20} color={colors.green} />
          <Text style={{ flex: 1, fontSize: 13, color: colors.muted, lineHeight: 18 }}>
            {tx('Los días sin nada cargado muestran un versículo general. Lo que cargás acá lo ve solo tu iglesia. Podés escribir el devocional de a varios días por adelantado.')}
          </Text>
        </Card>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title={tx('Subir un archivo')} icon="upload" variant="outline" small style={{ flex: 1 }} onPress={() => router.push('/admin/devocionales/subir' as Href)} />
          <Button title={tx('Programas')} icon="layers" variant="outline" small style={{ flex: 1 }} onPress={() => router.push('/admin/devocionales/programas' as Href)} />
        </View>
        <Segmented options={[{ value: 'next', label: tx('Próximos días') }, { value: 'all', label: tx('Todo lo cargado') }]} value={all ? 'all' : 'next'}
          onChange={(v) => { setAll(v === 'all'); setRows(null); setPicked(new Set()); }} />
        {rows.length ? (
          picking ? (
            <Card style={{ gap: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>{tx('Elegidos: {n} de {total}', { n: picked.size, total: rows.length })}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title={picked.size === rows.length ? tx('Ninguno') : tx('Elegir todos')} small variant="outline" style={{ flex: 1 }}
                  onPress={() => setPicked(picked.size === rows.length ? new Set() : new Set(rows.map((r) => r.id)))} />
                <Button title={tx('Listo')} small variant="ghost" style={{ flex: 1 }} onPress={() => { setPicking(false); setPicked(new Set()); }} />
              </View>
              <Button title={tx('Borrar los elegidos ({n})', { n: picked.size })} icon="trash-2" variant="danger" onPress={removePicked} disabled={!picked.size} loading={busy} />
            </Card>
          ) : (
            <Button title={tx('Elegir varios para borrar')} icon="check-square" variant="ghost" small onPress={() => setPicking(true)} />
          )
        ) : null}
        <Card style={{ padding: 0 }}>
          {!days.length ? <Text style={{ padding: 14, fontSize: 13, color: colors.muted }}>{tx('Todavía no cargaste ningún día.')}</Text> : null}
          {days.map((d, i) => {
            const r = byDate.get(d);
            const isToday = d === isoDate(today);
            const sel = !!r && picked.has(r.id);
            return (
              <Pressable key={d} onPress={() => (picking ? r && togglePick(r.id) : setEditing(r ? { ...r } : EMPTY(d)))} onLongPress={() => r && (picking ? togglePick(r.id) : remove(r))}
                style={[styles.row, i ? { borderTopWidth: 1, borderTopColor: colors.border } : null, isToday && { backgroundColor: colors.greenSoft }, sel && { backgroundColor: colors.redSoft }]}>
                {picking ? <Feather name={sel ? 'check-square' : 'square'} size={20} color={r ? (sel ? colors.red : colors.muted) : colors.border} /> : null}
                <Text style={{ width: 72, fontSize: 13, fontWeight: '800', color: isToday ? colors.greenText : colors.text }}>{isToday ? tx('Hoy') : fmtDateShort(d)}</Text>
                <View style={{ flex: 1 }}>
                  {r ? (
                    <>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{r.reference}</Text>
                      <Text style={{ fontSize: 12, color: colors.muted }} numberOfLines={1}>{r.devotional ? tx('Con devocional') : tx('Solo versículo')}{r.message ? ` · ${r.message}` : ''}</Text>
                    </>
                  ) : (
                    <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Versículo general · tocá para cargar')}</Text>
                  )}
                </View>
                {picking ? null : r ? (
                  <Pressable onPress={() => remove(r)} accessibilityLabel={tx('Borrar')} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name="trash-2" size={18} color={colors.red} />
                  </Pressable>
                ) : (
                  <Feather name="plus-circle" size={20} color={colors.green} />
                )}
              </Pressable>
            );
          })}
        </Card>
        <Button title={tx('Ver el devocional de hoy')} variant="outline" icon="book-open" onPress={() => router.push('/devocional')} />
      </Screen>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, minHeight: 56 },
}));
