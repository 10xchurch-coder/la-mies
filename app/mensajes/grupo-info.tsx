// Info del grupo: nombre, descripción, quiénes están, administradores, silenciar y salir.
// Los administradores cambian el nombre, suman o sacan personas, nombran otros administradores
// y pueden dejar que solo ellos escriban (para un grupo de avisos).
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Field, Loading, SectionTitle, Tag, Toggle } from '@/components/ui';
import { Face } from '@/components/Face';
import { norm } from '@/lib/desk';
import { dmPeople, type DmPerson } from '@/lib/dm';
import { groupAdd, groupMembers, groupMute, groupRemove, groupRequestAnswer, groupRequests, groupSetAdmin, groupSetListed, groupUpdate, myGroups, type GroupMember, type GroupRequest, type GroupRow } from '@/lib/groups';
import { errorMessage } from '@/lib/supabase';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

const ask = (title: string, text: string, ok: string, go: () => void) => {
  if (Platform.OS === 'web') { if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${text}`)) go(); return; }
  Alert.alert(title, text, [{ text: tx('Cancelar'), style: 'cancel' }, { text: ok, style: 'destructive', onPress: go }]);
};

export default function GrupoInfo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [g, setG] = useState<GroupRow | null | undefined>(undefined);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [adding, setAdding] = useState(false);
  const [people, setPeople] = useState<DmPerson[] | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [requests, setRequests] = useState<GroupRequest[]>([]);

  const load = useCallback(() => {
    myGroups().then((l) => { const x = l.find((r) => r.id === id) ?? null; setG(x); if (x) { setName(x.name); setDesc(x.description ?? ''); } }).catch(() => setG(null));
    groupMembers(id).then(setMembers).catch(() => undefined);
    groupRequests(id).then(setRequests).catch(() => setRequests([]));
  }, [id]);
  useFocusEffect(load);
  const fail = (e: unknown) => Alert.alert(tx('No se pudo'), errorMessage(e));
  const inGroup = useMemo(() => new Set(members.map((m) => m.profile_id)), [members]);
  const shown = useMemo(() => {
    const k = norm(q.trim());
    return (people ?? []).filter((p) => !inGroup.has(p.id) && !p.i_blocked && (!k || norm(p.name).includes(k)));
  }, [people, q, inGroup]);

  if (g === undefined) return <View style={{ flex: 1, backgroundColor: colors.bg }}><Header title={tx('Info del grupo')} back /><Loading /></View>;
  if (!g) return <View style={{ flex: 1, backgroundColor: colors.bg }}><Header title={tx('Info del grupo')} back /><Screen><Text style={{ color: colors.text }}>{tx('Ya no estás en este grupo.')}</Text></Screen></View>;

  const save = () => { setBusy(true); groupUpdate(id, name, desc, g.only_admins).then(load).catch(fail).finally(() => setBusy(false)); };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={g.name} subtitle={tx('{n} personas', { n: members.length })} back />
      <Screen>
        {g.admin ? (
          <Card style={{ gap: 8 }}>
            <Field label={tx('Nombre del grupo')} value={name} onChangeText={setName} maxLength={60} />
            <Field label={tx('Descripción')} hint={tx('(si querés)')} value={desc} onChangeText={setDesc} multiline maxLength={300} />
            {name !== g.name || desc !== (g.description ?? '') ? <Button title={tx('Guardar')} small onPress={save} loading={busy} /> : null}
            <Toggle label={tx('Solo los administradores escriben (grupo de avisos)')} value={g.only_admins} onChange={(v) => groupUpdate(id, g.name, g.description ?? '', v).then(load).catch(fail)} />
          </Card>
        ) : g.description ? <Card><Text style={{ fontSize: 14, color: colors.text }}>{g.description}</Text></Card> : null}

        {g.auto ? (
          <Card style={{ backgroundColor: colors.greenSoft }}>
            <Text style={{ fontSize: 13, color: colors.greenText }}>{tx('Grupo automático: la app suma sola a cada persona según su ficha (sexo, edad y teléfono). El que sale puede volver cuando quiera desde Mensajes → Grupos.')}</Text>
          </Card>
        ) : g.admin ? (
          <Card style={{ gap: 6 }}>
            <Toggle label={tx('Que otros lo vean y pidan entrar')} value={g.listed} onChange={(v) => groupSetListed(id, v).then(load).catch(fail)} />
          </Card>
        ) : null}

        {g.admin && requests.length ? (
          <>
            <SectionTitle>{tx('Piden entrar ({n})', { n: requests.length })}</SectionTitle>
            <Card style={{ padding: 0 }}>
              {requests.map((r, i) => (
                <View key={r.profile_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                  <Face name={r.name} path={r.photo_path} size={38} />
                  <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: colors.text }}>{r.name}</Text>
                  <Button title={tx('Aceptar')} small onPress={() => groupRequestAnswer(id, r.profile_id, true).then(load).catch(fail)} />
                  <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel={tx('Rechazar a {name}', { name: r.name })} onPress={() => groupRequestAnswer(id, r.profile_id, false).then(load).catch(fail)}>
                    <Feather name="x" size={22} color={colors.muted} />
                  </Pressable>
                </View>
              ))}
            </Card>
          </>
        ) : null}

        <Card style={{ gap: 6 }}>
          <Toggle label={tx('Silenciar (no me avisa al teléfono)')} value={g.muted} onChange={(v) => groupMute(id, v).then(load).catch(fail)} />
        </Card>

        <SectionTitle>{tx('Personas ({n})', { n: members.length })}</SectionTitle>
        {g.admin ? (
          adding ? (
            <Card style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 12, backgroundColor: colors.bgSoft, paddingHorizontal: 12 }}>
                <Feather name="search" size={18} color={colors.muted} />
                <TextInput value={q} onChangeText={setQ} autoFocus placeholder={tx('Buscar por nombre')} placeholderTextColor={colors.muted} style={{ flex: 1, fontSize: 16, color: colors.text }} />
              </View>
              {people === null ? <Loading /> : shown.slice(0, 30).map((p) => (
                <Pressable key={p.id} onPress={() => groupAdd(id, [p.id]).then(load).catch(fail)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                  <Face name={p.name} path={p.photo_path} size={32} />
                  <Text style={{ flex: 1, fontSize: 15, color: colors.text }}>{p.name}</Text>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.green }}>{tx('Sumar')}</Text>
                </Pressable>
              ))}
              <Button title={tx('Listo')} variant="ghost" small onPress={() => { setAdding(false); setQ(''); }} />
            </Card>
          ) : <Button title={tx('Sumar personas')} icon="user-plus" variant="outline" small onPress={() => { setAdding(true); if (!people) dmPeople().then(setPeople).catch(() => setPeople([])); }} />
        ) : null}
        <Card style={{ padding: 0 }}>
          {members.map((m, i) => (
            <View key={m.profile_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
              <Face name={m.name} path={m.photo_path} size={38} />
              <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: colors.text }}>{m.me ? tx('{name} (vos)', { name: m.name }) : m.name}</Text>
              {m.admin ? <Tag text={tx('Admin')} tone="green" /> : null}
              {g.admin && !m.me ? (
                <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel={tx('Opciones de {name}', { name: m.name })}
                  onPress={() => Alert.alert(m.name, '', [
                    { text: m.admin ? tx('Quitar como admin') : tx('Hacer admin'), onPress: () => groupSetAdmin(id, m.profile_id, !m.admin).then(load).catch(fail) },
                    { text: tx('Sacar del grupo'), style: 'destructive', onPress: () => groupRemove(id, m.profile_id).then(load).catch(fail) },
                    { text: tx('Cancelar'), style: 'cancel' },
                  ])}>
                  <Feather name="more-vertical" size={20} color={colors.muted} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </Card>
        <Button title={tx('Salir del grupo')} icon="log-out" variant="danger" onPress={() => ask(tx('¿Salir del grupo?'), g.auto ? tx('Dejás de ver los mensajes de “{name}”. Podés volver cuando quieras desde Mensajes → Grupos.', { name: g.name }) : tx('Dejás de ver los mensajes de “{name}”.', { name: g.name }), tx('Salir'),
          () => groupRemove(id, members.find((m) => m.me)?.profile_id ?? '').then(() => router.replace('/mensajes?ver=grupos' as Href)).catch(fail))} />
      </Screen>
    </View>
  );
}
