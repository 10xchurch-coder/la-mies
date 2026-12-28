// Plan de lectura de la Biblia: la persona elige un plan (toda la Biblia, el Nuevo o el Antiguo Testamento en un año),
// cada día ve qué capítulos le tocan y los tilda cuando los leyó.
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { PlanCover } from '@/components/PlanCover';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Loading, SectionTitle } from '@/components/ui';
import { markReading, myBiblePlan, saveBiblePlanDone, setPlanRemindHour, startBiblePlan, stopBiblePlan, type BiblePlanRow } from '@/lib/api';
import { REMIND_HOURS } from '@/lib/planReminder';
import { liveSupported } from '@/lib/planLive';
import { parseReading } from '@/lib/bible';
import { PLANS, planDays, planReadings, planStatus, type PlanId } from '@/lib/biblePlan';
import { addDays, isoDate } from '@/lib/format';
import { errorMessage } from '@/lib/supabase';
import { colors } from '@/theme';
import { tx, txLocale } from '@/lib/i18n';
import { useFeatures } from '@/lib/useFeatures';

/** El texto de una lectura, con cada pasaje tocable para abrirlo en la Biblia: "Génesis 50; Éxodo 1–2" tiene dos. */
function ReadingText({ text, style, onOpen }: { text: string; style: object; onOpen: (at: { book: number; chapter: number }) => void }) {
  return (
    <Text style={style}>
      {text.split(/(\s*[;·]\s*)/).map((chunk, i) => {
        const at = i % 2 === 0 ? parseReading(chunk) : null;
        return at ? (
          <Text key={i} onPress={() => onOpen(at)} accessibilityRole="link" accessibilityLabel={tx('Leer {chunk} en la Biblia', { chunk })} style={{ color: colors.blueText, textDecorationLine: 'underline' }}>{chunk}</Text>
        ) : chunk;
      })}
    </Text>
  );
}

const dayText = (startedOn: string, d: number) =>
  addDays(new Date(`${startedOn}T12:00:00`), d).toLocaleDateString(txLocale(), { weekday: 'short', day: 'numeric', month: 'short' });

export default function PlanLectura() {
  const router = useRouter();
  const { on: fOn } = useFeatures();
  const [row, setRow] = useState<BiblePlanRow | null | undefined>(undefined);
  const [showAll, setShowAll] = useState(false);
  const today = isoDate(new Date());

  useFocusEffect(useCallback(() => {
    myBiblePlan().then(setRow).catch(() => setRow(null));
  }, []));

  const status = useMemo(() => (row ? planStatus(row.plan, row.started_on, row.done, today) : null), [row, today]);
  const readings = row ? planReadings(row.plan) : [];

  const start = async (plan: PlanId) => {
    try {
      await startBiblePlan(plan, today);
      setRow({ plan, started_on: today, done: [] });
    } catch (e) {
      Alert.alert(tx('No se pudo empezar'), errorMessage(e));
    }
  };

  const toggle = (d: number) => {
    if (!row) return;
    const done = row.done.includes(d) ? row.done.filter((x) => x !== d) : [...row.done, d];
    const before = row;
    setRow({ ...row, done });
    saveBiblePlanDone(done).catch((e) => { setRow(before); Alert.alert(tx('No se pudo guardar'), errorMessage(e)); });
    // Leer la Biblia en el plan también cuenta para la racha de lectura de cada día.
    if (!row.done.includes(d)) markReading().catch(() => undefined);
  };

  const change = () => {
    Alert.alert(tx('Cambiar de plan'), tx('Se borra lo que llevás tildado y elegís un plan nuevo desde hoy. ¿Seguimos?'), [
      { text: tx('Cancelar'), style: 'cancel' },
      { text: tx('Cambiar de plan'), style: 'destructive', onPress: () => { stopBiblePlan().then(() => setRow(null)).catch((e) => Alert.alert(tx('No se pudo'), errorMessage(e))); } },
    ]);
  };

  const openBible = (at: { book: number; chapter: number }) =>
    router.push({ pathname: '/biblia/leer', params: { libro: String(at.book), cap: String(at.chapter) } });

  const line = (d: number, big?: boolean) => {
    const on = !!row && row.done.includes(d);
    return (
      <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: big ? 6 : 10 }}>
        <Pressable onPress={() => toggle(d)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${readings[d]}. ${on ? tx('Leído') : tx('Sin leer')}`} hitSlop={8}
          style={{ width: big ? 34 : 26, height: big ? 34 : 26, borderRadius: 8, borderWidth: 2, borderColor: on ? colors.green : colors.input, backgroundColor: on ? colors.green : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {on ? <Feather name="check" size={big ? 22 : 16} color="#FFFFFF" /> : null}
        </Pressable>
        <View style={{ flex: 1 }}>
          <ReadingText text={readings[d]} onOpen={openBible}
            style={{ fontSize: big ? 22 : 15, fontWeight: big ? '800' : '700', color: colors.text, textDecorationLine: on && !big ? 'line-through' : 'none' }} />
          {big ? null : <Text style={{ fontSize: 12, color: colors.muted }}>{row ? dayText(row.started_on, d) : ''}</Text>}
        </View>
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Plan de lectura')} subtitle={row ? PLANS.find((p) => p.id === row.plan)?.title : tx('Elegí cómo leer la Biblia')} back />
      <Screen>
        {row === undefined ? <Loading /> : row === null || !status ? (
          <>
            <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22 }}>{tx('Elegí un plan. Cada día la app te dice qué leer en tu Biblia, y lo tildás cuando lo leíste.')}</Text>
            {([['new', tx('Para nuevos creyentes')], ['year', tx('La Biblia en un año')]] as const).map(([g, title]) => (
              <React.Fragment key={g}>
                <SectionTitle>{tx(title)}</SectionTitle>
                {PLANS.filter((p) => p.group === g && !p.hidden).map((p) => (
                  <Pressable key={p.id} onPress={() => start(p.id)} accessibilityRole="button" accessibilityLabel={tx('Empezar: {title}', { title: p.title })}>
                    <Card style={{ padding: 0, overflow: 'hidden' }}>
                      <PlanCover id={p.id} title={p.title} days={p.days} height={150} />
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 14, color: colors.label, lineHeight: 20 }}>{p.hint}</Text>
                        </View>
                        <Feather name="chevron-right" size={18} color={colors.gray} />
                      </View>
                    </Card>
                  </Pressable>
                ))}
              </React.Fragment>
            ))}
          </>
        ) : (
          <>
            <PlanCover id={row.plan} title={PLANS.find((p) => p.id === row.plan)?.title ?? ''} days={planDays(row.plan)} height={160} radius={16} />
            <Card style={{ gap: 6 }}>
              <Text style={{ fontSize: 12, fontWeight: '800', letterSpacing: 0.6, color: colors.muted }}>{tx('HOY · DÍA {v1} DE {planDays}', { v1: status.day + 1, planDays: planDays(row.plan) })}</Text>
              {status.today ? line(status.day, true) : <Text style={{ fontSize: 16, color: colors.text, paddingVertical: 6 }}>{tx('Hoy no hay lectura nueva. {pl}', { pl: status.behind.length ? tx('Aprovechá para ponerte al día.') : tx('Vas al día.') })}</Text>}
              {(() => {
                const at = status.today ? parseReading(status.today) : null;
                return at && fOn('biblia') ? <Button title={tx('Leerla en la Biblia')} icon="book-open" variant="outline" small onPress={() => openBible(at)} /> : null;
              })()}
            </Card>

            <Card style={{ gap: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{tx('Llevás {done} de {total} lecturas', { done: status.done, total: status.total })}</Text>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.bgSoft, overflow: 'hidden' }}>
                <View style={{ width: `${Math.round((status.done / status.total) * 100)}%`, height: 8, backgroundColor: colors.green }} />
              </View>
            </Card>

            {status.done >= status.total ? (
              <Card style={{ gap: 8, backgroundColor: colors.greenSoft }}>
                <Text style={{ fontSize: 17, fontWeight: '800', color: colors.greenText }}>{tx('¡Terminaste este plan!')}</Text>
                <Text style={{ fontSize: 14, color: colors.greenText }}>{tx('Elegí el próximo para seguir leyendo cada día.')}</Text>
                <Button title={tx('Elegir otro plan')} icon="arrow-right" onPress={() => { stopBiblePlan().then(() => setRow(null)).catch((e) => Alert.alert(tx('No se pudo'), errorMessage(e))); }} />
              </Card>
            ) : null}

            {status.behind.length ? (
              <>
                <SectionTitle>{tx('Para ponerte al día ({n})', { n: status.behind.length })}</SectionTitle>
                <Card style={{ paddingVertical: 4 }}>
                  {(showAll ? status.behind : status.behind.slice(-5)).map((d) => line(d))}
                  {status.behind.length > 5 && !showAll ? <Button title={tx('Ver las {n}', { n: status.behind.length })} variant="ghost" small onPress={() => setShowAll(true)} /> : null}
                </Card>
              </>
            ) : null}

            {status.day + 1 < readings.length ? (
              <>
                <SectionTitle>{tx('Los próximos días')}</SectionTitle>
                <Card style={{ paddingVertical: 4 }}>
                  {Array.from({ length: 14 }, (_, i) => status.day + 1 + i).filter((d) => d < readings.length && readings[d]).slice(0, 7).map((d) => line(d))}
                </Card>
              </>
            ) : null}

            {status.done < status.total ? (
              <Card style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Feather name="bell" size={16} color={colors.text} />
                  <Text style={{ flex: 1, fontSize: 15, fontWeight: '800', color: colors.text }}>{tx('Si no leí, avisame a las…')}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {REMIND_HOURS.map((h) => {
                    const on = (row.remind_hour ?? 21) === h;
                    return (
                      <Pressable key={h} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={tx('{h} horas', { h })}
                        onPress={() => {
                          if (on) return;
                          setRow({ ...row, remind_hour: h });
                          setPlanRemindHour(h).catch((e) => { setRow(row); Alert.alert(tx('No se pudo'), errorMessage(e)); });
                        }}
                        style={{ flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? colors.green : colors.border, backgroundColor: on ? colors.green : 'transparent' }}>
                        <Text style={{ fontSize: 16, fontWeight: '800', color: on ? '#FFF' : colors.text }}>{`${h}:00`}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={{ fontSize: 13, color: colors.muted }}>
                  {Platform.OS === 'web'
                    ? tx('El aviso llega al teléfono que tiene la app.')
                    : liveSupported()
                      ? tx('A esa hora, si todavía no hiciste la lectura, vas a ver en la pantalla bloqueada cuánto falta para terminar el día. Se va sola cuando marcás la lectura o a la medianoche.')
                      : tx('A esa hora te llega un aviso si todavía no hiciste la lectura. Con la próxima versión de la app vas a ver también una cuenta regresiva en la pantalla bloqueada.')}
                </Text>
              </Card>
            ) : null}

            <Button title={tx('Cambiar de plan')} variant="ghost" small icon="refresh-cw" onPress={change} />
          </>
        )}
      </Screen>
    </View>
  );
}
