// Mensajes, como WhatsApp: arriba "Chats" (conversaciones privadas) y "Grupos" (los grupos donde estoy, y armar uno nuevo).
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Empty, Loading, RowLink, Segmented, Tag } from '@/components/ui';
import { chatAutoSync, groupPreview, groupRequestJoin, groupsToJoin, myGroups, type GroupRow, type JoinableGroup } from '@/lib/groups';
import { Face } from '@/components/Face';
import { pastorUnread } from '@/lib/api';
import { norm } from '@/lib/desk';
import { dmInbox, dmPeople, dmPreview, type DmPerson, type DmThreadRow } from '@/lib/dm';
import { fmtRelativeDay } from '@/lib/format';
import { useAuth } from '@/store/auth';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

export default function Mensajes() {
  const router = useRouter();
  const { profile } = useAuth();
  const isPastor = profile?.role === 'admin';
  const [rows, setRows] = useState<DmThreadRow[] | null>(null);
  const [people, setPeople] = useState<DmPerson[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState('');
  const [pm, setPm] = useState(0);
  const { ver } = useLocalSearchParams<{ ver?: string }>();
  const [tab, setTab] = useState<'chats' | 'grupos'>(ver === 'grupos' ? 'grupos' : 'chats');
  const [groups, setGroups] = useState<GroupRow[] | null>(null);
  const [joinable, setJoinable] = useState<JoinableGroup[]>([]);
  const [joining, setJoining] = useState<string | null>(null);

  const loadGroups = useCallback(() => {
    myGroups().then(setGroups).catch(() => setGroups((old) => old ?? []));
    groupsToJoin().then(setJoinable).catch(() => undefined);
  }, []);

  useFocusEffect(useCallback(() => {
    loadGroups();
    // Pone a cada uno en Mujeres, Varones o Adolescentes según su ficha, y vuelve a cargar.
    chatAutoSync().then(loadGroups).catch(() => undefined);
    dmInbox().then(setRows).catch(() => setRows((old) => old ?? []));
    pastorUnread().then(setPm).catch(() => undefined);
  }, [loadGroups]));

  const join = async (g: JoinableGroup) => {
    setJoining(g.id);
    try {
      const r = await groupRequestJoin(g.id);
      if (r === 'pedido') Alert.alert(tx('Pedido enviado'), tx('Los administradores de “{name}” van a ver tu pedido.', { name: g.name }));
      loadGroups();
    } catch (e) {
      Alert.alert(tx('No se pudo'), (e as Error).message);
    } finally {
      setJoining(null);
    }
  };

  const open = (id: string, name: string) => router.push({ pathname: '/mensajes/[id]', params: { id, name } } as unknown as Href);
  const startNew = () => {
    setPicking(true);
    if (!people) dmPeople().then(setPeople).catch(() => setPeople([]));
  };
  const shown = useMemo(() => {
    const k = norm(q.trim());
    return (people ?? []).filter((p) => !k || norm(p.name).includes(k));
  }, [people, q]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Mensajes')} subtitle={tab === 'grupos' ? tx('Tus grupos de chat') : tx('Conversaciones privadas con otros hermanos')} back />
      <Screen>
        {!picking ? (
          <Segmented options={[
            { value: 'chats', label: (rows ?? []).some((r) => r.unread) ? tx('Chats ({n})', { n: (rows ?? []).reduce((a, r) => a + (r.unread ? 1 : 0), 0) }) : tx('Chats') },
            { value: 'grupos', label: (groups ?? []).some((g) => g.unread) ? tx('Grupos ({n})', { n: (groups ?? []).reduce((a, g) => a + (g.unread ? 1 : 0), 0) }) : tx('Grupos') },
          ]} value={tab} onChange={(v) => setTab(v as 'chats' | 'grupos')} />
        ) : null}
        {!picking && tab === 'grupos' ? (
          <>
            <Button title={tx('Nuevo grupo')} icon="users" onPress={() => router.push('/mensajes/grupo-nuevo' as Href)} />
            {groups === null ? <Loading /> : !groups.length ? (
              <Empty icon="users" title={tx('Todavía no estás en ningún grupo')} text={tx('Tocá “Nuevo grupo” para armar uno con las personas que quieras. Lo que se escribe lo ven solo los del grupo.')} />
            ) : groups.map((g) => (
              <Pressable key={g.id} accessibilityRole="button" accessibilityLabel={tx('Grupo {name}', { name: g.name })} onPress={() => router.push({ pathname: '/mensajes/grupo/[id]', params: { id: g.id, name: g.name } } as unknown as Href)}>
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
                  <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name="users" size={22} color={colors.green} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 15, fontWeight: g.unread ? '800' : '700', color: colors.text }} numberOfLines={1}>{g.name}{g.muted ? ' 🔕' : ''}</Text>
                    <Text numberOfLines={1} style={{ fontSize: 13, color: g.unread ? colors.text : colors.muted }}>{groupPreview(g)}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={{ fontSize: 11, color: colors.muted }}>{fmtRelativeDay(g.last_at)}</Text>
                    {g.unread ? (
                      <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green }}>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFF' }}>{g.unread}</Text>
                      </View>
                    ) : null}
                  </View>
                </Card>
              </Pressable>
            ))}
            {joinable.length ? (
              <>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted, marginTop: 8 }}>{tx('Grupos a los que podés entrar')}</Text>
                {joinable.map((g) => (
                  <Card key={g.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
                    <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.bgSoft, alignItems: 'center', justifyContent: 'center' }}>
                      <Feather name="users" size={22} color={colors.muted} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }} numberOfLines={1}>{g.name}</Text>
                      <Text numberOfLines={2} style={{ fontSize: 12, color: colors.muted }}>{g.description || tx('{n} personas', { n: g.members })}</Text>
                    </View>
                    {g.requested ? <Tag text={tx('Pedido enviado')} tone="gray" /> : (
                      <Button title={g.auto ? tx('Volver') : tx('Pedir entrar')} small loading={joining === g.id} onPress={() => join(g)} />
                    )}
                  </Card>
                ))}
              </>
            ) : null}
          </>
        ) : picking ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 12, backgroundColor: colors.bgSoft, paddingHorizontal: 12 }}>
              <Feather name="search" size={18} color={colors.muted} />
              <TextInput value={q} onChangeText={setQ} autoFocus placeholder={tx('¿A quién le escribís?')} placeholderTextColor={colors.muted} accessibilityLabel={tx('Buscar a un hermano')} style={{ flex: 1, fontSize: 16, color: colors.text }} />
              <Pressable onPress={() => { setPicking(false); setQ(''); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={tx('Cerrar')}><Feather name="x" size={20} color={colors.muted} /></Pressable>
            </View>
            {people === null ? <Loading /> : !shown.length ? <Empty icon="users" title={tx('No hay nadie con ese nombre')} text={tx('Solo aparecen los hermanos que ya tienen la app.')} /> : null}
            {shown.map((p) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={tx('Escribirle a {name}', { name: p.name })} onPress={() => { setPicking(false); setQ(''); open(p.id, p.name); }}>
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 }}>
                  <Face name={p.name} path={p.photo_path} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{p.name}</Text>
                    {p.title ? <Text style={{ fontSize: 12, color: colors.violetText, fontWeight: '700' }}>{p.title}</Text> : null}
                  </View>
                  {p.i_blocked ? <Tag text={tx('Bloqueado')} tone="red" /> : <Feather name="chevron-right" size={18} color={colors.gray} />}
                </Card>
              </Pressable>
            ))}
          </>
        ) : (
          <>
            <Button title={tx('Nuevo mensaje')} icon="edit" onPress={startNew} />
            <Card style={{ padding: 0 }}>
              {isPastor ? (
                <>
                  <RowLink icon="mail" title={pm ? tx('Mensajes al pastor ({pm} sin leer)', { pm }) : tx('Mensajes al pastor')} subtitle={tx('Lo que te escriben desde “Escribile al pastor”')} onPress={() => router.push('/pastor-bandeja' as Href)} />
                  <RowLink icon="flag" title={tx('Mensajes denunciados')} subtitle={tx('Lo que algún hermano denunció de un mensaje privado')} onPress={() => router.push('/mensajes/denuncias' as Href)} />
                </>
              ) : (
                <RowLink icon="mail" title={pm ? tx('Escribile al pastor ({pm} nuevo{pl})', { pm, pl: pm > 1 ? 's' : '' }) : tx('Escribile al pastor')} subtitle={tx('Solo lo lee el pastor')} onPress={() => router.push('/pastor-hilo' as Href)} />
              )}
            </Card>
            {rows === null ? <Loading /> : !rows.length ? (
              <Empty icon="message-circle" title={tx('Todavía no tenés conversaciones')} text={tx('Tocá “Nuevo mensaje” para escribirle a un hermano. Lo que se escriben lo ven solo ustedes dos.')} />
            ) : rows.map((r) => (
              <Pressable key={r.other_id} accessibilityRole="button" accessibilityLabel={tx('Conversación con {name}{v1}', { name: r.name, v1: r.unread ? tx(', {unread} sin leer', { unread: r.unread }) : '' })} onPress={() => open(r.other_id, r.name)}>
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
                  <Face name={r.name} path={r.photo_path} size={46} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 15, fontWeight: r.unread ? '800' : '700', color: colors.text }}>{r.name}</Text>
                    <Text numberOfLines={1} style={{ fontSize: 13, color: r.unread ? colors.text : colors.muted }}>{r.last_mine ? tx('Vos: ') : ''}{dmPreview(r)}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={{ fontSize: 11, color: colors.muted }}>{fmtRelativeDay(r.last_at)}</Text>
                    {r.unread ? (
                      <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.violet }}>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFF' }}>{r.unread}</Text>
                      </View>
                    ) : null}
                  </View>
                </Card>
              </Pressable>
            ))}
          </>
        )}
      </Screen>
    </View>
  );
}
