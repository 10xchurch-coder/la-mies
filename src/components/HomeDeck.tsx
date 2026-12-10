// Arriba de Iglesia: un mazo de tarjetas que se pasan con el dedo (y solas).
// Primero el versículo del día; a los 2 segundos pasa solo al primer anuncio (la feria…) y después sigue
// con las próximas actividades de la iglesia, una detrás de otra, en ronda. Con el dedo apoyado se queda quieto.
// Tocar una tarjeta abre ese evento en el calendario (o el devocional, en la del versículo).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { EventImage } from '@/components/EventImage';
import { listCancellations, listEvents, listServices } from '@/lib/api';
import { activityCards, announcementCards, cheer, isoLocal, type DeckCard } from '@/lib/homeDeck';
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

function DeckCardView({ c, width, height, now, first, onPress }: { c: DeckCard; width: number; height: number; now: Date; first: boolean; onPress: () => void }) {
  const key = c.ev.image_key || guessImageKey(c.title);
  const tag = c.kind === 'announcement' ? tx('Anuncio') : first ? tx('Próxima actividad') : tx('Esta semana');
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${tag}: ${c.title}. ${whenText(c, now)}`}>
      <EventImage ev={c.ev} width={width} height={height} radius={20}>
        <LinearGradient colors={['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.78)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
        <View style={{ position: 'absolute', left: 18, right: 18, bottom: 18, gap: 6 }}>
          <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: c.kind === 'announcement' ? '#F4B400' : 'rgba(255,255,255,0.92)' }}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: c.kind === 'announcement' ? '#3A2A00' : colors.greenText, letterSpacing: 0.5, textTransform: 'uppercase' }}>{tag}</Text>
          </View>
          <Text numberOfLines={2} style={{ fontSize: 26, lineHeight: 31, fontWeight: '800', color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } }}>{c.title}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Feather name="calendar" size={15} color="#FFFFFF" />
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 15, fontWeight: '700', color: '#FFFFFF' }}>{whenText(c, now)}{c.place ? ` · ${c.place}` : ''}</Text>
          </View>
          <Text numberOfLines={1} style={{ fontSize: 15, color: '#F1F5F2', fontStyle: 'italic' }}>{tx(cheer(key))}</Text>
        </View>
      </EventImage>
    </Pressable>
  );
}

export function HomeDeck({ verse, height, events = true }: { verse: React.ReactNode | null; height: number; /** La iglesia tiene el calendario prendido. */ events?: boolean }) {
  const router = useRouter();
  const [width, setWidth] = useState(0);
  const [cards, setCards] = useState<DeckCard[]>([]);
  const [now, setNow] = useState(() => new Date());
  const [page, setPage] = useState(0);
  const scroller = useRef<React.ElementRef<typeof ScrollView>>(null);
  const pageRef = useRef(0);
  const held = useRef(false);
  const resumeAt = useRef(0);
  const [active, setActive] = useState(false);

  // Se arma con el calendario; se vuelve a armar al volver a la pantalla (por si ya pasó una actividad).
  const load = useCallback(() => {
    const t = new Date();
    setNow(t);
    if (!events) { setCards([]); return; }
    Promise.all([listServices(), listEvents(), listCancellations(isoLocal(new Date(t.getTime() - 86400000)), isoLocal(new Date(t.getTime() + 16 * 86400000)))])
      .then(([s, e, offs]) => setCards([...announcementCards(e, offs, t), ...activityCards(s, e, offs, t)]))
      .catch(() => undefined);
  }, [events]);
  useFocusEffect(useCallback(() => {
    load();
    // Cada vez que se vuelve a Iglesia, empieza otra vez por el versículo.
    pageRef.current = 0;
    setPage(0);
    scroller.current?.scrollTo({ x: 0, animated: false });
    setActive(true);
    return () => setActive(false);
  }, [load]));

  const pages = (verse ? 1 : 0) + cards.length;
  const goTo = useCallback((i: number, animated = true) => {
    if (!width) return;
    pageRef.current = i;
    setPage(i);
    scroller.current?.scrollTo({ x: i * width, animated });
  }, [width]);

  // Pasa solo: el primero a los 2 segundos, después uno cada tanto, en ronda. Quieto mientras hay un dedo encima.
  useEffect(() => {
    if (!active || pages < 2 || !width) return;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const wait = pageRef.current === 0 && verse ? FIRST_MS : EACH_MS;
      t = setTimeout(() => {
        if (held.current || Date.now() < resumeAt.current) { tick(); return; }
        goTo(pageRef.current + 1 >= pages ? 0 : pageRef.current + 1);
        tick();
      }, wait);
    };
    tick();
    return () => clearTimeout(t);
  }, [active, pages, width, goTo, verse]);

  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    pageRef.current = i;
    setPage(i);
  };
  const hold = () => { held.current = true; };
  const release = () => { held.current = false; resumeAt.current = Date.now() + RESUME_MS; };

  const open = (c: DeckCard) => {
    if (c.eventId) router.push({ pathname: '/evento/[id]', params: { id: c.eventId, fecha: c.date } } as unknown as Href);
    else router.push('/eventos' as Href);
  };

  const list = useMemo(() => cards, [cards]);
  if (!verse && !list.length) return null;
  return (
    <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} style={{ gap: 8 }}>
      {width ? (
        <ScrollView ref={scroller} horizontal pagingEnabled showsHorizontalScrollIndicator={false} decelerationRate="fast"
          onMomentumScrollEnd={onEnd} onScrollBeginDrag={hold} onScrollEndDrag={release}
          onTouchStart={hold} onTouchEnd={release} onTouchCancel={release}
          style={{ width, height }} contentContainerStyle={{ height }}>
          {verse ? <View style={{ width, height }}>{verse}</View> : null}
          {list.map((c, i) => (
            <View key={c.key} style={{ width, height }}>
              <DeckCardView c={c} width={width} height={height} now={now} first={c.kind === 'activity' && list.findIndex((x) => x.kind === 'activity') === i} onPress={() => open(c)} />
            </View>
          ))}
        </ScrollView>
      ) : <View style={{ height }} />}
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
