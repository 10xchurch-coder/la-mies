// Ajustes: perfil, cómo comparto, Face ID, ubicación, cuenta.
import { featureOn } from '@/lib/features';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Avatar, Card, Choice, RowLink, SectionTitle, Toggle } from '@/components/ui';
import { biometricsAvailable } from '@/components/LockGate';
import { setLockOptIn, useLockOptIn } from '@/lib/lockPref';
import { needsAppLock } from '@/lib/perms';
import { deleteMyAccount, updateProfile } from '@/lib/api';
import { errorMessage } from '@/lib/supabase';
import { groupWord } from '@/lib/format';
import { rolesLabel } from '@/lib/perms';
import { useAuth } from '@/store/auth';
import { pathOn } from '@/lib/features';
import { colors, themed, useThemeMode } from '@/theme';
import { saveThemeMode } from '@/lib/themeStore';
import { APP_VERSION } from '@/components/ErrorScreen';
import { updateLabel } from '@/lib/otaUpdates';
import { blockedPeople, unblockUser } from '@/lib/moderation';
import { RULES } from '@/components/RulesGate';
import { TabsEditor } from '@/components/TabsEditor';
import { LangChoice } from '@/components/LangChoice';
import { tx } from '@/lib/i18n';

export default function Ajustes() {
  const router = useRouter();
  const { profile, church, group, refreshProfile, signOut, can, perms } = useAuth();
  const mustLock = needsAppLock(perms);
  const optIn = useLockOptIn();
  const isStaff = can('com.moderar');
  const [bio, setBio] = useState<{ available: boolean; label: string }>({ available: true, label: tx('Face ID') });
  const mode = useThemeMode();

  const [blocked, setBlocked] = useState<{ id: string; name: string }[]>([]);
  const loadBlocked = useCallback(() => { blockedPeople().then(setBlocked).catch(() => undefined); }, []);
  useEffect(() => {
    biometricsAvailable().then(setBio);
    loadBlocked();
  }, [loadBlocked]);

  const set = async (patch: Parameters<typeof updateProfile>[0]) => {
    try {
      await updateProfile(patch);
      await refreshProfile();
    } catch (e) {
      Alert.alert(tx('No se pudo guardar'), e instanceof Error ? e.message : tx('Probá de nuevo'));
    }
  };

  const roleLabel = rolesLabel(profile);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Ajustes')} back />
      <Screen>
        <View style={styles.profile}>
          <Avatar name={profile?.display_name ?? '?'} size={52} color={colors.green} textColor="#FFFFFF" />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{profile?.display_name}</Text>
            <Text style={{ fontSize: 13, color: colors.muted }}>
              {roleLabel}{group ? ` · ${group.name}` : ''}{church ? ` · ${church.name}` : ''}
            </Text>
          </View>
        </View>

        <SectionTitle>{tx('Compartir mis contactos')}</SectionTitle>
        <Card style={{ gap: 10 }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{tx('Cuando marco una casa nueva, compartirla con')}</Text>
          <Choice
            options={[
              { value: 'group', label: group ? tx('{pl} mi {groupWord}', { pl: church?.grouping === 'bus_routes' ? tx('Toda') : tx('Todo'), groupWord: groupWord(church?.grouping).toLowerCase() }) : tx('Toda la iglesia') },
              { value: 'me', label: tx('Solo yo') },
              { value: 'ask', label: tx('Preguntarme cada vez') },
            ]}
            value={profile?.share_default ?? 'group'}
            onChange={(v) => set({ share_default: v })}
          />
          <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>{tx('Podés cambiarlo para un contacto puntual al momento de guardarlo. Los administradores de la iglesia ven todos los contactos.')}</Text>
        </Card>

        <SectionTitle>{tx('Apariencia')}</SectionTitle>
        <Card>
          <Toggle
            label={tx('Modo oscuro')}
            hint={mode === 'dark' ? tx('Fondo oscuro, descansa la vista de noche.') : tx('Fondo claro. Activalo para usar la app con fondo oscuro.')}
            value={mode === 'dark'}
            onChange={(v) => saveThemeMode(v ? 'dark' : 'light')}
          />
        </Card>

        <LangChoice />

        <SectionTitle>{tx('Barra de abajo')}</SectionTitle>
        <Card>
          <TabsEditor />
        </Card>

        <SectionTitle>{tx('Menú de Iglesia')}</SectionTitle>
        <Card style={{ padding: 0 }}>
          <RowLink title={tx('Ordenar mi menú')} subtitle={tx('Fijar favoritos arriba, mover botones y grupos')} icon="move"
            onPress={() => router.push({ pathname: '/(tabs)/iglesia', params: { editar: String(Date.now()) } } as never)} />
        </Card>

        {can('admin.iglesia') ? (
          <>
            <SectionTitle>{tx('Cómo trabaja la iglesia')}</SectionTitle>
            <Card style={{ padding: 0 }}>
              {pathOn(church?.disabled_features, '/admin/seguimiento') ? (
                <RowLink title={tx('Seguimiento y mensajes')} subtitle={tx('Cuándo avisar para escribir o visitar, y qué dice cada WhatsApp')} icon="message-circle" onPress={() => router.push('/admin/seguimiento' as never)} />
              ) : null}
              {can('admin.permisos') ? (
                <RowLink title={tx('Funciones de la iglesia')} subtitle={tx('Prender o apagar cada parte de la app: finanzas, evangelismo, colectivo…')} icon="toggle-right" onPress={() => router.push('/admin/funciones' as never)} />
              ) : null}
              {can('admin.permisos') ? (
                <RowLink title={tx('Inactivos')} subtitle={tx('A los cuántos meses sin venir un miembro pasa solo a la lista de inactivos, o apagarlo')} icon="user-x" onPress={() => router.push('/admin/inactivos' as never)} />
              ) : null}
              {can('admin.permisos') ? (
                <RowLink title={tx('Ver como miembro')} subtitle={tx('Mirá la app como la ve un hermano común y volvé a tu vista cuando quieras')} icon="eye" onPress={() => router.push('/miembro-vista' as never)} />
              ) : null}
            </Card>
          </>
        ) : null}
        {can('personas.editar') ? (
          <>
            <SectionTitle>{tx('Personas de la iglesia')}</SectionTitle>
            <Card style={{ padding: 0 }}>
              <RowLink title={tx('Importar desde una planilla')} subtitle={tx('Subí tu Excel o CSV y agregá a todos de una vez')} icon="upload" onPress={() => router.push('/importar' as never)} />
            </Card>
          </>
        ) : null}

        {can('cal.editar') && featureOn(church?.disabled_features, 'eventos') ? (
          <>
            <SectionTitle>{tx('Inicio')}</SectionTitle>
            <Card>
              <RowLink title={tx('Tarjetas de Inicio')} subtitle={tx('Agregá, editá u ocultá las tarjetas que pasan arriba de Iglesia')} icon="layers" onPress={() => router.push('/tarjetas-inicio' as never)} />
              <RowLink title={tx('Vincular un calendario')} subtitle={tx('Lo del calendario de Google o de Apple aparece solo en la app')} icon="link" onPress={() => router.push('/calendario-vinculado' as never)} />
            </Card>
          </>
        ) : null}
        {perms.includes('personas.editar') ? (
          <>
            <SectionTitle>{tx('Inteligencia artificial')}</SectionTitle>
            <Card style={{ padding: 0 }}>
              <RowLink title={tx('Conectar tu IA')} subtitle={tx('Pedile a Claude, ChatGPT u otra IA que cargue cosas en La Mies')} icon="cpu" onPress={() => router.push('/conectar-ia' as never)} />
            </Card>
          </>
        ) : null}

        <SectionTitle>{tx('Avisos')}</SectionTitle>
        <Card>
          <RowLink title={tx('Avisos del teléfono')} subtitle={tx('Elegí de qué te llegan avisos y el número en el ícono de la app')} icon="bell" onPress={() => router.push('/avisos-ajustes' as never)} />
        </Card>

        <SectionTitle>{tx('Seguridad y ubicación')}</SectionTitle>
        <Card>
          <Toggle
            label={tx('Pedir {label} para abrir la app', { label: bio.label })}
            hint={!bio.available ? tx('Tu teléfono no tiene Face ID, huella ni código configurado.')
              : mustLock ? tx('Finanzas y administración siempre lo piden al entrar (y queda abierto hasta que cierres la app). Si activás esto, se pide para toda la app.')
              : tx('Opcional. Si lo activás, también se pide si la app estuvo cerrada más de 2 minutos.')}
            value={!!optIn}
            onChange={(v) => { setLockOptIn(v); }}
          />
          <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
            <Feather name="lock" size={22} color={colors.green} />
            <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: colors.text }}>
              {tx('Tu ubicación en vivo se comparte con el equipo')} <Text style={{ fontWeight: '700' }}>{tx('solo mientras una salida está activa')}</Text>{tx('. Al terminar, queda guardado el recorrido para el mapa de veredas, no dónde estás.')}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
            <Feather name="truck" size={22} color={colors.green} />
            <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: colors.text }}>
              {tx('Si la app detecta velocidad de vehículo durante una salida, la corta sola en el último punto en que caminabas, para que no queden líneas por toda la ciudad.')}
            </Text>
          </View>
        </Card>

        <SectionTitle>{tx('Cuenta')}</SectionTitle>
        <Card style={{ padding: 0 }}>
          {isStaff ? <RowLink title={tx('Denuncias')} subtitle={tx('Comentarios o pedidos que alguien denunció')} icon="flag" onPress={() => router.push('/admin/denuncias' as never)} /> : null}
          <RowLink title={tx('Normas de la comunidad')} subtitle={tx('Respeto, privacidad y denuncias')} icon="book" onPress={() => Alert.alert(tx('Normas de la comunidad'), RULES.map((r, i) => `${i + 1}. ${r}`).join('\n\n'))} />
          <RowLink title={tx('Avisar de un problema o un abuso')} subtitle={tx('Escribinos a info@iglesiavictoria.com. Respondemos dentro de las 24 horas.')} icon="mail" onPress={() => Linking.openURL('mailto:info@iglesiavictoria.com?subject=' + encodeURIComponent(tx('La Mies: aviso de un problema')))} />
          <RowLink
            title={tx('Personas bloqueadas')}
            subtitle={blocked.length ? blocked.map((b) => b.name).join(', ') : tx('No bloqueaste a nadie')}
            icon="slash"
            onPress={() => blocked.length
              ? Alert.alert(tx('Desbloquear'), tx('Elegí a quién volver a ver.'), [...blocked.slice(0, 3).map((b) => ({ text: b.name, onPress: () => { unblockUser(b.id).then(loadBlocked); } })), { text: tx('Cancelar'), style: 'cancel' as const }])
              : undefined}
          />
          <RowLink title={tx('Seguridad de mi cuenta')} subtitle={tx('Contraseña y verificación en dos pasos')} icon="shield" onPress={() => router.push('/seguridad')} />
          <RowLink
            title={tx('Cerrar sesión')}
            icon="log-out"
            danger
            onPress={() => Alert.alert(tx('Cerrar sesión'), tx('¿Salir de la app en este teléfono?'), [{ text: tx('Cancelar'), style: 'cancel' }, { text: tx('Salir'), style: 'destructive', onPress: () => signOut().then(() => router.replace('/login')) }])}
          />
          <RowLink
            title={tx('Eliminar mi cuenta')}
            subtitle={tx('Borra tu cuenta y tus datos personales en el momento')}
            icon="trash-2"
            danger
            onPress={() =>
              Alert.alert(
                tx('Eliminar mi cuenta'),
                tx('Se borran ahora mismo tu cuenta y tus datos personales (foto, teléfono, dirección, DNI, tus salidas y comentarios). Las fichas de las personas que visitaste quedan en la iglesia para su seguimiento. No se puede deshacer. ¿Seguro?'),
                [
                  { text: tx('Cancelar'), style: 'cancel' },
                  {
                    text: tx('Eliminar'), style: 'destructive',
                    onPress: async () => {
                      try {
                        await deleteMyAccount();
                        await signOut().catch(() => undefined);
                        router.replace('/login');
                        Alert.alert(tx('Cuenta eliminada'), tx('Tu cuenta y tus datos personales se borraron. Gracias por haber usado La Mies.'));
                      } catch (e) {
                        Alert.alert(tx('No se pudo'), errorMessage(e));
                      }
                    },
                  },
                ],
              )
            }
          />
        </Card>
        <Text style={{ fontSize: 11, color: colors.muted, textAlign: 'center' }}>{tx('La Mies · versión {APP_VERSION} · {updateLabel} · {name}', { APP_VERSION, updateLabel: updateLabel(), name: church?.name ?? '' })}</Text>
      </Screen>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 14, backgroundColor: colors.bgSoft },
}));
