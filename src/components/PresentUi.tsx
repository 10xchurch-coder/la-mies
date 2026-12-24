// El aspecto del modo presentación: oscuro como una consola (ProPresenter, EasyWorship), botones chicos y claros,
// y un color por cada tipo de parte (canción azul, Biblia ámbar, foto verde, video rojo…) para entender la lista de un vistazo.
import React from 'react';
import { ActivityIndicator, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { PresentItemType } from '@/lib/present';

export type IconName = React.ComponentProps<typeof Feather>['name'];

export const D = {
  bg: '#111317', panel: '#1A1D22', panel2: '#242830', hover: '#2C313A', border: '#2F343C',
  text: '#ECEEF1', muted: '#8E959F', faint: '#5D646E',
  live: '#E5484D', liveSoft: 'rgba(229,72,77,0.16)', blue: '#3B82F6', blueSoft: 'rgba(59,130,246,0.16)', green: '#30A46C',
};

export const TYPE_COLOR: Record<PresentItemType, string> = {
  song: '#4F8CFF', passage: '#F2B23A', countdown: '#2EC4B6', image: '#3FB950', video: '#F06A6A',
  music: '#D16BD6', text: '#A78BFA', notice: '#FF8A3D', announcements: '#FF8A3D', sermon: '#9DB2C8',
} as Record<PresentItemType, string>;
export const typeColor = (t: PresentItemType) => TYPE_COLOR[t] ?? '#9DB2C8';

/** Un botón chico de consola. */
export function Btn({ title, icon, onPress, kind = 'plain', on, disabled, loading, style, flex, hint }: {
  title?: string; icon?: IconName; onPress?: () => void; kind?: 'plain' | 'primary' | 'live' | 'danger' | 'quiet';
  on?: boolean; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>; flex?: number; hint?: string;
}) {
  const bg = on ? (kind === 'live' ? D.live : D.blue)
    : kind === 'primary' ? D.blue : kind === 'live' ? D.live : kind === 'quiet' ? 'transparent' : D.panel2;
  const fg = kind === 'danger' && !on ? '#FF8B8E' : kind === 'quiet' && !on ? D.muted : D.text;
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} accessibilityRole="button" accessibilityLabel={title ?? hint} accessibilityState={{ selected: !!on, disabled: !!disabled }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [{
        height: 34, paddingHorizontal: title ? 12 : 9, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        backgroundColor: hovered && !on && kind !== 'primary' && kind !== 'live' ? D.hover : bg, opacity: disabled ? 0.4 : pressed ? 0.8 : 1,
        borderWidth: kind === 'quiet' ? 0 : 1, borderColor: on || kind === 'primary' || kind === 'live' ? 'transparent' : D.border,
      }, flex ? { flex } : null, style]}>
      {loading ? <ActivityIndicator size="small" color={fg} /> : (
        <>
          {icon ? <Feather name={icon} size={15} color={fg} /> : null}
          {title ? <Text style={{ fontSize: 13, fontWeight: '700', color: fg }} numberOfLines={1}>{title}</Text> : null}
        </>
      )}
    </Pressable>
  );
}

/** Un rótulo de sección: chiquito y apagado. */
export function Label({ children, right, dot }: { children: React.ReactNode; right?: React.ReactNode; dot?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 20 }}>
      {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} /> : null}
      <Text style={{ flex: 1, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, color: dot === D.live ? D.text : D.muted }}>{children}</Text>
      {right}
    </View>
  );
}

/** Una etiqueta de color (tipo de parte, "EN VIVO", "SIGUE"). */
export function Pill({ text, color, solid }: { text: string; color: string; solid?: boolean }) {
  return (
    <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5, backgroundColor: solid ? color : `${color}26` }}>
      <Text style={{ fontSize: 10.5, fontWeight: '800', color: solid ? '#fff' : color, letterSpacing: 0.3 }}>{text}</Text>
    </View>
  );
}

/** Un panel de la consola. */
export function Panel({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ backgroundColor: D.panel, borderRadius: 12, borderWidth: 1, borderColor: D.border, padding: 12, gap: 10 }, style]}>{children}</View>;
}
