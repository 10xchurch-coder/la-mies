// Cuentas de la iglesia (pastor y secretaría): quién tiene verificación en dos pasos, cuándo entró por última vez,
// mandar el correo para cambiar la contraseña y, solo el pastor, desactivar una cuenta.
import React, { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Empty, Loading, Tag } from '@/components/ui';
import { accountsOverview, setAccountDisabled } from '@/lib/api';
import { isNewAccount, NEW_ACCOUNT_DAYS } from '@/lib/accounts';
import { ROLE_LABEL, fmtRelativeDay } from '@/lib/format';
import { WEB_URL } from '@/lib/share';
import { supabase, errorMessage } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import { colors, themed } from '@/theme';
import type { AccountRow } from '@/types';
import { tx } from '@/lib/i18n';
import { openWhatsApp } from '@/lib/messages';
import { joinLink } from '@/lib/alta';

type Pedido = { id: string; display_name: string; phone: string | null; email: string; created_at: string };
type Trabada = { id: string; display_name: string; phone: string | null; email: string; created_at: string; motivo: 'correo' | 'entrar' };

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function Cuentas() {
  const { isAdmin, profile } = useAuth();
  const [rows, setRows] = useState<AccountRow[] | null>(null);
  const [q, setQ] = useState('');
  // Gente que empezó a crear su cuenta con el código de esta iglesia y no terminó.
  const [stuck, setStuck] = useState<Trabada[]>([]);
  const [code, setCode] = useState<string | null>(null);
  // Gente que buscó la iglesia por nombre y pide entrar.
  const [asks, setAsks] = useState<Pedido[]>([]);
  const [deciding, setDeciding] = useState<string | null>(null);

  const load = useCallback(() => {
    accountsOverview().then(setRows).catch((e) => {
      Alert.alert(tx('No se pudo cargar'), errorMessage(e));
      setRows([]);
    });
    supabase.rpc('altas_trabadas').then(({ data }) => setStuck(Array.isArray(data) ? (data as Trabada[]) : []));
    supabase.rpc('join_requests_pending').then(({ data }) => setAsks(Array.isArray(data) ? (data as Pedido[]) : []));
    supabase.rpc('church_join_code').then(({ data }) => setCode(typeof data === 'string' ? data : null));
  }, []);
  useFocusEffect(load);

  const decide = async (p: Pedido, ok: boolean) => {
    setDeciding(p.id);
    const { error } = await supabase.rpc('decide_join_request', { p_id: p.id, p_ok: ok });
    setDeciding(null);
    if (error) { Alert.alert(tx('No se pudo'), error.message); return; }
    setAsks((a) => a.filter((x) => x.id !== p.id));
    if (ok) load();
  };

  const helpMsg = (t: Trabada) => {
    const first = t.display_name.split(' ')[0] ?? t.display_name;
    if (t.motivo === 'entrar') return tx('¡Hola {first}! Tu cuenta en la app de la iglesia ya está lista. Abrí la app La Mies y tocá "Entrar" con tu correo y tu contraseña.', { first });
    return [
      tx('¡Hola {first}! Vimos que empezaste a crear tu cuenta en la app de la iglesia, pero no llegaste a confirmar tu correo ({email}).', { first, email: t.email }),
      tx('Si el correo estaba mal escrito, creala de nuevo con este enlace (tu iglesia ya queda elegida):'),
      code ? joinLink(WEB_URL, code) : null,
    ].filter(Boolean).join('\n');
  };

  const sendReset = (r: AccountRow) =>
    Alert.alert(tx('Cambiar contraseña'), tx('Le mandamos a {email} un correo con un link para poner una contraseña nueva. ¿Seguimos?', { email: r.email }), [
      { text: tx('Cancelar'), style: 'cancel' },
      {
        text: tx('Mandar correo'),
        onPress: async () => {
          const { error } = await supabase.auth.resetPasswordForEmail(r.email, { redirectTo: `${WEB_URL}/recuperar` });
          Alert.alert(error ? tx('No se pudo') : tx('Correo enviado'), error ? errorMessage(error) : tx('Decile a {display_name} que revise su correo (también la carpeta de spam) y abra el link.', { display_name: r.display_name }));
        },
      },
    ]);

  const toggleDisabled = (r: AccountRow) => {
    const off = !r.disabled_at;
    Alert.alert(off ? tx('Desactivar cuenta') : tx('Reactivar cuenta'),
      off ? tx('{display_name} no va a poder ver nada de la iglesia hasta que la reactives. Sus datos no se borran.', { display_name: r.display_name }) : tx('{display_name} vuelve a tener acceso normal.', { display_name: r.display_name }), [
      { text: tx('Cancelar'), style: 'cancel' },
      {
        text: off ? tx('Desactivar') : tx('Reactivar'), style: off ? 'destructive' : 'default',
        onPress: () => setAccountDisabled(r.id, off).then(load).catch((e) => Alert.alert(tx('No se pudo'), errorMessage(e))),
      },
    ]);
  };

  if (!rows) return <Loading />;
  const s = norm(q.trim());
  const shown = rows.filter((r) => !s || norm(r.display_name).includes(s) || norm(r.email).includes(s));
  const with2fa = rows.filter((r) => r.has_mfa).length;
  const fresh = rows.filter((r) => isNewAccount(r) && r.id !== profile?.id).length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Cuentas')} subtitle={tx('{n} con cuenta · {with2fa} con verificación en dos pasos', { n: rows.length, with2fa })} back />
      <Screen>
        <View style={styles.search}>
          <Feather name="search" size={18} color={colors.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder={tx('Buscar por nombre o correo')} placeholderTextColor="#8B918C" style={{ flex: 1, fontSize: 15, color: colors.text }} />
        </View>
        <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Feather name="help-circle" size={20} color={colors.green} />
          <Text style={{ flex: 1, fontSize: 13, color: colors.muted, lineHeight: 18 }}>
            {tx('Si alguien no puede entrar: mandale el correo para cambiar la contraseña. Si perdió el teléfono con la app de autenticación, pedile que entre con el correo nuevo y ahí la vuelva a activar; si no puede, avisá a La Mies.{pl}', { pl: isAdmin ? tx(' Desactivar una cuenta la deja sin acceso al instante (por ejemplo, un teléfono robado).') : '' })}
          </Text>
        </Card>
        {fresh && isAdmin ? (
          <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: colors.greenSoft, borderColor: colors.greenSoft }}>
            <Feather name="user-plus" size={20} color={colors.greenText} />
            <Text style={{ flex: 1, fontSize: 13, color: colors.text, lineHeight: 18 }}>
              {fresh === 1
                ? tx('1 cuenta nueva en los últimos {d} días. Está arriba de todo. Cualquiera que tenga el código de la iglesia puede entrar: si no la conocés, tocá "Desactivar".', { d: NEW_ACCOUNT_DAYS })
                : tx('{n} cuentas nuevas en los últimos {d} días. Están arriba de todo. Cualquiera que tenga el código de la iglesia puede entrar: si no conocés a alguien, tocá "Desactivar".', { n: fresh, d: NEW_ACCOUNT_DAYS })}
            </Text>
          </Card>
        ) : null}
        {asks.length && !s ? (
          <Card style={{ gap: 10, borderColor: colors.green, borderWidth: 1.5 }}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Feather name="user-plus" size={20} color={colors.green} />
              <Text style={{ flex: 1, fontSize: 15, fontWeight: '800', color: colors.text }}>
                {asks.length === 1 ? tx('1 persona pide entrar a la iglesia') : tx('{n} personas piden entrar a la iglesia', { n: asks.length })}
              </Text>
            </View>
            {asks.map((p) => (
              <View key={p.id} style={{ gap: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{p.display_name}</Text>
                <Text style={{ fontSize: 13, color: colors.muted }}>{p.email}{p.phone ? ` · ${p.phone}` : ''} · {fmtRelativeDay(p.created_at)}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button title={tx('Aceptar')} small icon="check" loading={deciding === p.id} onPress={() => decide(p, true)} style={{ flex: 1 }} />
                  <Button title={tx('No es de la iglesia')} small variant="outline" onPress={() => decide(p, false)} style={{ flex: 1 }} />
                </View>
                {p.phone ? <Button title={tx('Preguntarle por WhatsApp')} small variant="outline" icon="message-circle"
                  onPress={() => openWhatsApp(p.phone, tx('¡Hola {first}! Vimos que pediste entrar a la app de la iglesia. ¿Me confirmás quién sos?', { first: p.display_name.split(' ')[0] ?? p.display_name }))} /> : null}
              </View>
            ))}
          </Card>
        ) : null}
        {stuck.length && !s ? (
          <Card style={{ gap: 10, borderColor: colors.amberSoft, backgroundColor: colors.amberSoft }}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Feather name="alert-circle" size={20} color={colors.amberText} />
              <Text style={{ flex: 1, fontSize: 15, fontWeight: '800', color: colors.amberText }}>
                {stuck.length === 1 ? tx('1 persona empezó y no terminó') : tx('{n} personas empezaron y no terminaron', { n: stuck.length })}
              </Text>
            </View>
            {stuck.map((t) => (
              <View key={t.id} style={{ gap: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{t.display_name}</Text>
                <Text style={{ fontSize: 13, color: colors.muted }}>{t.email}{t.phone ? ` · ${t.phone}` : ''} · {fmtRelativeDay(t.created_at)}</Text>
                <Text style={{ fontSize: 13, color: colors.text, lineHeight: 18 }}>
                  {t.motivo === 'correo'
                    ? tx('No confirmó su correo. Puede ser que lo haya escrito mal: pedile que cree la cuenta de nuevo con el enlace.')
                    : tx('Confirmó su correo pero todavía no volvió a entrar. Cuando entre, queda en la iglesia solo.')}
                </Text>
                {t.phone ? <Button title={tx('Ayudarle por WhatsApp')} small icon="message-circle" onPress={() => openWhatsApp(t.phone, helpMsg(t))} /> : null}
              </View>
            ))}
          </Card>
        ) : null}
        {!shown.length ? (
          <Empty icon="users" title={tx('No hay cuentas')} />
        ) : (
          shown.map((r) => (
            <Card key={r.id} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{r.display_name}{r.id === profile?.id ? tx(' (vos)') : ''}</Text>
                  <Text style={{ fontSize: 13, color: colors.muted }}>{r.email}</Text>
                </View>
                <Tag text={ROLE_LABEL[r.role]} tone={r.role === 'admin' ? 'green' : r.role === 'secretary' || r.role === 'captain' ? 'blue' : 'gray'} />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {isNewAccount(r) && r.joined_at ? <Tag text={tx('Cuenta nueva · {cuando}', { cuando: fmtRelativeDay(r.joined_at) })} tone="blue" /> : null}
                <Tag text={r.has_mfa ? tx('Dos pasos: sí') : tx('Dos pasos: no')} tone={r.has_mfa ? 'green' : 'amber'} />
                {r.disabled_at ? <Tag text={tx('Desactivada')} tone="red" /> : null}
                {r.deletion_requested_at ? <Tag text={tx('Pidió eliminar su cuenta {fmtRelativeDay}', { fmtRelativeDay: fmtRelativeDay(r.deletion_requested_at) })} tone="red" /> : null}
                <Tag text={r.last_sign_in ? tx('Entró {fmtRelativeDay}', { fmtRelativeDay: fmtRelativeDay(r.last_sign_in) }) : tx('Nunca entró')} tone="gray" />
              </View>
              {r.id !== profile?.id ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button title={tx('Correo para cambiar contraseña')} small variant="outline" icon="mail" onPress={() => sendReset(r)} style={{ flex: 1 }} />
                  {isAdmin ? <Button title={r.disabled_at ? tx('Reactivar') : tx('Desactivar')} small variant={r.disabled_at ? 'primary' : 'danger'} onPress={() => toggleDisabled(r)} /> : null}
                </View>
              ) : null}
            </Card>
          ))
        )}
      </Screen>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.bgSoft },
}));
