// "¿Hubo o no hubo?": reuniones, clases y evangelismo que pasaron sin nada cargado (ni asistencia ni salidas).
// Quien toma asistencia (o el pastor) responde con un toque:
//  • "No hubo" → esa fecha queda suspendida: no cuenta para la fidelidad ni para las ausencias, y el informe
//    y el calendario dicen "no hubo".
//  • "Sí hubo" → no se vuelve a preguntar; si falta la asistencia, se puede cargar desde acá.
// El domingo a la tarde llega un aviso si quedó algo de la semana sin responder.
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Card, Empty, Loading } from '@/components/ui';
import { activityChecks, answerActivity, type ActivityCheck } from '@/lib/api';
import { fmtDateShort } from '@/lib/format';
import { errorMessage } from '@/lib/supabase';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

const ICON: Record<ActivityCheck['kind'], React.ComponentProps<typeof Feather>['name']> = { service: 'users', class: 'book-open', event: 'map' };
const keyOf = (c: ActivityCheck) => `${c.kind}:${c.item_id}:${c.on_date}`;

export default function Hubo() {
  const router = useRouter();
  const [items, setItems] = useState<ActivityCheck[] | null>(null);
  // Lo que se respondió en esta visita (queda a la vista para poder cambiarlo).
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    activityChecks().then((r) => { setItems(r); setAnswered({}); }).catch(() => setItems([]));
  }, []);
  useFocusEffect(load);

  const days = useMemo(() => {
    const m = new Map<string, ActivityCheck[]>();
    for (const c of items ?? []) m.set(c.on_date, [...(m.get(c.on_date) ?? []), c]);
    return [...m.entries()];
  }, [items]);
  const left = (items ?? []).filter((c) => answered[keyOf(c)] === undefined).length;

  const answer = async (c: ActivityCheck, held: boolean | null) => {
    const k = keyOf(c);
    setBusy(k);
    try {
      await answerActivity(c.kind, c.item_id, c.on_date, held);
      setAnswered((a) => {
        const n = { ...a };
        if (held === null) delete n[k]; else n[k] = held;
        return n;
      });
    } catch (e) {
      Alert.alert(tx('No se pudo guardar'), errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const takeAttendance = (c: ActivityCheck) => {
    if (c.kind === 'service') router.push({ pathname: '/asistencia', params: { servicio: c.item_id, fecha: c.on_date } } as never);
    else if (c.kind === 'class') router.push({ pathname: '/clase/asistencia', params: { id: c.item_id, date: c.on_date } } as never);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('¿Hubo o no hubo?')} back />
      <Screen>
        {items === null ? <Loading /> : !items.length ? (
          <Empty icon="check-circle" title={tx('Todo al día')} text={tx('No hay reuniones, clases ni salidas sin cargar.')} />
        ) : (
          <>
            <Card style={{ gap: 6, backgroundColor: colors.amberSoft, borderColor: colors.amberSoft }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>
                {left === 1 ? tx('Queda 1 sin responder') : tx('Quedan {n} sin responder', { n: left })}
              </Text>
              <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 19 }}>
                {tx('Estas fechas no tienen asistencia ni salidas cargadas. Si no hubo, tocá "No hubo": esa fecha no cuenta para los porcentajes de nadie y el calendario lo muestra.')}
              </Text>
            </Card>
            {days.map(([date, list]) => (
              <View key={date} style={{ gap: 8 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 6 }}>
                  {fmtDateShort(date)}
                </Text>
                {list.map((c) => {
                  const k = keyOf(c);
                  const a = answered[k];
                  return (
                    <Card key={k} style={{ gap: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Feather name={ICON[c.kind]} size={18} color={colors.muted} />
                        <Text style={{ flex: 1, fontSize: 16, fontWeight: '700', color: colors.text }}>{c.name}</Text>
                        {a !== undefined ? (
                          <Text style={{ fontSize: 13, fontWeight: '800', color: a ? colors.greenText : colors.amberText }}>{a ? tx('Sí hubo') : tx('No hubo')}</Text>
                        ) : null}
                      </View>
                      {a === undefined ? (
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <Choice label={tx('Sí hubo')} icon="check" color={colors.green} soft={colors.greenSoft} text={colors.greenText} disabled={busy === k} onPress={() => answer(c, true)} />
                          <Choice label={tx('No hubo')} icon="slash" color={colors.amber} soft={colors.amberSoft} text={colors.amberText} disabled={busy === k} onPress={() => answer(c, false)} />
                        </View>
                      ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                          {a && c.kind !== 'event' ? (
                            <Pressable onPress={() => takeAttendance(c)} accessibilityRole="button" hitSlop={8}>
                              <Text style={{ fontSize: 14, fontWeight: '800', color: colors.greenText }}>{tx('Cargar la asistencia')}</Text>
                            </Pressable>
                          ) : null}
                          <Pressable onPress={() => answer(c, null)} disabled={busy === k} accessibilityRole="button" hitSlop={8}>
                            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.muted }}>{tx('Deshacer')}</Text>
                          </Pressable>
                        </View>
                      )}
                    </Card>
                  );
                })}
              </View>
            ))}
          </>
        )}
      </Screen>
    </View>
  );
}

function Choice({ label, icon, color, soft, text, disabled, onPress }: {
  label: string; icon: React.ComponentProps<typeof Feather>['name']; color: string; soft: string; text: string; disabled?: boolean; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={{ flex: 1, height: 46, borderRadius: 12, backgroundColor: soft, borderWidth: 1, borderColor: color, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: disabled ? 0.5 : 1 }}>
      <Feather name={icon} size={17} color={text} />
      <Text style={{ fontSize: 15, fontWeight: '800', color: text }}>{label}</Text>
    </Pressable>
  );
}
