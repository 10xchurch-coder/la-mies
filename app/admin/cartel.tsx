// Cartel para imprimir: el código QR para que los hermanos creen su cuenta en la iglesia, o para instalar la app.
// Se imprime igual que la tarjeta de visita: en la computadora, con "Imprimir el cartel".
import React, { useEffect, useState } from 'react';
import { Linking, Modal, Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import { Header, Screen } from '@/components/Screen';
import { Button, Choice, Empty, Loading } from '@/components/ui';
import { joinLink, joinMessage, STORE_LINKS } from '@/lib/alta';
import { WEB_URL } from '@/lib/share';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

type Mode = 'codigo' | 'instalar';

export default function Cartel() {
  const { church, can } = useAuth();
  const { modo } = useLocalSearchParams<{ modo?: string }>();
  const [mode, setMode] = useState<Mode>(modo === 'instalar' ? 'instalar' : 'codigo');
  const [code, setCode] = useState<string | null | undefined>(undefined);
  const web = Platform.OS === 'web';
  const noprint = web ? ({ dataSet: { noprint: '1' } } as object) : {};
  const allowed = can('admin.iglesia');
  const [big, setBig] = useState(false);
  const [copied, setCopied] = useState(false);
  const { width, height } = useWindowDimensions();

  useEffect(() => {
    if (!allowed) return;
    supabase.rpc('church_join_code').then(({ data }) => setCode(typeof data === 'string' ? data : null));
  }, [allowed]);

  if (!allowed) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Header title={tx('Cartel con el código')} back />
        <Empty icon="lock" title={tx('Solo el pastor o el administrador de la app')} />
      </View>
    );
  }

  const url = mode === 'codigo' ? (code ? joinLink(WEB_URL, code) : null) : WEB_URL;
  const dark = '#17201A'; const soft = '#5F6B63';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View {...noprint}><Header title={tx('Invitar a la iglesia')} subtitle={mode === 'codigo' ? tx('El código de la iglesia') : tx('Instalar la app')} back /></View>
      <Screen>
        {web ? React.createElement('style', null, '@media print { [data-noprint] { display: none !important; } body { background: #fff !important; } [data-poster] { border: none !important; } }') : null}
        <View {...noprint}>
          <Choice<Mode> value={mode} onChange={setMode} options={[{ value: 'codigo', label: tx('Para crear la cuenta') }, { value: 'instalar', label: tx('Para instalar la app') }]} />
        </View>
        {code === undefined ? <Loading /> : !url ? (
          <Empty icon="grid" title={tx('No se pudo cargar el código')} text={tx('Probá de nuevo con señal.')} />
        ) : (
          <>
            <View {...(web ? ({ dataSet: { poster: '1' } } as object) : {})}
              style={{ alignSelf: 'center', width: '100%', maxWidth: 440, alignItems: 'center', gap: 12, padding: 24, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: '#FFFFFF' }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: soft, textAlign: 'center' }}>{church?.name ?? ''}</Text>
              <Text style={{ fontSize: 28, fontWeight: '900', color: dark, textAlign: 'center' }}>{mode === 'codigo' ? tx('Sumate a la app de la iglesia') : tx('Instalá la app La Mies')}</Text>
              <Text style={{ fontSize: 17, lineHeight: 24, color: dark, textAlign: 'center' }}>
                {mode === 'codigo' ? tx('Apuntá la cámara de tu teléfono a este código y creá tu cuenta. Tu iglesia ya queda elegida.') : tx('Apuntá la cámara de tu teléfono a este código para abrir la app.')}
              </Text>
              <View style={{ padding: 12, backgroundColor: '#FFFFFF' }}>
                <QRCode value={url} size={240} backgroundColor="#FFFFFF" color="#000000" />
              </View>
              {mode === 'codigo' ? (
                <>
                  <Text style={{ fontSize: 15, color: soft, textAlign: 'center' }}>{tx('Código de la iglesia')}</Text>
                  <Text selectable style={{ fontSize: 30, fontWeight: '900', letterSpacing: 2, color: dark, textAlign: 'center' }}>{code}</Text>
                </>
              ) : (
                <>
                  <Text selectable style={{ fontSize: 14, color: dark, textAlign: 'center' }}>{WEB_URL}</Text>
                  <Text style={{ fontSize: 14, color: soft, textAlign: 'center', lineHeight: 20 }}>
                    {tx('También podés buscar "La Mies" en {pl}.', { pl: STORE_LINKS.ios || STORE_LINKS.android ? tx('la tienda de tu teléfono') : tx('el App Store o en Google Play') })}
                  </Text>
                  {STORE_LINKS.android ? <Text selectable style={{ fontSize: 12, color: soft, textAlign: 'center' }}>{tx('Android: {android}', { android: STORE_LINKS.android })}</Text> : null}
                  {STORE_LINKS.ios ? <Text selectable style={{ fontSize: 12, color: soft, textAlign: 'center' }}>{tx('iPhone:')} {STORE_LINKS.ios}</Text> : null}
                </>
              )}
            </View>
            <View {...noprint} style={{ gap: 10 }}>
              {mode === 'codigo' && code ? (
                <>
                  <Button title={tx('Mostrar en pantalla grande')} icon="maximize" onPress={() => setBig(true)} />
                  <Button title={tx('Mandar el enlace por WhatsApp')} icon="message-circle" variant="outline"
                    onPress={() => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(joinMessage({ church: church?.name ?? '', code, webUrl: WEB_URL }))}`)} />
                  <Button title={copied ? tx('Enlace copiado ✔') : tx('Copiar el enlace')} icon="copy" variant="outline"
                    onPress={() => { Clipboard.setStringAsync(joinLink(WEB_URL, code)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }); }} />
                </>
              ) : null}
              {web ? <Button title={tx('Imprimir el cartel')} icon="printer" onPress={() => (globalThis as { print?: () => void }).print?.()} />
                : <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center', lineHeight: 18 }}>{tx('Para imprimir el cartel, abrí esta pantalla desde la computadora. También podés mostrar el código desde el teléfono.')}</Text>}
              <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center', lineHeight: 17 }}>{tx('Pegalo en la entrada o proyectalo antes del culto.')}</Text>
            </View>
          </>
        )}
      </Screen>
      {big && url ? (
        <Modal visible animationType="fade" onRequestClose={() => setBig(false)} supportedOrientations={['portrait', 'landscape']}>
          <Pressable onPress={() => setBig(false)} style={{ flex: 1, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', gap: 18, padding: 24 }}>
            <Text style={{ fontSize: Math.max(22, Math.min(width, height) * 0.04), fontWeight: '700', color: soft, textAlign: 'center' }}>{church?.name ?? ''}</Text>
            <Text style={{ fontSize: Math.max(30, Math.min(width, height) * 0.065), fontWeight: '900', color: dark, textAlign: 'center' }}>{tx('Sumate a la app de la iglesia')}</Text>
            <QRCode value={url} size={Math.max(200, Math.min(width, height) * 0.55)} backgroundColor="#FFFFFF" color="#000000" />
            <Text style={{ fontSize: Math.max(18, Math.min(width, height) * 0.035), color: dark, textAlign: 'center' }}>{tx('Apuntá la cámara de tu teléfono y creá tu cuenta')}</Text>
            <View style={{ position: 'absolute', top: 24, right: 24, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Feather name="x" size={22} color={soft} />
              <Text style={{ color: soft, fontSize: 14 }}>{tx('Tocá para cerrar')}</Text>
            </View>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}
