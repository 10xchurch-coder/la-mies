// El colectivo, todo en una pantalla: "En vivo" (dónde está el colectivo, y el botón Salimos) y "Pasajeros"
// (quién subió hoy y el aviso por WhatsApp). Los pasajeros solo los ven el jefe de la ruta y quienes toman asistencia.
import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Header, Screen } from '@/components/Screen';
import { Segmented } from '@/components/ui';
import { BusLive } from '@/components/BusLive';
import { BusRiders } from '@/components/BusRiders';
import { hasRole } from '@/lib/perms';
import { useFeatures } from '@/lib/useFeatures';
import { useAuth } from '@/store/auth';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

type Vista = 'vivo' | 'pasajeros';

export default function Colectivo() {
  const { vista } = useLocalSearchParams<{ vista?: string }>();
  const { profile, can } = useAuth();
  const { on } = useFeatures();
  const riders = hasRole(profile, 'captain') || can('personas.asistencia');
  const live = on('colectivo_vivo');
  const first: Vista = vista === 'pasajeros' && riders ? 'pasajeros' : live ? 'vivo' : 'pasajeros';
  const [tab, setTab] = useState<Vista>(first);
  const both = riders && live;
  const show: Vista = !both ? (live ? 'vivo' : 'pasajeros') : tab;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Colectivo')} subtitle={show === 'vivo' ? tx('Dónde está el colectivo de tu ruta') : tx('Quién viaja y quién subió hoy')} back />
      <Screen>
        {both ? (
          <Segmented options={[{ value: 'vivo', label: tx('En vivo') }, { value: 'pasajeros', label: tx('Pasajeros') }]} value={show} onChange={(v) => setTab(v as Vista)} />
        ) : null}
        {show === 'vivo' ? <BusLive /> : <BusRiders />}
      </Screen>
    </View>
  );
}
