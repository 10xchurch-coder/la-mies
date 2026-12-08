// Deslizar un mensaje para responderlo, como en WhatsApp: se arrastra el mensaje hacia el costado
// (a la derecha o a la izquierda), aparece la flechita de responder y al soltar queda citado abajo, listo para escribir.
import React, { useMemo, useRef } from 'react';
import { Animated, PanResponder, Platform, Pressable, Text, Vibration, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

function quoteLabel(kind: string | null, body: string | null): string {
  if (kind === 'image') return `📷 ${body || tx('Foto')}`;
  if (kind === 'file') return `📄 ${body || tx('Documento')}`;
  if (kind === 'location' || kind === 'live') return `📍 ${tx('Ubicación')}`;
  if (kind === 'poll') return `📊 ${body ?? ''}`;
  return body ?? '';
}

const LIMIT = 70; // hasta dónde se mueve
const FIRE = 50; // desde dónde cuenta como "responder"

export function SwipeReply({ onReply, disabled, children }: { onReply: () => void; disabled?: boolean; children: React.ReactNode }) {
  const x = useRef(new Animated.Value(0)).current;
  const armed = useRef(false);
  const pan = useMemo(() => PanResponder.create({
    // Solo un arrastre claramente de costado: el de arriba/abajo sigue siendo para mover la lista.
    onMoveShouldSetPanResponder: (_, g) => !disabled && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
    onPanResponderGrant: () => { armed.current = false; },
    onPanResponderMove: (_, g) => {
      const v = Math.max(-LIMIT, Math.min(LIMIT, g.dx));
      x.setValue(v);
      const now = Math.abs(v) >= FIRE;
      if (now && !armed.current && Platform.OS === 'android') { try { Vibration.vibrate(15); } catch { /* sin vibración */ } }
      armed.current = now;
    },
    onPanResponderRelease: () => {
      if (armed.current) onReply();
      armed.current = false;
      Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
    },
    onPanResponderTerminate: () => {
      armed.current = false;
      Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
    },
    onPanResponderTerminationRequest: () => false,
  }), [disabled, onReply, x]);

  const iconOpacity = x.interpolate({ inputRange: [-LIMIT, -FIRE / 2, 0, FIRE / 2, LIMIT], outputRange: [1, 0.2, 0, 0.2, 1] });
  const leftIcon = x.interpolate({ inputRange: [0, LIMIT], outputRange: [0, 1], extrapolate: 'clamp' });
  const rightIcon = x.interpolate({ inputRange: [-LIMIT, 0], outputRange: [1, 0], extrapolate: 'clamp' });

  return (
    <View>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 6, top: 0, bottom: 0, justifyContent: 'center', opacity: Animated.multiply(iconOpacity, leftIcon) }}>
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="corner-up-left" size={16} color={colors.greenText} />
        </View>
      </Animated.View>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', right: 6, top: 0, bottom: 0, justifyContent: 'center', opacity: Animated.multiply(iconOpacity, rightIcon) }}>
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="corner-up-left" size={16} color={colors.greenText} />
        </View>
      </Animated.View>
      <Animated.View {...pan.panHandlers} style={{ transform: [{ translateX: x }] }}>
        {children}
      </Animated.View>
    </View>
  );
}

/** La cita dentro del globo del mensaje (a quién y qué se respondió). */
export function ReplyQuote({ name, body, kind, onPress }: { name: string | null; body: string | null; kind: string | null; onPress?: () => void }) {
  const label = quoteLabel(kind, body);
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button"
      style={{ borderLeftWidth: 4, borderLeftColor: colors.green, backgroundColor: 'rgba(0,0,0,0.05)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, marginBottom: 3 }}>
      <Text style={{ fontSize: 12, fontWeight: '800', color: colors.greenText }} numberOfLines={1}>{name ?? ''}</Text>
      <Text style={{ fontSize: 13, color: colors.muted }} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

/** La barra arriba de donde se escribe: "Respondiendo a …" con la X para cancelar. */
export function ReplyBar({ name, body, kind, onCancel, title }: { name: string; body: string; kind: string | null; onCancel: () => void; title: string }) {
  const label = quoteLabel(kind, body);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 4, padding: 8, borderRadius: 12, backgroundColor: colors.bg, borderLeftWidth: 4, borderLeftColor: colors.green }}>
      <Feather name="corner-up-left" size={16} color={colors.greenText} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 12, fontWeight: '800', color: colors.greenText }} numberOfLines={1}>{title} {name}</Text>
        <Text style={{ fontSize: 13, color: colors.muted }} numberOfLines={1}>{label}</Text>
      </View>
      <Pressable onPress={onCancel} hitSlop={10} accessibilityRole="button" accessibilityLabel={tx('Cancelar')}>
        <Feather name="x" size={20} color={colors.muted} />
      </Pressable>
    </View>
  );
}
