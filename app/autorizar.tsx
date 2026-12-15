// "¿Dejar que esta IA use La Mies?": la pantalla que se abre cuando alguien conecta La Mies a su IA
// (Claude, ChatGPT u otra). La IA trabaja con los permisos de esta cuenta. Por ahora solo para el equipo.
import React, { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Loading } from '@/components/ui';
import { errorMessage, supabase } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

type Details = { authorization_id: string; client: { name?: string; client_name?: string; uri?: string; client_uri?: string }; redirect_uri?: string; scope?: string };

function go(url: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.href = url;
}

export default function Autorizar() {
  const router = useRouter();
  const { authorization_id: id } = useLocalSearchParams<{ authorization_id?: string }>();
  const { session, loading, realPerms, church, profile } = useAuth();
  const isStaff = realPerms.includes('personas.editar');
  const [details, setDetails] = useState<Details | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'si' | 'no' | null>(null);

  useEffect(() => {
    if (!id) { setError(tx('Falta el código de la conexión. Volvé a conectar desde tu IA.')); return; }
    if (!session) return;
    supabase.auth.oauth.getAuthorizationDetails(id).then(({ data, error: e }) => {
      if (e) { setError(errorMessage(e)); return; }
      if (data && !('authorization_id' in data) && 'redirect_url' in data) { go((data as { redirect_url: string }).redirect_url); return; }
      setDetails(data as unknown as Details);
    }).catch((e) => setError(errorMessage(e)));
  }, [id, session]);

  const decide = async (yes: boolean) => {
    if (!id) return;
    setBusy(yes ? 'si' : 'no');
    try {
      const r = yes
        ? await supabase.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true })
        : await supabase.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
      if (r.error) throw r.error;
      go(r.data.redirect_url);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  };

  const appName = details?.client?.client_name || details?.client?.name || tx('Tu IA');

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Conectar tu IA')} subtitle={church?.name} back />
      <Screen style={{ gap: 14 }}>
        {error ? (
          <Card style={{ gap: 8 }}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{tx('No se pudo conectar')}</Text>
            <Text style={{ fontSize: 14, color: colors.muted }}>{error}</Text>
          </Card>
        ) : !session ? (
          loading ? <Loading /> : (
            <Card style={{ gap: 10 }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{tx('Primero entrá con tu cuenta de La Mies')}</Text>
              <Button title={tx('Entrar')} icon="log-in" onPress={() => router.push({ pathname: '/login', params: { next: `/autorizar?authorization_id=${encodeURIComponent(id ?? '')}` } })} />
            </Card>
          )
        ) : !isStaff ? (
          <Card style={{ gap: 8 }}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{tx('Solo para el equipo de la iglesia')}</Text>
            <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>{tx('Por ahora, conectar La Mies a una IA es solo para el pastor, la secretaría y los administradores.')}</Text>
            <Button title={tx('No conectar')} variant="outline" onPress={() => decide(false)} loading={busy === 'no'} />
          </Card>
        ) : !details ? <Loading /> : (
          <>
            <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
              <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="cpu" size={30} color={colors.green} />
              </View>
              <Text style={{ fontSize: 20, fontWeight: '900', color: colors.text, textAlign: 'center' }}>{tx('¿Dejar que {app} use La Mies?', { app: appName })}</Text>
              <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>{tx('Como {name}, en {church}', { name: profile?.display_name ?? '', church: church?.name ?? '' })}</Text>
            </View>
            <Card style={{ gap: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>{tx('Lo que va a poder hacer cuando se lo pidas')}</Text>
              {[tx('Ver y cambiar el calendario de actividades'), tx('Poner y sacar tarjetas en el inicio'), tx('Mandar anuncios (te pregunta antes)'), tx('Buscar personas y anotar contactos y visitas'), tx('Cargar canciones, letras y enlaces en el cancionero'), tx('Leer el informe semanal')].map((t) => (
                <View key={t} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                  <Feather name="check" size={16} color={colors.green} style={{ marginTop: 2 }} />
                  <Text style={{ flex: 1, fontSize: 14, color: colors.text }}>{t}</Text>
                </View>
              ))}
              <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17, marginTop: 4 }}>{tx('Usa tus mismos permisos: nada que vos no puedas hacer. Lo podés desconectar cuando quieras en Ajustes → Conectar tu IA.')}</Text>
              {details.redirect_uri ? <Text style={{ fontSize: 11, color: colors.muted }}>{tx('Vuelve a: {url}', { url: details.redirect_uri })}</Text> : null}
            </Card>
            <Button title={tx('Sí, conectar')} icon="check" onPress={() => decide(true)} loading={busy === 'si'} disabled={!!busy} />
            <Button title={tx('No')} variant="ghost" onPress={() => decide(false)} loading={busy === 'no'} disabled={!!busy} />
          </>
        )}
      </Screen>
    </View>
  );
}
