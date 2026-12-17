// Ajustes → Conectar tu IA: cómo conectar La Mies a Claude, ChatGPT u otra IA, y qué IAs están conectadas.
// Solo para el equipo (pastor, secretaría, administradores).
import React, { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, SectionTitle } from '@/components/ui';
import { errorMessage, supabase } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

export const MCP_URL = 'https://kntylzdronpglqqgroqv.supabase.co/functions/v1/mcp';

type Grant = { client: { id?: string; client_id?: string; name?: string; client_name?: string }; scopes: string[]; granted_at: string };

export default function ConectarIA() {
  const { realPerms } = useAuth();
  const allowed = realPerms.includes('personas.editar');
  const [grants, setGrants] = useState<Grant[] | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    supabase.auth.oauth.listGrants().then(({ data }) => setGrants((data ?? []) as unknown as Grant[])).catch(() => setGrants([]));
  }, []);
  useFocusEffect(load);

  const copy = async () => {
    try { await Clipboard.setStringAsync(MCP_URL); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* nada */ }
  };

  const revoke = (g: Grant) => {
    const clientId = g.client.id ?? g.client.client_id;
    if (!clientId) return;
    const doIt = async () => {
      const { error } = await supabase.auth.oauth.revokeGrant({ clientId });
      if (error) Alert.alert(tx('No se pudo'), errorMessage(error));
      load();
    };
    if (Platform.OS === 'web') { doIt(); return; }
    Alert.alert(tx('Desconectar'), tx('¿Desconectar {app} de La Mies?', { app: g.client.client_name ?? g.client.name ?? tx('esta IA') }), [
      { text: tx('Cancelar'), style: 'cancel' },
      { text: tx('Desconectar'), style: 'destructive', onPress: doIt },
    ]);
  };

  const steps = [
    { app: 'Claude', how: tx('Personalizar → Conectores → Agregar → Personalizado → Web. Nombre: La Mies. Pegá el enlace, tocá Continuar y Agregar, y después Conectar.') },
    { app: 'ChatGPT', how: tx('Configuración → Aplicaciones y conectores → Crear (conector personalizado). Pegá el enlace y elegí OAuth.') },
    { app: tx('Otra IA'), how: tx('Buscá "conector MCP" o "servidor MCP remoto" en su configuración y pegá el enlace.') },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Conectar tu IA')} subtitle={tx('Pedile las cosas a tu IA y se hacen en La Mies')} back />
      <Screen style={{ gap: 14 }}>
        {!allowed ? (
          <Text style={{ fontSize: 14, color: colors.muted }}>{tx('Por ahora, conectar La Mies a una IA es solo para el pastor, la secretaría y los administradores.')}</Text>
        ) : (
          <>
            <Card style={{ gap: 8, backgroundColor: colors.greenSoft, borderColor: colors.green }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.greenText }}>{tx('¿Qué es esto?')}</Text>
              <Text style={{ fontSize: 14, color: colors.text, lineHeight: 20 }}>{tx('Conectás La Mies a tu IA (Claude, ChatGPT u otra) y le hablás normal: "agregá el campamento del 18 al 20 de enero, $60.000, de 12 a 20 años". La IA lo carga en la app por vos.')}</Text>
              <Text style={{ fontSize: 13, color: colors.text, lineHeight: 19 }}>{tx('Usa tus mismos permisos. Antes de borrar algo o mandar un anuncio, te pregunta.')}</Text>
            </Card>

            <SectionTitle>{tx('1. Copiá este enlace')}</SectionTitle>
            <Pressable onPress={copy} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, borderWidth: 1.5, borderColor: colors.input, backgroundColor: colors.bgPage }}>
              <Text selectable style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: '700', color: colors.text }}>{MCP_URL}</Text>
              <Feather name={copied ? 'check' : 'copy'} size={18} color={copied ? colors.green : colors.muted} />
            </Pressable>

            <SectionTitle>{tx('2. Pegalo en tu IA')}</SectionTitle>
            {steps.map((s) => (
              <Card key={s.app} style={{ gap: 4 }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{s.app}</Text>
                <Text style={{ fontSize: 13, color: colors.text, lineHeight: 19 }}>{s.how}</Text>
              </Card>
            ))}

            <SectionTitle>{tx('3. Entrá y aceptá')}</SectionTitle>
            <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 19 }}>{tx('Se abre La Mies: entrás con tu cuenta y tocás "Sí, conectar". Listo.')}</Text>

            <SectionTitle>{tx('IAs conectadas')}</SectionTitle>
            {grants === null ? null : grants.length === 0 ? (
              <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Todavía ninguna.')}</Text>
            ) : grants.map((g, i) => (
              <Card key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Feather name="cpu" size={18} color={colors.green} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{g.client.client_name ?? g.client.name ?? tx('IA')}</Text>
                  <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Conectada el {d}', { d: new Date(g.granted_at).toLocaleDateString() })}</Text>
                </View>
                <Button title={tx('Desconectar')} variant="ghost" small onPress={() => revoke(g)} />
              </Card>
            ))}
          </>
        )}
      </Screen>
    </View>
  );
}
