// Avisos: recordatorios de turnos y clases, anuncios de los líderes, reportes de ausencias.
// Un aviso desaparece de la lista cuando se atiende: al tocarlo (abre lo que corresponde) o con la ✕.
// Los ya atendidos quedan en "Anteriores", plegados.
import React, { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Empty, Loading } from '@/components/ui';
import { listNotifications, markRead } from '@/lib/api';
import { syncAppBadge } from '@/lib/notifPrefs';
import { supabase } from '@/lib/supabase';
import { fmtRelativeDay, fmtTime } from '@/lib/format';
import { useFeatures } from '@/lib/useFeatures';
import { colors } from '@/theme';
import type { NotificationRow } from '@/types';
import { tx } from '@/lib/i18n';

type IconName = React.ComponentProps<typeof Feather>['name'];
const ICON: Record<string, IconName> = { duty: 'calendar', class: 'book-open', ministry: 'volume-2', absences: 'user-x', link: 'link', outing: 'map', dm: 'send', dm_report: 'flag', pastor_msg: 'mail' };

export default function Avisos() {
  const router = useRouter();
  const { pathOk, disabled } = useFeatures();
  const off = disabled.join(',');
  const [rows, setRows] = useState<NotificationRow[] | null>(null);
  const [showOld, setShowOld] = useState(false);

  useFocusEffect(
    useCallback(() => {
      // Los avisos viejos de una función que la iglesia apagó no se muestran (los nuevos ya ni se crean).
      listNotifications().then((list) => setRows(list.filter((n) => !n.link || pathOk(n.link)))).catch(() => setRows([]));
      // Ya miró la campanita: los avisos que había dejan de sumar en el número del ícono (siguen acá).
      supabase.rpc('mark_notifs_seen').then(() => syncAppBadge(), () => undefined);
    }, [off]),
  );

  const open = async (n: NotificationRow) => {
    if (!n.read_at) {
      setRows((r) => r?.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)) ?? null);
      markRead(n.id).catch(() => undefined);
    }
    if (n.link?.startsWith('/')) router.push(n.link as Href);
  };

  const dismiss = (n: NotificationRow) => {
    setRows((r) => r?.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)) ?? null);
    markRead(n.id).catch(() => undefined);
  };

  const pending = rows?.filter((r) => !r.read_at) ?? [];
  const old = rows?.filter((r) => r.read_at) ?? [];
  const unread = pending.length;

  const Item = ({ n }: { n: NotificationRow }) => (
    <Pressable onPress={() => open(n)} style={{ flexDirection: 'row', gap: 12, padding: 12, borderRadius: 14, backgroundColor: n.read_at ? colors.bg : colors.greenSoft, borderWidth: 1, borderColor: n.read_at ? colors.border : '#BFE3CC' }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: n.read_at ? colors.bgSoft : colors.green, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={ICON[n.kind] ?? 'bell'} size={18} color={n.read_at ? colors.green : '#FFF'} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontSize: 15, fontWeight: n.read_at ? '600' : '800', color: colors.text }}>{n.title}</Text>
        <Text style={{ fontSize: 13, color: colors.text, lineHeight: 18 }}>{n.body}</Text>
        <Text style={{ fontSize: 11, color: colors.muted }}>{fmtRelativeDay(n.created_at)} · {fmtTime(n.created_at)}</Text>
      </View>
      {!n.read_at ? (
        <Pressable onPress={() => dismiss(n)} hitSlop={10} accessibilityRole="button" accessibilityLabel={tx('Listo, sacar el aviso')} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="x" size={18} color={colors.muted} />
        </Pressable>
      ) : null}
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header
        title={tx('Avisos')}
        subtitle={unread ? tx('{unread} por atender', { unread }) : tx('Al día')}
        back
        right={unread ? <Text onPress={() => markRead().then(() => listNotifications().then(setRows))} style={{ color: colors.green, fontWeight: '800', padding: 8 }}>{tx('Listo con todos')}</Text> : undefined}
      />
      {rows === null ? <Loading /> : (
        <Screen>
          {!pending.length ? <Empty icon="check-circle" title={tx('Estás al día')} text={tx('Cuando llegue un recordatorio, un anuncio o alguien para seguir, aparece acá. Al atenderlo, desaparece.')} /> : null}
          {pending.map((n) => <Item key={n.id} n={n} />)}
          {old.length ? (
            <Pressable onPress={() => setShowOld((v) => !v)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 10 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.muted }}>{showOld ? tx('Ocultar anteriores') : tx('Ver anteriores ({n})', { n: old.length })}</Text>
              <Feather name={showOld ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
            </Pressable>
          ) : null}
          {showOld ? old.map((n) => <Item key={n.id} n={n} />) : null}
        </Screen>
      )}
    </View>
  );
}
