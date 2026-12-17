// Chat: arriba una fila para elegir "Toda la iglesia" o cualquiera de mis grupos (Mujeres, Varones, Jóvenes…),
// y "Privados" para los mensajes uno a uno. Abajo, el chat elegido.
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { ChatRoom } from '@/components/ChatRoom';
import { chatAutoSync, churchAllGroups, myGroups, type ChurchGroup, type GroupRow } from '@/lib/groups';
import { fmtRelativeDay } from '@/lib/format';
import { dmInbox } from '@/lib/dm';
import { featureOn } from '@/lib/features';
import { useAuth } from '@/store/auth';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

function Pill({ label, icon, active, badge, onPress }: { label: string; icon: keyof typeof Feather.glyphMap; active: boolean; badge?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }}
      accessibilityLabel={badge ? tx('{label}, {n} sin leer', { label, n: badge }) : label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18,
        backgroundColor: active ? colors.green : colors.bgSoft }}>
      <Feather name={icon} size={15} color={active ? '#FFF' : colors.text} />
      <Text style={{ fontSize: 14, fontWeight: '700', color: active ? '#FFF' : colors.text }}>{label}</Text>
      {badge ? (
        <View style={{ minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? '#FFF' : colors.green }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: active ? colors.green : '#FFF' }}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function ChatIglesia() {
  const router = useRouter();
  const { church, can } = useAuth();
  const overseer = can('admin.permisos');
  const [all, setAll] = useState<ChurchGroup[] | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [dmUnread, setDmUnread] = useState(0);
  const [sel, setSel] = useState<string | null>(null); // null = toda la iglesia
  const dmOn = featureOn(church?.disabled_features, 'mensajes');

  const load = useCallback(() => {
    myGroups().then(setGroups).catch(() => undefined);
  }, []);
  useFocusEffect(useCallback(() => {
    load();
    // Pone a cada uno en Mujeres, Varones o Jóvenes según su ficha.
    chatAutoSync().then(load).catch(() => undefined);
    if (overseer) churchAllGroups().then(setAll).catch(() => undefined);
    if (dmOn) dmInbox().then((r) => setDmUnread(r.filter((x) => x.unread).length)).catch(() => undefined);
  }, [load, dmOn, overseer]));

  const mine = sel ? groups.find((x) => x.id === sel) ?? null : null;
  const other = sel && !mine ? (all ?? []).find((x) => x.id === sel) ?? null : null;
  const g = mine ?? (other ? { id: other.id, name: other.name, members: other.members, admin: true, only_admins: other.only_admins } : null);
  const readOnly = !!g && g.only_admins && !g.admin;
  const pick = (id: string | null) => { setSel(id); setShowAll(false); };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header
        title={showAll ? tx('Todos los grupos') : g ? g.name : tx('Chat de la iglesia')}
        subtitle={showAll ? tx('Solo vos los ves: tocá uno para leerlo o responder') : other ? tx('{n} personas · lo ves como pastor', { n: other.members }) : g ? tx('{n} personas · solo lo ven los del grupo', { n: g.members }) : tx('Lo ve toda la iglesia · mantené apretado un mensaje para más opciones')}
        back
        right={g ? (
          <Pressable onPress={() => router.push({ pathname: '/mensajes/grupo-info', params: { id: g.id } } as unknown as Href)} accessibilityRole="button" accessibilityLabel={tx('Info del grupo')} hitSlop={10}>
            <Feather name="info" size={22} color={colors.text} />
          </Pressable>
        ) : undefined}
      />
      {groups.length || dmOn ? (
        <View style={{ borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingVertical: 8 }}>
            <Pill label={tx('Toda la iglesia')} icon="home" active={!g && !showAll} onPress={() => pick(null)} />
            {groups.map((x) => (
              <Pill key={x.id} label={x.name} icon="users" active={!showAll && g?.id === x.id} badge={g?.id === x.id ? 0 : x.unread} onPress={() => pick(x.id)} />
            ))}
            {other && !showAll ? <Pill label={other.name} icon="eye" active onPress={() => undefined} /> : null}
            {overseer ? <Pill label={tx('Todos los grupos')} icon="grid" active={showAll} onPress={() => setShowAll((v) => !v)} /> : null}
            {dmOn ? <Pill label={tx('Privados')} icon="message-square" active={false} badge={dmUnread} onPress={() => router.push('/mensajes' as Href)} /> : null}
            {dmOn ? <Pill label={tx('Más grupos')} icon="plus" active={false} onPress={() => router.push({ pathname: '/mensajes', params: { ver: 'grupos' } } as unknown as Href)} /> : null}
          </ScrollView>
        </View>
      ) : null}
      {showAll ? (
        <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
          {all === null ? <Text style={{ color: colors.muted, padding: 12 }}>{tx('Cargando…')}</Text> : !all.length ? (
            <Text style={{ color: colors.muted, padding: 12 }}>{tx('La iglesia todavía no tiene grupos de chat.')}</Text>
          ) : all.map((x) => (
            <Pressable key={x.id} onPress={() => pick(x.id)} accessibilityRole="button" accessibilityLabel={tx('Abrir el grupo {name}', { name: x.name })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: x.inside ? colors.greenSoft : colors.bgSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="users" size={20} color={x.inside ? colors.green : colors.muted} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }} numberOfLines={1}>{x.name}</Text>
                <Text style={{ fontSize: 13, color: colors.muted }} numberOfLines={1}>
                  {x.last_body ? `${x.last_name ?? ''}: ${x.last_body}` : x.inside ? tx('{n} personas · estás adentro', { n: x.members }) : tx('{n} personas · no estás adentro', { n: x.members })}
                </Text>
              </View>
              <Text style={{ fontSize: 11, color: colors.muted }}>{fmtRelativeDay(x.last_at)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : g ? (
        <ChatRoom key={g.id} room="group" ministryId={g.id} readOnly={readOnly} features={{ photo: true, doc: true, location: true }}
          placeholder={readOnly ? tx('Solo los administradores escriben en este grupo') : undefined}
          empty={{ title: tx('Todavía no hay mensajes'), text: tx('Lo que escribas acá lo ven solo los del grupo.') }} />
      ) : (
        <ChatRoom key="church" room="church" features={{ photo: true, doc: true, poll: true }} empty={{ title: tx('Todavía no hay mensajes'), text: tx('Saludá a los hermanos. Lo que escribas lo ve toda la iglesia.') }} />
      )}
    </View>
  );
}
