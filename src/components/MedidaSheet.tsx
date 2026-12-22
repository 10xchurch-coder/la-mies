// La ventanita que se abre al tocar una medida, una moneda o una hora en el texto de la Biblia.
import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { comparacion, cuantoEs, type Trozo } from '@/lib/medidas';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

const ICON = { largo: 'maximize-2', peso: 'package', volumen: 'droplet', moneda: 'dollar-sign', hora: 'clock' } as const;

export function MedidaSheet({ value, onClose }: { value: { text: string; medida: NonNullable<Trozo['medida']> } | null; onClose: () => void }) {
  const m = value?.medida;
  const cuanto = m ? cuantoEs(m.def, m.n) : null;
  const comp = m ? comparacion(m.def, m.n) : null;
  return (
    <Modal visible={!!value} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} accessibilityLabel={tx('Cerrar')} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        {value && m ? (
          <Pressable onPress={() => undefined} style={{ width: '100%', maxWidth: 420, backgroundColor: colors.bg, borderRadius: 20, padding: 20, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.amberSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name={ICON[m.def.kind]} size={18} color={colors.amberText} />
              </View>
              <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.text }}>«{value.text.trim()}»</Text>
              <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={tx('Cerrar')} hitSlop={10}><Feather name="x" size={22} color={colors.muted} /></Pressable>
            </View>
            {cuanto ? <Text style={{ fontSize: 28, fontWeight: '900', color: colors.greenText }}>{cuanto}</Text> : null}
            {comp ? <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{comp}</Text> : null}
            <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{m.def.name.toUpperCase()}</Text>
            <Text style={{ fontSize: 16, color: colors.text, lineHeight: 23 }}>{m.def.about}</Text>
            <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Medidas aproximadas: cambiaban un poco según la época y el lugar.')}</Text>
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}
