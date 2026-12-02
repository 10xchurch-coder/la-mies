// "Te llaman de la guardería": lo que ve el papá o la mamá cuando la maestra toca "Llamar".
// El teléfono vibra mientras la pantalla está abierta, hasta que toca "Voy para allá".
import React, { useEffect, useState } from 'react';
import { Alert, Platform, Text, Vibration, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Button, Loading } from '@/components/ui';
import { callAck, callInfo, type CallInfo } from '@/lib/chips';
import { errorMessage } from '@/lib/supabase';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

const PATTERN = [0, 900, 500];

export default function Llamado() {
  const { c } = useLocalSearchParams<{ c?: string }>();
  const router = useRouter();
  const [info, setInfo] = useState<CallInfo | null | undefined>(undefined);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (c) callInfo(c).then(setInfo).catch(() => setInfo(null)); else setInfo(null); }, [c]);
  const waiting = !!info && !info.ack_at && !info.out_at && !done;
  // Vibra como un buzzer mientras nadie contestó (hasta 2 minutos).
  useEffect(() => {
    if (!waiting || Platform.OS === 'web') return;
    Vibration.vibrate(PATTERN, true);
    const stop = setTimeout(() => Vibration.cancel(), 120_000);
    return () => { clearTimeout(stop); Vibration.cancel(); };
  }, [waiting]);

  const go = async () => {
    if (!c) return;
    setBusy(true);
    try { await callAck(c); setDone(true); Vibration.cancel(); } catch (e) { Alert.alert(tx('No se pudo'), errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: waiting ? colors.amber : colors.bg }}>
      <Header title={tx('Te llaman')} back />
      <Screen>
        {info === undefined ? <Loading /> : !info ? (
          <Text style={{ fontSize: 16, color: colors.text, textAlign: 'center', marginTop: 30 }}>{tx('Este llamado ya no está.')}</Text>
        ) : (
          <View style={{ alignItems: 'center', gap: 16, paddingTop: 30 }}>
            <Feather name={waiting ? 'bell' : 'check-circle'} size={80} color={waiting ? '#FFF' : colors.green} />
            <Text style={{ fontSize: 30, fontWeight: '900', color: waiting ? '#FFF' : colors.text, textAlign: 'center' }}>{info.room}</Text>
            <Text style={{ fontSize: 20, fontWeight: '700', color: waiting ? '#FFF' : colors.text, textAlign: 'center', lineHeight: 28 }}>
              {info.out_at ? tx('{name} ya fue retirado.', { name: info.child.split(' ')[0] }) : waiting ? tx('{name} te necesita. Acercate, por favor.', { name: info.child.split(' ')[0] }) : tx('Listo: ya saben que vas para allá.')}
            </Text>
            {waiting ? <Button title={tx('Voy para allá')} icon="check" onPress={go} loading={busy} style={{ alignSelf: 'stretch', marginTop: 20 }} /> : (
              <Button title={tx('Cerrar')} variant="outline" onPress={() => router.back()} style={{ alignSelf: 'stretch', marginTop: 20 }} />
            )}
          </View>
        )}
      </Screen>
    </View>
  );
}
