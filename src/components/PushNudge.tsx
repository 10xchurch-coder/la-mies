// Si el teléfono tiene los avisos apagados para La Mies, solo se ve el numerito dentro de la app.
// Esta tarjeta en el inicio pide prenderlos, para que el aviso aparezca en la pantalla y diga de qué se trata.
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, Pressable, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import { registerForPush } from '@/lib/push';
import { useAuth } from '@/store/auth';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

const HIDE_KEY = 'lamies.avisos.nudge_oculto_hasta';

export function PushNudge() {
  const { session } = useAuth();
  const [show, setShow] = useState(false);

  const check = useCallback(async () => {
    if (Platform.OS === 'web' || !session) return setShow(false);
    try {
      const until = Number((await AsyncStorage.getItem(HIDE_KEY)) ?? 0);
      if (until > Date.now()) return setShow(false);
      const p = await Notifications.getPermissionsAsync();
      setShow(!p.granted);
    } catch { setShow(false); }
  }, [session]);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') check(); });
    return () => sub.remove();
  }, [check]);

  if (!show) return null;

  const turnOn = async () => {
    const p = await Notifications.getPermissionsAsync().catch(() => null);
    if (p?.canAskAgain) {
      const r = await Notifications.requestPermissionsAsync().catch(() => null);
      if (r?.granted && session) { await registerForPush(session.user.id); setShow(false); return; }
    }
    // El teléfono ya no deja preguntar: se prenden desde los ajustes del teléfono.
    Linking.openSettings().catch(() => undefined);
  };
  const later = () => { AsyncStorage.setItem(HIDE_KEY, String(Date.now() + 7 * 86400000)).catch(() => undefined); setShow(false); };

  return (
    <View style={{ padding: 14, borderRadius: 16, backgroundColor: colors.amberSoft, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Feather name="bell-off" size={18} color={colors.amberText} />
        <Text style={{ flex: 1, fontSize: 15, fontWeight: '800', color: colors.text }}>{tx('Tenés los avisos apagados')}</Text>
      </View>
      <Text style={{ fontSize: 13, color: colors.text, lineHeight: 19 }}>{tx('Prendelos para ver en la pantalla del teléfono de qué se trata cada aviso: pedidos de oración, turnos, clases y anuncios.')}</Text>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Pressable onPress={turnOn} accessibilityRole="button" style={{ height: 38, paddingHorizontal: 16, borderRadius: 19, backgroundColor: colors.green, justifyContent: 'center' }}>
          <Text style={{ fontSize: 14, fontWeight: '800', color: '#FFF' }}>{tx('Prender avisos')}</Text>
        </Pressable>
        <Pressable onPress={later} accessibilityRole="button" hitSlop={8}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.muted }}>{tx('Más tarde')}</Text>
        </Pressable>
      </View>
    </View>
  );
}
