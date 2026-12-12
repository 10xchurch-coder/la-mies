// Ajustes → Tarjetas de Inicio: las tarjetas que pasan solas arriba de Iglesia.
//  * Tarjetas propias: un aviso, una campaña… con foto, texto corto, desde/hasta qué día y, si se quiere, a qué evento lleva.
//  * Automáticas: las fechas especiales del calendario de las próximas 2 semanas y la tarjeta "Esta semana en la iglesia".
//    Se pueden ocultar una por una.
// El versículo del día va siempre primero. Lo manejan quienes editan el calendario.
import React, { useCallback, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Field, Loading, SectionTitle, Toggle } from '@/components/ui';
import { EventImage } from '@/components/EventImage';
import { EVENT_IMAGES, guessImageKey } from '@/lib/eventImages';
import { listCancellations, listEvents } from '@/lib/api';
import { announcementCards, isoLocal, type HomeCardRow } from '@/lib/homeDeck';
import { pickAndUploadPhoto } from '@/lib/files';
import { fmtDateAR, parseDateAR } from '@/lib/format';
import { errorMessage, supabase } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';
import type { ChurchEvent } from '@/types';

type Draft = { id?: string; title: string; body: string; image_key: string | null; photo_path: string | null; event_id: string | null; from: string; to: string; active: boolean };
const empty: Draft = { title: '', body: '', image_key: null, photo_path: null, event_id: null, from: '', to: '', active: true };

export default function TarjetasInicio() {
  const { church, can, refreshProfile } = useAuth();
  const allowed = can('cal.editar');
  const [rows, setRows] = useState<HomeCardRow[] | null>(null);
  const [events, setEvents] = useState<ChurchEvent[]>([]);
  const [auto, setAuto] = useState<{ id: string; title: string; date: string }[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);

  const load = useCallback(() => {
    setHidden(((church as unknown as { home_hidden?: string[] } | null)?.home_hidden) ?? []);
    supabase.from('home_cards').select('id, title, body, image_key, photo_path, event_id, starts_on, ends_on, sort_order, active').order('sort_order')
      .then(({ data, error }) => setRows(error ? [] : ((data ?? []) as HomeCardRow[])));
    const t = new Date();
    Promise.all([listEvents(), listCancellations(isoLocal(t), isoLocal(new Date(t.getTime() + 16 * 86400000)))]).then(([e, offs]) => {
      setEvents(e);
      setAuto(announcementCards(e, offs, t, 7).map((c) => ({ id: c.eventId!, title: c.title, date: c.date })));
    }).catch(() => undefined);
  }, [church]);
  useFocusEffect(load);

  const saveHidden = (next: string[]) => {
    const before = hidden;
    setHidden(next);
    supabase.rpc('set_home_hidden', { p_hidden: next }).then(({ error }) => {
      if (error) { setHidden(before); Alert.alert(tx('No se pudo guardar'), errorMessage(error)); }
      else refreshProfile?.();
    });
  };
  const show = (key: string, on: boolean) => saveHidden(on ? hidden.filter((k) => k !== key) : [...hidden.filter((k) => k !== key), key]);

  const save = async () => {
    if (!draft) return;
    const title = draft.title.trim();
    if (!title) { Alert.alert(tx('Falta el título')); return; }
    const from = draft.from.trim() ? parseDateAR(draft.from, true) : null;
    const to = draft.to.trim() ? parseDateAR(draft.to, true) : null;
    if ((draft.from.trim() && !from) || (draft.to.trim() && !to)) { Alert.alert(tx('Revisá la fecha'), tx('Escribila así: 20/12/2026')); return; }
    if (from && to && to < from) { Alert.alert(tx('Revisá las fechas'), tx('El "hasta" es antes del "desde".')); return; }
    const row = {
      title, body: draft.body.trim() || null, image_key: draft.photo_path ? null : (draft.image_key ?? guessImageKey(title)),
      photo_path: draft.photo_path, event_id: draft.event_id, starts_on: from, ends_on: to, active: draft.active,
    };
    const { error } = draft.id
      ? await supabase.from('home_cards').update(row).eq('id', draft.id)
      : await supabase.from('home_cards').insert({ ...row, sort_order: (rows?.length ?? 0) });
    if (error) { Alert.alert(tx('No se pudo guardar'), errorMessage(error)); return; }
    setDraft(null);
    load();
  };
  const remove = (r: HomeCardRow) => Alert.alert(tx('¿Borrar esta tarjeta?'), r.title, [
    { text: tx('Cancelar'), style: 'cancel' },
    { text: tx('Borrar'), style: 'destructive', onPress: async () => {
      const { error } = await supabase.from('home_cards').delete().eq('id', r.id);
      if (error) Alert.alert(tx('No se pudo'), errorMessage(error)); else load();
    } },
  ]);
  const move = async (i: number, dir: -1 | 1) => {
    if (!rows) return;
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
    await Promise.all(next.map((r, k) => supabase.from('home_cards').update({ sort_order: k }).eq('id', r.id)));
  };
  const toggleActive = async (r: HomeCardRow, v: boolean) => {
    setRows((rs) => (rs ?? []).map((x) => (x.id === r.id ? { ...x, active: v } : x)));
    const { error } = await supabase.from('home_cards').update({ active: v }).eq('id', r.id);
    if (error) { Alert.alert(tx('No se pudo guardar'), errorMessage(error)); load(); }
  };

  if (!allowed) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Header title={tx('Tarjetas de Inicio')} back />
        <Screen><Card><Text style={{ fontSize: 15, color: colors.text }}>{tx('Las tarjetas de Inicio las manejan quienes editan el calendario.')}</Text></Card></Screen>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Tarjetas de Inicio')} back />
      <Screen>
        <Card style={{ gap: 6 }}>
          <Text style={{ fontSize: 14, color: colors.text, lineHeight: 20 }}>{tx('Son las tarjetas que pasan solas arriba de Iglesia. Primero va siempre el versículo del día; después, los eventos especiales de esta semana; después, tus tarjetas; y al final, la de las actividades de todas las semanas.')}</Text>
        </Card>

        <SectionTitle>{tx('Tus tarjetas')}</SectionTitle>
        {rows === null ? <Loading /> : (
          <Card style={{ padding: 0 }}>
            {!rows.length ? <Text style={{ padding: 14, fontSize: 14, color: colors.muted }}>{tx('Todavía no hay. Agregá una para un aviso, una campaña o lo que quieras destacar.')}</Text> : null}
            {rows.map((r, i) => (
              <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                <EventImage ev={{ title: r.title, photo_path: r.photo_path, image_key: r.image_key }} width={64} height={44} radius={8} />
                <Pressable style={{ flex: 1 }} onPress={() => setDraft({ id: r.id, title: r.title, body: r.body ?? '', image_key: r.image_key, photo_path: r.photo_path, event_id: r.event_id, from: fmtDateAR(r.starts_on), to: fmtDateAR(r.ends_on), active: r.active })} accessibilityRole="button" accessibilityLabel={tx('Editar {title}', { title: r.title })}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: r.active ? colors.text : colors.muted }} numberOfLines={1}>{r.title}</Text>
                  <Text style={{ fontSize: 12, color: colors.muted }} numberOfLines={1}>
                    {!r.active ? tx('Apagada') : r.starts_on || r.ends_on ? tx('Del {a} al {b}', { a: fmtDateAR(r.starts_on) || tx('hoy'), b: fmtDateAR(r.ends_on) || tx('siempre') }) : tx('Siempre')}
                  </Text>
                </Pressable>
                <View style={{ flexDirection: 'row', gap: 2 }}>
                  <Pressable onPress={() => move(i, -1)} hitSlop={6} style={{ padding: 6, opacity: i ? 1 : 0.3 }} accessibilityLabel={tx('Subir')}><Feather name="chevron-up" size={20} color={colors.text} /></Pressable>
                  <Pressable onPress={() => move(i, 1)} hitSlop={6} style={{ padding: 6, opacity: i < rows.length - 1 ? 1 : 0.3 }} accessibilityLabel={tx('Bajar')}><Feather name="chevron-down" size={20} color={colors.text} /></Pressable>
                  <Pressable onPress={() => toggleActive(r, !r.active)} hitSlop={6} style={{ padding: 6 }} accessibilityLabel={r.active ? tx('Apagar') : tx('Prender')}><Feather name={r.active ? 'eye' : 'eye-off'} size={19} color={r.active ? colors.green : colors.muted} /></Pressable>
                  <Pressable onPress={() => remove(r)} hitSlop={6} style={{ padding: 6 }} accessibilityLabel={tx('Borrar')}><Feather name="trash-2" size={19} color={colors.red} /></Pressable>
                </View>
              </View>
            ))}
          </Card>
        )}
        <Button title={tx('Agregar tarjeta')} icon="plus" onPress={() => setDraft({ ...empty })} />

        <SectionTitle>{tx('Automáticas')}</SectionTitle>
        <Card style={{ padding: 0 }}>
          <View style={{ paddingHorizontal: 12 }}>
            <Toggle label={tx('Esta semana en la iglesia')} hint={tx('Una tarjeta con todas las reuniones y actividades de cada semana, en orden.')} value={!hidden.includes('semana')} onChange={(v) => show('semana', v)} />
          </View>
          {auto.map((a) => (
            <View key={a.id} style={{ paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: colors.border }}>
              <Toggle label={a.title} hint={tx('Fecha especial del calendario · {date}', { date: fmtDateAR(a.date) })} value={!hidden.includes(`evento:${a.id}`)} onChange={(v) => show(`evento:${a.id}`, v)} />
            </View>
          ))}
          {!auto.length ? <Text style={{ padding: 12, fontSize: 13, color: colors.muted, borderTopWidth: 1, borderTopColor: colors.border }}>{tx('No hay eventos especiales en los próximos 7 días. Las que cargues en el calendario aparecen solas.')}</Text> : null}
        </Card>
      </Screen>

      {draft ? <CardEditor draft={draft} setDraft={setDraft} events={events} churchId={church?.id ?? ''} onSave={save} /> : null}
    </View>
  );
}

function CardEditor({ draft, setDraft, events, churchId, onSave }: { draft: Draft; setDraft: (d: Draft | null) => void; events: ChurchEvent[]; churchId: string; onSave: () => void }) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  const key = draft.image_key ?? guessImageKey(draft.title || 'culto');
  const upcoming = events.filter((e) => e.weekly || e.yearly || new Date(e.starts_at).getTime() > Date.now() - 86400000).slice(0, 40);
  const photo = async () => {
    try { const p = await pickAndUploadPhoto(churchId, { free: true, width: 1200 }); if (p) set({ photo_path: p }); }
    catch (e) { Alert.alert(tx('No se pudo subir'), errorMessage(e)); }
  };
  return (
    <Modal visible animationType="slide" onRequestClose={() => setDraft(null)}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10 }}>
          <Text style={{ flex: 1, fontSize: 20, fontWeight: '800', color: colors.text }}>{draft.id ? tx('Editar tarjeta') : tx('Nueva tarjeta')}</Text>
          <Pressable onPress={() => setDraft(null)} hitSlop={10} accessibilityLabel={tx('Cerrar')}><Feather name="x" size={24} color={colors.text} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 30, width: '100%', maxWidth: 700, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <EventImage ev={{ title: draft.title || 'culto', photo_path: draft.photo_path, image_key: key }} width="100%" height={170} radius={16}>
            <View style={{ position: 'absolute', left: 14, right: 14, bottom: 12 }}>
              <Text style={{ fontSize: 22, fontWeight: '800', color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 }} numberOfLines={2}>{draft.title || tx('Título de la tarjeta')}</Text>
              {draft.body ? <Text style={{ fontSize: 14, color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 }} numberOfLines={2}>{draft.body}</Text> : null}
            </View>
          </EventImage>
          <Field label={tx('Título')} value={draft.title} onChangeText={(v) => set({ title: v })} maxLength={80} placeholder={tx('Feria Victoria')} />
          <Field label={tx('Texto corto')} hint={tx('(opcional)')} value={draft.body} onChangeText={(v) => set({ body: v })} maxLength={160} multiline placeholder={tx('Sábado 19 de 9 a 13 h. ¡Traé a un amigo!')} />

          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{tx('Foto')}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button small icon="image" variant="outline" title={draft.photo_path ? tx('Cambiar foto o flyer') : tx('Subir foto o flyer')} onPress={photo} style={{ flex: 1 }} />
            {draft.photo_path ? <Button small variant="ghost" title={tx('Usar una de la app')} onPress={() => set({ photo_path: null })} style={{ flex: 1 }} /> : null}
          </View>
          {!draft.photo_path ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {EVENT_IMAGES.map((x) => (
                <Pressable key={x.key} onPress={() => set({ image_key: x.key })} accessibilityRole="button" accessibilityLabel={x.label} style={{ alignItems: 'center', gap: 4 }}>
                  <EventImage ev={{ title: x.label, photo_path: null, image_key: x.key }} width={72} height={54} radius={10} style={{ borderWidth: 2.5, borderColor: key === x.key ? colors.green : 'transparent' }} />
                  <Text style={{ fontSize: 11, fontWeight: key === x.key ? '800' : '500', color: key === x.key ? colors.greenText : colors.muted }}>{x.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field label={tx('Desde')} hint={tx('(opcional)')} value={draft.from} onChangeText={(v) => set({ from: v })} placeholder="14/12/2026" keyboardType="numbers-and-punctuation" style={{ flex: 1 }} />
            <Field label={tx('Hasta')} hint={tx('(opcional)')} value={draft.to} onChangeText={(v) => set({ to: v })} placeholder="19/12/2026" keyboardType="numbers-and-punctuation" style={{ flex: 1 }} />
          </View>
          <Text style={{ fontSize: 12, color: colors.muted, marginTop: -6 }}>{tx('Sin fechas se muestra siempre. Pasado el "hasta", se esconde sola.')}</Text>

          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{tx('Al tocarla, abre')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {[{ id: null as string | null, title: tx('Nada') }, ...upcoming.map((e) => ({ id: e.id as string | null, title: e.title }))].map((o) => {
              const on = draft.event_id === o.id;
              return (
                <Pressable key={o.id ?? 'nada'} onPress={() => set({ event_id: o.id })} accessibilityRole="button" accessibilityState={{ selected: on }}
                  style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5, borderColor: on ? colors.green : colors.border, backgroundColor: on ? colors.greenSoft : colors.bg }}>
                  <Text style={{ fontSize: 13, fontWeight: on ? '800' : '600', color: on ? colors.greenText : colors.text }} numberOfLines={1}>{o.title}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Toggle label={tx('Mostrar en Inicio')} value={draft.active} onChange={(v) => set({ active: v })} />
          <Button title={tx('Guardar')} icon="check" loading={busy} onPress={async () => { setBusy(true); try { await onSave(); } finally { setBusy(false); } }} />
        </ScrollView>
      </View>
    </Modal>
  );
}
