// La barra de abajo. Cada uno elige en Ajustes qué 5 pestañas ve y en qué orden.
// Las demás pantallas siguen existiendo (se abren desde Iglesia), pero no ocupan lugar en la barra.
import React, { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { ALL_TABS, tabInfo, tabRoute, useTabs, type TabKey } from '@/lib/tabsPref';
import { colors, toneOf, type Tone } from '@/theme';

// Cada pestaña se enciende con el color de su área.
const TAB_TONE: Partial<Record<TabKey, Tone>> = { mapa: 'teal', biblia: 'blue', personas: 'amber', chat: 'violet', directorio: 'violet', crecimiento: 'blue', predicas: 'blue', oracion: 'pink', eventos: 'green' };
import { featureOfPath, featureOn } from '@/lib/features';
import { useAuth } from '@/store/auth';
import { unreadLabel, useChatUnread } from '@/lib/chatUnread';
import { markMorningVerseShown, morningVerseShown } from '@/lib/morningVerse';
import { dailyFor, readingStreak } from '@/lib/api';
import { isDemoNow } from '@/lib/demo';

/** La primera vez que se abre la app cada día: el versículo del día a pantalla completa. */
function useMorningVerse(on: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!on || isDemoNow()) return;
    let busy = false;
    const check = async () => {
      if (busy) return;
      busy = true;
      try {
        if (await morningVerseShown()) return;   // hoy ya se mostró en este teléfono: no se le pregunta nada a la base
        const s = await readingStreak();         // sin señal no se abre: se prueba de nuevo al volver a la app
        if (!s.read_today) {
          const today = await dailyFor(null);
          if (!today) return;                    // hoy no hay versículo cargado
          await markMorningVerseShown();
          router.push({ pathname: '/devocional', params: { al_abrir: '1' } } as never);
          return;
        }
        await markMorningVerseShown();           // ya lo leyó hoy (en este u otro teléfono)
      } catch {
        /* sin señal: queda para la próxima vez que se abra */
      } finally {
        busy = false;
      }
    };
    check();
    // Si la app quedó abierta de un día para el otro, al volver a primer plano también.
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') check(); });
    return () => sub.remove();
  }, [on, router]);
}

type IconName = React.ComponentProps<typeof Feather>['name'];

function icon(name: IconName) {
  return ({ color }: { color: import('react-native').ColorValue }) => <Feather name={name} size={24} color={color as string} />;
}

// La pestaña Iglesia se destaca: mismo tamaño que las demás, con un fondo verde suave detrás del ícono.
function churchIcon({ focused }: { focused: boolean }) {
  return (
    <View style={{ width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
      backgroundColor: focused ? colors.green : colors.greenSoft }}>
      <Feather name="home" size={22} color={focused ? '#FFFFFF' : colors.green} />
    </View>
  );
}

// Si la barra se cambia y se vuelve a armar, se queda en Iglesia.
export const unstable_settings = { initialRouteName: 'iglesia' };

export default function TabsLayout() {
  const chosen = useTabs();
  // En Android la barra de botones del teléfono (atrás, inicio, recientes) tapaba la barra de abajo:
  // la altura se suma al espacio que ocupa la barra del teléfono (en iPhone queda igual que antes).
  const insets = useSafeAreaInsets();
  const bottomGap = Math.max(insets.bottom, 8);
  const { church } = useAuth();
  // Las pestañas de funciones que la iglesia apagó no se ven (Iglesia y Yo siempre quedan).
  const off = church?.disabled_features;
  const shown = chosen.filter((k) => { const f = featureOfPath(`/${tabRoute(k)}`); return f === null || featureOn(off, f); });
  // El orden de las pestañas es el orden en que se declaran: primero las elegidas, después las ocultas.
  const order: TabKey[] = [...shown, ...ALL_TABS.filter((k) => !shown.includes(k))];
  // Mensajes del chat de la iglesia sin leer: un numerito azul suave en el botón Chat.
  const unread = useChatUnread(church?.id, shown.includes('chat'));
  useMorningVerse(!!church && featureOn(off, 'devocional') && featureOn(off, 'devocional_al_abrir'));
  return (
    <Tabs
      key={shown.join()} // al cambiar el orden en Ajustes, la barra se vuelve a armar
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.green,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        tabBarStyle: { borderTopColor: colors.border, backgroundColor: colors.bg, height: 50 + bottomGap, paddingTop: 6, paddingBottom: bottomGap },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      {order.map((k) => {
        const t = tabInfo(k);
        const visible = shown.includes(k);
        return k === 'iglesia' ? (
          <Tabs.Screen key={k} name={tabRoute(k)} options={{ title: t.title, tabBarIcon: churchIcon, href: visible ? undefined : null,
            tabBarLabelStyle: { fontSize: 11, fontWeight: '900', color: colors.green }, tabBarIconStyle: { width: 52 } }} />
        ) : (
          <Tabs.Screen key={k} name={tabRoute(k)} options={{ title: t.title, tabBarIcon: icon(t.icon), href: visible ? undefined : null, tabBarActiveTintColor: toneOf(TAB_TONE[k]).solid,
            ...(k === 'chat' ? {
              tabBarBadge: unreadLabel(unread),
              tabBarBadgeStyle: { backgroundColor: colors.blue, color: '#FFFFFF', fontSize: 10, fontWeight: '700', minWidth: 17, height: 17, lineHeight: 15, borderRadius: 9 },
            } : null) }} />
        );
      })}
    </Tabs>
  );
}
