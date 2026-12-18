// Inicio del escritorio: de un vistazo, cómo viene la iglesia y qué hay para atender.
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { DeskButton, DeskPage, Panel } from '@/components/desk/DeskShell';
import { Face } from '@/components/Face';
import { Segmented } from '@/components/ui';
import {
  churchProgress, finBalances, listEvents, listPeople, myFirstVisitTasks, completeFollowUp, suggestionsList, upcomingBirthdays, weekLists, weekendAbsences, weeklyReport, absenceMessaged, setAbsenceMessaged,
  type BirthdayRow, type FirstVisitTask, type WeekListItem, type WeekListKey,
  pastorUnread,
} from '@/lib/api';
import { delta, mondayOf } from '@/lib/desk';
import { addDays, fmtDateShort, fmtMoney, isoDate, lastSaturday, parseDate } from '@/lib/format';
import { useLayout } from '@/lib/layout';
import { messageText, openWhatsApp } from '@/lib/messages';
import { missedKind } from '@/lib/followupConfig';
import { useAuth } from '@/store/auth';
import { useFeatures } from '@/lib/useFeatures';
import { colors, themed, toneOf, type Tone } from '@/theme';
import type { AbsenceRow, ChurchEvent, Contact, FinBalance, ProgressRow, WeeklyReport } from '@/types';
import { tx, txLocale } from '@/lib/i18n';

type IconName = React.ComponentProps<typeof Feather>['name'];
type Week = 'last' | 'this';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export default function DeskHome() {
  const router = useRouter();
  const { profile, church, can } = useAuth();
  const { on } = useFeatures();
  const { width } = useLayout();
  const [week, setWeek] = useState<Week>('last');
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [before, setBefore] = useState<WeeklyReport | null>(null);
  const [progress, setProgress] = useState<ProgressRow[]>([]);
  const [absences, setAbsences] = useState<AbsenceRow[] | null>(null);
  const [tasks, setTasks] = useState<FirstVisitTask[]>([]);
  const [bdays, setBdays] = useState<BirthdayRow[]>([]);
  const [events, setEvents] = useState<ChurchEvent[]>([]);
  const [people, setPeople] = useState<Contact[]>([]);
  const [funds, setFunds] = useState<FinBalance[]>([]);
  const [newSuggestions, setNewSuggestions] = useState(0);
  const [pmUnread, setPmUnread] = useState(0);
  // La lista de nombres detrás del número que se tocó.
  const [openKpi, setOpenKpi] = useState<WeekListKey | null>(null);
  const [lists, setLists] = useState<Record<WeekListKey, WeekListItem[]> | null>(null);

  const seesPanel = can('inf.panel');
  const seesPeople = can('personas.ver_todas') || can('personas.editar');
  const seesMoney = can('fin.ver') && on('finanzas');
  const moderates = can('com.moderar') && on('sugerencias');
  const isPastor = profile?.role === 'admin' && on('mensajes_pastor');

  const monday = useMemo(() => {
    const m = parseDate(mondayOf(new Date()));
    return week === 'this' ? mondayOf(m) : mondayOf(addDays(m, -7));
  }, [week]);

  useFocusEffect(useCallback(() => {
    let alive = true;
    const set = <T,>(p: Promise<T>, f: (v: T) => void) => p.then((v) => { if (alive) f(v); }).catch(() => undefined);
    if (seesPanel) {
      setReport(null);
      setLists(null);
      setOpenKpi(null);
      // El informe del servidor trae la semana que TERMINA antes del lunes que se le pasa: para la semana que empieza
      // este lunes hay que pedirle el lunes siguiente (antes se mostraba una semana corrida).
      set(weeklyReport(mondayOf(addDays(parseDate(monday), 7))), setReport);
      set(weeklyReport(monday), setBefore);
      weekLists(monday, church?.tracking_since ?? null).then((v) => { if (alive) setLists(v); }).catch((e) => { console.warn('weekLists', e); if (alive) setLists({ attendance: [], first_time: [], baptisms: [], new_members: [], absent: [], gospel: [], people_out: [] }); });
      set(churchProgress(12), setProgress);
    }
    // Los que faltaron, sin los que ya recibieron el mensaje.
    if (seesPeople || seesPanel) set(Promise.all([weekendAbsences(lastSaturday()), absenceMessaged(lastSaturday())]).then(([rows, sent]) => rows.filter((r) => !sent.includes(r.contact_id))), setAbsences);
    if (seesPeople) set(listPeople(), setPeople);
    set(myFirstVisitTasks(), setTasks);
    set(upcomingBirthdays(14), setBdays);
    set(listEvents(), setEvents);
    if (seesMoney) set(finBalances(), setFunds);
    if (isPastor) set(pastorUnread(), setPmUnread);
    if (moderates) set(suggestionsList(), (rows) => setNewSuggestions(rows.filter((r) => r.status === 'new').length));
    return () => { alive = false; };
  }, [monday, seesPanel, seesPeople, seesMoney, moderates, isPastor]));

  const firstName = (profile?.display_name ?? '').trim().split(/\s+/)[0] ?? '';
  const weekLabel = tx('Semana del {fmtDateShort} al {fmtDateShort2}', { fmtDateShort: fmtDateShort(monday), fmtDateShort2: fmtDateShort(isoDate(addDays(parseDate(monday), 6))) });

  const kpis: { key: WeekListKey; label: string; value: number; prev?: number; icon: IconName; goodUp?: boolean; tone: Tone }[] = report ? [
    { key: 'attendance', label: tx('Asistencia'), value: report.attendance, prev: before?.attendance, icon: 'users', goodUp: true, tone: 'green' },
    { key: 'first_time', label: tx('Vinieron por primera vez'), value: report.first_time, prev: before?.first_time, icon: 'user-plus', goodUp: true, tone: 'amber' },
    { key: 'baptisms', label: tx('Bautismos'), value: report.baptisms, prev: before?.baptisms, icon: 'droplet', goodUp: true, tone: 'blue' },
    { key: 'new_members', label: tx('Miembros nuevos'), value: report.new_members, prev: before?.new_members, icon: 'award', goodUp: true, tone: 'violet' },
    { key: 'absent', label: tx('Faltaron'), value: report.absent, prev: before?.absent, icon: 'user-x', goodUp: false, tone: 'red' },
    { key: 'gospel', label: tx('Oyeron el evangelio'), value: report.gospel, prev: before?.gospel, icon: 'book-open', goodUp: true, tone: 'teal' },
    { key: 'people_out', label: tx('Salieron a evangelizar'), value: report.people_out, prev: before?.people_out, icon: 'map-pin', goodUp: true, tone: 'pink' },
  ] : [];

  const counts = useMemo(() => ({
    member: people.filter((c) => c.status === 'member').length,
    visitor: people.filter((c) => c.status === 'visitor').length,
    contact: people.filter((c) => c.status === 'contact').length,
  }), [people]);

  const soon = useMemo(() => {
    const now = Date.now();
    const until = now + 21 * 86400000;
    return events
      .filter((e) => !e.weekly && !e.yearly)
      .filter((e) => { const t = new Date(e.starts_at).getTime(); return t >= now - 12 * 3600000 && t <= until; })
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .slice(0, 7);
  }, [events]);

  const absent3 = (absences ?? []).filter((a) => (a.weeks_missed ?? 1) >= 3);
  const absentRest = (absences ?? []).filter((a) => (a.weeks_missed ?? 1) < 3);
  const absentShown = [...absent3, ...absentRest].slice(0, 7);

  const twoCols = width >= 1250;
  const kpiBasis = width >= 900 ? '23%' : '46%';

  return (
    <DeskPage
      title={firstName ? tx('Hola, {firstName}', { firstName }) : tx('Inicio')}
      subtitle={tx('Cómo viene la iglesia y qué hay para atender.')}
      actions={<>
        {seesPeople ? <DeskButton label={tx('Agregar persona')} icon="user-plus" onPress={() => router.push('/persona/nueva')} /> : null}
        {can('com.anuncios') && on('anuncios') ? <DeskButton label={tx('Mandar anuncio')} icon="bell" onPress={() => router.push('/anuncios')} /> : null}
        {can('personas.asistencia') && on('asistencia') ? <DeskButton label={tx('Tomar asistencia')} icon="check-square" primary onPress={() => router.push('/asistencia')} /> : null}
      </>}
    >
      {seesPanel ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <View style={{ width: 280 }}>
              <Segmented options={[{ value: 'last', label: tx('Semana pasada') }, { value: 'this', label: tx('Esta semana') }]} value={week} onChange={setWeek} />
            </View>
            <Text style={{ fontSize: 13, color: colors.muted }}>{tx('{weekLabel} · comparado con la semana anterior', { weekLabel })}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {report ? kpis.map((k) => {
              const d = delta(k.value, k.prev);
              const good = d && d.dir !== 'same' ? (d.dir === 'up') === !!k.goodUp : null;
              return (
                <Pressable key={k.label} onPress={() => setOpenKpi(openKpi === k.key ? null : k.key)} accessibilityRole="button" accessibilityLabel={tx('{label}: {value}. Ver los nombres', { label: k.label, value: k.value })}
                  style={(st) => [styles.kpi, { flexBasis: kpiBasis }, openKpi === k.key && { borderColor: toneOf(k.tone).solid, borderWidth: 2 }, (st as { hovered?: boolean }).hovered && { backgroundColor: colors.bgSoft }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: toneOf(k.tone).soft }}>
                      <Feather name={k.icon} size={14} color={toneOf(k.tone).solid} />
                    </View>
                    <Text style={styles.kpiLabel} numberOfLines={1}>{k.label}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                    <Text style={styles.kpiValue}>{k.value}</Text>
                    {d ? (
                      <Text style={{ fontSize: 13, fontWeight: '700', color: good === null ? colors.muted : good ? colors.green : colors.red }}>
                        {d.dir === 'up' ? '▲ ' : d.dir === 'down' ? '▼ ' : ''}{d.text}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            }) : <Text style={{ fontSize: 14, color: colors.muted, paddingVertical: 20 }}>{tx('Cargando la semana…')}</Text>}
          </View>
          {report ? <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Tocá un número para ver los nombres.')}</Text> : null}
          {openKpi ? (
            <Panel title={`${kpis.find((k) => k.key === openKpi)?.label ?? ''}${lists ? ` · ${lists[openKpi].length}` : ''}`} hint={weekLabel} action={tx('Cerrar')} onAction={() => setOpenKpi(null)}>
              {openKpi === 'people_out' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
                  <DeskButton label={tx('Marcar quiénes salieron')} icon="user-check" onPress={() => router.push('/salieron' as Href)} />
                  <Text style={styles.rowSub}>{tx('Para anotar a los hermanos que salieron sin usar la app.')}</Text>
                </View>
              ) : null}
              {!lists ? <EmptyLine text={tx('Cargando los nombres…')} /> : !lists[openKpi].length ? <EmptyLine text={tx('No hay nadie en esta semana.')} /> : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 }}>
                  {lists[openKpi].map((it) => (
                    <View key={it.key} style={{ width: twoCols ? '31%' : '47%', minWidth: 220 }}>
                      <Row onPress={it.contact_id ? () => router.push({ pathname: '/contacto/[id]', params: { id: it.contact_id as string } }) : undefined}>
                        <Face name={it.name} path={null} size={30} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowTitle} numberOfLines={1}>{it.name}</Text>
                          <Text style={styles.rowSub} numberOfLines={1}>{it.sub}</Text>
                        </View>
                      </Row>
                    </View>
                  ))}
                </View>
              )}
            </Panel>
          ) : null}
        </View>
      ) : null}

      <View style={{ flexDirection: twoCols ? 'row' : 'column', gap: 18, alignItems: 'flex-start' }}>
        <View style={{ flex: twoCols ? 1.5 : undefined, width: twoCols ? undefined : '100%', gap: 18 }}>
          {seesPanel && on('asistencia') ? (
            <Panel title={tx('Asistencia promedio por mes')} hint={tx('Promedio de los cultos de cada mes, últimos 12 meses')} action={tx('Ver progreso')} onAction={() => router.push('/progreso-iglesia')}>
              <AttendanceBars rows={progress} />
            </Panel>
          ) : null}

          {(seesPeople || seesPanel) && on('ausencias') ? (
            <Panel title={tx('Faltaron el último fin de semana')} hint={absences ? tx('{n} en total · {n2} hace tres semanas o más', { n: absences.length, n2: absent3.length }) : tx('Cargando…')} action={tx('Ver todos')} onAction={() => router.push('/ausencias')}>
              {absences && !absences.length ? <EmptyLine text={tx('Nadie faltó. ¡Gloria a Dios!')} /> : null}
              {absentShown.map((a) => (
                <Row key={a.contact_id} onPress={() => router.push({ pathname: '/contacto/[id]', params: { id: a.contact_id } })}>
                  <Face name={a.name} path={a.photo_path} size={32} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{a.name}</Text>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {a.group_name ? `${a.group_name} · ` : ''}{a.last_attended ? tx('Vino por última vez el {fmtDateShort}', { fmtDateShort: fmtDateShort(a.last_attended) }) : tx('Sin asistencia anotada')}
                    </Text>
                  </View>
                  <Pill tone={(a.weeks_missed ?? 1) >= 3 ? 'red' : (a.weeks_missed ?? 1) === 2 ? 'amber' : 'gray'} text={(a.weeks_missed ?? 1) >= 3 ? tx('3 o más') : (a.weeks_missed ?? 1) === 2 ? tx('2 seguidas') : tx('1 vez')} />
                  <IconLink icon="message-circle" label={tx('WhatsApp a {name}', { name: a.name })} disabled={!a.phone}
                    onPress={() => {
                      openWhatsApp(a.phone, messageText(missedKind(a.weeks_missed ?? 1), { to: a.name, from: profile?.display_name, church: church?.name }));
                      // Ya se le escribió: sale de la lista.
                      setAbsences((list) => list?.filter((x) => x.contact_id !== a.contact_id) ?? null);
                      setAbsenceMessaged(a.contact_id, lastSaturday(), true).catch(() => undefined);
                    }} />
                </Row>
              ))}
            </Panel>
          ) : null}

          {seesPanel && on('asistencia') && report?.services?.length ? (
            <Panel title={tx('Cultos de la semana')} hint={weekLabel}>
              <View style={styles.tHead}>
                <Text style={[styles.th, { flex: 1 }]}>{tx('Culto')}</Text>
                <Text style={[styles.th, styles.num]}>{tx('Asistencia')}</Text>
                <Text style={[styles.th, styles.num]}>{tx('Visitas')}</Text>
              </View>
              {report.services.map((s) => (
                <View key={`${s.name}${s.dow}`} style={styles.tRow}>
                  <Text style={[styles.td, { flex: 1 }]} numberOfLines={1}>{s.name}</Text>
                  <Text style={[styles.td, styles.num, { fontWeight: '800' }, s.cancelled && !s.count ? { color: colors.amberText } : null]}>{s.cancelled && !s.count ? tx('No hubo') : s.count}</Text>
                  <Text style={[styles.td, styles.num]}>{s.cancelled && !s.count ? '–' : s.visitors}</Text>
                </View>
              ))}
            </Panel>
          ) : null}
        </View>

        <View style={{ flex: twoCols ? 1 : undefined, width: twoCols ? undefined : '100%', gap: 18 }}>
          <Panel title={tx('Para atender')}>
            {on('seguimiento') ? (() => {
              // Por persona y por su paso más urgente (igual que en "Para seguir").
              // "Con atraso" se cuenta en cada renglón, por persona. (Antes el total de TODOS los recordatorios atrasados
              // salía pegado al primer renglón: "15 vinieron por primera vez · 39 atrasadas", y no se entendía.)
              const by = new Map<string, { kinds: string[]; late: boolean }>();
              for (const t of tasks) {
                const x = by.get(t.contact_id) ?? { kinds: [], late: false };
                x.kinds.push(t.kind);
                if (t.overdue) x.late = true;
                by.set(t.contact_id, x);
              }
              const n = (pick: (k: string[]) => boolean) => { const rows = [...by.values()].filter((x) => pick(x.kinds)); return { n: rows.length, late: rows.filter((x) => x.late).length }; };
              const first = n((k) => k.includes('call'));
              const again = n((k) => !k.includes('call') && k.includes('write2'));
              const visit = n((k) => !k.includes('call') && !k.includes('write2'));
              const late = (x: { late: number }) => (x.late ? tx('{n} con atraso', { n: x.late }) : undefined);
              return (
                <>
                  <Todo icon="user-plus" n={first.n} text={tx('vinieron por primera vez: mandarles la bienvenida')} extra={late(first)} onPress={() => router.push('/seguimiento')} />
                  {again.n ? <Todo icon="repeat" n={again.n} text={tx('volvieron otra semana: escribirles y coordinar visita')} extra={late(again)} onPress={() => router.push('/seguimiento')} /> : null}
                  {visit.n ? <Todo icon="home" n={visit.n} text={tx('para visitar en su casa')} extra={late(visit)} onPress={() => router.push('/seguimiento')} /> : null}
                </>
              );
            })() : null}
            {(seesPeople || seesPanel) && on('ausencias') && absentRest.length ? (
              <>
                {absentRest.filter((a) => (a.weeks_missed ?? 1) === 1).length ? <Todo icon="message-circle" n={absentRest.filter((a) => (a.weeks_missed ?? 1) === 1).length} text={tx('faltaron este fin de semana: escribirles')} onPress={() => router.push({ pathname: '/ausencias', params: { semanas: '1' } })} /> : null}
                {absentRest.filter((a) => (a.weeks_missed ?? 1) === 2).length ? <Todo icon="calendar" n={absentRest.filter((a) => (a.weeks_missed ?? 1) === 2).length} text={tx('faltaron 2 semanas seguidas: coordinar visita')} onPress={() => router.push({ pathname: '/ausencias', params: { semanas: '2' } })} /> : null}
              </>
            ) : null}
            {on('seguimiento') && tasks.length ? (
              <Pressable onPress={() => {
                // Empezar la semana de cero: cierra los recordatorios sin marcarlos como hechos.
                const monday = new Date(); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
                const old = tasks.filter((t) => new Date(t.due_at) < monday);
                const clear = async (list: typeof tasks) => {
                  for (let i = 0; i < list.length; i += 8) await Promise.allSettled(list.slice(i, i + 8).map((t) => completeFollowUp(t.id, null)));
                  myFirstVisitTasks().then(setTasks).catch(() => undefined);
                };
                const people = (l: typeof tasks) => new Set(l.map((t) => t.contact_id)).size;
                const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [];
                if (old.length && old.length < tasks.length) buttons.push({ text: tx('Solo los de antes de esta semana ({people})', { people: people(old) }), style: 'destructive', onPress: () => { clear(old); } });
                buttons.push({ text: tx('Todos ({people})', { people: people(tasks) }), style: 'destructive', onPress: () => { clear([...tasks]); } });
                buttons.push({ text: tx('Cancelar'), style: 'cancel' });
                Alert.alert(tx('¿Borrar los recordatorios de visitas nuevas?'), tx('Empezás con la lista limpia. Las personas no se borran, y no queda registrado que les escribiste o los visitaste.'), buttons);
              }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 10, marginLeft: 36, borderRadius: 8, borderWidth: 1, borderColor: colors.amberText }}>
                <Feather name="trash-2" size={14} color={colors.amberText} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.amberText }}>{tx('Borrar estos recordatorios')}</Text>
              </Pressable>
            ) : null}
            {(seesPeople || seesPanel) && on('ausencias') ? <Todo icon="user-x" n={absent3.length} text={tx('personas faltaron tres semanas o más')} onPress={() => router.push({ pathname: '/ausencias', params: { semanas: '3' } })} /> : null}
            {isPastor && on('mensajes_pastor') ? <Todo icon="mail" n={pmUnread} text={tx('mensajes privados sin leer')} onPress={() => router.push('/pastor-bandeja' as Href)} /> : null}
            {moderates && on('sugerencias') ? <Todo icon="message-square" n={newSuggestions} text={tx('sugerencias sin leer')} onPress={() => router.push('/sugerencias')} /> : null}
            {on('cumples') ? <Todo icon="gift" n={bdays.filter((b) => daysTo(b.next_on) <= 7).length} text={tx('cumpleaños en los próximos 7 días')} onPress={() => router.push('/cumples' as Href)} /> : null}
          </Panel>

          {seesPeople ? (
            <Panel title={tx('Personas')} action={tx('Abrir la tabla')} onAction={() => router.push('/escritorio/personas' as Href)}>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Count n={counts.member} label={tx('Miembros')} />
                <Count n={counts.visitor} label={tx('Visitas')} />
                <Count n={counts.contact} label={tx('Contactos')} />
              </View>
            </Panel>
          ) : null}

          {on('eventos') ? <Panel title={tx('Próximos eventos')} hint={tx('Las próximas tres semanas')} action={tx('Calendario')} onAction={() => router.push('/eventos')}>
            {!soon.length ? <EmptyLine text={tx('No hay eventos cargados para estas semanas.')} /> : null}
            {soon.map((e) => {
              const d = new Date(e.starts_at);
              return (
                <Row key={e.id} onPress={() => router.push({ pathname: '/evento/[id]', params: { id: e.id } } as unknown as Href)}>
                  <View style={styles.dateBox}>
                    <Text style={styles.dateDay}>{d.getDate()}</Text>
                    <Text style={styles.dateMonth}>{MONTHS[d.getMonth()]}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{e.title}</Text>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {d.toLocaleDateString(txLocale(), { weekday: 'long' })}{e.all_day ? '' : ` · ${d.toLocaleTimeString(txLocale(), { hour: '2-digit', minute: '2-digit' })}`}{e.place ? ` · ${e.place}` : ''}
                    </Text>
                  </View>
                </Row>
              );
            })}
          </Panel> : null}

          {on('cumples') ? <Panel title={tx('Cumpleaños')} hint={tx('Los próximos 14 días')} action={tx('Ver todos')} onAction={() => router.push('/cumples' as Href)}>
            {!bdays.length ? <EmptyLine text={tx('Nadie cumple años en estos días.')} /> : null}
            {bdays.slice(0, 6).map((b) => (
              <Row key={b.contact_id} onPress={() => router.push({ pathname: '/contacto/[id]', params: { id: b.contact_id } })}>
                <Face name={b.name} path={b.photo_path} size={32} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{b.name}</Text>
                  <Text style={styles.rowSub}>{tx('{v1} · cumple {turns}', { v1: daysTo(b.next_on) === 0 ? tx('Hoy') : daysTo(b.next_on) === 1 ? tx('Mañana') : fmtDateShort(b.next_on), turns: b.turns })}</Text>
                </View>
                <IconLink icon="message-circle" label={tx('Saludar a {name}', { name: b.name })} disabled={!b.phone} onPress={() => openWhatsApp(b.phone, '')} />
              </Row>
            ))}
          </Panel> : null}

          {seesMoney && on('finanzas') && funds.length ? (
            <Panel title={tx('Fondos')} hint={tx('Saldo de hoy')} action={tx('Finanzas')} onAction={() => router.push('/finanzas')}>
              {funds.map((f) => (
                <View key={f.fund_id} style={styles.tRow}>
                  <Text style={[styles.td, { flex: 1 }]} numberOfLines={1}>{f.fund}</Text>
                  <Text style={[styles.td, { fontWeight: '800', color: f.closing < 0 ? colors.red : colors.text }]}>{fmtMoney(f.closing, f.currency)}</Text>
                </View>
              ))}
            </Panel>
          ) : null}
        </View>
      </View>
    </DeskPage>
  );
}

const daysTo = (iso: string) => Math.round((parseDate(iso).getTime() - parseDate(isoDate(new Date())).getTime()) / 86400000);

function AttendanceBars({ rows }: { rows: ProgressRow[] }) {
  const shown = rows.slice(-12);
  const max = Math.max(1, ...shown.map((r) => r.avg_attendance));
  if (!shown.length) return <EmptyLine text={tx('Todavía no hay asistencia cargada.')} />;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 190, paddingTop: 8 }}>
      {shown.map((r, i) => {
        const m = Number(r.month.slice(5, 7)) - 1;
        const last = i === shown.length - 1;
        return (
          <View key={r.month} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: 4 }}
            accessibilityLabel={tx('{MONTHS} {month}: {round} de promedio', { MONTHS: MONTHS[m], month: r.month.slice(0, 4), round: Math.round(r.avg_attendance) })}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: last ? colors.text : colors.muted }}>{Math.round(r.avg_attendance) || ''}</Text>
            <View style={{ width: '100%', maxWidth: 44, height: `${Math.max(1.5, (r.avg_attendance / max) * 74)}%`, borderTopLeftRadius: 5, borderTopRightRadius: 5, backgroundColor: last ? colors.green : colors.blueLight }} />
            <Text style={{ fontSize: 11, fontWeight: '600', color: colors.muted }}>{MONTHS[m]}</Text>
          </View>
        );
      })}
    </View>
  );
}

function Row({ children, onPress }: { children: React.ReactNode; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="link" disabled={!onPress} onPress={onPress} style={(s) => [styles.row, (s as { hovered?: boolean }).hovered && { backgroundColor: colors.bgSoft }]}>
      {children}
    </Pressable>
  );
}
function IconLink({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={(s) => [{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }, (s as { hovered?: boolean }).hovered && { backgroundColor: colors.greenSoft }, disabled && { opacity: 0.25 }]}>
      <Feather name={icon} size={16} color={colors.green} />
    </Pressable>
  );
}
function Pill({ text, tone }: { text: string; tone: 'red' | 'amber' | 'gray' }) {
  const bg = tone === 'red' ? colors.redSoft : tone === 'amber' ? colors.amberSoft : colors.graySoft;
  const fg = tone === 'red' ? colors.redText : tone === 'amber' ? colors.amberText : colors.grayText;
  return <View style={{ paddingHorizontal: 8, height: 22, borderRadius: 11, backgroundColor: bg, justifyContent: 'center' }}><Text style={{ fontSize: 11, fontWeight: '800', color: fg }}>{text}</Text></View>;
}
function Todo({ icon, n, text, extra, onPress }: { icon: IconName; n: number; text: string; extra?: string; onPress: () => void }) {
  const quiet = n === 0;
  return (
    <Row onPress={onPress}>
      <View style={{ width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: quiet ? colors.bgSoft : colors.amberSoft }}>
        <Feather name={quiet ? 'check' : icon} size={16} color={quiet ? colors.muted : colors.amberText} />
      </View>
      <Text style={{ flex: 1, fontSize: 14, color: quiet ? colors.muted : colors.text }}>
        <Text style={{ fontWeight: '800' }}>{n}</Text> {text}{extra ? <Text style={{ color: colors.red, fontWeight: '700' }}> · {extra}</Text> : null}
      </Text>
      <Feather name="chevron-right" size={16} color={colors.gray} />
    </Row>
  );
}
function Count({ n, label }: { n: number; label: string }) {
  return (
    <View style={{ flex: 1, padding: 12, borderRadius: 10, backgroundColor: colors.bgSoft }}>
      <Text style={{ fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: colors.text }}>{n}</Text>
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.muted }}>{label}</Text>
    </View>
  );
}
function EmptyLine({ text }: { text: string }) {
  return <Text style={{ fontSize: 13, color: colors.muted, paddingVertical: 8 }}>{text}</Text>;
}

const styles = themed(() => StyleSheet.create({
  kpi: { flexGrow: 1, minWidth: 190, backgroundColor: colors.bg, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 6 },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: colors.muted, flexShrink: 1 },
  kpiValue: { fontSize: 30, fontWeight: '800', letterSpacing: -0.8, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 6, marginHorizontal: -6, borderRadius: 8 },
  rowTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  rowSub: { fontSize: 12, color: colors.muted },
  tHead: { flexDirection: 'row', gap: 10, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
  tRow: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 34, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  th: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase', color: colors.muted },
  td: { fontSize: 14, color: colors.text },
  num: { width: 90, textAlign: 'right' },
  dateBox: { width: 40, height: 40, borderRadius: 9, backgroundColor: colors.blueSoft, alignItems: 'center', justifyContent: 'center' },
  dateDay: { fontSize: 16, fontWeight: '800', color: colors.blueText, lineHeight: 18 },
  dateMonth: { fontSize: 10, fontWeight: '700', color: colors.blueText, textTransform: 'uppercase' },
}));
