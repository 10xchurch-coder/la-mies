// Un renglón que se desliza a la izquierda para mostrar "Borrar". También se borra manteniéndolo apretado.
// Sin librerías extra: PanResponder + Animated (anda en iPhone, Android y web).
import React, { useRef } from 'react';
import { Animated, PanResponder, Pressable, Text, View, type ViewStyle } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

const OPEN = 96;

export function SwipeDelete({ children, onDelete, enabled = true, style }: {
  children: React.ReactNode; onDelete: () => void; enabled?: boolean; style?: ViewStyle;
}) {
  const x = useRef(new Animated.Value(0)).current;
  const open = useRef(false);
  const go = (to: number) => { open.current = to !== 0; Animated.spring(x, { toValue: to, useNativeDriver: false, bounciness: 0 }).start(); };
  const pan = useRef(PanResponder.create({
    // Solo toma el gesto si es claramente de costado (así no molesta para subir y bajar la lista).
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderMove: (_, g) => x.setValue(Math.max(-OPEN * 1.4, Math.min(0, g.dx + (open.current ? -OPEN : 0)))),
    onPanResponderRelease: (_, g) => go(g.dx + (open.current ? -OPEN : 0) < -OPEN / 2 ? -OPEN : 0),
    onPanResponderTerminate: () => go(open.current ? -OPEN : 0),
  })).current;

  if (!enabled) return <View style={style}>{children}</View>;
  return (
    <View style={[{ position: 'relative' }, style]}>
      <Pressable onPress={() => { go(0); onDelete(); }} accessibilityRole="button" accessibilityLabel={tx('Borrar')}
        style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: OPEN - 8, borderRadius: 14, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
        <Feather name="trash-2" size={20} color="#fff" />
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{tx('Borrar')}</Text>
      </Pressable>
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
        <Pressable onLongPress={onDelete} delayLongPress={450} onPress={() => { if (open.current) go(0); }}>{children}</Pressable>
      </Animated.View>
    </View>
  );
}
