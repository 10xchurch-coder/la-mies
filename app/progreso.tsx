// Mi progreso y niveles: dónde estoy hoy en mi caminar con Dios.
// Arriba: crecer (etapas que se desbloquean de a una), rachas, plan de lectura, discipulado y fidelidad.
// Abajo: la Gran Comisión, de la primera salida hasta discípulos que hacen discípulos.
// El pastor o la secretaría ven el de cualquier persona desde su ficha (/progreso?persona=<contacto>).
import React, { useCallback, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Empty, Loading, SectionTitle, Segmented, Stat } from '@/components/ui';
import { growthOf } from '@/lib/api';
import { PLANS, planStatus, type PlanId } from '@/lib/biblePlan';
import { followupConfig } from '@/lib/messages';
import { DEFAULT_COURSE } from '@/lib/personas';
import { countDone, faithfulness, growthLadder, missionLadder, nextGoal, readyToServe, weekStreaks, type Goal, type GrowthOf, type Ladder } from '@/lib/growth';
import { useFeatures } from '@/lib/useFeatures';
import { errorMessage } from '@/lib/supabase';
import { colors, themed } from '@/theme';
import { tx } from '@/lib/i18n';

type Icon = React.ComponentProps<typeof Feather>['name'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const pl = (n: number, one: string, many: string) => (n === 1 ? one : many);
const GOLD = '#9A6B00', GOLD_SOFT = '#FFF3C4', GOLD_BAR = '#D9A400';

export default function Progreso() {
  const router = useRouter();
  const { persona } = useLocalSearchParams<{ persona?: string }>();
  const { pathOk } = useFeatures();
  const [g, setG] = useState<GrowthOf | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState<Goal | null>(null);
  const [tab, setTab] = useState<'crecer' | 'mision'>('crecer');

  useFocusEffect(useCallback(() => {
    growthOf(persona ?? null).then(setG).catch((e) => setErr(errorMessage(e))).finally(() => setLoaded(true));
  }, [persona]));

  if (!loaded) return <Loading />;
  if (!g) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Header title={tx('Progreso y niveles')} back />
        <Empty icon="award" title={tx('No hay progreso para mostrar')} text={err ?? tx('Todavía no estás cargado como persona de la iglesia.')} />
      </View>
    );
  }

  const self = g.self;
  const today = g.today;
  const cfg = followupConfig();
  const oneTotal = cfg.disc_one_classes, courseTotal = cfg.disc_course_classes;
  const disc = g.contact?.discipleship ?? null;
  const oneDone = Math.min(oneTotal, countDone(disc?.one));
  const courseDone = Math.min(courseTotal, countDone(disc?.course));
  const att = g.attendance ?? [];
  const attStreak = weekStreaks(att, today);
  const faith = faithfulness(att, today, 12);
  const known = g.plan ? PLANS.find((x) => x.id === g.plan!.plan) : null;
  const ps = g.plan && known ? planStatus(g.plan.plan as PlanId, g.plan.started_on, g.plan.done ?? [], today) : null;
  const courseName = (g.course_name ?? '').trim() || DEFAULT_COURSE;
  const useReading = pathOk('/devocional') && !!g.contact?.has_account;
  const usePlan = pathOk('/plan-lectura') && !!g.contact?.has_account;
  const canServe = readyToServe(oneDone, oneTotal, courseDone, courseTotal);
  const firstName = (g.contact?.name ?? '').split(' ').filter((w) => !/^(pastor|pastora|hno\.?|hna\.?)$/i.test(w))[0] ?? '';

  const grow = growthLadder({
    readBest: g.reading?.best ?? 0, attendBest: attStreak.best, planStarted: !!ps, planDone: ps?.done ?? 0, planTotal: ps?.total ?? 0,
    oneDone, oneTotal, courseDone, courseTotal, courseName,
    baptized: !!g.contact?.baptized, member: !!g.contact?.is_member, serving: g.serving, useReading, usePlan,
  });
  const ev = g.evangelism;
  const mission = ev && pathOk('/mapa') ? missionLadder({
    sessions: ev.sessions, streak: ev.streak_weeks, presentations: ev.presentations, reached: ev.reached, came: ev.came, baptized: ev.baptized,
    reachedDiscipled: ev.reached_discipled, discDone: g.disciples?.done ?? 0, multiplying: g.disciples?.multiplying ?? 0, gen3: g.disciples?.gen3 ?? 0,
    useDisc: oneTotal > 0,
  }) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={self ? tx('Mi progreso y niveles') : g.contact?.name ?? tx('Progreso y niveles')} back />
      <Screen>
        {!self && g.contact ? (
          <View style={styles.viewing}>
            <Feather name="eye" size={16} color={colors.blueText} />
            <Text style={{ flex: 1, fontSize: 12, fontWeight: '700', color: colors.blueText }}>{tx('Lo ves como pastor. {name} ve lo mismo en su app.', { name: firstName })}</Text>
            <Text onPress={() => router.push({ pathname: '/contacto/[id]', params: { id: g.contact!.id } } as never)} style={{ fontSize: 12, fontWeight: '800', color: colors.blue }}>{tx('Su ficha')}</Text>
          </View>
        ) : null}

        {mission ? (
          <Segmented options={[{ value: 'crecer', label: tx('Crecer') }, { value: 'mision', label: tx('Gran Comisión') }]} value={tab} onChange={setTab} />
        ) : null}

        {tab === 'crecer' || !mission ? (
        <>
        <Hero ladder={grow} color={colors.green} icon="feather" topName={tx('Grano lleno')} self={self} onOpen={setOpen} />

        {/* Rachas */}
        <SectionTitle>{self ? tx('Mis rachas') : tx('Rachas')}</SectionTitle>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {useReading ? (
            <Streak icon="book-open" tone="violet" title={tx('Devocional')} cur={g.reading.current} best={g.reading.best} unit={(n) => pl(n, tx('día seguido'), tx('días seguidos'))} />
          ) : null}
          <Streak icon="home" tone="green" title={tx('Iglesia')} cur={attStreak.current} best={attStreak.best} unit={(n) => pl(n, tx('semana seguida'), tx('semanas seguidas'))} />
        </View>

        {/* Etapas de crecimiento */}
        <SectionTitle>{tx('Etapas para crecer')}</SectionTitle>
        <LadderView ladder={grow} color={colors.green} onOpen={setOpen} />

        {useReading && g.reading?.weeks?.length ? (
          <Card style={{ gap: 10 }}>
            <Text style={styles.cardTitle}>{tx('Días con el devocional, por semana')}</Text>
            <Bars data={g.reading.weeks.map((w) => ({ v: w.n, label: w.week }))} max={7} color={colors.violet} />
            <Text style={styles.note}>{tx('{n} días en total con la Palabra', { n: g.reading.total })}</Text>
          </Card>
        ) : null}

        {/* Plan de lectura */}
        {usePlan ? (
          <>
            <SectionTitle>{self ? tx('Mi plan de lectura') : tx('Plan de lectura')}</SectionTitle>
            {ps && known ? (
              <Card style={{ gap: 10 }}>
                <Text style={styles.cardTitle}>{tx(known.title)}</Text>
                <PlanBar done={ps.done} total={ps.total} expected={Math.min(ps.total, ps.day + 1)} />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Stat value={`${ps.total ? Math.round((ps.done / ps.total) * 100) : 0}%`} label={tx('Leído')} tone="blue" />
                  <Stat value={ps.day + 1} label={tx('Día del plan')} />
                  <Stat value={ps.behind.length} label={tx('Atrasadas')} tone={ps.behind.length ? 'amber' : 'green'} />
                </View>
                {self ? (
                  <>
                    <Text style={styles.note}>{ps.behind.length ? tx('Te faltan {n} lecturas para ponerte al día. ¡Vos podés!', { n: ps.behind.length }) : tx('¡Vas al día! Seguí así.')}</Text>
                    <Button title={tx('Abrir mi plan')} variant="outline" onPress={() => router.push('/plan-lectura')} />
                  </>
                ) : null}
              </Card>
            ) : (
              <Card style={{ gap: 10 }}>
                <Text style={styles.note}>{self ? tx('Todavía no empezaste un plan. Elegí uno y leé la Biblia todos los días.') : tx('No tiene un plan de lectura empezado.')}</Text>
                {self ? <Button title={tx('Elegir un plan')} onPress={() => router.push('/plan-lectura')} /> : null}
              </Card>
            )}
          </>
        ) : null}

        {/* Discipulado y curso: requisito para servir */}
        {oneTotal > 0 || courseTotal > 0 ? (
          <>
            <SectionTitle>{tx('Discipulado')}</SectionTitle>
            <Card style={{ gap: 14 }}>
              {oneTotal > 0 ? <Classes title={tx('Discipulado uno a uno')} done={oneDone} total={oneTotal} marks={disc?.one} color={colors.teal} /> : null}
              {courseTotal > 0 ? <Classes title={courseName} done={courseDone} total={courseTotal} marks={disc?.course} color={colors.blue} /> : null}
              <View style={[styles.serve, { backgroundColor: canServe ? colors.greenSoft : colors.amberSoft }]}>
                <Feather name={canServe ? 'check-circle' : 'lock'} size={20} color={canServe ? colors.greenText : colors.amberText} />
                <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', lineHeight: 18, color: canServe ? colors.greenText : colors.amberText }}>
                  {canServe ? tx('¡Graduado! Ya puede servir en un ministerio.') : tx('Para servir en un ministerio hay que terminar las dos partes del discipulado.')}
                </Text>
              </View>
            </Card>
          </>
        ) : null}

        {/* Fidelidad a la iglesia */}
        <SectionTitle>{tx('Fidelidad a la iglesia')}</SectionTitle>
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ fontSize: 34, fontWeight: '800', color: !faith.of ? colors.muted : faith.pct >= 75 ? colors.green : faith.pct >= 50 ? colors.amber : colors.red }}>{faith.pct}%</Text>
            <Text style={{ flex: 1, fontSize: 13, color: colors.muted, fontWeight: '600' }}>
              {faith.of ? tx('Vino {a} de las últimas {b} semanas', { a: faith.came, b: faith.of }) : tx('Cuando venga a la iglesia, acá se ve su fidelidad')}
            </Text>
          </View>
          <Bars data={att.slice(-26).map((w) => ({ v: Math.min(w.n, 3), label: w.week }))} max={3} color={colors.green} />
          <Text style={styles.note}>{tx('Cada barra es una semana (últimos 6 meses). Más alta = más reuniones.')}</Text>
        </Card>

        <View style={{ alignItems: 'center', gap: 4, paddingHorizontal: 8 }}>
          <Text style={styles.verse}>{tx('Antes bien, creced en la gracia y el conocimiento de nuestro Señor y Salvador Jesucristo')}</Text>
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.green }}>{tx('2 Pedro 3:18')}</Text>
        </View>
        </>
        ) : null}

        {/* La Gran Comisión */}
        {mission && tab === 'mision' ? (
          <>
            <Hero ladder={mission} color={colors.amber} icon="map" topName={tx('Gran Comisión cumplida')} self={self} onOpen={setOpen} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Streak icon="zap" tone="amber" title={tx('Salidas')} cur={ev!.streak_weeks} best={null} unit={(n) => pl(n, tx('semana seguida'), tx('semanas seguidas'))} />
              <Streak icon="home" tone="green" title={tx('Trajiste')} cur={ev!.came} best={null} unit={(n) => pl(n, tx('persona a la iglesia'), tx('personas a la iglesia'))} />
            </View>
            <SectionTitle>{tx('Etapas de la Gran Comisión')}</SectionTitle>
            <LadderView ladder={mission} color={colors.amber} onOpen={setOpen} />
            <SectionTitle>{tx('El camino, del primer paso al fruto')}</SectionTitle>
            <Funnel steps={[
              { label: tx('Salidas'), v: ev!.sessions, icon: 'map' },
              { label: tx('Presentaciones del evangelio'), v: ev!.presentations, icon: 'message-circle' },
              { label: tx('Personas alcanzadas'), v: ev!.reached, icon: 'user-plus' },
              { label: tx('Vinieron a la iglesia'), v: ev!.came, icon: 'home' },
              { label: tx('Se bautizaron'), v: ev!.baptized, icon: 'droplet' },
              ...(oneTotal > 0 ? [
                { label: tx('Discipulaste'), v: g.disciples?.done ?? 0, icon: 'user-check' as Icon },
                { label: tx('Tus discípulos que discipulan'), v: g.disciples?.multiplying ?? 0, icon: 'git-branch' as Icon },
              ] : []),
            ]} />
            <View style={{ alignItems: 'center', gap: 4, paddingHorizontal: 8 }}>
              <Text style={styles.verse}>{tx('Lo que has oído de mí ante muchos testigos, esto encarga a hombres fieles que sean idóneos para enseñar también a otros.')}</Text>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.amber }}>{tx('2 Timoteo 2:2')}</Text>
            </View>
          </>
        ) : null}
      </Screen>

      <GoalSheet goal={open} self={self} onClose={() => setOpen(null)} />
    </View>
  );
}

function Hero({ ladder, color, icon, topName, self, onOpen }: { ladder: Ladder; color: string; icon: Icon; topName: string; self: boolean; onOpen: (g: Goal) => void }) {
  const nx = nextGoal(ladder);
  const total = ladder.stages.length;
  const done = ladder.current >= total;
  const stage = done ? null : ladder.stages[ladder.current];
  const got = stage ? stage.goals.filter((x) => x.earned).length : 0;
  const pct = stage ? Math.round((got / stage.goals.length) * 100) : 100;
  return (
    <View style={[styles.hero, { backgroundColor: color }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={styles.heroIcon}>
          {done ? <Feather name={icon} size={28} color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '800' }}>{ladder.current + 1}</Text>}
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.heroKicker}>{done ? tx('Todas las etapas') : tx('Nivel {n} de {total}', { n: ladder.current + 1, total: total + 1 })}</Text>
          <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '800', letterSpacing: -0.4 }}>{stage ? stage.name : topName}</Text>
          <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '600', opacity: 0.9 }}>{stage ? stage.hint : tx('¡Completaste todas las etapas! Seguí firme.')}</Text>
        </View>
      </View>
      {stage ? (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={styles.heroSmall}>{tx('Para subir de nivel')}</Text>
            <Text style={styles.heroSmall}>{tx('{a} de {b} logros', { a: got, b: stage.goals.length })}</Text>
          </View>
          <View style={styles.heroTrack}><View style={[styles.heroFill, { width: `${pct}%` }]} /></View>
        </View>
      ) : null}
      {nx ? (
        <Pressable onPress={() => onOpen(nx)} accessibilityRole="button" style={styles.nextGoal}>
          <Feather name={nx.icon as Icon} size={18} color={color} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: colors.muted }}>{tx('PRÓXIMO LOGRO')}</Text>
            <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }} numberOfLines={1}>{nx.title}</Text>
          </View>
          <Text style={{ fontSize: 13, fontWeight: '800', color }}>
            {nx.goal > 1 ? (self ? tx('Te faltan {n}', { n: nx.goal - nx.progress }) : tx('Le faltan {n}', { n: nx.goal - nx.progress })) : tx('Pendiente')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function LadderView({ ladder, color, onOpen }: { ladder: Ladder; color: string; onOpen: (g: Goal) => void }) {
  const { stages, current } = ladder;
  const next = stages[current + 1];
  const hidden = Math.max(0, stages.length - current - 2);
  return (
    <View style={{ gap: 8 }}>
      {stages.slice(0, current).map((s) => (
        <Card key={s.n} style={{ gap: 8, paddingVertical: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Feather name="check-circle" size={18} color={color} />
            <Text style={{ flex: 1, fontSize: 14, fontWeight: '800', color: colors.text }}>{tx('Etapa {n} · {name}', { n: s.n, name: s.name })}</Text>
            <Text style={{ fontSize: 12, fontWeight: '800', color }}>{tx('Completa')}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {s.goals.map((x) => (
              <Pressable key={x.id} onPress={() => onOpen(x)} accessibilityRole="button" accessibilityLabel={x.title} style={styles.smallBadge}>
                <Feather name={x.icon as Icon} size={18} color={GOLD} />
              </Pressable>
            ))}
          </View>
        </Card>
      ))}

      {stages[current] ? (
        <Card style={{ gap: 10, borderColor: color, borderWidth: 2 }}>
          <View style={{ gap: 2 }}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{tx('Etapa {n} · {name}', { n: stages[current].n, name: stages[current].name })}</Text>
            <Text style={styles.note}>{tx('Completá estos logros para desbloquear la etapa siguiente. Tocá uno para ver qué cuenta.')}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {stages[current].goals.map((x) => <Badge key={x.id} goal={x} onPress={() => onOpen(x)} />)}
          </View>
        </Card>
      ) : null}

      {next ? (
        <View style={styles.locked}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Feather name="lock" size={16} color={colors.muted} />
            <Text style={{ flex: 1, fontSize: 14, fontWeight: '800', color: colors.muted }}>{tx('Etapa {n} · {name}', { n: next.n, name: next.name })}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {next.goals.map((x) => <View key={x.id} style={[styles.smallBadge, { backgroundColor: colors.bgSoft }]}><Text style={{ fontSize: 16, fontWeight: '800', color: colors.input }}>?</Text></View>)}
          </View>
          <Text style={styles.note}>{tx('{k} logros nuevos se desbloquean cuando completes la etapa {n}.', { k: next.goals.length, n: stages[current].n })}</Text>
        </View>
      ) : null}
      {hidden > 0 ? (
        <Text style={[styles.note, { textAlign: 'center' }]}>{tx('Y {n} {etapas} más por descubrir…', { n: hidden, etapas: pl(hidden, tx('etapa'), tx('etapas')) })}</Text>
      ) : null}
    </View>
  );
}

function Funnel({ steps }: { steps: { label: string; v: number; icon: Icon }[] }) {
  const max = Math.max(1, ...steps.map((x) => x.v));
  return (
    <Card style={{ gap: 8 }}>
      {steps.map((x) => (
        <View key={x.label} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Feather name={x.icon} size={14} color={colors.amberText} />
            <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: colors.label }} numberOfLines={1}>{x.label}</Text>
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{x.v}</Text>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.bgSoft, overflow: 'hidden' }}>
            <View style={{ width: `${x.v > 0 ? Math.max(3, Math.round((x.v / max) * 100)) : 0}%`, height: '100%', borderRadius: 4, backgroundColor: colors.amber }} />
          </View>
        </View>
      ))}
    </Card>
  );
}

function Badge({ goal, onPress }: { goal: Goal; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={goal.title} style={[styles.badge, !goal.earned && styles.badgeLocked]}>
      <View style={[styles.badgeIcon, { backgroundColor: goal.earned ? GOLD_SOFT : colors.bgSoft }]}>
        <Feather name={goal.icon as Icon} size={22} color={goal.earned ? GOLD : colors.muted} />
      </View>
      <Text style={{ fontSize: 12, fontWeight: '800', textAlign: 'center', color: goal.earned ? colors.text : colors.label }} numberOfLines={2}>{goal.title}</Text>
      {goal.earned ? (
        <Text style={{ fontSize: 11, fontWeight: '800', color: GOLD }}>{tx('¡Logrado!')}</Text>
      ) : goal.goal > 1 ? (
        <View style={{ alignSelf: 'stretch', gap: 3 }}>
          <View style={styles.miniTrack}><View style={[styles.miniFill, { width: `${Math.round((goal.progress / goal.goal) * 100)}%` }]} /></View>
          <Text style={{ fontSize: 10, fontWeight: '700', textAlign: 'center', color: colors.muted }}>{goal.progress} / {goal.goal}</Text>
        </View>
      ) : (
        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.muted }}>{tx('Pendiente')}</Text>
      )}
    </Pressable>
  );
}

function GoalSheet({ goal, self, onClose }: { goal: Goal | null; self: boolean; onClose: () => void }) {
  if (!goal) return null;
  const left = goal.goal - goal.progress;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <Pressable onPress={() => undefined} style={styles.sheet}>
          <View style={[styles.sheetIcon, { backgroundColor: goal.earned ? GOLD_SOFT : colors.bgSoft }]}>
            <Feather name={goal.icon as Icon} size={34} color={goal.earned ? GOLD : colors.muted} />
          </View>
          <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{goal.title}</Text>
          <Text style={{ fontSize: 14, color: colors.label, lineHeight: 20, textAlign: 'center' }}>{goal.detail}</Text>
          {goal.goal > 1 ? (
            <View style={{ alignSelf: 'stretch', gap: 4 }}>
              <View style={[styles.miniTrack, { height: 10, borderRadius: 5 }]}><View style={[styles.miniFill, { width: `${Math.round((goal.progress / goal.goal) * 100)}%`, borderRadius: 5 }]} /></View>
              <Text style={{ fontSize: 12, fontWeight: '700', textAlign: 'center', color: colors.muted }}>{goal.progress} / {goal.goal}</Text>
            </View>
          ) : null}
          <Text style={{ fontSize: 14, fontWeight: '800', color: goal.earned ? GOLD : colors.muted, textAlign: 'center' }}>
            {goal.earned ? tx('¡Logrado!') : goal.goal > 1 ? (self ? tx('Te faltan {n}', { n: left }) : tx('Le faltan {n}', { n: left })) : tx('Pendiente')}
          </Text>
          <Button title={tx('Cerrar')} variant="outline" onPress={onClose} style={{ alignSelf: 'stretch' }} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Streak({ icon, tone, title, cur, best, unit }: { icon: Icon; tone: 'violet' | 'green' | 'amber'; title: string; cur: number; best: number | null; unit: (n: number) => string }) {
  const bg = tone === 'violet' ? colors.violetSoft : tone === 'green' ? colors.greenSoft : colors.amberSoft;
  const fg = tone === 'violet' ? colors.violetText : tone === 'green' ? colors.greenText : colors.amberText;
  return (
    <View style={[styles.streak, { backgroundColor: bg }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Feather name={icon} size={14} color={fg} />
        <Text style={{ fontSize: 12, fontWeight: '800', color: fg, flexShrink: 1 }} numberOfLines={1}>{title}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        <Text style={{ fontSize: 28, fontWeight: '800', color: fg }}>{cur}</Text>
        {cur > 0 ? <Feather name="zap" size={14} color={fg} /> : null}
      </View>
      <Text style={{ fontSize: 11, fontWeight: '700', color: fg, lineHeight: 14 }} numberOfLines={2}>{unit(cur)}</Text>
      {best !== null ? <Text style={{ fontSize: 11, fontWeight: '600', color: fg, opacity: 0.8 }} numberOfLines={1}>{tx('Mejor: {n}', { n: best })}</Text> : null}
    </View>
  );
}

function Bars({ data, max, color }: { data: { v: number; label: string }[]; max: number; color: string }) {
  const H = 72;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: H }}>
        {data.map((d) => {
          const h = d.v > 0 ? Math.max(6, Math.round((d.v / max) * H)) : 3;
          return <View key={d.label} style={{ flex: 1, height: h, borderRadius: 3, backgroundColor: d.v > 0 ? color : colors.border }} />;
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        {data.map((d, i) => {
          const m = Number(d.label.slice(5, 7)) - 1;
          const prev = i > 0 ? Number(data[i - 1].label.slice(5, 7)) - 1 : -1;
          return <Text key={d.label} style={{ flex: 1, fontSize: 9, color: colors.muted, fontWeight: '600' }} numberOfLines={1}>{m !== prev ? MONTHS[m] : ''}</Text>;
        })}
      </View>
    </View>
  );
}

function PlanBar({ done, total, expected }: { done: number; total: number; expected: number }) {
  const pct = total ? (done / total) * 100 : 0;
  const exp = total ? (expected / total) * 100 : 0;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ height: 14, borderRadius: 7, backgroundColor: colors.bgSoft, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${exp}%`, backgroundColor: colors.blueSoft }} />
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: colors.blue, borderRadius: 7 }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={styles.note}>{tx('{a} de {b} lecturas', { a: done, b: total })}</Text>
        <Text style={styles.note}>{tx('Celeste = donde debería ir hoy')}</Text>
      </View>
    </View>
  );
}

function Classes({ title, done, total, marks, color }: { title: string; done: number; total: number; marks?: Record<string, string>; color: string }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={[styles.cardTitle, { flex: 1 }]}>{title}</Text>
        <Text style={{ fontSize: 13, fontWeight: '800', color: done >= total ? colors.green : colors.muted }}>{done >= total ? tx('Completo') : tx('{a} de {b} clases', { a: done, b: total })}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {Array.from({ length: total }, (_, i) => {
          const ok = !!marks?.[String(i + 1)];
          return (
            <View key={i} style={[styles.dot, ok ? { backgroundColor: color, borderColor: color } : null]}>
              {ok ? <Feather name="check" size={14} color="#FFFFFF" /> : <Text style={{ fontSize: 12, fontWeight: '700', color: colors.muted }}>{i + 1}</Text>}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  hero: { gap: 12, padding: 16, borderRadius: 16 },
  heroIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  heroKicker: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', opacity: 0.85 },
  heroSmall: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', flexShrink: 1 },
  heroTrack: { height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  heroFill: { height: '100%', borderRadius: 5, backgroundColor: '#FFFFFF' },
  viewing: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12, backgroundColor: colors.blueSoft },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  note: { fontSize: 12, fontWeight: '600', color: colors.muted, lineHeight: 17, flexShrink: 1 },
  verse: { fontSize: 13, fontStyle: 'italic', color: colors.muted, textAlign: 'center', lineHeight: 19 },
  streak: { flex: 1, minWidth: 0, gap: 2, padding: 12, borderRadius: 14 },
  serve: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12 },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: colors.input, alignItems: 'center', justifyContent: 'center' },
  badge: { width: '48%', flexGrow: 0, alignItems: 'center', gap: 6, padding: 12, paddingHorizontal: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  badgeLocked: { borderStyle: 'dashed', borderColor: colors.input },
  badgeIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  smallBadge: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: GOLD_SOFT },
  locked: { gap: 8, padding: 14, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.input, backgroundColor: colors.bgPage },
  miniTrack: { height: 5, borderRadius: 3, backgroundColor: colors.bgSoft, overflow: 'hidden' },
  miniFill: { height: '100%', borderRadius: 3, backgroundColor: GOLD_BAR },
  nextGoal: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: '#FFFFFF' },
  sheet: { width: '100%', maxWidth: 380, alignItems: 'center', gap: 12, padding: 22, borderRadius: 20, backgroundColor: colors.bg },
  sheetIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
}));
