// Mi progreso y niveles: mi crecimiento espiritual (nivel, rachas, plan de lectura, discipulado,
// fidelidad a la iglesia, reconocimientos) y, abajo, mi progreso ganando almas.
import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Loading, SectionTitle, Stat } from '@/components/ui';
import { myBiblePlan, myGrowth, myProgress, readingStreak, type BiblePlanRow } from '@/lib/api';
import { LEVELS, badgesFor, levelFor, type Progress } from '@/lib/levels';
import { PLANS, planStatus } from '@/lib/biblePlan';
import { followupConfig } from '@/lib/messages';
import { DEFAULT_COURSE } from '@/lib/personas';
import { GROWTH_LEVELS, countDone, faithfulness, growthLevel, growthPoints, readyToServe, recognitions, weekStreaks, type GrowthData } from '@/lib/growth';
import { useFeatures } from '@/lib/useFeatures';
import type { ReadingStreak } from '@/types';
import { colors, themed } from '@/theme';
import { tx } from '@/lib/i18n';

type Icon = React.ComponentProps<typeof Feather>['name'];
const EMPTY: Progress = { sessions: 0, minutes: 0, km: 0, presentations: 0, promises: 0, came: 0, discipleship: 0, baptisms: 0, streak_weeks: 0, last_session: null } as Progress;
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const pl = (n: number, one: string, many: string) => (n === 1 ? one : many);

export default function Progreso() {
  const router = useRouter();
  const { pathOk } = useFeatures();
  const [g, setG] = useState<GrowthData | null>(null);
  const [p, setP] = useState<Progress | null>(null);
  const [rs, setRs] = useState<ReadingStreak | null>(null);
  const [plan, setPlan] = useState<BiblePlanRow | null>(null);
  const [loaded, setLoaded] = useState(false);

  useFocusEffect(useCallback(() => {
    Promise.all([
      myGrowth().catch(() => null),
      myProgress().then((x) => x as Progress).catch(() => EMPTY),
      readingStreak().catch(() => null),
      myBiblePlan().catch(() => null),
    ]).then(([a, b, c, d]) => { setG(a); setP(b); setRs(c); setPlan(d); setLoaded(true); });
  }, []));

  if (!loaded || !p) return <Loading />;

  const today = g?.today ?? new Date().toISOString().slice(0, 10);
  const cfg = followupConfig();
  const oneTotal = cfg.disc_one_classes, courseTotal = cfg.disc_course_classes;
  const disc = g?.contact?.discipleship ?? null;
  const oneDone = Math.min(oneTotal, countDone(disc?.one));
  const courseDone = Math.min(courseTotal, countDone(disc?.course));
  const memberDone = countDone(g?.member_class?.done);
  const att = g?.attendance ?? [];
  const attStreak = weekStreaks(att, today);
  const faith = faithfulness(att, today, 12);
  const weeksAttended = att.filter((w) => w.n > 0).length;
  const ps = plan ? planStatus(plan.plan, plan.started_on, plan.done, today) : null;
  const planInfo = plan ? PLANS.find((x) => x.id === plan.plan) : null;
  const baptized = !!g?.contact?.baptized_on;
  const member = !!g?.contact?.member_since;

  const points = growthPoints({ readTotal: rs?.total ?? 0, planDone: ps?.done ?? 0, weeksAttended, outings: p.sessions, oneDone, courseDone, memberDone, baptized, member });
  const lvl = growthLevel(points);
  const recs = recognitions({
    readBest: rs?.best ?? 0, attendBest: attStreak.best, attendCurrent: attStreak.current,
    outingStreak: p.streak_weeks, outings: p.sessions, oneDone, oneTotal, courseDone, courseTotal,
    planDone: ps?.done ?? 0, planTotal: ps?.total ?? 0, baptized, member,
  }).filter((r) => (r.id.startsWith('read') ? pathOk('/devocional') : r.id === 'plan' ? pathOk('/plan-lectura') : r.id.startsWith('win') ? pathOk('/mapa') : r.id === 'one' ? oneTotal > 0 : r.id === 'course' ? courseTotal > 0 : true));
  const earned = recs.filter((r) => r.earned).length;
  const canServe = readyToServe(oneDone, oneTotal, courseDone, courseTotal);
  const courseName = (g?.course_name ?? '').trim() || DEFAULT_COURSE;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Mi progreso y niveles')} back />
      <Screen>
        {/* Nivel de crecimiento */}
        <View style={styles.hero}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={styles.heroIcon}><Text style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '800' }}>{lvl.current.n}</Text></View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.heroKicker}>{tx('Nivel {n} de {total}', { n: lvl.current.n, total: GROWTH_LEVELS.length })}</Text>
              <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '800', letterSpacing: -0.4 }}>{lvl.current.name}</Text>
              <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '600', opacity: 0.9 }}>{lvl.current.hint}</Text>
            </View>
          </View>
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={styles.heroSmall}>{lvl.next ? tx('Rumbo a {name}', { name: lvl.next.name }) : tx('Llegaste al nivel más alto')}</Text>
              <Text style={styles.heroSmall}>{lvl.next ? tx('{a} de {b} puntos', { a: points, b: lvl.next.min }) : tx('{a} puntos', { a: points })}</Text>
            </View>
            <View style={styles.heroTrack}><View style={[styles.heroFill, { width: `${lvl.pct}%` }]} /></View>
          </View>
          <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '600', opacity: 0.85, lineHeight: 16 }}>
            {tx('Sumás puntos leyendo la Palabra, viniendo a la iglesia, saliendo a evangelizar y avanzando en el discipulado.')}
          </Text>
        </View>

        {/* Rachas */}
        <SectionTitle>{tx('Mis rachas')}</SectionTitle>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {pathOk('/devocional') ? (
            <Streak icon="book-open" tone="violet" title={tx('Devocional')} cur={rs?.current ?? 0} best={rs?.best ?? 0} unit={(n) => pl(n, tx('día seguido'), tx('días seguidos'))} onPress={() => router.push('/devocional')} />
          ) : null}
          <Streak icon="home" tone="green" title={tx('Iglesia')} cur={attStreak.current} best={attStreak.best} unit={(n) => pl(n, tx('semana seguida'), tx('semanas seguidas'))} />
          {pathOk('/mapa') ? (
            <Streak icon="map" tone="amber" title={tx('Salidas')} cur={p.streak_weeks} best={null} unit={(n) => pl(n, tx('semana seguida'), tx('semanas seguidas'))} />
          ) : null}
        </View>
        {pathOk('/devocional') && g?.reading?.length ? (
          <Card style={{ gap: 10 }}>
            <Text style={styles.cardTitle}>{tx('Días con el devocional, por semana')}</Text>
            <Bars data={g.reading.map((w) => ({ v: w.n, label: w.week }))} max={7} color={colors.violet} today={today} />
            <Text style={styles.note}>{tx('{n} días en total con la Palabra', { n: rs?.total ?? 0 })}</Text>
          </Card>
        ) : null}

        {/* Plan de lectura */}
        {pathOk('/plan-lectura') ? (
          <>
            <SectionTitle>{tx('Mi plan de lectura')}</SectionTitle>
            {ps && planInfo ? (
              <Card style={{ gap: 10 }}>
                <Text style={styles.cardTitle}>{tx(planInfo.title)}</Text>
                <PlanBar done={ps.done} total={ps.total} expected={Math.min(ps.total, ps.day + 1)} />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Stat value={`${ps.total ? Math.round((ps.done / ps.total) * 100) : 0}%`} label={tx('Leído')} tone="blue" />
                  <Stat value={ps.day + 1} label={tx('Día del plan')} />
                  <Stat value={ps.behind.length} label={tx('Atrasadas')} tone={ps.behind.length ? 'amber' : 'green'} />
                </View>
                <Text style={styles.note}>
                  {ps.behind.length ? tx('Te faltan {n} lecturas para ponerte al día. ¡Vos podés!', { n: ps.behind.length }) : tx('¡Vas al día! Seguí así.')}
                </Text>
                <Button title={tx('Abrir mi plan')} variant="outline" onPress={() => router.push('/plan-lectura')} />
              </Card>
            ) : (
              <Card style={{ gap: 10 }}>
                <Text style={styles.note}>{tx('Todavía no empezaste un plan. Elegí uno y leé la Biblia todos los días.')}</Text>
                <Button title={tx('Elegir un plan')} onPress={() => router.push('/plan-lectura')} />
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
                  {canServe ? tx('¡Graduado! Ya podés servir en un ministerio.') : tx('Para servir en un ministerio, terminá las dos partes del discipulado.')}
                </Text>
              </View>
            </Card>
          </>
        ) : null}

        {/* Fidelidad a la iglesia */}
        <SectionTitle>{tx('Mi fidelidad a la iglesia')}</SectionTitle>
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text style={{ fontSize: 34, fontWeight: '800', color: !faith.of ? colors.muted : faith.pct >= 75 ? colors.green : faith.pct >= 50 ? colors.amber : colors.red }}>{faith.pct}%</Text>
            <Text style={{ flex: 1, fontSize: 13, color: colors.muted, fontWeight: '600' }}>
              {faith.of ? tx('Viniste {a} de {b} semanas', { a: faith.came, b: faith.of }) : tx('Cuando vengas a la iglesia, acá vas a ver tu fidelidad')}
            </Text>
          </View>
          <Bars data={att.map((w) => ({ v: Math.min(w.n, 3), label: w.week }))} max={3} color={colors.green} today={today} />
          <Text style={styles.note}>{tx('Cada barra es una semana (últimos 6 meses). Más alta = más reuniones.')}</Text>
        </Card>

        {/* Pasos */}
        {g?.contact ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Step icon="heart" title={tx('Salvo')} date={g.contact.saved_on} />
            <Step icon="droplet" title={tx('Bautizado')} date={g.contact.baptized_on} />
            <Step icon="users" title={tx('Miembro')} date={g.contact.member_since} />
          </View>
        ) : null}

        {/* Reconocimientos */}
        <SectionTitle>{tx('Reconocimientos ({a} de {b})', { a: earned, b: recs.length })}</SectionTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {recs.map((r) => (
            <View key={r.id} style={[styles.badge, !r.earned && styles.badgeLocked]}>
              <View style={[styles.badgeIcon, { backgroundColor: r.earned ? '#FFF3C4' : colors.bgSoft }]}>
                <Feather name={r.earned ? (r.icon as Icon) : 'lock'} size={22} color={r.earned ? '#9A6B00' : colors.muted} />
              </View>
              <Text style={{ fontSize: 12, fontWeight: '800', textAlign: 'center', color: r.earned ? colors.text : colors.muted }} numberOfLines={2}>{r.title}</Text>
              <Text style={{ fontSize: 10, fontWeight: '600', textAlign: 'center', color: colors.muted }} numberOfLines={2}>{r.hint}</Text>
              {!r.earned && r.goal > 1 ? (
                <View style={{ alignSelf: 'stretch', gap: 3 }}>
                  <View style={styles.miniTrack}><View style={[styles.miniFill, { width: `${Math.round((r.progress / r.goal) * 100)}%` }]} /></View>
                  <Text style={{ fontSize: 10, fontWeight: '700', textAlign: 'center', color: colors.muted }}>{r.progress} / {r.goal}</Text>
                </View>
              ) : null}
            </View>
          ))}
        </View>

        <Card style={{ padding: 0 }}>
          {GROWTH_LEVELS.map((l, i) => {
            const done = points >= l.min;
            const here = lvl.current.n === l.n;
            return (
              <View key={l.n} style={[styles.level, i === GROWTH_LEVELS.length - 1 && { borderBottomWidth: 0 }, here && { backgroundColor: '#F3F8F4' }]}>
                {done ? <Feather name="check" size={20} color={colors.green} /> : <View style={styles.circle} />}
                <Text style={{ flex: 1, fontSize: 14, fontWeight: here ? '800' : '700', color: done ? colors.text : colors.muted }}>{l.n} · {l.name}</Text>
                <Text style={{ fontSize: 12, fontWeight: '600', color: here ? colors.greenText : colors.muted }}>{here ? tx('acá estás') : tx('{n} puntos', { n: l.min })}</Text>
              </View>
            );
          })}
        </Card>
        <View style={{ alignItems: 'center', gap: 4, paddingHorizontal: 8 }}>
          <Text style={{ fontSize: 13, fontStyle: 'italic', color: colors.muted, textAlign: 'center', lineHeight: 19 }}>{tx('Antes bien, creced en la gracia y el conocimiento de nuestro Señor y Salvador Jesucristo')}</Text>
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.green }}>{tx('2 Pedro 3:18')}</Text>
        </View>

        {pathOk('/mapa') ? <Evangelismo p={p} /> : null}
      </Screen>
    </View>
  );
}

function Streak({ icon, tone, title, cur, best, unit, onPress }: { icon: Icon; tone: 'violet' | 'green' | 'amber'; title: string; cur: number; best: number | null; unit: (n: number) => string; onPress?: () => void }) {
  const bg = tone === 'violet' ? colors.violetSoft : tone === 'green' ? colors.greenSoft : colors.amberSoft;
  const fg = tone === 'violet' ? colors.violetText : tone === 'green' ? colors.greenText : colors.amberText;
  return (
    <View style={[styles.streak, { backgroundColor: bg }]} onTouchEnd={onPress}>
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

function Bars({ data, max, color, today }: { data: { v: number; label: string }[]; max: number; color: string; today: string }) {
  const H = 72;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: H }}>
        {data.map((d, i) => {
          const current = i === data.length - 1;
          const h = d.v > 0 ? Math.max(6, Math.round((d.v / max) * H)) : 3;
          return <View key={d.label} style={{ flex: 1, height: h, borderRadius: 3, backgroundColor: d.v > 0 ? color : colors.border, opacity: current && d.label <= today ? 0.6 : 1 }} />;
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        {data.map((d, i) => {
          const m = Number(d.label.slice(5, 7)) - 1;
          const prev = i > 0 ? Number(data[i - 1].label.slice(5, 7)) - 1 : -1;
          return <Text key={d.label} style={{ flex: 1, fontSize: 9, color: colors.muted, fontWeight: '600', overflow: 'visible' }} numberOfLines={1}>{m !== prev ? MONTHS[m] : ''}</Text>;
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
        <Text style={styles.note}>{tx('Celeste = donde deberías ir hoy')}</Text>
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

function Step({ icon, title, date }: { icon: Icon; title: string; date: string | null }) {
  const ok = !!date;
  return (
    <View style={[styles.step, ok ? { backgroundColor: colors.greenSoft, borderColor: colors.greenSoft } : null]}>
      <Feather name={ok ? icon : 'circle'} size={18} color={ok ? colors.greenText : colors.muted} />
      <Text style={{ fontSize: 12, fontWeight: '800', color: ok ? colors.greenText : colors.muted }}>{title}</Text>
      <Text style={{ fontSize: 10, fontWeight: '600', color: ok ? colors.greenText : colors.muted }} numberOfLines={1}>{ok ? `${date!.slice(8, 10)}/${date!.slice(5, 7)}/${date!.slice(0, 4)}` : tx('Todavía no')}</Text>
    </View>
  );
}

function Evangelismo({ p }: { p: Progress }) {
  const { current, next } = levelFor(p.sessions);
  const base = current?.sessions ?? 0;
  const pct = next ? Math.min(100, Math.round(((p.sessions - base) / (next.sessions - base)) * 100)) : 100;
  const badges = badgesFor(p);

  return (
    <>
      <SectionTitle>{tx('Ganar almas')}</SectionTitle>
        <View style={[styles.hero, { backgroundColor: colors.amber }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={styles.heroIcon}>
              <Feather name="feather" size={32} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', opacity: 0.85 }}>{current ? tx('Nivel {n}', { n: current.n }) : tx('Todavía sin nivel')}</Text>
              <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '800', letterSpacing: -0.4 }}>{current?.name ?? tx('Tu primera salida te espera')}</Text>
              <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '600', opacity: 0.9 }}>
                {p.streak_weeks > 0 ? tx('{streak_weeks} {pl} saliendo', { streak_weeks: p.streak_weeks, pl: p.streak_weeks === 1 ? tx('semana seguida') : tx('semanas seguidas') }) : tx('Salí esta semana para empezar tu racha')}
              </Text>
            </View>
          </View>
          {next ? (
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>{tx('Rumbo a {name}', { name: next.name })}</Text>
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>{tx('{sessions} de {sessions2} salidas', { sessions: p.sessions, sessions2: next.sessions })}</Text>
              </View>
              <View style={{ height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}>
                <View style={{ width: `${pct}%`, height: '100%', borderRadius: 5, backgroundColor: '#FFFFFF' }} />
              </View>
            </View>
          ) : null}
        </View>

        <SectionTitle>{tx('Mis números desde que empecé')}</SectionTitle>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Stat value={p.sessions} label={tx('Salidas')} />
          <Stat value={p.presentations} label={tx('Presentaciones del evangelio')} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Stat value={p.promises} label={tx('Prometieron venir a la iglesia')} />
          <Stat value={p.came} label={tx('Vinieron a la iglesia')} tone="green" />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Stat value={p.discipleship} label={tx('Discipulado')} />
          <Stat value={p.baptisms} label={tx('Bautismos')} />
          <Stat value={`${p.km}`} label={tx('km')} />
          <Stat value={Math.round(p.minutes / 60)} label={tx('Horas')} />
        </View>

        <SectionTitle>{tx('Insignias de evangelismo')}</SectionTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {badges.map((b) => (
            <View key={b.id} style={[styles.badge, !b.earned && styles.badgeLocked]}>
              <View style={[styles.badgeIcon, { backgroundColor: b.earned ? colors.greenSoft : colors.bgSoft }]}>
                <Feather name={b.earned ? (b.icon as React.ComponentProps<typeof Feather>['name']) : 'lock'} size={22} color={b.earned ? colors.greenText : colors.muted} />
              </View>
              <Text style={{ fontSize: 11, fontWeight: '700', textAlign: 'center', color: b.earned ? colors.text : colors.muted }}>
                {b.title}{b.progress ? ` · ${b.progress}` : ''}
              </Text>
            </View>
          ))}
        </View>

        <SectionTitle>{tx('Niveles de evangelismo')}</SectionTitle>
        <Card style={{ padding: 0 }}>
          {LEVELS.map((l, i) => {
            const done = p.sessions >= l.sessions;
            const here = current?.n === l.n;
            return (
              <View key={l.n} style={[styles.level, i === LEVELS.length - 1 && { borderBottomWidth: 0 }, here && { backgroundColor: '#F3F8F4' }]}>
                {done ? <Feather name="check" size={20} color={colors.green} /> : <View style={styles.circle} />}
                <Text style={{ flex: 1, fontSize: 14, fontWeight: here ? '800' : '700', color: done ? colors.text : colors.muted }}>{l.n} · {l.name}</Text>
                <Text style={{ fontSize: 12, fontWeight: '600', color: here ? colors.greenText : colors.muted }}>{here ? tx('{verse} · acá estás', { verse: l.verse }) : l.verse}</Text>
              </View>
            );
          })}
        </Card>

        <View style={{ alignItems: 'center', gap: 4, paddingHorizontal: 8 }}>
          <Text style={{ fontSize: 13, fontStyle: 'italic', color: colors.muted, textAlign: 'center', lineHeight: 19 }}>{tx('No nos cansemos, pues, de hacer el bien; porque a su tiempo segaremos, si no desmayamos')}</Text>
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.green }}>{tx('Gálatas 6:9')}</Text>
        </View>
    </>
  );
}

const styles = themed(() => StyleSheet.create({
  hero: { gap: 12, padding: 16, borderRadius: 16, backgroundColor: colors.green },
  heroKicker: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', opacity: 0.85 },
  heroSmall: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', flexShrink: 1 },
  heroTrack: { height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  heroFill: { height: '100%', borderRadius: 5, backgroundColor: '#FFFFFF' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  note: { fontSize: 12, fontWeight: '600', color: colors.muted, lineHeight: 17, flexShrink: 1 },
  streak: { flex: 1, minWidth: 0, gap: 2, padding: 12, borderRadius: 14 },
  serve: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12 },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: colors.input, alignItems: 'center', justifyContent: 'center' },
  step: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  miniTrack: { height: 5, borderRadius: 3, backgroundColor: colors.bgSoft, overflow: 'hidden' },
  miniFill: { height: '100%', borderRadius: 3, backgroundColor: '#D9A400' },
  heroIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  badge: { width: '31.6%', alignItems: 'center', gap: 6, padding: 12, paddingHorizontal: 6, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  badgeLocked: { borderStyle: 'dashed', borderColor: colors.input },
  badgeIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  level: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  circle: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.input },
}));
