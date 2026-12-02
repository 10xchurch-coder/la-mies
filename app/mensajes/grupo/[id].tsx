// Un grupo de chat: igual que los otros chats (fotos, documentos, ubicación, tildes, reacciones). Arriba, "Info" del grupo.
import React, { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { ChatRoom } from '@/components/ChatRoom';
import { myGroups, type GroupRow } from '@/lib/groups';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

export default function GrupoChat() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const router = useRouter();
  const [g, setG] = useState<GroupRow | null>(null);
  useFocusEffect(useCallback(() => { myGroups().then((l) => setG(l.find((x) => x.id === id) ?? null)).catch(() => undefined); }, [id]));
  const readOnly = !!g && g.only_admins && !g.admin;
  const info = () => router.push({ pathname: '/mensajes/grupo-info', params: { id } } as unknown as Href);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={g?.name ?? name ?? tx('Grupo')} subtitle={g ? tx('{n} personas · tocá ⓘ para ver el grupo', { n: g.members }) : undefined} back
        right={<Pressable onPress={info} accessibilityRole="button" accessibilityLabel={tx('Info del grupo')} hitSlop={10}><Feather name="info" size={22} color={colors.text} /></Pressable>} />
      <ChatRoom room="group" ministryId={id} readOnly={readOnly} features={{ photo: true, doc: true, location: true }}
        placeholder={readOnly ? tx('Solo los administradores escriben en este grupo') : undefined}
        empty={{ title: tx('Todavía no hay mensajes'), text: tx('Lo que escribas acá lo ven solo los del grupo.') }} />
    </View>
  );
}
