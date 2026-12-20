// Turnos de servicio: quién sirve cada reunión de las próximas semanas (todos los ministerios y quién da cada clase),
// en un solo lugar. Cada uno confirma su turno o avisa que no puede y le pide el cambio a otro hermano.
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { PickerModal } from '@/components/Picker';
import { Button, Card, Empty, Loading, Segmented } from '@/components/ui';
import { useAuth } from '@/store/auth';
import { answerSwap, askSwap, confirmDuty, loadServing, type DutyFull, type ServingData } from '@/lib/servir';
import { listProfiles } from '@/lib/api';
import { dayName, fmtDateOnly } from '@/lib/format';
import { colors } from '@/theme';
import type { Profile } from '@/types';
import { tx } from '@/lib/i18n';

const STATUS = {
  confirmado: { icon: 'check-circle' as const, color: colors.green, label: () => tx('Confirmado') },
  no_puede: { icon: 'x-circle' as const, color: colors.red, label: () => tx('No puede') },
  pendiente: { icon: 'clock' as const, color: colors.muted, label: () => tx('Sin confirmar') },
};

export default function Servir() {
  const router = useRouter();
  const { profile } = useAuth();
  const me = profile?.id ?? '';
  const [data, setData] = useState<ServingData | null>(null);
  const [failed, setFailed] = useState('');
  const [mine, setMine] = useState<'todos' | 'mios'>('todos');
  const [people, setPeople] = useState<Profile[]>([]);
  const [swapFor, setSwapFor] = useState<DutyFull | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    loadServing(me).then((d) => { setData(d); setFailed(''); }).catch((e) => setFailed(String(e?.message ?? e)));
  }, [me]);
  useFocusEffect(load);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); load(); } catch (e) { Alert.alert(tx('No se pudo'), String((e as Error)?.message ?? e)); } finally { setBusy(null); }
  };
  const cantGo = (d: DutyFull) => {
    Alert.alert(tx('¿No podés servir?'), tx('Podés pedirle a otro hermano que te reemplace (le llega el aviso y acepta o no), o solo avisarle al líder.'), [
      { text: tx('Pedir el cambio a alguien'), onPress: () => { listProfiles().then(setPeople).catch(() => undefined); setSwapFor(d); } },
      { text: tx('Solo avisar al líder'), onPress: () => run(d.id, () => confirmDuty(d.id, false)) },
      { text: tx('Cancelar'), style: 'cancel' },
    ]);
  };

  // Todo agrupado por fecha: los turnos de cada ministerio y quién da cada clase.
  const days = useMemo(() => {
    if (!data) return [];
    const dates = new Set<string>([...data.duties.map((d) => d.on_date), ...data.schedule.filter((s) => s.teacher_id || s.teacher_contact_id || s.helper_id || s.helper_contact_id).map((s) => s.on_date)]);
    const nameOf = (id: string | null, c?: { name: string } | null) => c?.name ?? (id ? data.names.get(id) ?? '' : '');
    return [...dates].sort().map((date) => {
      const duties = data.duties.filter((d) => d.on_date === date && (mine === 'todos' || d.profile_id === me));
      const classes = data.schedule.filter((s) => s.on_date === date && (mine === 'todos' || s.teacher_id === me || s.helper_id === me))
        .map((s) => ({ s, cls: data.classes.find((k) => k.id === s.class_id), teacher: nameOf(s.teacher_id, s.teacher_contact), helper: nameOf(s.helper_id, s.helper_contact) }))
        .filter((x) => x.cls && (x.teacher || x.helper))
        .sort((a, b) => (a.cls!.sort_order ?? 0) - (b.cls!.sort_order ?? 0));
      const byMin = data.ministries.filter((m) => !m.is_teaching || duties.some((d) => d.ministry_id === m.id))
        .map((m) => ({ m, list: duties.filter((d) => d.ministry_id === m.id) })).filter((x) => x.list.length);
      return { date, classes, byMin };
    }).filter((d) => d.classes.length || d.byMin.length);
  }, [data, mine, me]);

  const pending = data?.duties.filter((d) => d.profile_id === me && d.status === 'pendiente').length ?? 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgSoft }}>
      <Header title={tx('Turnos de servicio')} subtitle={tx('Quién sirve en cada reunión')} back />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, width: '100%', maxWidth: 900, alignSelf: 'center', paddingBottom: 40 }}>
        {data?.asks.map((a) => (
          <Card key={a.id} style={{ gap: 10, borderWidth: 2, borderColor: colors.amber }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{tx('{name} te pide si podés servir en su lugar', { name: a.from_name || tx('Un hermano') })}</Text>
            {a.duty ? (
              <Text style={{ fontSize: 15, color: colors.text }}>
                {`${dayName(new Date(`${a.duty.on_date}T12:00:00`).getDay())} ${fmtDateOnly(a.duty.on_date)} · ${a.duty.task}`}
                {data.ministries.find((m) => m.id === a.duty!.ministry_id) ? ` · ${data.ministries.find((m) => m.id === a.duty!.ministry_id)!.name}` : ''}
                {a.duty.arrive_time ? tx(' · llegar {t}', { t: a.duty.arrive_time }) : ''}
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title={tx('Sí, voy yo')} icon="check" onPress={() => run(a.id, () => answerSwap(a.id, true))} loading={busy === a.id} style={{ flex: 1 }} />
              <Button title={tx('No puedo')} variant="outline" onPress={() => run(a.id, () => answerSwap(a.id, false))} style={{ flex: 1 }} />
            </View>
          </Card>
        ))}

        <Segmented options={[{ value: 'todos', label: tx('Toda la iglesia') }, { value: 'mios', label: pending ? tx('Los míos ({n} sin confirmar)', { n: pending }) : tx('Los míos') }]} value={mine} onChange={setMine} />

        {failed ? <Text style={{ color: colors.red }}>{failed}</Text> : null}
        {!data ? <Loading /> : !days.length ? (
          <Empty icon="calendar" title={mine === 'mios' ? tx('No tenés turnos en las próximas semanas') : tx('Todavía no hay turnos cargados')}
            text={tx('Cada líder carga los turnos de su ministerio (o los arma solos con "Armar el mes"). Quién da cada clase se carga en Clases.')} />
        ) : days.map(({ date, classes, byMin }) => (
          <Card key={date} style={{ gap: 12 }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>{`${dayName(new Date(`${date}T12:00:00`).getDay())} ${fmtDateOnly(date)}`}</Text>
            {classes.length ? (
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: colors.blueText }}>{tx('ENSEÑANZA')}</Text>
                {classes.map(({ s, cls, teacher, helper }) => {
                  const isMe = s.teacher_id === me || s.helper_id === me;
                  return (
                    <Pressable key={s.id} onPress={() => router.push({ pathname: '/clase/[id]', params: { id: s.class_id } })} accessibilityRole="button"
                      style={{ padding: 10, borderRadius: 10, backgroundColor: isMe ? colors.blueSoft : colors.bgSoft, gap: 2 }}>
                      <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{cls!.name}</Text>
                      <Text style={{ fontSize: 14, color: colors.text }}>
                        {teacher ? tx('Enseña: {n}', { n: teacher }) : tx('Enseña: falta')}{helper ? tx(' · Ayuda: {n}', { n: helper }) : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {byMin.map(({ m, list }) => (
              <View key={m.id} style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: colors.greenText }}>{m.name.toUpperCase()}</Text>
                {list.map((d) => {
                  const isMe = d.profile_id === me;
                  const st = STATUS[d.status] ?? STATUS.pendiente;
                  return (
                    <View key={d.id} style={{ padding: 10, borderRadius: 10, backgroundColor: isMe ? colors.greenSoft : colors.bgSoft, gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Feather name={st.icon} size={18} color={st.color} accessibilityLabel={st.label()} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{d.who || tx('Sin asignar')}{isMe ? tx(' (vos)') : ''}</Text>
                          <Text style={{ fontSize: 13, color: colors.muted }}>{[d.task, d.arrive_time ? tx('llegar {t}', { t: d.arrive_time }) : null, st.label()].filter(Boolean).join(' · ')}</Text>
                        </View>
                      </View>
                      {isMe && d.status !== 'confirmado' ? (
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          {d.status === 'pendiente' ? <Button small title={tx('Confirmo')} icon="check" onPress={() => run(d.id, () => confirmDuty(d.id, true))} loading={busy === d.id} style={{ flex: 1 }} /> : null}
                          <Button small title={d.status === 'no_puede' ? tx('Pedir el cambio') : tx('No puedo')} variant="outline" onPress={() => cantGo(d)} style={{ flex: 1 }} />
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ))}
          </Card>
        ))}
      </ScrollView>
      <PickerModal visible={!!swapFor} title={tx('¿A quién le pedís el cambio?')}
        items={people.filter((p) => p.id !== me && !p.disabled_at).map((p) => ({ id: p.id, title: p.display_name ?? '' }))}
        onClose={() => setSwapFor(null)}
        onPick={(id) => { const d = swapFor; setSwapFor(null); if (id && d) run(d.id, () => askSwap(d.id, id)); }} />
    </View>
  );
}
