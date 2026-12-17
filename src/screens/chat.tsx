// Chat: arriba una fila para elegir "Toda la iglesia" o cualquiera de mis grupos (Mujeres, Varones, Jóvenes…),
// y "Privados" para los mensajes uno a uno. Abajo, el chat elegido.
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { ChatRoom } from '@/components/ChatRoom';
import { chatAutoSync, myGroups, type GroupRow } from '@/lib/groups';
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
  const { church } = useAuth();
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
    if (dmOn) dmInbox().then((r) => setDmUnread(r.filter((x) => x.unread).length)).catch(() => undefined);
  }, [load, dmOn]));

  const g = sel ? groups.find((x) => x.id === sel) ?? null : null;
  const readOnly = !!g && g.only_admins && !g.admin;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header
        title={g ? g.name : tx('Chat de la iglesia')}
        subtitle={g ? tx('{n} personas · solo lo ven los del grupo', { n: g.members }) : tx('Lo ve toda la iglesia · mantené apretado un mensaje para más opciones')}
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
            <Pill label={tx('Toda la iglesia')} icon="home" active={!g} onPress={() => setSel(null)} />
            {groups.map((x) => (
              <Pill key={x.id} label={x.name} icon="users" active={g?.id === x.id} badge={g?.id === x.id ? 0 : x.unread} onPress={() => setSel(x.id)} />
            ))}
            {dmOn ? <Pill label={tx('Privados')} icon="message-square" active={false} badge={dmUnread} onPress={() => router.push('/mensajes' as Href)} /> : null}
            {dmOn ? <Pill label={tx('Más grupos')} icon="plus" active={false} onPress={() => router.push({ pathname: '/mensajes', params: { ver: 'grupos' } } as unknown as Href)} /> : null}
          </ScrollView>
        </View>
      ) : null}
      {g ? (
        <ChatRoom key={g.id} room="group" ministryId={g.id} readOnly={readOnly} features={{ photo: true, doc: true, location: true }}
          placeholder={readOnly ? tx('Solo los administradores escriben en este grupo') : undefined}
          empty={{ title: tx('Todavía no hay mensajes'), text: tx('Lo que escribas acá lo ven solo los del grupo.') }} />
      ) : (
        <ChatRoom key="church" room="church" features={{ photo: true, doc: true, poll: true }} empty={{ title: tx('Todavía no hay mensajes'), text: tx('Saludá a los hermanos. Lo que escribas lo ve toda la iglesia.') }} />
      )}
    </View>
  );
}
