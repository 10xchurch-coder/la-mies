// Ofrendar: los datos de la cuenta de la iglesia con botones para copiar. El pastor o la secretaría los cargan.
import React, { useState } from 'react';
import { Alert, Keyboard, Linking, Pressable, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Empty, Field } from '@/components/ui';
import { supabase, errorMessage } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import { colors } from '@/theme';
import type { Giving } from '@/types';
import { tx } from '@/lib/i18n';

const FIELDS: { key: keyof Giving; label: string; hint?: string }[] = [
  { key: 'alias', get label() { return tx('Alias'); } },
  { key: 'cbu', get label() { return tx('CBU / CVU'); } },
  { key: 'titular', get label() { return tx('Titular'); } },
  { key: 'cuit', get label() { return tx('CUIT'); } },
  { key: 'banco', get label() { return tx('Banco'); } },
];

export default function Dar() {
  const { church, isStaff, refreshProfile } = useAuth();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Giving>(church?.giving ?? {});
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState('');
  const g = church?.giving ?? {};
  const amountText = amount ? Number(amount).toLocaleString('es-AR') : '';
  const has = FIELDS.some((f) => g[f.key]) || !!g.mp_link;

  const copy = async (k: string, v: string) => {
    await Clipboard.setStringAsync(v);
    setCopied(k);
    setTimeout(() => setCopied(null), 1800);
  };

  const save = async () => {
    if (!church) return;
    setBusy(true);
    const clean = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, (v ?? '').trim()]).filter(([, v]) => v));
    const { error } = await supabase.from('churches').update({ giving: clean }).eq('id', church.id);
    setBusy(false);
    if (error) Alert.alert(tx('No se pudo guardar'), errorMessage(error));
    else {
      await refreshProfile();
      setEditing(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Ofrendar')} subtitle={church?.name} back />
      <Screen>
        {editing ? (
          <>
            {FIELDS.map((f) => (
              <Field key={f.key} label={f.label} value={form[f.key] ?? ''} onChangeText={(t) => setForm({ ...form, [f.key]: t })} autoCapitalize={f.key === 'titular' || f.key === 'banco' ? 'words' : 'none'} />
            ))}
            <Field label={tx('Link de Mercado Pago')} hint={tx('(opcional: el “Tu link” de la cuenta de Mercado Pago, ej. link.mercadopago.com.ar/…)')} value={form.mp_link ?? ''} onChangeText={(t) => setForm({ ...form, mp_link: t })} autoCapitalize="none" keyboardType="url" />
            <Field label={tx('Nota')} hint={tx('(opcional, ej: poné tu nombre en la referencia)')} value={form.nota ?? ''} onChangeText={(t) => setForm({ ...form, nota: t })} multiline />
            <Button title={tx('Guardar')} onPress={save} loading={busy} />
            <Button title={tx('Cancelar')} variant="ghost" onPress={() => setEditing(false)} />
          </>
        ) : has ? (
          <>
            <Card style={{ gap: 8 }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.muted }}>{tx('¿Cuánto querés dar?')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 28, fontWeight: '900', color: colors.text }}>$</Text>
                <TextInput value={amountText} onChangeText={(v) => setAmount(v.replace(/\D/g, '').slice(0, 9))} keyboardType="number-pad" placeholder="0" placeholderTextColor={colors.muted}
                  returnKeyType="done" onSubmitEditing={() => Keyboard.dismiss()} accessibilityLabel={tx('Monto')}
                  style={{ flex: 1, minWidth: 0, height: 56, borderRadius: 12, borderWidth: 1, borderColor: colors.input, paddingHorizontal: 14, fontSize: 28, fontWeight: '900', color: colors.text }} />
                {amount ? (
                  <Pressable onPress={() => copy('monto', amount)} accessibilityRole="button" style={{ height: 44, paddingHorizontal: 12, borderRadius: 999, backgroundColor: copied === 'monto' ? colors.green : colors.greenSoft, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Feather name={copied === 'monto' ? 'check' : 'copy'} size={16} color={copied === 'monto' ? '#FFF' : colors.greenText} />
                    <Text style={{ fontSize: 13, fontWeight: '800', color: copied === 'monto' ? '#FFF' : colors.greenText }}>{copied === 'monto' ? tx('Copiado') : tx('Copiar')}</Text>
                  </Pressable>
                ) : null}
              </View>
              {g.mp_link ? (
                <Button title={amount ? tx('Dar ${amount} con Mercado Pago', { amount: amountText }) : tx('Dar con Mercado Pago')} icon="credit-card"
                  onPress={() => { if (amount) Clipboard.setStringAsync(amount).catch(() => undefined); Linking.openURL(g.mp_link as string).catch((e) => Alert.alert(tx('No se pudo abrir'), errorMessage(e))); }} />
              ) : null}
              <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 19 }}>
                {g.mp_link ? tx('Mercado Pago acepta dinero en cuenta, débito y crédito. El monto queda copiado: pegalo si te lo pide. O transferí con los datos de abajo.') : tx('Transferí ese monto con los datos de abajo: tocá un dato para copiarlo y pegalo en la app de tu banco o billetera.')}
              </Text>
            </Card>
            <Card style={{ padding: 0 }}>
              {FIELDS.filter((f) => g[f.key]).map((f, i, arr) => {
                // El nombre del titular solo se muestra (no hace falta copiarlo).
                const copyable = f.key !== 'titular';
                const rowStyle = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, padding: 14, borderBottomWidth: i < arr.length - 1 ? 1 : 0, borderBottomColor: colors.border };
                const value = (
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.muted }}>{f.label}</Text>
                    <Text selectable style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{g[f.key]}</Text>
                  </View>
                );
                if (!copyable) return <View key={f.key} style={[rowStyle, { backgroundColor: colors.bg }]}>{value}</View>;
                return (
                  <Pressable key={f.key} onPress={() => copy(f.key, g[f.key] as string)} accessibilityRole="button" accessibilityLabel={tx('Copiar {label}', { label: f.label })}
                    style={({ pressed }) => [rowStyle, { backgroundColor: pressed ? colors.bgSoft : colors.bg }]}>
                    {value}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 999, backgroundColor: copied === f.key ? colors.green : colors.greenSoft }}>
                      <Feather name={copied === f.key ? 'check' : 'copy'} size={16} color={copied === f.key ? '#FFF' : colors.greenText} />
                      <Text style={{ fontSize: 13, fontWeight: '800', color: copied === f.key ? '#FFF' : colors.greenText }}>{copied === f.key ? tx('Copiado') : tx('Copiar')}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </Card>
            {g.nota ? <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>{g.nota}</Text> : null}
            <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 19, fontStyle: 'italic' }}>
              {tx('“Cada uno dé como propuso en su corazón: no con tristeza, ni por necesidad, porque Dios ama al dador alegre.” 2 Corintios 9:7')}
            </Text>
          </>
        ) : (
          <Empty icon="gift" title={tx('Todavía no están los datos')} text={isStaff ? tx('Tocá Cargar datos para poner el alias y el CBU de la iglesia.') : tx('El pastor o la secretaría los van a cargar pronto.')} />
        )}
        {isStaff && !editing ? <Button title={has ? tx('Cambiar datos') : tx('Cargar datos')} variant="outline" icon="edit-2" onPress={() => { setForm(church?.giving ?? {}); setEditing(true); }} /> : null}
      </Screen>
    </View>
  );
}
