// Después de crear la cuenta desde el enlace o el QR de la iglesia (en el navegador): "Ya estás en tu iglesia, ahora bajá la app".
// En la app esta pantalla no hace falta: sigue directo al inicio.
import React, { useEffect } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STORE_LINKS } from '@/lib/alta';
import { useAuth } from '@/store/auth';
import { colors, themed } from '@/theme';
import { tx } from '@/lib/i18n';
import { useLang } from '@/lib/i18nStore';

/** Qué teléfono es, mirando el navegador. */
export function phoneKind(ua: string): 'ios' | 'android' | 'otro' {
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && /mobile/i.test(ua))) return 'ios';
  if (/android/i.test(ua)) return 'android';
  return 'otro';
}

export default function Listo() {
  useLang();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { church } = useAuth();
  useEffect(() => { if (Platform.OS !== 'web') router.replace('/'); }, []);
  const kind = Platform.OS === 'web' && typeof navigator !== 'undefined' ? phoneKind(navigator.userAgent ?? '') : 'otro';
  const stores = [
    { k: 'android' as const, label: tx('Bajar para Android'), sub: 'Google Play', url: STORE_LINKS.android, icon: 'smartphone' as const },
    { k: 'ios' as const, label: tx('Bajar para iPhone'), sub: 'App Store', url: STORE_LINKS.ios, icon: 'smartphone' as const },
  ].filter((s) => s.url).sort((a, b) => (a.k === kind ? -1 : b.k === kind ? 1 : 0));

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 20 }]}>
      <View style={styles.center}>
        <View style={styles.icon}><Feather name="check" size={44} color={colors.green} /></View>
        <Text style={styles.kick}>{tx('Correo confirmado ✔')}</Text>
        <Text style={styles.title}>{tx('¡Listo! Ya estás en tu iglesia')}</Text>
        {church?.name ? <Text style={styles.church}>{church.name}</Text> : null}
        <Text style={styles.step}>{tx('Ahora bajá la app')}</Text>
        <View style={{ gap: 10, width: '100%' }}>
          {stores.map((s) => (
            <Pressable key={s.k} accessibilityRole="link" onPress={() => Linking.openURL(s.url)}
              style={[styles.store, s.k === kind || kind === 'otro' ? styles.storeMain : styles.storeSoft]}>
              <Feather name={s.icon} size={22} color={s.k === kind || kind === 'otro' ? '#FFFFFF' : colors.green} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.storeLabel, s.k === kind || kind === 'otro' ? { color: '#FFFFFF' } : null]}>{s.label}</Text>
                <Text style={[styles.storeSub, s.k === kind || kind === 'otro' ? { color: '#E3F1E8' } : null]}>{s.sub}</Text>
              </View>
              <Feather name="download" size={20} color={s.k === kind || kind === 'otro' ? '#FFFFFF' : colors.green} />
            </Pressable>
          ))}
        </View>
        <View style={styles.tip}>
          <Feather name="key" size={18} color={colors.greenText} />
          <Text style={styles.tipText}>{tx('Abrí la app y tocá "Entrar" con el mismo correo y la misma contraseña. Si tu teléfono guardó la contraseña, te la ofrece solo.')}</Text>
        </View>
      </View>
      <Pressable onPress={() => router.replace('/')} accessibilityRole="button" style={styles.btn}>
        <Text style={styles.btnText}>{tx('Seguir en el navegador')}</Text>
      </Pressable>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 24, justifyContent: 'space-between' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, maxWidth: 440, width: '100%', alignSelf: 'center' },
  icon: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  kick: { fontSize: 15, fontWeight: '800', color: colors.green },
  title: { fontSize: 26, fontWeight: '800', color: colors.text, textAlign: 'center' },
  church: { fontSize: 17, fontWeight: '800', color: colors.green, textAlign: 'center', marginTop: -6 },
  step: { fontSize: 16, fontWeight: '700', color: colors.muted, marginTop: 10 },
  store: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 14 },
  storeMain: { backgroundColor: colors.green },
  storeSoft: { backgroundColor: colors.bgSoft, borderWidth: 1, borderColor: colors.border },
  storeLabel: { fontSize: 17, fontWeight: '800', color: colors.text },
  storeSub: { fontSize: 13, color: colors.muted },
  tip: { flexDirection: 'row', gap: 10, backgroundColor: colors.greenSoft, padding: 14, borderRadius: 12, marginTop: 6 },
  tipText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.greenText },
  btn: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 20 },
  btnText: { fontSize: 15, fontWeight: '700', color: colors.green },
}));
