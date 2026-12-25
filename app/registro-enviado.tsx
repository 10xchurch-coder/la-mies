// Después de crear la cuenta: el paso que falta es confirmar el correo. La pantalla se queda quieta (no se va sola),
// explica los pasos con números, abre el correo con un toque y deja mandar el correo de nuevo.
// Al tocar "Confirmar" en el correo se abre una página que dice "Ya estás en tu iglesia" con los botones para bajar la app.
import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase, errorMessage } from '@/lib/supabase';
import { WEB_URL } from '@/lib/share';
import { STORE_LINKS } from '@/lib/alta';
import { colors, themed } from '@/theme';
import { tx } from '@/lib/i18n';
import { useLang } from '@/lib/i18nStore';

/** La página del correo según el dominio, para abrirlo con un toque (o null si no la conocemos). */
export function mailboxUrl(email: string): string | null {
  const d = (email.split('@')[1] ?? '').toLowerCase();
  if (d === 'gmail.com' || d === 'googlemail.com') return 'https://mail.google.com/mail/u/0/#inbox';
  if (/^(hotmail|outlook|live|msn)\./.test(d)) return 'https://outlook.live.com/mail/0/';
  if (d.startsWith('yahoo.')) return 'https://mail.yahoo.com/';
  if (d === 'icloud.com' || d === 'me.com') return Platform.OS === 'ios' ? 'message://' : 'https://www.icloud.com/mail';
  return null;
}

export default function RegistroEnviado() {
  useLang();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { email } = useLocalSearchParams<{ email?: string }>();
  const mail = typeof email === 'string' ? email : '';
  const box = mail ? mailboxUrl(mail) : null;
  const [wait, setWait] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const resend = async () => {
    if (!mail || wait > 0) return;
    setWait(60);
    const { error } = await supabase.auth.resend({ type: 'signup', email: mail, options: { emailRedirectTo: `${WEB_URL}/login` } });
    setNote(error ? errorMessage(error) : tx('Listo, te lo mandamos de nuevo. Mirá también en Spam o Promociones.'));
  };

  const steps = [
    { n: 1, t: tx('Abrí tu correo'), s: tx('Buscá el mensaje de La Mies. Si no está, mirá en Spam o Promociones.') },
    { n: 2, t: tx('Tocá "Confirmar mi cuenta"'), s: tx('Sin este paso no vas a poder entrar.') },
    { n: 3, t: tx('Bajá la app y entrá'), s: tx('Al confirmar te mostramos los botones para bajarla. Entrás con tu correo y tu contraseña.') },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={[styles.wrap, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.icon}><Feather name="mail" size={40} color={colors.amberText} /></View>
      <Text style={styles.kicker}>{tx('Falta un paso')}</Text>
      <Text style={styles.title}>{tx('Confirmá tu correo')}</Text>
      {mail ? <Text style={styles.email}>{mail}</Text> : null}
      <Pressable onPress={() => router.replace('/registro')} hitSlop={8}><Text style={styles.small}>{tx('¿Está mal escrito? Volver y corregirlo')}</Text></Pressable>

      <View style={styles.card}>
        {steps.map((st) => (
          <View key={st.n} style={styles.step}>
            <View style={[styles.num, st.n === 1 ? styles.numNow : null]}><Text style={[styles.numText, st.n === 1 ? { color: '#FFFFFF' } : null]}>{st.n}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.stepTitle}>{st.t}</Text>
              <Text style={styles.stepSub}>{st.s}</Text>
            </View>
          </View>
        ))}
      </View>

      {box ? (
        <Pressable accessibilityRole="button" onPress={() => Linking.openURL(box)} style={styles.main}>
          <Feather name="inbox" size={20} color="#FFFFFF" />
          <Text style={styles.mainText}>{tx('Abrir mi correo')}</Text>
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" onPress={resend} disabled={wait > 0} style={[styles.second, wait > 0 ? { opacity: 0.55 } : null]}>
        <Text style={styles.secondText}>{wait > 0 ? tx('No me llegó: mandar de nuevo ({wait})', { wait }) : tx('No me llegó: mandar de nuevo')}</Text>
      </Pressable>
      {note ? <Text style={styles.note}>{note}</Text> : null}

      <View style={styles.later}>
        <Text style={styles.laterTitle}>{tx('¿Ya confirmaste? Bajá la app')}</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable onPress={() => Linking.openURL(STORE_LINKS.android)} style={styles.store}><Text style={styles.storeText}>Android</Text></Pressable>
          <Pressable onPress={() => Linking.openURL(STORE_LINKS.ios)} style={styles.store}><Text style={styles.storeText}>iPhone</Text></Pressable>
        </View>
        <Pressable onPress={() => router.replace({ pathname: '/login', params: mail ? { email: mail } : {} })} hitSlop={8}>
          <Text style={styles.small}>{tx('Ya confirmé: entrar acá')}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { paddingHorizontal: 22, alignItems: 'center', gap: 12, maxWidth: 460, width: '100%', alignSelf: 'center' },
  icon: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.amberSoft, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 14, fontWeight: '800', color: colors.amberText, marginTop: 4 },
  title: { fontSize: 28, fontWeight: '900', color: colors.text, textAlign: 'center', marginTop: -6 },
  email: { fontSize: 17, fontWeight: '800', color: colors.green, textAlign: 'center' },
  small: { fontSize: 13, color: colors.green, fontWeight: '700', textAlign: 'center' },
  card: { width: '100%', gap: 14, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, marginTop: 4 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  num: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.bgSoft, alignItems: 'center', justifyContent: 'center' },
  numNow: { backgroundColor: colors.green },
  numText: { fontSize: 15, fontWeight: '900', color: colors.muted },
  stepTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  stepSub: { fontSize: 14, lineHeight: 19, color: colors.muted },
  main: { width: '100%', flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, paddingVertical: 15, borderRadius: 14 },
  mainText: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  second: { width: '100%', alignItems: 'center', paddingVertical: 13, borderRadius: 14, borderWidth: 1, borderColor: colors.green },
  secondText: { fontSize: 15, fontWeight: '700', color: colors.green },
  note: { fontSize: 13, color: colors.text, textAlign: 'center', lineHeight: 18 },
  later: { width: '100%', alignItems: 'center', gap: 10, marginTop: 14, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.border },
  laterTitle: { fontSize: 14, fontWeight: '700', color: colors.muted },
  store: { paddingVertical: 10, paddingHorizontal: 22, borderRadius: 12, backgroundColor: colors.bgSoft },
  storeText: { fontSize: 15, fontWeight: '800', color: colors.text },
}));
