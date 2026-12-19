// Rueda de colores para resaltar o subrayar la Biblia: se arrastra el punto por la rueda para elegir el color
// y la barra de abajo cambia qué tan claro u oscuro es. La barra arranca en el punto que mejor se ve
// (más claro para resaltar, más oscuro para subrayar), y abajo se ve cómo queda en un versículo.
import React, { useMemo, useRef, useState } from 'react';
import { Image, PanResponder, Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { markStyle } from '@/lib/bibleLook';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';
import { hexToHsv, hsvToHex } from '@/lib/colorMath';

const WHEEL = require('../../assets/colores/rueda.png');

/** Intensidad con la que arranca la barra: la que mejor se ve en cada modo. */
export const BEST_LEVEL = { highlight: 0.95, underline: 0.62 };

type Props = {
  underline: boolean;
  start?: string | null;
  dark: boolean;
  textColor: string;
  bg: string;
  onPick: (hex: string) => void;
  /** Para escribir a mano: muestra una raya del color y empieza con el color tal cual. */
  ink?: boolean;
};

export function ColorWheel({ underline, start, dark, textColor, bg, onPick, ink }: Props) {
  const SIZE = 240;
  const R = SIZE / 2;
  const first = start && /^#[0-9a-f]{6}$/.test(start) ? hexToHsv(start) : { h: 210, s: 0.6, v: 1 };
  const [h, setH] = useState(first.h);
  const [s, setS] = useState(first.s);
  const [v, setV] = useState(ink ? (first.v || 0.85) : underline ? BEST_LEVEL.underline : BEST_LEVEL.highlight);
  const [barW, setBarW] = useState(260);
  const barRef = useRef(260);

  const moveDot = (x: number, y: number) => {
    const dx = x - R, dy = y - R;
    const r = Math.min(Math.hypot(dx, dy), R);
    setH(((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360);
    setS(r / R);
  };
  const wheelPan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => moveDot(e.nativeEvent.locationX, e.nativeEvent.locationY),
    onPanResponderMove: (e) => moveDot(e.nativeEvent.locationX, e.nativeEvent.locationY),
  }), []);
  const moveBar = (x: number) => setV(Math.max(0.2, Math.min(1, x / barRef.current)));
  const barPan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => moveBar(e.nativeEvent.locationX),
    onPanResponderMove: (e) => moveBar(e.nativeEvent.locationX),
  }), []);

  const hex = hsvToHex(h, s, v);
  const pure = hsvToHex(h, s, 1);
  const rad = (h * Math.PI) / 180;
  const dotX = R + Math.cos(rad) * s * R;
  const dotY = R + Math.sin(rad) * s * R;
  const look = markStyle({ color: hex, underline }, dark);

  return (
    <View style={{ gap: 14, alignItems: 'center' }}>
      <View style={{ width: SIZE, height: SIZE }} {...wheelPan.panHandlers} accessibilityLabel={tx('Rueda de colores')}>
        <Image source={WHEEL} style={{ width: SIZE, height: SIZE }} pointerEvents="none" />
        <View pointerEvents="none" style={{ position: 'absolute', left: SIZE / 2 - R, top: 0, width: SIZE, height: SIZE, borderRadius: R, backgroundColor: `rgba(0,0,0,${((1 - v) * 0.45).toFixed(2)})` }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: dotX - 14, top: dotY - 14, width: 28, height: 28, borderRadius: 14, borderWidth: 3, borderColor: '#FFF', backgroundColor: hex, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 4 }} />
      </View>

      <View style={{ alignSelf: 'stretch', gap: 6 }}>
        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.muted }}>{tx('Más oscuro · Más claro')}</Text>
        <View onLayout={(e) => { barRef.current = e.nativeEvent.layout.width; setBarW(e.nativeEvent.layout.width); }} style={{ height: 36, justifyContent: 'center' }} {...barPan.panHandlers} accessibilityRole="adjustable" accessibilityLabel={tx('Intensidad')}>
          <LinearGradient colors={['#000000', pure]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ height: 14, borderRadius: 7 }} pointerEvents="none" />
          <View pointerEvents="none" style={{ position: 'absolute', left: v * barW - 14, width: 28, height: 28, borderRadius: 14, borderWidth: 3, borderColor: '#FFF', backgroundColor: hex, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 4 }} />
        </View>
      </View>

      <View style={{ alignSelf: 'stretch', padding: 14, borderRadius: 12, backgroundColor: bg, borderWidth: 1, borderColor: colors.border }}>
        {ink ? (
          <View style={{ height: 26, justifyContent: 'center' }}><View style={{ height: 6, borderRadius: 3, backgroundColor: hex }} /></View>
        ) : (
          <Text style={{ fontSize: 17, lineHeight: 26, color: textColor }}>
            <Text style={look ?? undefined}>{tx('Porque de tal manera amó Dios al mundo')}</Text>
          </Text>
        )}
      </View>

      <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
        {ink ? null : <Pressable onPress={() => setV(underline ? BEST_LEVEL.underline : BEST_LEVEL.highlight)} accessibilityRole="button"
          style={{ flex: 1, height: 46, borderRadius: 23, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{tx('Intensidad ideal')}</Text>
        </Pressable>}
        <Pressable onPress={() => onPick(hex)} accessibilityRole="button"
          style={{ flex: 1.4, height: 46, borderRadius: 23, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 15, fontWeight: '800', color: '#FFF' }}>{tx('Usar este color')}</Text>
        </Pressable>
      </View>
    </View>
  );
}
