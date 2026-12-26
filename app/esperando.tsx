// Pidió entrar a una iglesia buscándola por nombre: espera que la secretaría o el pastor lo acepten.
// Cuando lo aceptan, la app sigue sola al inicio (se revisa cada 20 segundos mientras esta pantalla está a la vista).
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import { useFocusedInterval } from '@/lib/useFocusedInterval';
import { colors, themed } from '@/theme';
import { tx } from '@/lib/i18n';
import { useLang } from '@/lib/i18nStore';

export default function Esperando() {
  useLang();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session, profile, refreshProfile, signOut } = useAuth();
  const [req, setReq] = useState<{ church_name: string; status: string } | null | undefined>(undefined);

  const check = useCallback(async () => {
    await refreshProfile();
    const { data } = await supabase.rpc('my_join_request');
    setReq(Array.isArray(data) && data[0] ? (data[0] as { church_name: string; status: string }) : null);
  }, [refreshProfile]);
  useEffect(() => { if (session) check(); }, [session]);
  useFocusedInterval(() => { if (session) check(); }, 20000);
  // Ya lo aceptaron: adentro.
  useEffect(() => { if (profile?.church_id) router.replace('/' as Href); }, [profile?.church_id]);
  useEffect(() => { if (!session) router.replace('/login' as Href); }, [session]);

  const no = req?.status === 'rechazado';
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 30, paddingBottom: insets.bottom + 20 }]}>
      <View style={styles.center}>
        <View style={[styles.icon, no ? { backgroundColor: colors.amberSoft } : null]}>
          <Feather name={no ? 'x' : 'clock'} size={40} color={no ? colors.amberText : colors.green} />
        </View>
        <Text style={styles.title}>{no ? tx('Tu pedido no fue aceptado') : tx('Esperando que tu iglesia te acepte')}</Text>
        {req?.church_name ? <Text style={styles.church}>{req.church_name}</Text> : null}
        <Text style={styles.body}>
          {no
            ? tx('Si creés que es un error, hablá con alguien de tu iglesia. También podés elegir otra iglesia.')
            : tx('Ya le avisamos a la secretaría y al pastor. Cuando te acepten, entrás solo: no tenés que hacer nada más. Si tenés el QR de la iglesia, escanealo y entrás ya.')}
        </Text>
        {!no ? (
          <Pressable onPress={check} accessibilityRole="button" style={styles.main}>
            <Feather name="refresh-cw" size={18} color="#FFFFFF" />
            <Text style={styles.mainText}>{tx('¿Ya me aceptaron? Revisar')}</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={() => router.replace('/registro?cambiar=1' as Href)} accessibilityRole="button" style={styles.second}>
          <Text style={styles.secondText}>{no ? tx('Elegir otra iglesia') : tx('Escanear el QR o elegir otra iglesia')}</Text>
        </Pressable>
      </View>
      <Pressable onPress={() => signOut()} hitSlop={8} style={{ alignSelf: 'center', padding: 10 }}>
        <Text style={styles.small}>{tx('Salir de esta cuenta')}</Text>
      </Pressable>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 24, justifyContent: 'space-between' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, maxWidth: 440, width: '100%', alignSelf: 'center' },
  icon: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '900', color: colors.text, textAlign: 'center' },
  church: { fontSize: 17, fontWeight: '800', color: colors.green, textAlign: 'center', marginTop: -6 },
  body: { fontSize: 15, lineHeight: 21, color: colors.muted, textAlign: 'center' },
  main: { width: '100%', flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, paddingVertical: 15, borderRadius: 14, marginTop: 6 },
  mainText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  second: { width: '100%', alignItems: 'center', paddingVertical: 13, borderRadius: 14, borderWidth: 1, borderColor: colors.green },
  secondText: { fontSize: 15, fontWeight: '700', color: colors.green },
  small: { fontSize: 13, color: colors.muted, fontWeight: '700' },
}));
