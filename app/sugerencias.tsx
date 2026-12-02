// Sugerencias para la iglesia: cualquiera escribe una idea; el pastor y la secretaría las leen y responden.
import React, { useCallback, useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import { SwipeDelete } from '@/components/SwipeDelete';
import { useFocusEffect } from 'expo-router';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Empty, Field, Loading, Segmented, Tag, Toggle } from '@/components/ui';
import { addSuggestion, answerSuggestion, deleteSuggestion, suggestionsList } from '@/lib/api';
import { fmtRelativeDay } from '@/lib/format';
import { errorMessage } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import { colors } from '@/theme';
import type { SuggestionRow } from '@/types';
import { tx } from '@/lib/i18n';

const STATUS: Record<SuggestionRow['status'], { label: string; tone: 'blue' | 'amber' | 'green' }> = {
  new: { get label() { return tx('Nueva'); }, tone: 'blue' }, seen: { get label() { return tx('Leída'); }, tone: 'amber' }, done: { get label() { return tx('Hecha'); }, tone: 'green' },
};

export default function Sugerencias() {
  const { isStaff } = useAuth();
  const [rows, setRows] = useState<SuggestionRow[] | null>(null);
  const [body, setBody] = useState('');
  const [anon, setAnon] = useState(false);
  const [busy, setBusy] = useState(false);
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [reply, setReply] = useState('');

  const load = useCallback(() => {
    suggestionsList().then(setRows).catch(() => setRows([]));
  }, []);
  useFocusEffect(load);

  const send = async () => {
    setBusy(true);
    try {
      await addSuggestion(body.trim(), anon);
      setBody('');
      setAnon(false);
      load();
      Alert.alert(tx('¡Gracias!'), tx('Tu sugerencia le llegó al pastor.'));
    } catch (e) {
      Alert.alert(tx('No se pudo enviar'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = (r: SuggestionRow) => {
    const go = () => { setRows((l) => (l ?? []).filter((x) => x.id !== r.id)); deleteSuggestion(r.id).catch((e) => { Alert.alert(tx('No se pudo borrar'), errorMessage(e)); load(); }); };
    const text = tx('Se borra para siempre: “{body}”', { body: r.body.length > 80 ? `${r.body.slice(0, 80)}…` : r.body });
    if (Platform.OS === 'web') { if (typeof window !== 'undefined' && window.confirm(text)) go(); return; }
    Alert.alert(tx('¿Borrar esta sugerencia?'), text, [{ text: tx('Cancelar'), style: 'cancel' }, { text: tx('Borrar'), style: 'destructive', onPress: go }]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Sugerencias')} subtitle={tx('Ideas y opiniones para la iglesia')} back />
      <Screen>
        <Card style={{ gap: 10 }}>
          <Field label={tx('Tu sugerencia')} value={body} onChangeText={setBody} multiline placeholder={tx('Me gustaría que…')} />
          <Toggle label={tx('Enviar sin mi nombre')} value={anon} onChange={setAnon} />
          <Button title={tx('Enviar al pastor')} icon="send" onPress={send} loading={busy} disabled={body.trim().length < 2} />
        </Card>
        {rows === null ? <Loading /> : !rows.length ? <Empty icon="message-square" title={isStaff ? tx('No hay sugerencias todavía') : tx('Todavía no mandaste sugerencias')} /> : null}
        {(rows ?? []).length > 0 && (isStaff || (rows ?? []).some((r) => r.mine)) ? <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>{tx('Para borrar una: deslizala a la izquierda o mantenela apretada.')}</Text> : null}
        {(rows ?? []).map((r) => (
          <SwipeDelete key={r.id} enabled={isStaff || r.mine} onDelete={() => remove(r)}>
          <Card style={{ gap: 8, padding: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ flex: 1, fontSize: 13, fontWeight: '800', color: colors.text }}>
                {r.mine ? tx('Vos') : r.author ?? tx('Anónimo')} · <Text style={{ fontWeight: '500', color: colors.muted }}>{fmtRelativeDay(r.created_at)}</Text>
              </Text>
              <Tag text={STATUS[r.status].label} tone={STATUS[r.status].tone} />
            </View>
            <Text style={{ fontSize: 15, color: colors.text, lineHeight: 21 }}>{r.body}</Text>
            {r.reply ? <Text style={{ fontSize: 13, color: colors.greenText }}>{tx('Respuesta: {reply}', { reply: r.reply })}</Text> : null}
            {isStaff ? (
              replyFor === r.id ? (
                <View style={{ gap: 8 }}>
                  <Field label={tx('Respuesta')} value={reply} onChangeText={setReply} multiline />
                  <Button title={tx('Guardar')} small onPress={() => answerSuggestion(r.id, r.status === 'new' ? 'seen' : r.status, reply.trim() || null).then(() => { setReplyFor(null); load(); })} />
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Segmented style={{ flex: 1 }} options={[{ value: 'new', label: tx('Nueva') }, { value: 'seen', label: tx('Leída') }, { value: 'done', label: tx('Hecha') }]} value={r.status} onChange={(v) => answerSuggestion(r.id, v, r.reply).then(load)} />
                  <Button title={tx('Responder')} small variant="outline" onPress={() => { setReplyFor(r.id); setReply(r.reply ?? ''); }} />
                </View>
              )
            ) : null}
          </Card>
          </SwipeDelete>
        ))}
      </Screen>
    </View>
  );
}
