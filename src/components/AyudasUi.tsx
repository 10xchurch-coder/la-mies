// Piezas comunes de las Ayudas de estudio: el botón de una cita que abre la Biblia, y el aviso de las fuentes.
import React from 'react';
import { Pressable, Text } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { bookName } from '@/lib/bible';
import { parseRef } from '@/lib/ayudas';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

export function refLabel(s: string): string {
  const r = parseRef(s);
  return r ? `${bookName(r.book)} ${r.chapter}:${r.verse}${r.to && r.to !== r.verse ? `-${r.to}` : ''}` : '';
}

export function openRef(s: string) {
  const r = parseRef(s);
  if (r) router.push(`/biblia/leer?libro=${r.book}&cap=${r.chapter}&ver=${r.verse}`);
}

export function RefChip({ r, strong }: { r: string; strong?: boolean }) {
  const label = refLabel(r);
  if (!label) return null;
  return (
    <Pressable onPress={() => openRef(r)} accessibilityRole="link" accessibilityLabel={tx('Leer {ref}', { ref: label })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 11, borderRadius: 999,
        backgroundColor: strong ? colors.blue : colors.blueSoft }}>
      <Feather name="book-open" size={13} color={strong ? '#fff' : colors.blueText} />
      <Text style={{ fontSize: 13, fontWeight: '700', color: strong ? '#fff' : colors.blueText }}>{label}</Text>
    </Pressable>
  );
}

export function Fuentes() {
  return (
    <Text style={{ fontSize: 11, color: colors.muted, lineHeight: 16 }}>
      {tx('Datos: Theographic Bible Metadata (Robert Rouse, CC BY-SA 4.0) y OpenBible.info Bible Geocoding (CC BY 4.0). Las fechas son aproximadas.')}
    </Text>
  );
}
