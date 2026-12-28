// Calendario de mes grande (computadora y tablet), parecido al de Apple:
// el nombre de cada actividad adentro del día, y lo que dura varios días como una sola barra.
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { eventSpans, weekBars } from '@/lib/calSpans';
import { addDays, isoDate } from '@/lib/format';
import { tx, txList } from '@/lib/i18n';
import { colors, toneOf, type Tone } from '@/theme';
import type { Holiday } from '@/lib/holidays';
import type { ChurchEvent } from '@/types';

export type WeeklyLine = { key: string; dow: number; time: string; title: string; main?: boolean };

const MONTHS = txList(['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']);
const DOWS = txList(['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']);
const TONES: Tone[] = ['green', 'blue', 'amber', 'violet', 'teal', 'pink'];
const BAR_H = 20;
const TOP = 28;

// El color sale del nombre, no de cada actividad: lo que se repite (el estudio de las mujeres cada jueves,
// las partes de una conferencia "Conferencia de la familia: culto") queda siempre del mismo color.
export function colorKey(title: string): string {
  return title.split(/:| - | – /)[0].replace(/\(.*?\)/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
function toneFor(title: string): Tone {
  const k = colorKey(title);
  let h = 0;
  for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
  return TONES[h % TONES.length];
}
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function MonthCalendar({ events, weekly, onOpen, onDay, holidays }: {
  events: ChurchEvent[];
  holidays?: Map<string, Holiday>;
  weekly: WeeklyLine[];
  onOpen: (ev: ChurchEvent, date: string) => void;
  onDay?: (date: string) => void;
}) {
  const [ym, setYm] = useState(() => ({ y: new Date().getFullYear(), m: new Date().getMonth() }));
  const [showWeekly, setShowWeekly] = useState(true);
  const today = isoDate(new Date());
  const first = new Date(ym.y, ym.m, 1, 12);
  const gridStart = addDays(first, -((first.getDay() + 6) % 7));
  const lastOfMonth = new Date(ym.y, ym.m + 1, 0, 12);
  const weeks = Math.ceil((((first.getDay() + 6) % 7) + lastOfMonth.getDate()) / 7);
  const from = isoDate(gridStart);
  const to = isoDate(addDays(gridStart, weeks * 7 - 1));
  const spans = useMemo(() => eventSpans(events, from, to), [events, from, to]);
  const go = (n: number) => setYm((x) => { const d = new Date(x.y, x.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });

  return (
    <View style={{ backgroundColor: colors.bg, borderRadius: 16, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10 }}>
        <Text style={{ flex: 1, fontSize: 22, fontWeight: '900', color: colors.text }}>
          {MONTHS[ym.m].charAt(0).toUpperCase() + MONTHS[ym.m].slice(1)} <Text style={{ fontWeight: '400', color: colors.muted }}>{ym.y}</Text>
        </Text>
        <Pressable onPress={() => setShowWeekly((v) => !v)} accessibilityRole="switch" accessibilityState={{ checked: showWeekly }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 32, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: showWeekly ? colors.greenSoft : 'transparent' }}>
          <Feather name={showWeekly ? 'check-square' : 'square'} size={14} color={colors.text} />
          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>{tx('Lo de cada semana')}</Text>
        </Pressable>
        <Pressable onPress={() => go(-1)} accessibilityLabel={tx('Mes anterior')} style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border }}>
          <Feather name="chevron-left" size={18} color={colors.text} />
        </Pressable>
        <Pressable onPress={() => setYm({ y: new Date().getFullYear(), m: new Date().getMonth() })} style={{ paddingHorizontal: 12, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>{tx('Hoy')}</Text>
        </Pressable>
        <Pressable onPress={() => go(1)} accessibilityLabel={tx('Mes siguiente')} style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border }}>
          <Feather name="chevron-right" size={18} color={colors.text} />
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: colors.border }}>
        {DOWS.map((d, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'right', paddingRight: 8, paddingVertical: 6, fontSize: 12, fontWeight: '800', color: i >= 5 ? colors.muted : colors.text }}>{d}</Text>
        ))}
      </View>

      {Array.from({ length: weeks }, (_, w) => {
        const ws = addDays(gridStart, w * 7);
        const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
        const bars = weekBars(spans, isoDate(ws));
        const lanes = bars.reduce((n, b) => Math.max(n, b.lane + 1), 0);
        const perDay = days.map((d) => (showWeekly ? weekly.filter((x) => x.dow === d.getDay()) : []));
        const maxWeekly = perDay.reduce((n, l) => Math.max(n, l.length), 0);
        const height = Math.max(104, TOP + lanes * (BAR_H + 2) + maxWeekly * 17 + 10);
        return (
          <View key={w} style={{ height, flexDirection: 'row', borderTopWidth: 1, borderColor: colors.border }}>
            {days.map((d, i) => {
              const iso = isoDate(d);
              const inMonth = d.getMonth() === ym.m;
              const isToday = iso === today;
              const hol = holidays?.get(iso);
              return (
                <Pressable key={iso} onPress={() => onDay?.(iso)} accessibilityLabel={hol ? `${iso} · ${hol.name}` : iso}
                  style={{ flex: 1, borderLeftWidth: i ? 1 : 0, borderColor: colors.border, backgroundColor: hol || i >= 5 ? colors.bgSoft : 'transparent' }}>
                  {hol ? (
                    // Feriado: de fondo, en gris, para que se vea sin tapar lo de la iglesia.
                    <Text numberOfLines={2} style={{ position: "absolute", left: 6, top: 4, right: 34, fontSize: 10, lineHeight: 12, fontStyle: 'italic', color: colors.muted, opacity: inMonth ? 0.85 : 0.5 }}>
                      {hol.name}
                    </Text>
                  ) : null}
                  <View style={{ alignItems: 'flex-end', paddingTop: 4, paddingRight: 6 }}>
                    <View style={{ minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: isToday ? colors.red : 'transparent' }}>
                      <Text style={{ fontSize: 14, fontWeight: isToday ? '900' : '600', color: isToday ? '#FFF' : inMonth ? colors.text : colors.muted, opacity: inMonth || isToday ? 1 : 0.55 }}>
                        {d.getDate() === 1 ? `${MONTHS[d.getMonth()].slice(0, 3)} 1` : d.getDate()}
                      </Text>
                    </View>
                  </View>
                  <View style={{ position: 'absolute', left: 6, right: 4, top: TOP + lanes * (BAR_H + 2), gap: 1 }}>
                    {perDay[i].map((x) => (
                      <Text key={x.key} numberOfLines={1} style={{ fontSize: 11, color: colors.muted, opacity: inMonth ? 1 : 0.6 }}>
                        <Text style={{ fontWeight: '700' }}>{x.time}</Text> {x.title}
                      </Text>
                    ))}
                  </View>
                </Pressable>
              );
            })}
            {bars.map((b) => {
              const t = toneOf(toneFor(b.span.ev.title));
              const multi = b.span.end > b.span.start;
              const timed = !b.span.ev.all_day && !multi;
              return (
                <Pressable key={`${b.span.ev.id}-${b.span.start}-${w}`} onPress={() => onOpen(b.span.ev, b.span.start)} accessibilityRole="button" accessibilityLabel={b.span.ev.title}
                  style={{
                    position: 'absolute', top: TOP + b.lane * (BAR_H + 2), height: BAR_H,
                    left: `${(b.col / 7) * 100}%`, width: `${(b.len / 7) * 100}%`,
                    paddingLeft: b.contLeft ? 0 : 3, paddingRight: b.contRight ? 0 : 3,
                  }}>
                  <View style={{
                    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6,
                    backgroundColor: timed ? t.soft : t.solid,
                    borderTopLeftRadius: b.contLeft ? 0 : 5, borderBottomLeftRadius: b.contLeft ? 0 : 5,
                    borderTopRightRadius: b.contRight ? 0 : 5, borderBottomRightRadius: b.contRight ? 0 : 5,
                  }}>
                    {timed ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.solid }} /> : null}
                    <Text numberOfLines={1} style={{ flex: 1, fontSize: 12, fontWeight: '800', color: timed ? t.text : '#FFF' }}>
                      {b.contLeft ? '← ' : ''}{timed ? `${hhmm(b.span.startAt)} ` : ''}{b.span.ev.title}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}
