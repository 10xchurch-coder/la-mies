// Ajustes → Avisos del teléfono: apagar todo, el número en el ícono, o elegir de qué cosas llegan avisos.
// Lo apagado no suena ni aparece en el teléfono; igual queda en la campanita de la app.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Card, SectionTitle, Toggle } from '@/components/ui';
import { NOTIF_GROUPS, myNotifOff, setNotifOff } from '@/lib/notifPrefs';
import { errorMessage } from '@/lib/supabase';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

export default function AvisosAjustes() {
  const [off, setOff] = useState<string[] | null>(null);
  useEffect(() => { myNotifOff().then(setOff).catch(() => setOff([])); }, []);

  const save = (next: string[]) => {
    const before = off;
    setOff(next);
    setNotifOff(next).catch((e) => { setOff(before); Alert.alert(tx('No se pudo guardar'), errorMessage(e)); });
  };
  const flip = (key: string, on: boolean) => {
    if (!off) return;
    save(on ? off.filter((k) => k !== key) : [...off.filter((k) => k !== key), key]);
  };

  const allOff = !!off?.includes('todo');
  return (
    <Screen>
      <Header title={tx('Avisos del teléfono')} back />
      {!off ? <ActivityIndicator style={{ marginTop: 30 }} color={colors.green} /> : (
        <>
          <Card>
            <Toggle label={tx('Recibir avisos en el teléfono')}
              hint={allOff ? tx('Apagado: no te llega ningún aviso. Igual los ves en la campanita de la app.') : tx('Prendido: te llegan los avisos que elijas abajo.')}
              value={!allOff} onChange={(v) => flip('todo', v)} />
            <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
              <Toggle label={tx('Número en el ícono de la app')}
                hint={tx('Como en WhatsApp: en la pantalla de inicio del teléfono, el ícono muestra cuántos mensajes y avisos tenés sin ver.')}
                value={!off.includes('sin_numero')} onChange={(v) => flip('sin_numero', v)} />
            </View>
          </Card>

          <SectionTitle>{tx('De qué querés avisos')}</SectionTitle>
          <Card>
            {NOTIF_GROUPS.map((g, i) => (
              <View key={g.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                <Feather name={g.icon} size={20} color={allOff ? colors.muted : colors.green} />
                <View style={{ flex: 1 }}>
                  <Toggle label={tx(g.label)} hint={tx(g.hint)} value={!allOff && !off.includes(g.key)} disabled={allOff} onChange={(v) => flip(g.key, v)} />
                </View>
              </View>
            ))}
          </Card>
          <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 19, paddingHorizontal: 4 }}>
            {tx('El llamado de la guardería siempre llega, aunque apagues todo.')}
          </Text>
        </>
      )}
    </Screen>
  );
}
