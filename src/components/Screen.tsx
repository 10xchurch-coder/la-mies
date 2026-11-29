// Encabezado y contenedor de pantalla.
import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, findNodeHandle, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { tabKeyOfRoute, useTabs } from '../lib/tabsPref';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, themed, toneOf } from '../theme';
import { areaOf } from '../lib/areas';
import { CONTENT_MAX_WIDTH } from '../lib/layout';
import { tx } from '@/lib/i18n';

export function Header({ title, subtitle, back, right }: { title: string; subtitle?: string; back?: boolean; right?: React.ReactNode }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const segments = useSegments() as string[];
  const tabs = useTabs();
  // Si esta pantalla está en la barra de abajo, no lleva flecha para volver.
  const here = segments[0] === '(tabs)' ? tabKeyOfRoute(segments[1] ?? '') : null;
  if (here && tabs.includes(here)) back = false;
  const tone = toneOf(areaOf(segments));
  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <View style={styles.headerInner}>
      {back ? (
        <Pressable accessibilityRole="button" accessibilityLabel={tx('Volver')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/iglesia'))} style={[styles.back, { backgroundColor: tone.soft }]}>
          <Feather name="arrow-left" size={22} color={tone.text} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right}
      </View>
      {/* La raya de color del área: se sabe de un vistazo en qué parte de la app se está. */}
      <View style={[styles.headerInner, { marginTop: 8 }]}><View style={{ width: 44, height: 4, borderRadius: 2, backgroundColor: tone.solid }} /></View>
    </View>
  );
}

// En Android nuevo la pantalla ya no se achica sola cuando sale el teclado, y el teclado tapaba lo que se estaba
// escribiendo (pasaba con el código de la iglesia al crear la cuenta). Acá se mide cuánto tapa de verdad el teclado,
// se deja ese lugar libre abajo y se corre la pantalla hasta la casilla donde se está escribiendo.
// Si el teléfono sí achica la pantalla (Android viejo), la medida da cero y no se agrega nada.
function useKeyboardGap(ref: React.RefObject<unknown>): number {
  const [gap, setGap] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      const sv = ref.current as unknown as { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null;
      if (!sv?.measureInWindow) return;
      sv.measureInWindow((_x, y, _w, h) => {
        const tapado = Math.max(0, Math.round(y + h - e.endCoordinates.screenY));
        setGap(tapado);
        setTimeout(() => {
          const input = TextInput.State.currentlyFocusedInput?.();
          const node = input ? findNodeHandle(input as never) : null;
          const resp = ref.current as unknown as { scrollResponderScrollNativeHandleToKeyboard?: (n: number, extra?: number, prevent?: boolean) => void } | null;
          if (node && tapado > 0) resp?.scrollResponderScrollNativeHandleToKeyboard?.(node, 110, true);
        }, 60);
      });
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setGap(0));
    return () => { show.remove(); hide.remove(); };
  }, [ref]);
  return gap;
}

export function Screen({ children, style, scroll = true, padded = true }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; scroll?: boolean; padded?: boolean }) {
  const insets = useSafeAreaInsets();
  const ref = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const gap = useKeyboardGap(ref);
  if (!scroll) return <View style={[styles.screen, style]}>{children}</View>;
  return (
    <ScrollView
      ref={ref}
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24, gap: 16 }, padded && { paddingHorizontal: 16 }, style, gap > 0 && { paddingBottom: gap + 24 }]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 12, paddingBottom: 10, backgroundColor: colors.bg },
  headerInner: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  content: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  back: { width: 40, height: 40, borderRadius: 20, marginRight: 2, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3, color: colors.text },
  subtitle: { fontSize: 13, fontWeight: '500', color: colors.muted },
}));
