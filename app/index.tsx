import { useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { Redirect, type Href } from 'expo-router';
import { useAuth } from '@/store/auth';
import { useOuting } from '@/store/outing';
import { Loading } from '@/components/ui';
import { deskFits, deskPrefOff } from '@/components/desk/DeskShell';
import { canUseDesk } from '@/lib/desk';
import { firstLaunchCheck, loadResume, peekResume, shouldReopen } from '@/lib/bibleResume';
import { featureOfPath, featureOn } from '@/lib/features';

export default function Index() {
  const { loading, session, profile, perms, church } = useAuth();
  const { width, height } = useWindowDimensions();
  const outing = useOuting();
  // Si la app se cerró leyendo la Biblia, abre ahí de nuevo (solo al arrancar, no cada vez que se vuelve al inicio).
  const [bible, setBible] = useState<boolean | null>(() => {
    // Casi siempre ya está leído (se empieza a leer al cargar la app): se decide sin esperar.
    const r = peekResume();
    if (r === undefined) return null;
    return firstLaunchCheck() ? shouldReopen(r) : false;
  });
  useEffect(() => {
    if (bible !== null) return;
    if (!firstLaunchCheck()) { setBible(false); return; }
    loadResume().then((r) => setBible(shouldReopen(r))).catch(() => setBible(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (loading || bible === null) return <Loading />;
  if (!session) return <Redirect href="/login" />;
  if (!profile?.church_id) return <Redirect href="/registro" />;
  const bibleKey = featureOfPath('/t-biblia');
  const bibleOn = bibleKey === null || featureOn(church?.disabled_features, bibleKey);
  if (bible && !outing.active && bibleOn) return <Redirect href={'/(tabs)/t-biblia' as Href} />;
  // En la computadora y en el iPad, pastores, secretaría y administración abren en el escritorio (salvo que hayan elegido la vista de teléfono).
  if (deskFits(width, height) && !outing.active && canUseDesk(perms) && !deskPrefOff()) return <Redirect href={'/escritorio' as Href} />;
  // La app abre en Iglesia; si quedó una salida en curso, en el mapa para seguirla.
  return <Redirect href={outing.active ? '/(tabs)/mapa' : '/(tabs)/iglesia'} />;
}
