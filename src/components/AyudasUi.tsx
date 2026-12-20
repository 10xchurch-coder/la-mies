// Piezas comunes de las Ayudas de estudio: el botón de una cita que abre la Biblia, y el aviso de las fuentes.
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { bookName } from '@/lib/bible';
import { parseRef } from '@/lib/ayudas';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';
import { fondos, type Fondo } from '@/lib/mapaFondo';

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

/** Los botones para cambiar el fondo del mapa, arriba a la derecha del mapa. */
export function FondoChips({ value, onChange }: { value: Fondo; onChange: (f: Fondo) => void }) {
  return (
    <View style={{ position: 'absolute', top: 10, right: 10, zIndex: 1000, flexDirection: 'row', padding: 3, gap: 2, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.94)', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 }}>
      {fondos().map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={o.id} onPress={() => onChange(o.id)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={tx('Fondo del mapa: {name}', { name: o.label })}
            style={{ paddingVertical: 7, paddingHorizontal: 10, borderRadius: 9, backgroundColor: on ? colors.green : 'transparent' }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: on ? '#fff' : '#1A1D1A' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
