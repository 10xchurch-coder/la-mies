import { WEB_URL } from '@/lib/share';
import { joinMessage } from '@/lib/alta';
// Panel del pastor: totales por salida / semana / mes, hermanos, código de la iglesia.
import { hasRole } from '@/lib/perms';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Empty, Loading, RowLink, SectionTitle, Segmented, Stat } from '@/components/ui';
import { churchReport, panelDetail } from '@/lib/api';
import { METRIC_LABEL, countContacts, countOutings, panelItems, rankMembers, type PanelDetail, type PanelItem, type PanelMetric } from '@/lib/outings';
import { supabase, errorMessage } from '@/lib/supabase';
import { fmtDay, fmtDistance, fmtMinutes, fmtRelativeDay, fmtTime } from '@/lib/format';
import { useAuth } from '@/store/auth';
import { colors, themed } from '@/theme';
import type { ChurchReport } from '@/types';
import { tx, txLocale } from '@/lib/i18n';

type Period = 'last' | 'week' | 'month';

function range(period: Period, lastStart?: string, lastEnd?: string | null): { from: Date; to: Date; label: string } {
  const now = new Date();
  if (period === 'week') {
    const from = new Date(now);
    const day = (now.getDay() + 6) % 7; // lunes = 0
    from.setDate(now.getDate() - day);
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(from.getDate() + 7);
    return { from, to, label: tx('Semana del {fmtDay}', { fmtDay: fmtDay(from) }) };
  }
  if (period === 'month') {
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    const to = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return { from, to, label: from.toLocaleDateString(txLocale(), { month: 'long', year: 'numeric' }) };
  }
  if (lastStart) {
    const from = new Date(lastStart);
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(from.getDate() + 1);
    return { from, to, label: tx('Última salida · {fmtRelativeDay}', { fmtRelativeDay: fmtRelativeDay(lastStart) }) };
  }
  const from = new Date(now);
  from.setHours(0, 0, 0, 0);
  const to = new Date(from);
  to.setDate(from.getDate() + 1);
  return { from, to, label: tx('Hoy') };
}

export default function Panel() {
  const router = useRouter();
  const { profile, church, refreshProfile } = useAuth();
  const [period, setPeriod] = useState<Period>('week');
  const [report, setReport] = useState<ChurchReport | null | undefined>(undefined);
  const [label, setLabel] = useState('');
  const [lastSession, setLastSession] = useState<string | undefined>();
  const [detail, setDetail] = useState<PanelDetail | null>(null);
  // Qué lista está abierta: la de un número de arriba (sin user) o la de un hermano.
  const [open, setOpen] = useState<{ metric: PanelMetric; user?: string } | null>(null);
  // La tabla de hermanos muestra solo a los que hicieron algo en el período; el resto queda a un toque.
  const [showIdle, setShowIdle] = useState(false);

  const load = useCallback(async () => {
    try {
      let ls = lastSession;
      if (period === 'last' && !ls) {
        const { data } = await supabase.from('sessions').select('started_at').order('started_at', { ascending: false }).limit(1).maybeSingle();
        ls = (data as { started_at: string } | null)?.started_at;
        setLastSession(ls);
      }
      const r = range(period, ls);
      setLabel(r.label);
      setOpen(null);
      setDetail(null);
      setReport(await churchReport(r.from, r.to));
      panelDetail(r.from, r.to).then(setDetail).catch(() => setDetail(null));
    } catch {
      setReport(null);
    }
  }, [period, lastSession]);

  useEffect(() => {
    load();
  }, [load]);

  // El código de la iglesia no viaja con los datos que leen todos: solo lo pide quien administra.
  const [joinCode, setJoinCode] = useState<string | null>(null);
  useEffect(() => {
    if (profile?.role !== 'admin') return;
    supabase.rpc('church_join_code').then(({ data }) => setJoinCode(typeof data === 'string' ? data : null));
  }, [profile?.role]);

  const rotate = () => {
    Alert.alert(tx('Nuevo código'), tx('El código actual deja de funcionar. Los que ya están adentro no se ven afectados.'), [
      { text: tx('Cancelar'), style: 'cancel' },
      {
        text: tx('Generar'),
        onPress: async () => {
          const { data, error } = await supabase.rpc('rotate_join_code');
          if (error) Alert.alert(tx('No se pudo'), errorMessage(error));
          else { setJoinCode(typeof data === 'string' ? data : null); refreshProfile(); }
        },
      },
    ]);
  };

  const shareCode = () => {
    if (!church || !joinCode) return;
    Share.share({ message: joinMessage({ church: church.name, code: joinCode, webUrl: WEB_URL }) });
  };

  const t = report?.totals;
  const names = useMemo(() => new Map((report?.members ?? []).map((m) => [m.user_id, m.display_name])), [report]);
  const contactsBy = useMemo(() => {
    const by = new Map<string, number>();
    if (detail) for (const i of panelItems('contacts', detail)) if (i.user_id) by.set(i.user_id, (by.get(i.user_id) ?? 0) + 1);
    return by;
  }, [detail]);
  const ranked = useMemo(() => rankMembers(report?.members ?? [], contactsBy), [report, contactsBy]);
  const activeMembers = useMemo(() => ranked.filter((m) => m.sessions + m.contacts + m.presentations + m.promises > 0), [ranked]);
  const idleCount = ranked.length - activeMembers.length;
  const shownMembers = showIdle ? ranked : activeMembers;
  const toggle = (metric: PanelMetric, user?: string) => setOpen((o) => (o && o.metric === metric && o.user === user ? null : { metric, user }));
  const isOpen = (metric: PanelMetric) => !!open && !open.user && open.metric === metric;
  const list = (metric: PanelMetric, user?: string) => (
    <DetailList
      title={`${METRIC_LABEL[metric]}${user ? tx(' de {get}', { get: names.get(user) ?? '' }) : ''}`}
      items={detail ? panelItems(metric, detail, user) : null}
      names={names}
      showWho={!user}
      onClose={() => setOpen(null)}
      onOpen={(id) => router.push({ pathname: '/contacto/[id]', params: { id } })}
    />
  );

  if (!profile || (!hasRole(profile, 'admin') && !hasRole(profile, 'captain'))) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Header title={tx('Panel')} back />
        <Empty icon="lock" title={tx('Solo para administradores y capitanes')} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Panel del pastor')} subtitle={church?.name ?? ''} back />
      <Screen>
        <Card style={{ padding: 0 }}>
          <RowLink title={tx('Evangelismo en vivo')} subtitle={tx('Quién está saliendo ahora, por dónde va y cómo viene el día')} icon="radio" onPress={() => router.push('/equipo')} />
        </Card>
        <Segmented options={[{ value: 'last', label: tx('Última salida') }, { value: 'week', label: tx('Semana') }, { value: 'month', label: tx('Mes') }]} value={period} onChange={setPeriod} />
        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.muted }}>{label}</Text>
        {report === undefined ? (
          <Loading />
        ) : !report || !t ? (
          <Empty icon="bar-chart-2" title={tx('Sin datos para este período')} />
        ) : (
          <>
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Stat value={detail ? panelItems('contacts', detail).length : countContacts(report.sessions)} label={tx('Contactos')} onPress={() => toggle('contacts')} active={isOpen('contacts')} />
                <Stat value={t.presentations} label={tx('Presentaciones')} tone="green" onPress={() => toggle('presentations')} active={isOpen('presentations')} />
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Stat value={t.promises} label={tx('Prometieron venir a la iglesia')} tone="amber" onPress={() => toggle('promises')} active={isOpen('promises')} />
                <Stat value={detail ? detail.came.length : t.came} label={tx('Visitaron la iglesia')} tone="blue" onPress={() => toggle('came')} active={isOpen('came')} />
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Stat value={t.discipleship} label={tx('Discipulado')} onPress={() => toggle('discipleship')} active={isOpen('discipleship')} />
                <Stat value={t.baptisms} label={tx('Bautismos')} onPress={() => toggle('baptisms')} active={isOpen('baptisms')} />
                <Stat value={fmtMinutes(t.minutes)} label={tx('En la calle')} />
                <Stat value={t.members} label={tx('Hermanos')} onPress={() => router.push('/salieron' as never)} />
              </View>
              {(() => {
                const outings = countOutings(report.sessions);
                const houses = detail ? panelItems('contacts', detail).length : countContacts(report.sessions);
                return (
                  <Text style={{ fontSize: 12, color: colors.muted }}>
                    {tx('{outings} {pl} · {fmtDistance} caminados · {blocks} cuadras · {houses} {pl2}', { outings, pl: outings === 1 ? tx('salida') : tx('salidas'), fmtDistance: fmtDistance(Number(t.km) * 1000), blocks: t.blocks, houses, pl2: houses === 1 ? tx('casa') : tx('casas') })}
                  </Text>
                );
              })()}
              <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Tocá un número para ver quiénes son y quién los cargó.')}</Text>
              <Button title={tx('Marcar quiénes salieron a evangelizar')} variant="outline" small icon="user-check" onPress={() => router.push('/salieron' as never)} />
            </View>

            {open && !open.user ? list(open.metric) : null}

            {t.pending_pickups > 0 ? (
              <Pressable onPress={() => router.push('/personas')} accessibilityRole="button" style={styles.pending}>
                <Text style={{ fontSize: 26, fontWeight: '800', color: colors.amberText }}>{t.pending_pickups}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: colors.amberText }}>{tx('Prometieron venir y todavía no vinieron')}</Text>
                  <Text style={{ fontSize: 12, color: colors.amberText }}>{tx('Asignar a un capitán antes del sábado')}</Text>
                </View>
                <Feather name="chevron-right" size={20} color={colors.amberText} />
              </Pressable>
            ) : null}

            <SectionTitle>{tx('Hermanos en este período')}</SectionTitle>
            <Card style={{ padding: 0 }}>
              <View style={[styles.tr, { borderBottomColor: colors.border }]}>
                <Text style={[styles.th, { flex: 1.6 }]}>{tx('Nombre')}</Text>
                <Text style={styles.th}>{tx('Salidas')}</Text>
                <Text style={styles.th}>{tx('Contac.')}</Text>
                <Text style={styles.th}>{tx('Present.')}</Text>
                <Text style={styles.th}>{tx('Promesas')}</Text>
                <Text style={[styles.th, { textAlign: 'right' }]}>{tx('Última')}</Text>
              </View>
              {!shownMembers.length ? <Text style={{ padding: 14, color: colors.muted, fontSize: 13 }}>{tx('Nadie salió ni anotó contactos en este período.')}</Text> : null}
              {shownMembers.map((m, i) => {
                const num = (metric: PanelMetric, n: number) => {
                  const on = !!open && open.user === m.user_id && open.metric === metric;
                  return (
                    <Pressable accessibilityRole="button" accessibilityLabel={tx('{METRIC_LABEL} de {display_name}: {n}. Ver la lista', { METRIC_LABEL: METRIC_LABEL[metric], display_name: m.display_name, n })} disabled={!n} onPress={() => toggle(metric, m.user_id)} hitSlop={6} style={{ flex: 1, alignItems: 'center' }}>
                      <Text style={[styles.num, n > 0 && { color: colors.green, fontWeight: '800', textDecorationLine: 'underline' }, on && { backgroundColor: colors.greenSoft }]}>{n}</Text>
                    </Pressable>
                  );
                };
                return (
                  <View key={m.user_id} style={[{ borderBottomWidth: 1, borderBottomColor: colors.border }, i === shownMembers.length - 1 && !idleCount && { borderBottomWidth: 0 }]}>
                    <View style={[styles.tr, { borderBottomWidth: 0 }]}>
                      <Pressable style={{ flex: 1.6 }} accessibilityRole="button" onPress={() => profile.role === 'admin' && router.push({ pathname: '/admin/miembro', params: { id: m.user_id } })}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }} numberOfLines={1}>{m.display_name}</Text>
                      </Pressable>
                      <Text style={styles.td}>{m.sessions}</Text>
                      {num('contacts', m.contacts)}
                      {num('presentations', m.presentations)}
                      {num('promises', m.promises)}
                      <Text style={[styles.td, { textAlign: 'right', color: m.last_session && fmtRelativeDay(m.last_session) === tx('hoy') ? colors.greenText : colors.muted }]}>{m.last_session ? fmtRelativeDay(m.last_session) : '—'}</Text>
                    </View>
                    {open && open.user === m.user_id ? <View style={{ paddingHorizontal: 8, paddingBottom: 10 }}>{list(open.metric, m.user_id)}</View> : null}
                  </View>
                );
              })}
              {idleCount ? (
                <Pressable accessibilityRole="button" onPress={() => setShowIdle((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 12 }}>
                  <Feather name={showIdle ? 'chevron-up' : 'chevron-down'} size={16} color={colors.green} />
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.green }}>
                    {showIdle ? tx('Mostrar solo a los que tuvieron actividad') : tx('Ver a los demás ({n} sin actividad en este período)', { n: idleCount })}
                  </Text>
                </Pressable>
              ) : null}
            </Card>

            <SectionTitle>{tx('Salidas')}</SectionTitle>
            <Card style={{ padding: 0 }}>
              {report.sessions.length ? (
                report.sessions.slice(0, 20).map((s, i) => (
                  <View key={s.id} style={[styles.tr, { paddingVertical: 10 }, i === Math.min(20, report.sessions.length) - 1 && { borderBottomWidth: 0 }]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{s.display_name} · {fmtDay(s.started_at)} {fmtTime(s.started_at)}{s.ended_at ? ` a ${fmtTime(s.ended_at)}` : tx(' (en curso)')}</Text>
                      <Text style={{ fontSize: 12, color: colors.muted }}>
                        {tx('{fmtDistance} · {blocks} cuadras · {presentations} present. · {promises} promesas{pl}{pl2}', { fmtDistance: fmtDistance(s.distance_m), blocks: s.blocks, presentations: s.presentations, promises: s.promises, pl: s.auto_stopped ? tx(' · cortada sola') : '', pl2: s.trimmed_at ? tx(' · recortada') : '' })}
                      </Text>
                    </View>
                  </View>
                ))
              ) : (
                <Text style={{ padding: 14, color: colors.muted, fontSize: 13 }}>{tx('No hubo salidas en este período.')}</Text>
              )}
            </Card>
          </>
        )}

        {profile.role === 'admin' && church ? (
          <>
            <SectionTitle>{tx('Código de la iglesia')}</SectionTitle>
            <Card style={{ gap: 10 }}>
              <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Con este código los hermanos crean su cuenta y entran a tu iglesia. Si se filtra, generá uno nuevo.')}</Text>
              <Text style={{ fontSize: 28, fontWeight: '800', letterSpacing: 2, textAlign: 'center', color: colors.green }}>{joinCode ?? '…'}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title={tx('Invitar con QR')} small icon="maximize" onPress={() => router.push('/admin/cartel' as never)} style={{ flex: 1 }} />
                <Button title={tx('Compartir')} variant="outline" small icon="share-2" onPress={shareCode} style={{ flex: 1 }} />
                <Button title={tx('Nuevo código')} variant="ghost" small icon="refresh-cw" onPress={rotate} style={{ flex: 1 }} />
              </View>
            </Card>
            <Card style={{ padding: 0 }}>
              <RowLink title={tx('Hermanos y roles')} subtitle={tx('Nombrar capitanes y administradores, armar grupos')} icon="users" onPress={() => router.push('/admin/miembros')} />
            </Card>
          </>
        ) : null}
      </Screen>
    </View>
  );
}

/** La lista detrás de un número: cada persona, quién la cargó y cuándo. Se toca para abrir su ficha. */
function DetailList({ title, items, names, showWho, onClose, onOpen }: { title: string; items: PanelItem[] | null; names: Map<string, string>; showWho: boolean; onClose: () => void; onOpen: (id: string) => void }) {
  return (
    <View style={styles.detail}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6 }}>
        <Text style={{ flex: 1, fontSize: 14, fontWeight: '800', color: colors.text }}>{title}{items ? ` · ${items.length}` : ''}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={tx('Cerrar la lista')} onPress={onClose} hitSlop={10}><Feather name="x" size={18} color={colors.muted} /></Pressable>
      </View>
      {items === null ? (
        <Text style={{ padding: 12, fontSize: 13, color: colors.muted }}>{tx('Cargando…')}</Text>
      ) : items.length === 0 ? (
        <Text style={{ padding: 12, fontSize: 13, color: colors.muted }}>{tx('No hay nadie para mostrar en este período.')}</Text>
      ) : (
        items.map((it) => (
          <Pressable key={it.key} accessibilityRole="link" onPress={() => onOpen(it.contact_id)} style={styles.detailRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }} numberOfLines={1}>{it.name}</Text>
              <Text style={{ fontSize: 12, color: colors.muted }} numberOfLines={1}>
                {showWho ? `${it.user_id && names.get(it.user_id) ? tx('Lo cargó {get}', { get: names.get(it.user_id) }) : tx('No se sabe quién lo cargó')} · ` : ''}{fmtDay(it.when.length === 10 ? `${it.when}T12:00:00` : it.when)}
              </Text>
            </View>
            <Feather name="chevron-right" size={16} color={colors.gray} />
          </Pressable>
        ))
      )}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  pending: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: colors.amberSoft },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.border },
  th: { flex: 1, fontSize: 10, fontWeight: '700', color: colors.muted, textAlign: 'center' },
  td: { flex: 1, fontSize: 13, color: colors.text, textAlign: 'center' },
  detail: { borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, overflow: 'hidden' },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.border },
  num: { fontSize: 13, color: colors.text, textAlign: 'center', minWidth: 28, paddingVertical: 2, paddingHorizontal: 6, borderRadius: 6 },
}));
