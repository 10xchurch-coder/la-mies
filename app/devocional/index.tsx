// El devocional del día a pantalla completa, como en la app de la Biblia.
// Se pasa con el dedo: versículo → frase → lectura de hoy → devocional completo (lectura + estudio + oración).
// Abajo: compartir (la diapositiva como imagen), comentarios del día (un chat de 24 horas para la iglesia),
// corazón y días anteriores (hasta 31 días). Abrir el de hoy cuenta para la racha.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Linking,
  ActivityIndicator, Alert, Animated, AppState, Easing, FlatList, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  useWindowDimensions,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Feather, Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DayBackground, VerseCard } from '@/components/VerseCard';
import { BrandFooter, useChurchLogo } from '@/components/BrandFooter';
import { Face } from '@/components/Face';
import { Button } from '@/components/ui';
import {
  dailyComments, dailyFor, dailyRange, dailySocial, deleteDailyComment, markReading, readingStreak, sendDailyComment, setDailyLike,
} from '@/lib/api';
import * as Clipboard from 'expo-clipboard';
import { shareImage, shareText, tryShareText, WEB_URL } from '@/lib/share';
import { ShareShot, type ShotKind, type ShotView } from '@/components/ShareShot';
import { bibleOf } from '@/lib/dailyVerse';
import { readSeconds } from '@/lib/readTime';
import { renderCardPng, shareCardBlob, type CardKind } from '@/lib/shareCardWeb';
import { cachedSignedUrl } from '@/lib/files';
import { BACKGROUNDS } from '@/lib/backgroundColors';
import { chosenPhotoId } from '@/lib/backgrounds';
import { supabase, errorMessage, uniqueChannel } from '@/lib/supabase';
import { addDays, fmtDateShort, fmtTime, isoDate } from '@/lib/format';
import { useAuth } from '@/store/auth';
import { useKeyboardHeight } from '@/lib/keyboard';
import { colors, themed } from '@/theme';
import type { DailyComment, DailyContent, DailySocial, ReadingStreak } from '@/types';
import { moderate, useHidden } from '@/lib/moderation';
import { tx } from '@/lib/i18n';

type Slide = 'verse' | 'phrase' | 'reading' | 'full';

/** Párrafos del texto. Un párrafo escrito entre ** ** es un título; **palabra** sale en negrita. */
function Paragraphs({ text, size = 16, color, headingColor }: { text: string; size?: number; color?: string; headingColor?: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((raw, i) => {
        const p = raw.trim();
        const heading = p.match(/^\*\*(.+)\*\*$/);
        if (heading) return <Text key={i} style={[styles.heading, { color: headingColor ?? colors.text }, i === 0 && { marginTop: 0 }]}>{heading[1]}</Text>;
        const parts = p.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
        return (
          <Text key={i} style={{ fontSize: size, lineHeight: Math.round(size * 1.55), color: color ?? colors.text }}>
            {parts.map((part, j) => (part.startsWith('**') ? <Text key={j} style={{ fontWeight: '800' }}>{part.slice(2, -2)}</Text> : part))}
          </Text>
        );
      })}
    </>
  );
}

/** Texto plano para compartir (sin los ** de los títulos). */
function plain(text: string): string {
  return text.split(/\n{2,}/).map((p) => {
    const t = p.trim();
    const h = t.match(/^\*\*(.+)\*\*$/);
    return h ? h[1].toUpperCase() : t.replace(/\*\*([^*]+)\*\*/g, '$1');
  }).join('\n\n');
}

function dayLabel(date: string, today: string): string {
  if (date === today) return tx('Hoy');
  if (date === isoDate(addDays(new Date(`${today}T12:00:00`), -1))) return tx('Ayer');
  return fmtDateShort(date);
}

export default function Devocional() {
  const router = useRouter();
  const { fecha, abrir } = useLocalSearchParams<{ fecha?: string; abrir?: string }>();
  const { church, isStaff } = useAuth();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const W = Math.min(winW, 520);
  const H = winH;
  const today = isoDate(new Date());
  const [date, setDate] = useState<string>(fecha || today);
  // Si la pantalla quedó abierta de un día para el otro (pestaña del navegador o la app en segundo plano),
  // al volver se pasa solo al devocional de hoy. Antes se quedaba en el de ayer y ese día no contaba para la racha.
  const openedFor = useRef(today);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      const now = isoDate(new Date());
      if (now !== openedFor.current) {
        if (date === openedFor.current) setDate(now);
        openedFor.current = now;
      }
    });
    return () => sub.remove();
  }, [date]);
  const [item, setItem] = useState<DailyContent | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [social, setSocial] = useState<DailySocial>({ comments: 0, likes: 0, liked: false, open: false });
  const [streak, setStreak] = useState<ReadingStreak | null>(null);
  const [page, setPage] = useState(0);
  const [textShare, setTextShare] = useState<string | null>(null);
  const [shot, setShot] = useState<null | { kind: ShotKind; done: (view: ShotView) => void }>(null);
  const [sheet, setSheet] = useState<null | 'comments' | 'days' | 'streak' | 'reader' | 'share'>(abrir === 'comentarios' ? 'comments' : abrir === 'compartir' ? 'share' : null);
  const pager = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const slideRefs = useRef<Record<string, React.ComponentRef<typeof View> | null>>({});

  const load = useCallback(async (d: string) => {
    setItem(undefined);
    setFailed(false);
    try {
      const it = await dailyFor(d === today ? null : d);
      setItem(it);
      dailySocial(it?.on_date ?? d).then(setSocial).catch(() => undefined);
    } catch {
      setFailed(true);
      setItem(null);
    }
    // Hoy no cuenta solo por abrir: cuenta cuando el versículo quedó abierto el tiempo de leerlo (ver más abajo).
    readingStreak().then(setStreak).catch(() => undefined);
  }, [today]);

  // Tiempo de lectura: el versículo de hoy tiene que quedar abierto unos segundos (según lo largo que sea)
  // con la app en primer plano. Recién ahí se anota el día en la racha.
  // La barrita avanza sola (animación): la pantalla no se vuelve a dibujar mientras tanto.
  const readAnim = useRef(new Animated.Value(0)).current;
  const [readRetry, setReadRetry] = useState(0);
  const [justRead, setJustRead] = useState(false);
  const [focused, setFocused] = useState(true);
  const [active, setActive] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setActive(st === 'active'));
    return () => sub.remove();
  }, []);
  const needsRead = !!item && date === today && item.on_date === today && !!streak && !streak.read_today;
  useEffect(() => {
    if (!needsRead || !focused || !active || !item) return;
    let retry: ReturnType<typeof setTimeout> | null = null;
    readAnim.setValue(0);
    const run = Animated.timing(readAnim, { toValue: 1, duration: readSeconds(item.verse) * 1000, easing: Easing.linear, useNativeDriver: false });
    run.start(({ finished }) => {
      if (!finished) return; // salió de la pantalla o minimizó la app: al volver empieza de nuevo
      markReading()
        .then((s) => { setStreak(s); setJustRead(true); setTimeout(() => setJustRead(false), 4000); })
        // Sin señal: se vuelve a intentar en un rato (si no, la barrita quedaba llena para siempre).
        .catch(() => { retry = setTimeout(() => setReadRetry((n) => n + 1), 6000); });
    });
    return () => { run.stop(); if (retry) clearTimeout(retry); };
  }, [needsRead, focused, active, item?.id, readRetry, readAnim]);

  useFocusEffect(
    useCallback(() => {
      const now = isoDate(new Date());
      if (now !== openedFor.current) {
        const wasToday = date === openedFor.current;
        openedFor.current = now;
        if (wasToday) { setDate(now); return; }
      }
      load(date);
    }, [date, load]),
  );

  useEffect(() => {
    if (streak?.read_today && streak.current > 0 && [7, 30, 365].includes(streak.current) && date === today) {
      const label = streak.current === 7 ? tx('una semana') : streak.current === 30 ? tx('un mes') : tx('un año');
      Alert.alert(tx('¡Felicitaciones!'), tx('Llevás {label} seguida leyendo la Palabra cada día. Seguí así.', { label: tx(label) }));
    }
  }, [streak?.current, streak?.read_today]);

  const slides: Slide[] = useMemo(() => (item
    ? ['verse', ...(item.message ? ['phrase' as const] : []), ...(item.devotional ? ['reading' as const] : []), ...(item.study || item.prayer || item.devotional ? ['full' as const] : [])]
    : []), [item]);

  // En la web la imagen se dibuja de antemano: el iPhone solo deja compartir en el mismo instante en que se toca el botón.
  const logoUrl = useChurchLogo();
  const cards = useRef<Record<string, Promise<Blob> | undefined>>({});
  const cardKeyOf = (kind: CardKind) => (item ? `${item.on_date}|${kind}|${item.background ?? ''}|${logoUrl ?? ''}` : null);
  useEffect(() => {
    if (Platform.OS !== 'web' || !item) return;
    const bg = item.background;
    const uploaded = bg && !BACKGROUNDS[bg] && !chosenPhotoId(bg) && bg !== 'auto' ? cachedSignedUrl('photos', bg) : null;
    for (const kind of ['verse', ...(item.message ? ['phrase'] : []), ...(item.devotional ? ['devotional'] : [])] as CardKind[]) {
      const key = cardKeyOf(kind);
      if (!key || cards.current[key]) continue;
      const p = renderCardPng({ kind, reference: item.reference, verse: item.verse, message: item.message ?? null, devotional: item.devotional ? plain(item.devotional) : null, background: bg ?? null, onDate: item.on_date, bible: bibleOf(item), churchName: church?.name ?? tx('La Mies'), logoUrl, uploadedUrl: uploaded });
      p.catch(() => { delete cards.current[key]; });
      cards.current[key] = p;
    }
  }, [item?.on_date, item?.background, item?.message, item?.devotional, item?.bible, logoUrl]);

  const goTo = (i: number) => {
    pager.current?.scrollTo({ x: i * W, animated: true });
    setPage(i);
  };

  const openDay = (d: string) => {
    setSheet(null);
    setPage(0);
    pager.current?.scrollTo({ x: 0, animated: false });
    setDate(d);
  };

  const churchName = church?.name ?? tx('La Mies');
  const verseText = item ? `"${item.verse}"\n${item.reference} (${bibleOf(item)})` : '';
  const fullText = item
    ? [
      `${item.reference} (${bibleOf(item)})`, `"${item.verse}"`, item.message ?? '',
      item.devotional ? `LECTURA DE HOY\n${plain(item.devotional)}` : '',
      item.study ? `ESTUDIO\n${plain(item.study)}` : '',
      item.prayer ? `ORACIÓN\n${item.prayer}` : '',
      `${churchName} · ${WEB_URL}`,
    ].filter(Boolean).join('\n\n')
    : '';

  // Versículo + frase + devocional corto, todo junto y en texto (una imagen no alcanza para los tres).
  const threeText = item
    ? [`${item.reference} (${bibleOf(item)})`, `"${item.verse}"`, item.message ?? '', item.devotional ? plain(item.devotional) : '', `${churchName} · ${WEB_URL}`].filter(Boolean).join('\n\n')
    : '';

  /** Comparte la tarjeta como imagen: solo el versículo o solo la frase. */
  const shareCard = async (kind: CardKind) => {
    if (!item) return;
    setSheet(null);
    const fallback = kind === 'phrase' ? `${item.message}\n${item.reference}\n\n${churchName} · ${WEB_URL}`
      : kind === 'devotional' ? `${item.reference}\n\n${plain(item.devotional ?? '')}\n\n${churchName} · ${WEB_URL}`
      : `${verseText}\n\n${churchName} · ${WEB_URL}`;
    const key = cardKeyOf(kind);
    if (Platform.OS === 'web' && key && cards.current[key]) {
      try {
        const site = church?.website ? (/^https?:/.test(church.website) ? church.website : `https://${church.website}`) : WEB_URL;
        const blob = await cards.current[key];
        const r = await shareCardBlob(blob, `${churchName} · ${site}`, `${kind === 'phrase' ? 'frase' : 'versiculo'}-${item.on_date}.png`);
        if (r === 'downloaded') Alert.alert(tx('Imagen guardada'), tx('Quedó guardada en tu teléfono (en Descargas o en Archivos). Ahora podés mandarla por WhatsApp o subirla a tus estados.'));
        return;
      } catch { /* si falla, se comparte el texto */ }
    }
    try {
      const ref = slideRefs.current[kind === 'devotional' ? 'reading' : kind];
      // El versículo y la frase se dibujan aparte en alta definición (1080 × 1920) para que salgan nítidos en los estados.
      const hd = kind === 'verse' || kind === 'phrase';
      const ok = hd
        ? await shareImage(() => new Promise<string>((resolve, reject) => {
          setShot({ kind, done: async (view) => {
            try {
              const { captureRef } = await import('react-native-view-shot');
              resolve(await captureRef(view as unknown as number, { format: 'jpg', quality: 1, result: 'tmpfile' }));
            } catch (e) { reject(e); } finally { setShot(null); }
          } });
        }), 'image/jpeg')
        : ref
        ? await shareImage(async () => {
          const { captureRef } = await import('react-native-view-shot');
          return captureRef(ref as unknown as number, { format: 'png', quality: 1, result: 'tmpfile' });
        })
        : false;
      if (!ok) {
        const r = await shareText(fallback);
        if (r === 'copied') Alert.alert(tx('Texto copiado'), tx('Quedó copiado para pegarlo donde quieras. Para compartirlo como imagen, usá la app del teléfono.'));
      }
    } catch (e) {
      setShot(null);
      Alert.alert(tx('No se pudo compartir'), errorMessage(e));
    }
  };

  // En la web (iPhone) el menú del teléfono no siempre abre con texto, así que ahí mostramos siempre
  // nuestras propias opciones: WhatsApp, copiar u otra app. En la app de Android va directo al menú.
  const shareLongText = async (text: string) => {
    // Un instante después: abrir una hoja en el mismo momento en que se cierra la otra falla en algunos iPhone.
    if (Platform.OS === 'web') { setTimeout(() => setTextShare(text), 350); return; }
    // En el iPhone el menú de compartir no abre si la hoja de abajo todavía se está cerrando: hay que esperar a que termine.
    await new Promise((r) => setTimeout(r, 700));
    if ((await tryShareText(text, tx('Devocional'))) === 'failed') setTextShare(text);
  };

  // En la app de Android: los tres juntos en texto. En la web (iPhone) lo resuelve la misma hoja de compartir, con imágenes.
  const shareThree = async () => {
    if (!item) return;
    setSheet(null);
    await shareLongText(threeText);
  };

  /** Las tres imágenes (versículo, frase, devocional corto) ya armadas, para compartirlas desde la hoja. */
  const threeFiles = async (): Promise<File[]> => {
    if (!item) return [];
    const label: Record<CardKind, string> = { verse: '1-versiculo', phrase: '2-frase', devotional: '3-devocional' };
    const kinds = (['verse', 'phrase', 'devotional'] as CardKind[]).filter((k) => { const key = cardKeyOf(k); return !!key && !!cards.current[key]; });
    const blobs = await Promise.all(kinds.map((k) => cards.current[cardKeyOf(k) as string] as Promise<Blob>));
    return blobs.map((bl, i) => new File([bl], `${label[kinds[i]]}-${item.on_date}.${bl.type === 'image/jpeg' ? 'jpg' : 'png'}`, { type: bl.type || 'image/png' }));
  };

  const shareFull = async () => {
    if (!item) return;
    await shareLongText(fullText);
  };

  const toggleLike = async () => {
    if (!item) return;
    const next = !social.liked;
    setSocial({ ...social, liked: next, likes: Math.max(0, social.likes + (next ? 1 : -1)) });
    try {
      await setDailyLike(item.on_date, next);
    } catch (e) {
      setSocial(social);
      Alert.alert(tx('No se pudo'), errorMessage(e));
    }
  };

  // ---------- pantallas de carga y error ----------
  if (item === undefined) {
    return (
      <View style={styles.black}>
        <StatusBar style="light" />
        <ActivityIndicator color="#FFF" />
      </View>
    );
  }
  if (!item) {
    return (
      <View style={[styles.black, { padding: 32, gap: 14 }]}>
        <StatusBar style="light" />
        <Feather name={failed ? 'wifi-off' : 'book-open'} size={40} color="#FFF" />
        <Text style={{ color: '#FFF', fontSize: 18, fontWeight: '800', textAlign: 'center' }}>
          {failed ? tx('No se pudo cargar el devocional') : tx('Todavía no hay versículo para este día')}
        </Text>
        <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 14, textAlign: 'center', lineHeight: 20 }}>
          {failed ? tx('Revisá la conexión y probá de nuevo. Si sigue igual, cerrá la app y volvé a abrirla.') : isStaff ? tx('Cargalo desde Iglesia → Devocionales.') : tx('El pastor o la secretaría lo van a cargar.')}
        </Text>
        {failed ? <Button title={tx('Reintentar')} icon="refresh-cw" onPress={() => load(date)} /> : null}
        <Button title={tx('Cerrar')} variant="outline" onPress={() => router.back()} />
      </View>
    );
  }

  const slideH = H;
  const padTop = insets.top + 92;
  const padBottom = insets.bottom + 104;

  return (
    <View style={styles.black}>
      {shot && item ? <ShareShot item={item} kind={shot.kind} onReady={shot.done} /> : null}
      <StatusBar style="light" />
      {shot ? (
        <View pointerEvents="none" style={{ position: 'absolute', zIndex: 20, top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.75)' }}>
            <ActivityIndicator color="#FFF" />
            <Text style={{ color: '#FFF', fontSize: 15, fontWeight: '700' }}>{tx('Preparando la imagen…')}</Text>
          </View>
        </View>
      ) : null}
      <View style={{ width: W, height: H, alignSelf: 'center' }}>
        <ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / W))}
          onScroll={Platform.OS === 'web' ? (e) => setPage(Math.round(e.nativeEvent.contentOffset.x / W)) : undefined}
          scrollEventThrottle={64}
          style={{ width: W, height: H }}
        >
          {slides.map((s) => (
            <View key={s} style={{ width: W, height: slideH }}>
              {s === 'verse' ? (
                <View ref={(r) => { slideRefs.current.verse = r; }} collapsable={false} style={{ flex: 1 }}>
                  <VerseCard item={item} church={churchName} hideMessage={!!item.message} width={W} height={H}
                    style={{ paddingTop: padTop, paddingBottom: padBottom }} />
                </View>
              ) : s === 'phrase' ? (
                <View ref={(r) => { slideRefs.current.phrase = r; }} collapsable={false} style={[styles.slide, { paddingTop: padTop, paddingBottom: padBottom }]}>
                  <DayBackground background={item.background} date={item.on_date} width={W} height={H} />
                  <Text style={styles.slideLabel}>{tx('Para pensar hoy')}</Text>
                  <View style={{ flex: 1, justifyContent: 'center', gap: 18 }}>
                    <Text style={styles.phrase}>{item.message}</Text>
                    <Text style={styles.slideRef}>{item.reference}</Text>
                  </View>
                  <BrandFooter bible={bibleOf(item)} />
                </View>
              ) : s === 'reading' ? (
                <View ref={(r) => { slideRefs.current.reading = r; }} collapsable={false} style={[styles.slide, { paddingTop: padTop, paddingBottom: padBottom }]}>
                  <DayBackground background={item.background} date={item.on_date} width={W} height={H} dim="strong" />
                  <Text style={styles.slideLabel}>{tx('Lectura de hoy · {reference}', { reference: item.reference })}</Text>
                  <ScrollView style={{ flex: 1, marginVertical: 14 }} contentContainerStyle={{ gap: 14, flexGrow: 1, justifyContent: 'center' }} nestedScrollEnabled>
                    <Paragraphs text={item.devotional as string} size={18} color="#FFFFFF" headingColor="#FFFFFF" />
                  </ScrollView>
                  <BrandFooter bible={bibleOf(item)} />
                </View>
              ) : (
                // Última página: el devocional entero para leer ahí mismo (lectura, estudio y oración).
                <View style={[styles.slide, { paddingTop: padTop, paddingBottom: padBottom }]}>
                  <DayBackground background={item.background} date={item.on_date} width={W} height={H} dim="strong" />
                  <Text style={styles.slideLabel}>{tx('Devocional completo · {reference}', { reference: item.reference })}</Text>
                  <ScrollView style={{ flex: 1, marginVertical: 14 }} contentContainerStyle={{ gap: 14, paddingBottom: 20 }} nestedScrollEnabled showsVerticalScrollIndicator>
                    {item.devotional ? (
                      <>
                        <Text style={styles.fullSection}>{tx('Lectura de hoy')}</Text>
                        <Paragraphs text={item.devotional} size={17} color="#FFFFFF" headingColor="#FFFFFF" />
                      </>
                    ) : null}
                    {item.study ? (
                      <>
                        <Text style={styles.fullSection}>{tx('Estudio')}</Text>
                        <Paragraphs text={item.study} size={17} color="#FFFFFF" headingColor="#FFFFFF" />
                      </>
                    ) : null}
                    {item.prayer ? (
                      <>
                        <Text style={styles.fullSection}>{tx('Oración')}</Text>
                        <Text style={{ fontSize: 17, lineHeight: 27, color: '#FFFFFF', fontStyle: 'italic' }}>{item.prayer}</Text>
                      </>
                    ) : null}
                    <Pressable onPress={shareFull} style={[styles.readBtn, { alignSelf: 'center', marginTop: 8 }]} accessibilityRole="button">
                      <Feather name="share-2" size={17} color="#1F6B45" />
                      <Text style={{ color: '#1F6B45', fontWeight: '800', fontSize: 16 }}>{tx('Compartir el devocional completo')}</Text>
                    </Pressable>
                  </ScrollView>
                  <BrandFooter bible={bibleOf(item)} />
                </View>
              )}
            </View>
          ))}
        </ScrollView>

        {/* Tocar a los costados también pasa de página (como los estados de WhatsApp). */}
        {slides.length > 1 ? (
          <>
            <Pressable onPress={() => page > 0 && goTo(page - 1)} accessibilityRole="button" accessibilityLabel={tx('Página anterior')}
              style={{ position: 'absolute', left: 0, top: padTop, bottom: padBottom, width: W * (slides[page] === 'reading' || slides[page] === 'full' ? 0.12 : 0.26) }} />
            <Pressable onPress={() => page < slides.length - 1 && goTo(page + 1)} accessibilityRole="button" accessibilityLabel={tx('Página siguiente')}
              style={{ position: 'absolute', right: 0, top: padTop, bottom: padBottom, width: W * (slides[page] === 'reading' || slides[page] === 'full' ? 0.12 : 0.26) }} />
          </>
        ) : null}

        {/* Arriba: barras de avance, cerrar, día y racha. */}
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {slides.map((s, i) => (
              <Pressable key={s} onPress={() => goTo(i)} style={{ flex: 1, paddingVertical: 6 }} accessibilityLabel={tx('Ir a la parte {v1}', { v1: i + 1 })}>
                <View style={[styles.seg, i <= page && styles.segOn]} />
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Pressable onPress={() => router.back()} style={styles.roundBtn} accessibilityRole="button" accessibilityLabel={tx('Cerrar')}>
              <Feather name="x" size={22} color="#FFF" />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#FFF', fontSize: 15, fontWeight: '800' }} numberOfLines={1}>{dayLabel(item.on_date, today)}</Text>
              <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12 }} numberOfLines={1}>{tx('Devocional · {churchName}', { churchName })}</Text>
            </View>
            {isStaff ? (
              <Pressable onPress={() => router.push('/admin/devocionales')} style={styles.roundBtn} accessibilityRole="button" accessibilityLabel={tx('Cargar devocionales')}>
                <Feather name="edit-3" size={18} color="#FFF" />
              </Pressable>
            ) : null}
            <Pressable onPress={() => setSheet('streak')} style={styles.streakChip} accessibilityRole="button" accessibilityLabel={tx('Mi racha')}>
              <Feather name="zap" size={15} color="#FFD54A" />
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 14 }}>{streak?.current ?? 0}</Text>
            </Pressable>
          </View>
          {needsRead ? (
            <View style={styles.readPill} accessibilityLabel={tx('Leé el versículo con calma: en unos segundos cuenta para tu racha')}>
              <Feather name="book-open" size={13} color="#FFF" />
              <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' }}>
                <Animated.View style={{ width: readAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), height: '100%', backgroundColor: '#FFD54A' }} />
              </View>
              <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>{tx('Leyendo…')}</Text>
            </View>
          ) : justRead ? (
            <View style={[styles.readPill, { backgroundColor: 'rgba(31,107,69,0.9)' }]}>
              <Feather name="check-circle" size={15} color="#FFF" />
              <Text style={{ color: '#FFF', fontSize: 13, fontWeight: '800' }}>
                {streak && streak.current > 1 ? tx('¡Leído! Racha de {n} días', { n: streak.current }) : tx('¡Leído! Empezaste tu racha')}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Abajo: compartir, comentarios, corazón y días anteriores. */}
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 14 }]}>
          <Action icon={<Feather name="share-2" size={24} color="#FFF" />} label={tx('Compartir')} onPress={() => setSheet('share')} />
          <Action icon={<Feather name="message-circle" size={24} color="#FFF" />} label={social.comments ? String(social.comments) : tx('Comentar')} onPress={() => setSheet('comments')} />
          <Action
            icon={<Ionicons name={social.liked ? 'heart' : 'heart-outline'} size={26} color={social.liked ? '#FF5A6E' : '#FFF'} />}
            label={social.likes ? String(social.likes) : tx('Me gusta')}
            onPress={toggleLike}
          />
          <Action icon={<Feather name="calendar" size={24} color="#FFF" />} label={tx('Días anteriores')} onPress={() => setSheet('days')} />
        </View>
      </View>

      <CommentsSheet visible={sheet === 'comments'} date={item.on_date} today={today} isStaff={isStaff} onClose={() => setSheet(null)}
        onCount={(n) => setSocial((s) => ({ ...s, comments: n }))} />
      <DaysSheet visible={sheet === 'days'} current={item.on_date} today={today} onPick={openDay} onClose={() => setSheet(null)} />
      <StreakSheet visible={sheet === 'streak'} streak={streak} onClose={() => setSheet(null)} onBoard={() => { setSheet(null); router.push('/devocional/lectores'); }} />
      <ShareSheet visible={sheet === 'share'} item={item} onVerse={() => shareCard('verse')} onPhrase={() => shareCard('phrase')} onThree={shareThree} onDevo={() => shareCard('devotional')} threeFiles={Platform.OS === 'web' ? threeFiles : undefined}
        onFull={() => { setSheet(null); shareFull(); }} onClose={() => setSheet(null)} />
      <TextShareSheet text={textShare} onClose={() => setTextShare(null)} />
      <ReaderSheet visible={sheet === 'reader'} item={item} label={dayLabel(item.on_date, today)} social={social}
        onShare={shareFull} onComments={() => setSheet('comments')} onClose={() => setSheet(null)} />
    </View>
  );
}

function Action({ icon, label, onPress }: { icon: React.ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.action} accessibilityRole="button" accessibilityLabel={label}>
      {icon}
      <Text style={styles.actionLabel} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

// ---------- Compartir un texto cuando el teléfono no abre su menú ----------
function TextShareSheet({ text, onClose }: { text: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const row = (icon: React.ReactNode, title: string, hint: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 12 }, pressed && { backgroundColor: colors.bgSoft }]}>
      <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{title}</Text>
        <Text style={{ fontSize: 13, color: colors.muted }}>{hint}</Text>
      </View>
    </Pressable>
  );
  return (
    <Modal visible={!!text} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={tx('Cerrar')} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16, padding: 18, gap: 6 }]}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>{tx('Compartir')}</Text>
        <Text style={{ fontSize: 13, color: colors.muted, marginBottom: 6 }} numberOfLines={4}>{text ?? ''}</Text>
        {row(<Ionicons name="logo-whatsapp" size={22} color={colors.greenText} />, tx('Enviar por WhatsApp'), tx('Elegís a quién mandárselo'), () => {
          Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text ?? '')}`).catch(() => undefined);
          onClose();
        })}
        {row(<Feather name="copy" size={20} color={colors.greenText} />, tx('Copiar el texto'), tx('Para pegarlo donde quieras'), () => {
          Clipboard.setStringAsync(text ?? '').then(() => Alert.alert(tx('Copiado'), tx('Quedó copiado para pegarlo donde quieras.'))).catch(() => Alert.alert(tx('No se pudo copiar'), tx('Probá con el botón de WhatsApp.')));
          onClose();
        })}
        {Platform.OS === 'web' && typeof (globalThis.navigator as { share?: unknown } | undefined)?.share === 'function'
          ? row(<Feather name="share" size={20} color={colors.greenText} />, tx('Otra app'), tx('Abre el menú de compartir del teléfono'), () => {
            const t = text ?? '';
            onClose();
            (globalThis.navigator as Navigator).share({ text: t }).catch((e: { name?: string; message?: string }) => {
              if (e?.name !== 'AbortError') Alert.alert(tx('El teléfono no abrió su menú'), tx('Usá WhatsApp o Copiar el texto. ({name})', { name: e?.name ?? tx('error') }));
            });
          })
          : null}
      </View>
    </Modal>
  );
}

// ---------- Qué compartir ----------
function ShareSheet({ visible, item, onVerse, onPhrase, onDevo, onThree, threeFiles, onFull, onClose }: {
  visible: boolean; item: DailyContent; onVerse: () => void; onPhrase: () => void; onDevo: () => void; onThree: () => void; onFull: () => void; onClose: () => void;
  /** Solo en la web: arma las tres imágenes para compartirlas desde acá mismo. */
  threeFiles?: () => Promise<File[]>;
}) {
  const insets = useSafeAreaInsets();
  // En la web, "los tres juntos" se resuelve en esta misma hoja: se arman las imágenes y cada botón las comparte
  // con un toque propio (el iPhone solo abre su menú de compartir si viene de un toque directo).
  const [three, setThree] = useState<null | { files: File[] | null; note: string }>(null);
  useEffect(() => { if (!visible) setThree(null); }, [visible]);
  const openThree = () => {
    // En la app del teléfono: se elige cuál mandar (el teléfono comparte una imagen por vez).
    if (!threeFiles) { setThree({ files: [], note: '' }); return; }
    setThree({ files: null, note: '' });
    threeFiles().then((files) => setThree({ files, note: '' })).catch((e) => setThree({ files: [], note: tx('No se pudieron armar las imágenes ({errorMessage}).', { errorMessage: errorMessage(e) }) }));
  };
  const say = (note: string) => setThree((t) => (t ? { ...t, note } : t));
  const share = (files: File[], all: boolean) => {
    const nav = globalThis.navigator as Navigator & { canShare?: (d: unknown) => boolean };
    if (!nav?.share || (nav.canShare && !nav.canShare({ files }))) {
      say(all ? tx('Este teléfono no deja compartir las tres juntas. Compartilas de a una con los botones de abajo, o guardalas.') : tx('Este teléfono no deja compartir la imagen. Tocá "Guardar las imágenes".'));
      return;
    }
    nav.share({ files }).then(() => say(tx('¡Listo!'))).catch((e: { name?: string }) => {
      if (e?.name === 'AbortError') say(all ? tx('No se compartió. Si el menú no se abrió, compartilas de a una con los botones de abajo.') : tx('No se compartió.'));
      else say(tx('El teléfono no abrió su menú ({name}). {pl}', { name: e?.name ?? tx('error'), pl: all ? tx('Compartilas de a una con los botones de abajo, o guardalas.') : tx('Tocá "Guardar las imágenes".') }));
    });
  };
  const save = (files: File[]) => {
    for (const f of files) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(f);
      a.download = f.name;
      document.body.appendChild(a); a.click(); a.remove();
    }
    say(tx('Quedaron guardadas en tu teléfono (en Descargas o en Archivos).'));
  };
  const names = [tx('El versículo'), tx('La frase'), tx('El devocional')];
  const options: { key: string; icon: React.ComponentProps<typeof Feather>['name']; title: string; hint: string; onPress: () => void; show: boolean }[] = [
    { key: 'verse', icon: 'image', title: tx('Solo el versículo'), hint: tx('Una imagen con el versículo, lista para WhatsApp o tus estados'), onPress: onVerse, show: true },
    { key: 'three', icon: 'layers', title: tx('Versículo, frase y devocional corto'), hint: threeFiles ? tx('Tres imágenes, listas para WhatsApp') : tx('Como imágenes o los tres en texto'), onPress: openThree, show: !!(item.message || item.devotional) },
    { key: 'phrase', icon: 'message-square', title: tx('Solo la frase del día'), hint: tx('Una imagen con la frase'), onPress: onPhrase, show: !!item.message },
    { key: 'full', icon: 'book-open', title: tx('El devocional completo'), hint: tx('Con el estudio y la oración, en texto'), onPress: onFull, show: !!(item.study || item.prayer) },
  ];
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={tx('Cerrar')} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16, padding: 18, gap: 6 }]}>
        {three ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pressable onPress={() => setThree(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={tx('Volver')}><Feather name="chevron-left" size={24} color={colors.text} /></Pressable>
              <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.text }}>{tx('Versículo, frase y devocional')}</Text>
            </View>
            {three.files === null ? (
              <Text style={{ fontSize: 14, color: colors.muted, paddingVertical: 14 }}>{tx('Armando las imágenes…')}</Text>
            ) : !threeFiles ? (
              <>
                <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Tocá cada una para mandarla como imagen:')}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button title={tx('El versículo')} variant="outline" small onPress={onVerse} style={{ flex: 1 }} />
                  {item.message ? <Button title={tx('La frase')} variant="outline" small onPress={onPhrase} style={{ flex: 1 }} /> : null}
                  {item.devotional ? <Button title={tx('El devocional')} variant="outline" small onPress={onDevo} style={{ flex: 1 }} /> : null}
                </View>
                <Button title={tx('Mandar los tres juntos en texto')} variant="ghost" small icon="align-left" onPress={onThree} />
              </>
            ) : three.files.length === 0 ? null : (
              <>
                <Button title={tx('Compartir las {n} juntas', { n: three.files.length })} icon="share" onPress={() => share(three.files as File[], true)} />
                <Text style={{ fontSize: 13, color: colors.muted }}>{tx('O de a una:')}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {three.files.map((f, i) => (
                    <Button key={f.name} title={names[Number(f.name[0]) - 1] ?? tx('Imagen {v1}', { v1: i + 1 })} variant="outline" small onPress={() => share([f], false)} style={{ flex: 1 }} />
                  ))}
                </View>
                <Button title={tx('Guardar las imágenes en el teléfono')} variant="ghost" small icon="download" onPress={() => save(three.files as File[])} />
              </>
            )}
            {three.note ? <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{three.note}</Text> : null}
          </View>
        ) : (
          <>
            <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 6 }}>{tx('¿Qué querés compartir?')}</Text>
            {options.filter((o) => o.show).map((o) => (
              <Pressable key={o.key} onPress={o.onPress} accessibilityRole="button" accessibilityLabel={o.title}
                style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 12 }, pressed && { backgroundColor: colors.bgSoft }]}>
                <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name={o.icon} size={20} color={colors.greenText} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{o.title}</Text>
                  <Text style={{ fontSize: 13, color: colors.muted }}>{o.hint}</Text>
                </View>
                <Feather name="chevron-right" size={18} color={colors.gray} />
              </Pressable>
            ))}
            {/* WhatsApp sube los estados en "calidad estándar" si no se toca HD: la imagen queda borrosa. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, padding: 12, borderRadius: 12, backgroundColor: colors.amberSoft }}>
              <Text style={{ fontSize: 12, fontWeight: '900', color: colors.amberText, borderWidth: 1.5, borderColor: colors.amberText, borderRadius: 4, paddingHorizontal: 4 }}>HD</Text>
              <Text style={{ flex: 1, fontSize: 13, color: colors.amberText, fontWeight: '600', lineHeight: 18 }}>
                {tx('Para tu estado de WhatsApp: antes de publicar, tocá "HD" arriba. Si no, WhatsApp la achica y se ve borrosa.')}
              </Text>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

// ---------- Devocional completo (lectura + estudio + oración) ----------
function ReaderSheet({ visible, item, label, social, onShare, onComments, onClose }: {
  visible: boolean; item: DailyContent; label: string; social: DailySocial; onShare: () => void; onComments: () => void; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
        <StatusBar style="auto" />
        <View style={styles.readerBar}>
          <Pressable onPress={onClose} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel={tx('Cerrar')}>
            <Feather name="x" size={22} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: colors.green, textTransform: 'uppercase', letterSpacing: 1 }}>{tx('Devocional completo')}</Text>
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{item.reference} · {label}</Text>
          </View>
          <Pressable onPress={onShare} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel={tx('Compartir el devocional completo')}>
            <Feather name="share-2" size={20} color={colors.green} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 32, gap: 14, maxWidth: 680, width: '100%', alignSelf: 'center' }}>
          <View style={styles.readerVerse}>
            <Text style={{ fontSize: 17, lineHeight: 27, color: colors.text, fontWeight: '600', fontStyle: 'italic' }}>{item.verse}</Text>
            <Text style={{ fontSize: 13, fontWeight: '800', color: colors.green, marginTop: 8 }}>{item.reference} · {bibleOf(item)}</Text>
          </View>
          {item.devotional ? (
            <>
              <Text style={styles.readerSection}>{tx('Lectura de hoy')}</Text>
              <Paragraphs text={item.devotional} size={17} />
            </>
          ) : null}
          {item.study ? (
            <>
              <Text style={styles.readerSection}>{tx('Estudio')}</Text>
              <Paragraphs text={item.study} size={17} />
            </>
          ) : null}
          {item.prayer ? (
            <View style={styles.prayer}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="heart" size={16} color={colors.greenText} />
                <Text style={{ fontSize: 12, fontWeight: '800', color: colors.greenText, textTransform: 'uppercase', letterSpacing: 1 }}>{tx('Oración')}</Text>
              </View>
              <Text style={{ fontSize: 17, lineHeight: 27, color: colors.text, fontStyle: 'italic' }}>{item.prayer}</Text>
            </View>
          ) : null}
          <Button title={tx('Compartir el devocional completo')} icon="share-2" onPress={onShare} />
          <Button title={social.comments ? tx('Comentarios del día ({comments})', { comments: social.comments }) : tx('Comentar con la iglesia')} icon="message-circle" variant="outline" onPress={onComments} />
          <Button title={tx('Terminé de leer')} variant="ghost" icon="check" onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}

// ---------- Comentarios del día ----------
function CommentsSheet({ visible, date, today, isStaff, onClose, onCount }: {
  visible: boolean; date: string; today: string; isStaff: boolean; onClose: () => void; onCount: (n: number) => void;
}) {
  const isHidden = useHidden();
  const insets = useSafeAreaInsets();
  const kb = useKeyboardHeight();
  const [rows, setRows] = useState<DailyComment[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const open = date === today;

  // onCount viene de la pantalla de arriba y cambia en cada dibujo: se guarda aparte para que
  // la carga no se vuelva a disparar sola (eso hacía parpadear toda la pantalla).
  const countRef = useRef(onCount);
  countRef.current = onCount;
  const load = useCallback(() => {
    dailyComments(date).then((r) => { setRows(r); countRef.current(r.length); }).catch(() => setRows([]));
  }, [date]);

  useEffect(() => {
    if (!visible) return;
    setRows(null);
    load();
    const ch = supabase
      .channel(uniqueChannel(`daily-comments-${date}`))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'daily_comments', filter: `on_date=eq.${date}` }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [visible, date, load]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    try {
      await sendDailyComment(date, body);
      setText('');
      load();
    } catch (e) {
      Alert.alert(tx('No se envió'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = (c: DailyComment) => {
    if (!c.mine && !isStaff) return;
    Alert.alert(tx('Borrar comentario'), tx('¿Borrar este comentario?'), [
      { text: tx('Cancelar'), style: 'cancel' },
      { text: tx('Borrar'), style: 'destructive', onPress: () => deleteDailyComment(c.id).then(load).catch((e) => Alert.alert(tx('No se pudo'), errorMessage(e))) },
    ]);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: kb ? 10 : insets.bottom + 10, marginBottom: kb, height: kb ? '62%' : '78%' }]}>
        <View style={styles.sheetHead}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sheetTitle}>{tx('Comentarios del día{v1}', { v1: rows?.length ? ` · ${rows.length}` : '' })}</Text>
            <Text style={{ fontSize: 12, color: colors.muted }}>{open ? tx('Lo ve toda la iglesia. Se puede comentar hasta la medianoche.') : tx('Este día ya cerró: se puede leer lo que comentaron.')}</Text>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel={tx('Cerrar')}><Feather name="x" size={20} color={colors.text} /></Pressable>
        </View>
        {rows === null ? (
          <ActivityIndicator style={{ marginTop: 30 }} color={colors.green} />
        ) : !rows.length ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 }}>
            <Feather name="message-circle" size={34} color={colors.muted} />
            <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{open ? tx('Sé el primero en comentar') : tx('Nadie comentó este día')}</Text>
            {open ? <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>{tx('¿Qué te habló Dios hoy con este pasaje?')}</Text> : null}
          </View>
        ) : (
          <FlatList
            data={(rows ?? []).filter((c) => !isHidden(c.id))}
            keyExtractor={(c) => c.id}
            contentContainerStyle={{ padding: 16, gap: 14 }}
            renderItem={({ item: c }) => (
              <Pressable onLongPress={() => remove(c)} style={{ flexDirection: 'row', gap: 10 }}>
                <Face name={c.name} path={c.photo_path} size={36} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>
                    {c.name}<Text style={{ fontWeight: '500', color: colors.muted }}>  {fmtTime(c.created_at)}</Text>
                  </Text>
                  <Text style={{ fontSize: 15, lineHeight: 21, color: colors.text }}>{c.body}</Text>
                  <View style={{ flexDirection: 'row', gap: 14, marginTop: 2 }}>
                    {c.mine || isStaff ? <Text onPress={() => remove(c)} style={{ fontSize: 11, color: colors.muted }}>{tx('Borrar')}</Text> : null}
                    {!c.mine ? <Text onPress={() => moderate({ kind: 'comment', targetId: c.id, authorId: c.user_id, authorName: c.name, excerpt: c.body, onChange: load })} style={{ fontSize: 11, color: colors.muted }}>{tx('Denunciar o bloquear')}</Text> : null}
                  </View>
                </View>
              </Pressable>
            )}
          />
        )}
        {open ? (
          <View style={styles.inputRow}>
            <TextInput value={text} onChangeText={setText} placeholder={tx('Escribí un comentario…')} placeholderTextColor="#8B918C" multiline maxLength={1000}
              style={styles.input} />
            <Pressable onPress={send} disabled={busy || !text.trim()} style={[styles.sendBtn, (!text.trim() || busy) && { opacity: 0.5 }]} accessibilityLabel={tx('Enviar')}>
              {busy ? <ActivityIndicator color="#FFF" /> : <Feather name="send" size={19} color="#FFF" />}
            </Pressable>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

// ---------- Días anteriores ----------
function DaysSheet({ visible, current, today, onPick, onClose }: { visible: boolean; current: string; today: string; onPick: (d: string) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<DailyContent[] | null>(null);
  useEffect(() => {
    if (!visible) return;
    setRows(null);
    dailyRange(31).then(setRows).catch(() => setRows([]));
  }, [visible]);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 10, height: '80%' }]}>
        <View style={styles.sheetHead}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sheetTitle}>{tx('Días anteriores')}</Text>
            <Text style={{ fontSize: 12, color: colors.muted }}>{tx('El último mes. Tocá uno para volver a leerlo o compartirlo.')}</Text>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel={tx('Cerrar')}><Feather name="x" size={20} color={colors.text} /></Pressable>
        </View>
        {rows === null ? <ActivityIndicator style={{ marginTop: 30 }} color={colors.green} /> : (
          <FlatList
            data={rows}
            keyExtractor={(d) => d.on_date}
            contentContainerStyle={{ padding: 12, gap: 8 }}
            renderItem={({ item: d }) => (
              <Pressable onPress={() => onPick(d.on_date)} style={[styles.dayRow, d.on_date === current && { borderColor: colors.green, backgroundColor: colors.greenSoft }]} accessibilityRole="button">
                <View style={styles.dayThumb}><DayBackground background={d.background} date={d.on_date} width={60} height={80} /></View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: colors.green, textTransform: 'uppercase' }}>{dayLabel(d.on_date, today)}</Text>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{d.reference}</Text>
                  {d.message ? <Text style={{ fontSize: 13, color: colors.muted }} numberOfLines={2}>{d.message}</Text> : null}
                </View>
                <Feather name="chevron-right" size={18} color={colors.muted} />
              </Pressable>
            )}
          />
        )}
      </View>
    </Modal>
  );
}

// ---------- Mi racha ----------
function StreakSheet({ visible, streak, onClose, onBoard }: { visible: boolean; streak: ReadingStreak | null; onClose: () => void; onBoard: () => void }) {
  const insets = useSafeAreaInsets();
  const rewards = streak?.rewards ?? [{ days: 7, label: tx('Una semana'), earned: false }, { days: 30, label: tx('Un mes'), earned: false }, { days: 365, label: tx('Un año'), earned: false }];
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16, gap: 14, padding: 18 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={styles.flame}><Feather name="zap" size={26} color={streak?.current ? '#FFF' : colors.muted} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 24, fontWeight: '800', color: colors.text }}>{streak?.current ?? 0} {streak?.current === 1 ? tx('día seguido') : tx('días seguidos')}</Text>
            <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Mejor racha: {best} · Total leídos: {total}', { best: streak?.best ?? 0, total: streak?.total ?? 0 })}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {rewards.map((r) => (
            <View key={r.days} style={[styles.reward, r.earned && styles.rewardOn]}>
              <Feather name={r.earned ? 'award' : 'lock'} size={20} color={r.earned ? '#FFF' : colors.muted} />
              <Text style={{ fontSize: 12, fontWeight: '800', color: r.earned ? '#FFF' : colors.muted, textAlign: 'center' }}>{r.label}</Text>
              <Text style={{ fontSize: 10, color: r.earned ? 'rgba(255,255,255,0.9)' : colors.muted }}>{r.days} {tx('días')}</Text>
            </View>
          ))}
        </View>
        <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>
          {tx('La racha cuenta cada día que abrís el devocional de hoy o hacés la lectura de tu plan. Si un día no hacés ninguna de las dos, vuelve a cero, pero la mejor racha y los premios quedan.')}
        </Text>
        <Button title={tx('Ver los lectores de la iglesia')} variant="outline" icon="users" onPress={onBoard} />
      </View>
    </Modal>
  );
}

const styles = themed(() => StyleSheet.create({
  black: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  slide: { flex: 1, overflow: 'hidden', paddingHorizontal: 28, backgroundColor: '#1F3B2C' },
  slideLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1.2 },
  phrase: { color: '#FFFFFF', fontSize: 30, lineHeight: 40, fontWeight: '800', letterSpacing: -0.3, textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } },
  slideRef: { color: 'rgba(255,255,255,0.95)', fontSize: 15, fontWeight: '700' },
  foot: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '700', textAlign: 'right' },
  fullSection: { fontSize: 13, fontWeight: '800', color: '#FFFFFF', opacity: 0.85, textTransform: 'uppercase', letterSpacing: 1, marginTop: 6 },
  fullTitle: { color: '#FFFFFF', fontSize: 26, fontWeight: '800', textAlign: 'center' },
  fullText: { color: 'rgba(255,255,255,0.9)', fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 320 },
  readBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF', paddingHorizontal: 22, height: 48, borderRadius: 999, marginTop: 6 },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 14, gap: 6 },
  seg: { height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)' },
  segOn: { backgroundColor: '#FFFFFF' },
  roundBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.3)' },
  readPill: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', minWidth: 190, maxWidth: 320, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.45)' },
  streakChip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 34, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.35)' },
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-around', paddingTop: 10, paddingHorizontal: 8 },
  action: { alignItems: 'center', gap: 4, minWidth: 70, paddingVertical: 4 },
  actionLabel: { color: '#FFFFFF', fontSize: 11, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  heading: { fontSize: 18, fontWeight: '800', marginTop: 10 },
  readerBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.bg },
  closeBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgSoft },
  readerVerse: { padding: 16, borderRadius: 14, backgroundColor: colors.bgSoft, borderLeftWidth: 4, borderLeftColor: colors.green },
  readerSection: { fontSize: 13, fontWeight: '800', color: colors.green, textTransform: 'uppercase', letterSpacing: 1, marginTop: 6 },
  prayer: { gap: 10, padding: 18, borderRadius: 16, backgroundColor: colors.greenSoft, marginTop: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxWidth: 640, alignSelf: 'center', width: '100%' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderWidth: 1.5, borderColor: colors.input, borderRadius: 14, paddingHorizontal: 12, paddingTop: 11, fontSize: 15, color: colors.text },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgSoft },
  dayThumb: { width: 54, height: 72, borderRadius: 10, overflow: 'hidden', backgroundColor: '#1F3B2C' },
  flame: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  reward: { flex: 1, alignItems: 'center', gap: 4, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgSoft },
  rewardOn: { backgroundColor: colors.green, borderColor: colors.green },
}));
