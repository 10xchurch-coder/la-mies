// Arriba de Iglesia: un mazo de tarjetas que se pasan con el dedo (y solas).
// Primero el versículo del día; a los 2 segundos pasa solo al primer anuncio (la feria…) y después sigue
// con las próximas actividades de la iglesia, una detrás de otra, en ronda. Con el dedo apoyado se queda quieto.
// Tocar una tarjeta abre ese evento en el calendario (o el devocional, en la del versículo).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { EventImage } from '@/components/EventImage';
import { listCancellations, listEvents, listServices } from '@/lib/api';
import { announcementCards, cheer, customCards, isoLocal, weekCard, type DeckCard, type HomeCardRow } from '@/lib/homeDeck';
import { cameFromTab } from '@/lib/navTrail';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import { guessImageKey } from '@/lib/eventImages';
import { dayName, fmtDay, fmtTime } from '@/lib/format';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

/** El versículo se ve 2 segundos; las demás tarjetas, este tiempo cada una. */
const FIRST_MS = 2000;
const EACH_MS = 4000;
/** Después de soltar el dedo, espera un poco antes de seguir pasando solo. */
const RESUME_MS = 5000;

function whenText(c: DeckCard, now: Date): string {
  const today = isoLocal(now);
  const tomorrow = isoLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const hour = c.allDay ? '' : ` · ${fmtTime(c.start)}`;
  if (c.kind === 'announcement' && c.lastDay !== c.date) {
    if (c.date <= today) return tx('Hasta el {day}', { day: fmtDay(new Date(`${c.lastDay}T12:00:00`)) });
    return tx('Del {a} al {b}', { a: fmtDay(new Date(`${c.date}T12:00:00`)), b: fmtDay(new Date(`${c.lastDay}T12:00:00`)) });
  }
  if (c.date === today) return `${tx('Hoy')}${hour}`;
  if (c.date === tomorrow) return `${tx('Mañana')}${hour}`;
  const inWeek = c.start.getTime() - now.getTime() < 6 * 86400000;
  const day = inWeek ? dayName(c.start.getDay()) : fmtDay(c.start);
  return `${day.charAt(0).toUpperCase()}${day.slice(1)}${hour}`;
}

/** La tarjeta con todo lo de la semana: la lista con día y hora, lo más próximo resaltado. */
function WeekCardView({ c, width, height, now, onPress }: { c: DeckCard; width: number; height: number; now: Date; onPress: () => void }) {
  const items = (c.items ?? []).slice(0, 7);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${tx('Esta semana en la iglesia')}: ${items.map((i) => `${i.title}, ${whenOf(i.date, i.start, i.allDay, now)}`).join('. ')}`}>
      <EventImage ev={c.ev} width={width} height={height} radius={20}>
        <LinearGradient colors={['rgba(0,0,0,0.55)', 'rgba(0,0,0,0.7)', 'rgba(0,0,0,0.85)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
        <View style={{ position: 'absolute', left: 18, right: 18, top: 16, bottom: 14, gap: 8 }}>
          <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.92)' }}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: colors.greenText, letterSpacing: 0.5, textTransform: 'uppercase' }}>{tx('Cada semana')}</Text>
          </View>
          <Text style={{ fontSize: 22, fontWeight: '800', color: '#FFFFFF' }}>{tx('Esta semana en la iglesia')}</Text>
          <View style={{ gap: 6, marginTop: 2 }}>
            {items.map((i, k) => (
              <View key={`${i.title}-${i.date}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4, paddingHorizontal: k === 0 ? 10 : 0, borderRadius: 10, backgroundColor: k === 0 ? 'rgba(255,255,255,0.16)' : 'transparent' }}>
                <Text style={{ width: 118, fontSize: 14, fontWeight: '800', color: k === 0 ? '#FFD54A' : '#E8EDE9' }} numberOfLines={1}>{whenOf(i.date, i.start, i.allDay, now)}</Text>
                <Text style={{ flex: 1, fontSize: 15, fontWeight: k === 0 ? '800' : '600', color: '#FFFFFF' }} numberOfLines={1}>{i.title}</Text>
              </View>
            ))}
          </View>
        </View>
      </EventImage>
    </Pressable>
  );
}

function whenOf(date: string, start: Date, allDay: boolean, now: Date): string {
  const today = isoLocal(now);
  const tomorrow = isoLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const hour = allDay ? '' : ` ${fmtTime(start)}`;
  if (date === today) return `${tx('Hoy')}${hour}`;
  if (date === tomorrow) return `${tx('Mañana')}${hour}`;
  const d = dayName(start.getDay());
  return `${d.charAt(0).toUpperCase()}${d.slice(1)}${hour}`;
}

function DeckCardView({ c, width, height, now, first, onPress }: { c: DeckCard; width: number; height: number; now: Date; first: boolean; onPress: () => void }) {
  if (c.kind === 'week') return <WeekCardView c={c} width={width} height={height} now={now} onPress={onPress} />;
  const key = c.ev.image_key || guessImageKey(c.title);
  const tag = c.kind === 'announcement' || c.kind === 'custom' ? tx('Anuncio') : first ? tx('Próxima actividad') : tx('Esta semana');
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${tag}: ${c.title}. ${whenText(c, now)}`}>
      <EventImage ev={c.ev} width={width} height={height} radius={20}>
        <LinearGradient colors={['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.78)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
        <View style={{ position: 'absolute', left: 18, right: 18, bottom: 18, gap: 6 }}>
          <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: c.kind === 'announcement' ? '#F4B400' : 'rgba(255,255,255,0.92)' }}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: c.kind === 'announcement' ? '#3A2A00' : colors.greenText, letterSpacing: 0.5, textTransform: 'uppercase' }}>{tag}</Text>
          </View>
          <Text numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 26, lineHeight: 31, fontWeight: '800', color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } }}>{c.title}</Text>
          {c.kind !== 'custom' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Feather name="calendar" size={15} color="#FFFFFF" />
              <Text numberOfLines={1} style={{ flex: 1, fontSize: 15, fontWeight: '700', color: '#FFFFFF' }}>{whenText(c, now)}{c.place ? ` · ${c.place}` : ''}</Text>
            </View>
          ) : null}
          <Text numberOfLines={c.kind === 'custom' ? 3 : 1} style={{ fontSize: 15, color: '#F1F5F2', fontStyle: c.kind === 'custom' ? 'normal' : 'italic', lineHeight: 20 }}>{c.kind === 'custom' ? (c.body ?? '') : tx(cheer(key))}</Text>
        </View>
      </EventImage>
    </Pressable>
  );
}

/** Cuánto se asoman las cartas de atrás (abajo), para que se vea que es un mazo. */
const FAN = 22;
/** Al tirar para la derecha (volver), la carta anterior entra desde la izquierda: llega a su lugar cuando el dedo corrió esto. */
const BACK = 1.1;

export function HomeDeck({ verse, height, events = true }: { verse: React.ReactNode | null; height: number; /** La iglesia tiene el calendario prendido. */ events?: boolean }) {
  const router = useRouter();
  const { church } = useAuth();
  const hiddenRef = useRef<string[]>([]);
  hiddenRef.current = ((church as unknown as { home_hidden?: string[] } | null)?.home_hidden) ?? [];
  const [width, setWidth] = useState(0);
  const [cards, setCards] = useState<DeckCard[]>([]);
  const [now, setNow] = useState(() => new Date());
  const [page, setPage] = useState(0);
  const pageRef = useRef(0);
  const held = useRef(false);
  const resumeAt = useRef(0);
  const busy = useRef(false);
  const [active, setActive] = useState(false);
  // Cuánto se corrió la carta de arriba con el dedo (o al irse sola).
  const dragRef = useRef(new Animated.Value(0));
  // Cada carta nueva arriba usa su propio valor: así la que se fue no vuelve a aparecer en el medio ni un instante.
  const fresh = () => { dragRef.current = new Animated.Value(0); };

  // Se arma con el calendario; se vuelve a armar al volver a la pantalla (por si ya pasó una actividad).
  const lastLoad = useRef({ at: 0, day: '' });
  const load = useCallback(() => {
    const t = new Date();
    setNow(t);
    if (!events) { setCards([]); return; }
    // Saltar de pestaña en pestaña no vuelve a pedir el calendario (como mucho cada 20 segundos).
    // Si se vuelve de una pantalla abierta encima (donde se pudo cambiar una tarjeta o un evento), sí se pide.
    const day = isoLocal(t);
    if (cameFromTab('/iglesia') && lastLoad.current.day === day && t.getTime() - lastLoad.current.at < 20_000) return;
    lastLoad.current = { at: t.getTime(), day };
    // Las tarjetas propias de la iglesia (si todavía no existe la tabla, no pasa nada).
    const own = supabase.from('home_cards').select('id, title, body, image_key, photo_path, event_id, starts_on, ends_on, sort_order, active')
      .then(({ data }) => (data ?? []) as HomeCardRow[], () => [] as HomeCardRow[]);
    Promise.all([listServices(), listEvents(), listCancellations(isoLocal(new Date(t.getTime() - 86400000)), isoLocal(new Date(t.getTime() + 16 * 86400000))), own])
      .then(([s, e, offs, rows]) => {
        const hidden = new Set(hiddenRef.current);
        // Orden: (versículo) → los eventos especiales de esta semana → tus tarjetas → lo de todas las semanas.
        const own = customCards(rows, t);
        // Si una tarjeta propia ya habla de un evento, ese evento no sale dos veces.
        const ownEvents = new Set(own.map((c) => c.eventId).filter(Boolean));
        const ann = announcementCards(e, offs, t, 7).filter((c) => !c.eventId || (!hidden.has(`evento:${c.eventId}`) && !ownEvents.has(c.eventId)));
        const week = hidden.has('semana') ? null : weekCard(s, e, offs, t);
        setCards([...ann, ...own, ...(week ? [week] : [])]);
      })
      .catch(() => undefined);
  }, [events]);
  useFocusEffect(useCallback(() => {
    load();
    // Cada vez que se vuelve a Iglesia, empieza otra vez por el versículo.
    fresh();
    pageRef.current = 0;
    setPage(0);
    setActive(true);
    return () => setActive(false);
  }, [load]));

  const pages = (verse ? 1 : 0) + cards.length;
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const widthRef = useRef(width);
  widthRef.current = width;

  const setTop = (i: number) => { pageRef.current = i; setPage(i); };
  /** La carta de arriba sale volando para un costado y la de atrás pasa adelante. */
  const fly = useCallback((to: number, ms: number, easing?: (v: number) => number, step: 1 | -1 = 1) => {
    busy.current = true;
    Animated.timing(dragRef.current, { toValue: to, duration: ms, easing, useNativeDriver: true }).start(() => {
      fresh();
      setTop((pageRef.current + step + pagesRef.current) % pagesRef.current);
      busy.current = false;
    });
  }, []);
  const next = useCallback(() => {
    const w = widthRef.current;
    if (pagesRef.current < 2 || !w || busy.current) return;
    fly(-w * 1.25, 420, Easing.in(Easing.quad));
  }, [fly]);
  const goTo = (i: number) => { if (i === pageRef.current || busy.current) return; fresh(); setTop(i); };

  // Pasa solo: el primero a los 2 segundos, después uno cada tanto, en ronda. Quieto mientras hay un dedo encima.
  useEffect(() => {
    if (!active || pages < 2 || !width) return;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const wait = pageRef.current === 0 && verse ? FIRST_MS : EACH_MS;
      t = setTimeout(() => {
        if (held.current || Date.now() < resumeAt.current) { tick(); return; }
        next();
        tick();
      }, wait);
    };
    tick();
    return () => clearTimeout(t);
  }, [active, pages, width, next, verse]);

  const hold = () => { held.current = true; };
  const release = () => { held.current = false; resumeAt.current = Date.now() + RESUME_MS; };

  // Arrastrar la carta de arriba: se inclina y sigue al dedo; si se la tira lejos, se va.
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => !busy.current && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { held.current = true; },
    onPanResponderMove: (_e, g) => dragRef.current.setValue(g.dx),
    onPanResponderRelease: (_e, g) => {
      const w = widthRef.current || 1;
      release();
      if (g.dx < -w * 0.28 || g.vx < -0.6) fly(-w * 1.25, 220);
      else if (g.dx > w * 0.28 || g.vx > 0.6) fly(w * BACK, 240, undefined, -1);
      else Animated.spring(dragRef.current, { toValue: 0, friction: 6, tension: 80, useNativeDriver: true }).start();
    },
    onPanResponderTerminate: () => { release(); Animated.spring(dragRef.current, { toValue: 0, useNativeDriver: true }).start(); },
  }), [fly]);

  const open = (c: DeckCard) => {
    if (c.eventId) router.push({ pathname: '/evento/[id]', params: c.kind === 'custom' ? { id: c.eventId } : { id: c.eventId, fecha: c.date } } as unknown as Href);
    else if (c.kind !== 'custom') router.push('/eventos' as Href);
  };

  if (!verse && !cards.length) return null;
  const firstActivity = cards.findIndex((x) => x.kind === 'activity');
  const face = (i: number) => {
    if (verse && i === 0) return verse;
    const ci = i - (verse ? 1 : 0);
    const c = cards[ci];
    return c ? <DeckCardView c={c} width={width} height={height} now={now} first={ci === firstActivity} onPress={() => open(c)} /> : null;
  };

  // Se dibujan 3 cartas: la de arriba y dos asomando atrás (giradas un poquito, como un mazo abierto).
  const depthCount = Math.min(3, pages);
  const w = width || 1;
  const drag = dragRef.current;
  // Solo al tirar para la izquierda (siguiente) la de atrás avanza.
  const pull = drag.interpolate({ inputRange: [-w, 0, w], outputRange: [1, 0, 0], extrapolate: 'clamp' });
  const layers = Array.from({ length: depthCount }, (_, d) => d).reverse().map((d) => {
    const i = (page + d) % Math.max(pages, 1);
    if (d === 0) {
      const rotate = drag.interpolate({ inputRange: [-w, 0, w], outputRange: ['-14deg', '0deg', '0deg'] });
      const lift = drag.interpolate({ inputRange: [-w, 0, w], outputRange: [-18, 0, 0] });
      const tx = drag.interpolate({ inputRange: [-w, 0, w], outputRange: [-w, 0, 0] });
      // Al volver, la de arriba se achica un poco y baja, como si pasara a estar atrás.
      const back = drag.interpolate({ inputRange: [0, w * BACK], outputRange: [1, 0.95], extrapolate: 'clamp' });
      return (
        <Animated.View key={`card-${i}`} {...pan.panHandlers}
          style={[shadow, { position: 'absolute', left: 0, top: 0, width, height, zIndex: 10, transform: [{ translateX: tx }, { translateY: lift }, { rotate }, { scale: back }] }]}>
          <View style={{ flex: 1, borderRadius: 20, overflow: 'hidden' }}>{face(i)}</View>
        </Animated.View>
      );
    }
    // Las de atrás: más chicas, más abajo y giradas; al tirar la de arriba, la siguiente avanza a su lugar.
    const side = d % 2 ? 1 : -1;
    const scale = pull.interpolate({ inputRange: [0, 1], outputRange: [1 - d * 0.05, 1 - (d - 1) * 0.05] });
    const ty = pull.interpolate({ inputRange: [0, 1], outputRange: [d * (FAN / 2), (d - 1) * (FAN / 2)] });
    const rot = pull.interpolate({ inputRange: [0, 1], outputRange: [`${side * d * 2.2}deg`, `${side * (d - 1) * 2.2}deg`] });
    return (
      <Animated.View key={`card-${i}`} pointerEvents="none"
        style={[shadow, { position: 'absolute', left: 0, top: 0, width, height, zIndex: 10 - d, opacity: d > 1 ? 0.85 : 1, transform: [{ translateY: ty }, { rotate: rot }, { scale }] }]}>
        <View style={{ flex: 1, borderRadius: 20, overflow: 'hidden' }}>{face(i)}</View>
      </Animated.View>
    );
  });

  // La carta anterior: escondida a la izquierda; al tirar para la derecha entra inclinada y se pone arriba.
  const prevI = (page - 1 + pages) % Math.max(pages, 1);
  const prevLayer = pages > 1 ? (
    <Animated.View key={`prev-${prevI}`} pointerEvents="none"
      style={[shadow, { position: 'absolute', left: 0, top: 0, width, height, zIndex: 20,
        opacity: drag.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [
          { translateX: drag.interpolate({ inputRange: [0, w * BACK], outputRange: [-w * BACK, 0], extrapolate: 'clamp' }) },
          { translateY: drag.interpolate({ inputRange: [0, w * BACK], outputRange: [-18, 0], extrapolate: 'clamp' }) },
          { rotate: drag.interpolate({ inputRange: [0, w * BACK], outputRange: ['-14deg', '0deg'], extrapolate: 'clamp' }) },
        ] }]}>
      <View style={{ flex: 1, borderRadius: 20, overflow: 'hidden' }}>{face(prevI)}</View>
    </Animated.View>
  ) : null;

  return (
    <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} style={{ gap: 8 }}>
      {width ? (
        <View onTouchStart={hold} onTouchEnd={release} onTouchCancel={release} style={{ width, height: height + FAN }}>
          {layers}
          {prevLayer}
        </View>
      ) : <View style={{ height: height + FAN }} />}
      {pages > 1 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }} accessibilityElementsHidden>
          {Array.from({ length: pages }, (_, i) => (
            <Pressable key={i} onPress={() => { release(); goTo(i); }} hitSlop={6}
              style={{ width: i === page ? 18 : 7, height: 7, borderRadius: 4, backgroundColor: i === page ? colors.green : colors.border }} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 5, borderRadius: 20, backgroundColor: '#1F2A24' };
