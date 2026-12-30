// Leer la Biblia, limpio como un libro: el texto corre seguido, con el número chiquito de cada versículo.
// Arriba: el libro y capítulo (abre la lista de libros) y la versión. Abajo flotan anterior, escuchar y siguiente.
// Arriba a la derecha (los tres puntos) se elige letra, tamaño, fondo y espacio entre líneas; el botón de play reproduce la grabación de la Biblia Gómez (RVG).
// Al tocar versículos quedan subrayados con puntitos y abajo se abre la barra: color para resaltar, nota, copiar, compartir y guardar.
// Lo que se marca va por libro, capítulo y versículo, así se ve igual en cualquier versión. Lo leído se anota solo en el plan de lectura.
// "Referencias" abre los versículos relacionados con el que se tocó. La versión (español o inglés) se cambia en los tres puntos.
// "Palabras originales" muestra el versículo en hebreo o griego con los números de Strong.
// En los tres puntos también está "Comparar dos versiones": las dos a la vez, versículo por versículo. Si no se compara, la segunda ni se carga.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { loadResume, savedScroll, setBibleOpen, setBibleScroll } from '@/lib/bibleResume';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Feather } from '@expo/vector-icons';
import { BibleRefsSheet } from '@/components/BibleRefsSheet';
import { BibleStudySheet } from '@/components/BibleStudySheet';
import { chapterStudy, studyBg, studyOfVerses, topicName } from '@/lib/bibleEstudio';
import { useStudyBible } from '@/lib/bibleEstudioAccess';
import { numberingDiffers } from '@/lib/bibleStudy';
import { BibleWordsSheet, wordsTitle } from '@/components/BibleWordsSheet';
import { Button } from '@/components/ui';
import { myBiblePlan, type BiblePlanRow } from '@/lib/api';
import { COMING_VERSIONS, OT_COUNT, allowedVersions, bookName, bookNameIn, chapterDays, chapterKey, chapterText, chaptersIn, neighbor, shareVerses, verseLink, versionOf } from '@/lib/bible';
import { BOOKS } from '@/lib/biblePlan';
import { alignVerses, compareColumns, compareNotice, compareVersion, COMPARE_WIDE } from '@/lib/bibleCompare';
import { loadBibleFont } from '@/lib/bibleFonts';
import { useBibleReady } from '@/lib/bibleReady';
import { BIBLE_FONTS, BIBLE_THEMES, MARK_COLORS, SPACINGS, fontOf, markStyle, spacingOf, themeOf, type BibleFontId, type BibleTheme } from '@/lib/bibleLook';
import { addRecentColor, loadRecentColors } from '@/lib/bibleCustomColors';
import { ColorWheel } from '@/components/ColorWheel';
import { chapterMarks, setMarks, type BibleMark } from '@/lib/bibleMarks';
import { BibleNotesPanel } from '@/components/BibleNotesPanel';
import { BibleCommentaryPanel, BibleCommentarySheet } from '@/components/BibleCommentarySheet';
import { canPreach } from '@/lib/bosquejos';
import { markChapterRead, loadRead, onPlanMarked, recentPlanNote } from '@/lib/bibleRead';
import { DEFAULT_PREFS, SIZES, loadBiblePrefs, saveBiblePrefs } from '@/lib/bibleStore';
import { WEB_URL, shareText } from '@/lib/share';
import { loadNarrated, narratedUrl, pauseNarration, playNarration, stopNarration } from '@/lib/bibleAudio';
import Svg, { Circle } from 'react-native-svg';
import { useFeatures } from '@/lib/useFeatures';
import { medidasEn, type Trozo } from '@/lib/medidas';
import { MedidaSheet } from '@/components/MedidaSheet';
import { ChapterExtras } from '@/components/ChapterExtras';
import { useAuth } from '@/store/auth';
import { colors, getThemeMode } from '@/theme';
import { tx } from '@/lib/i18n';

type IconName = React.ComponentProps<typeof Feather>['name'];

export type ReaderStart = { book: number; chapter: number; version?: string; verse?: number; notes?: boolean };

/** Desde este ancho (tablets) se puede abrir la hoja de notas al lado de la Biblia. */
export const NOTES_SIDE_WIDTH = 760;

/** `embedded`: está en la barra de abajo (sin flecha para volver). */
export function BibleReader({ start, embedded }: { start: ReaderStart; embedded?: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [place, setPlace] = useState({ book: start.book, chapter: start.chapter });
  const [versionId, setVersionId] = useState<string | undefined>(start.version);
  const [firstVerse, setFirstVerse] = useState<number | undefined>(start.verse);
  // El versículo buscado queda arriba de la pantalla al abrir el capítulo.
  const [goal, setGoal] = useState<number | undefined>(start.verse);
  const goalDone = useRef(false);
  const { book, chapter } = place;
  const version = versionOf(versionId);
  const [booksOpen, setBooksOpen] = useState(false);
  const booksScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const booksScrolled = useRef(false);
  const [bookOpen, setBookOpen] = useState<number | null>(null);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [size, setSize] = useState(DEFAULT_PREFS.size);
  const [fontId, setFontId] = useState<BibleFontId>('sistema');
  const [fontReady, setFontReady] = useState<BibleFontId>('sistema');
  const [themeId, setThemeId] = useState<string>('auto');
  const [spacing, setSpacing] = useState<string>('normal');
  const [loaded, setLoaded] = useState(false);
  const [menu, setMenu] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [copied, setCopied] = useState(false);
  const [marks, setMarksState] = useState<Record<number, BibleMark>>({});
  // Las ayudas de estudio que la iglesia dejó prendidas (referencias, palabras originales, notas, imagen, audio).
  const { on: fOn } = useFeatures();
  // Medidas, monedas y horas: se subrayan con puntitos y al tocarlas se ve cuánto es hoy.
  const [medida, setMedida] = useState<{ text: string; medida: NonNullable<Trozo['medida']> } | null>(null);
  const medidasOn = fOn('biblia_ayudas');
  const conMedidas = (text: string, lang: 'es' | 'en') => {
    if (!medidasOn) return text;
    const parts = medidasEn(text, lang);
    if (parts.length === 1) return text;
    return parts.map((p, i) => (p.medida
      ? <Text key={i} onPress={() => setMedida({ text: p.text, medida: p.medida! })} suppressHighlighting
          style={{ textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: look.accent }}>{p.text}</Text>
      : p.text));
  };
  const { perms } = useAuth();
  const [refsOpen, setRefsOpen] = useState(false);
  // La Biblia de estudio La Mies, por colores: los versículos de cada tema van pintados con su color.
  const studyAllowed = useStudyBible();
  const [studyShow, setStudyShow] = useState(true);
  const [studyOpen, setStudyOpen] = useState(false);
  const [wordsOpen, setWordsOpen] = useState(false);
  // Colores elegidos a mano: los últimos usados y la paleta para elegir otro.
  const [recentColors, setRecentColors] = useState<string[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  // Resaltar (fondo de color) o subrayar (línea de color): se elige antes de tocar el color.
  const [underline, setUnderline] = useState(false);
  // El último color que se usó: "Subrayar" o "Resaltar" lo aplican enseguida con ese color.
  const [lastColor, setLastColor] = useState<string>('amarillo');
  /** Tocar Resaltar o Subrayar marca enseguida lo elegido (con su color o el último usado); si ya estaba así, lo saca. */
  const markAs = (u: boolean) => {
    setUnderline(u);
    if (!sorted.length) return;
    const already = sorted.every((v) => marks[v]?.color && !!marks[v]?.underline === u);
    if (already) { apply({ color: null, underline: false }); return; }
    const color = sorted.map((v) => marks[v]?.color).find(Boolean) ?? lastColor;
    apply({ color, underline: u });
  };
  useEffect(() => { loadRecentColors().then(setRecentColors).catch(() => undefined); }, []);
  // Comparar dos versiones: cuál es la segunda (nada = no se compara) y si en el teléfono van en dos columnas.
  const [compareId, setCompareId] = useState<string | undefined>(undefined);
  const [compareCols, setCompareCols] = useState(false);
  // Cómo se acomoda el texto: seguido como en un libro, o cada versículo en su renglón.
  const [byLine, setByLine] = useState(false);
  const { width } = useWindowDimensions();
  const [notesSide, setNotesSide] = useState(!!start.notes);
  const [commentSide, setCommentSide] = useState(false);
  const [notesLeft, setNotesLeft] = useState(false);
  const [twoPages, setTwoPages] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [commentOpen, setCommentOpen] = useState<null | 'verso' | 'capitulo'>(null);
  const [nextMarks, setNextMarks] = useState<Record<number, BibleMark>>({});
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [speaking, setSpeaking] = useState(-1);
  // Grabación del capítulo: en pausa (sigue desde ahí al tocar play) y cuánto va, de 0 a 1 (anillo del botón).
  const [paused, setPaused] = useState(false);
  const [heard, setHeard] = useState(0);
  // La grabación con varias voces, si este capítulo ya la tiene.
  const [narrReady, setNarrReady] = useState(0);
  useEffect(() => { loadNarrated().then(() => setNarrReady((n) => n + 1)); }, []);
  const [plan, setPlan] = useState<BiblePlanRow | null>(null);
  const [read, setRead] = useState<Set<string>>(new Set());
  const [note, setNote] = useState<string | null>(recentPlanNote());

  // La King James se baja de a un libro: cuando llega, el capítulo se arma de nuevo.
  // La segunda versión solo se pide (y se dibuja) si la persona eligió comparar.
  const second = compareVersion(version.id, compareId);
  const nextPlace = neighbor(book, chapter, 1);
  const bibleReady = useBibleReady([[version.id, book], ...(second ? [[second.id, book] as [string, number]] : []), ...(twoPages && nextPlace ? [[version.id, nextPlace.book] as [string, number]] : [])]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const verses = useMemo(() => chapterText(version, book, chapter), [version, book, chapter, bibleReady]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => (second ? alignVerses(verses, chapterText(second, book, chapter)) : null), [second, verses, book, chapter, bibleReady]);
  const twoCols = compareColumns(width, compareCols);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const nextVerses = useMemo(() => (twoPages && nextPlace ? chapterText(version, nextPlace.book, nextPlace.chapter) : []), [twoPages, version, nextPlace?.book, nextPlace?.chapter, bibleReady]);
  // En la RV1909 hay capítulos que cuentan distinto los versículos: ahí no se pinta, para no marcar el versículo de al lado.
  const study = useMemo(() => (studyAllowed && studyShow && !(version.id === 'rv1909' && numberingDiffers(book, chapter)) ? chapterStudy(book, chapter) : null),
    [studyAllowed, studyShow, version.id, book, chapter]);
  const prev = neighbor(book, chapter, -1);
  const next = neighbor(book, chapter, 1);
  const single = chaptersIn(book) === 1;
  const inPlan = !!plan && chapterDays(plan.plan, book, chapter).length > 0;
  const isRead = read.has(chapterKey(book, chapter));

  // Los colores de lectura: el fondo elegido, o los de la app si quedó en "Automático".
  const wide = width >= NOTES_SIDE_WIDTH;
  const pagesOn = twoPages && wide && !!next;
  // En la tablet o la compu, las notas van al costado; en el celular, abajo (la Biblia arriba y la hoja abajo).
  const sideOpen = notesSide && fOn('biblia_marcas') && !pagesOn;
  const commentOn = commentSide && fOn('biblia_comentarios') && !pagesOn && !sideOpen;
  /** Cómo se ve la pantalla: una página, dos páginas (este capítulo y el siguiente), dos versiones o la Biblia con notas al lado. */
  const mode: 'una' | 'paginas' | 'versiones' | 'notas' | 'comentario' = pagesOn ? 'paginas' : sideOpen ? 'notas' : commentOn ? 'comentario' : second ? 'versiones' : 'una';
  const setMode = (m: typeof mode, opts?: { left?: boolean; version?: string }) => {
    setTwoPages(m === 'paginas');
    setNotesSide(m === 'notas');
    setCommentSide(m === 'comentario');
    if (m === 'notas' && opts?.left != null) setNotesLeft(opts.left);
    if (m === 'versiones') { setCompareId(opts?.version ?? compareId ?? allowedVersions().find((v) => v.id !== version.id)?.id); if (wide) setCompareCols(true); }
    else setCompareId(undefined);
  };
  const look: BibleTheme = themeOf(themeId) ?? { id: 'auto', label: tx('Automático'), bg: colors.bg, text: colors.text, muted: colors.muted, accent: colors.blueText, line: colors.border, dark: getThemeMode() === 'dark' };
  const font = fontOf(fontReady);
  const fs = Math.round(size * font.scale);
  const lh = Math.round(fs * spacingOf(spacing));

  // Lo elegido se recuerda; y dónde se quedó, para "Seguir leyendo".
  useEffect(() => {
    loadBiblePrefs().then((p) => {
      setSize(p.size);
      if (p.notesSide && !start.notes) setNotesSide(true);
      if (p.commentSide && !start.notes) setCommentSide(true);
      if (p.notesLeft) setNotesLeft(true);
      if (p.twoPages && !start.notes) setTwoPages(true);
      setFontId(fontOf(p.font ?? 'lora').id);
      setThemeId(themeOf(p.theme)?.id ?? 'auto');
      setSpacing(p.spacing ?? 'normal');
      setCompareId(p.compare);
      setCompareCols(!!p.compareCols);
      setByLine(!!p.byLine);
      setStudyShow(p.study !== false);
      setLoaded(true);
    });
  }, []);
  useEffect(() => {
    if (loaded) saveBiblePrefs({ version: version.id, book, chapter, size, font: fontId, theme: themeId, spacing, compare: compareId, compareCols: compareCols || undefined, byLine: byLine || undefined, notesSide: notesSide || undefined, notesLeft: notesLeft || undefined, twoPages: twoPages || undefined, commentSide: commentSide || undefined, study: studyShow ? undefined : false });
  }, [loaded, version.id, book, chapter, size, fontId, themeId, spacing, compareId, compareCols, byLine, notesSide, notesLeft, twoPages, commentSide, studyShow]);
  // La letra se baja recién cuando se elige. Mientras tanto se sigue leyendo con la anterior.
  useEffect(() => {
    let alive = true;
    loadBibleFont(fontId).then((ok) => { if (alive) setFontReady(ok ? fontId : 'sistema'); });
    return () => { alive = false; };
  }, [fontId]);
  useEffect(() => {
    setPicked(firstVerse ? [firstVerse].filter((n) => n >= 1 && (!verses.length || n <= verses.length)) : []);
    setGoal(firstVerse);
    goalDone.current = false;
    setFirstVerse(undefined);
    setCopied(false);
    setMarksState({});
    chapterMarks(book, chapter).then(setMarksState).catch(() => undefined);
    setNextMarks({});
    return () => { stopNarration(); setSpeaking(-1); setPaused(false); setHeard(0); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book, chapter]);
  useEffect(() => {
    if (!twoPages || !nextPlace) return;
    let alive = true;
    chapterMarks(nextPlace.book, nextPlace.chapter).then((m) => alive && setNextMarks(m)).catch(() => undefined);
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [twoPages, nextPlace?.book, nextPlace?.chapter]);
  // El plan de lectura de la persona (si tiene uno) y lo que ya leyó de él.
  useEffect(() => {
    myBiblePlan().then(async (r) => { setPlan(r); if (r) setRead(await loadRead(r)); }).catch(() => undefined);
    const off = onPlanMarked(setNote);
    const t = setTimeout(() => setNote(null), 6000);
    return () => { off(); clearTimeout(t); };
  }, []);
  useEffect(() => { if (note) { const t = setTimeout(() => setNote(null), 5000); return () => clearTimeout(t); } }, [note]);

  const open = (p: { book: number; chapter: number }) => { setBooksOpen(false); setPlace({ book: p.book, chapter: p.chapter }); };

  /** Anota este capítulo como leído en el plan. Si no es parte del plan, no hace nada. */
  const markRead = async () => {
    if (!plan || !inPlan) return;
    try {
      const r = await markChapterRead(plan, book, chapter);
      setRead(r.read);
      setPlan({ ...plan, done: r.done });
    } catch {
      // Sin internet o sin sesión: se vuelve a intentar la próxima vez que lea este capítulo.
    }
  };
  // Se marca solo: llegar al final del capítulo después de estar al menos 20 segundos en él cuenta como leído
  // (así no se marca con solo pasar rápido por la pantalla). Un capítulo corto que entra entero, a los 20 segundos.
  const openedAt = useRef(Date.now());
  const atEnd = useRef(false);
  const autoDone = useRef(false);
  const view = useRef({ h: 0, content: 0 });
  // Volver a donde se dejó: al abrir, baja a la misma altura del capítulo (salvo que se pidió un versículo puntual).
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const restoreY = useRef(0);
  const placeRef = useRef(place);
  placeRef.current = place;
  useEffect(() => {
    if (start.verse) return;
    loadResume().then(() => {
      const y = savedScroll(start.book, start.chapter);
      if (y > 0 && placeRef.current.book === start.book && placeRef.current.chapter === start.chapter) { restoreY.current = y; tryRestore(); }
    }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Si se abrió en un versículo puntual (una referencia, un tema de la Biblia de estudio), baja hasta él.
  // El texto corre seguido, así que la altura se calcula por la parte del capítulo que hay antes de ese versículo.
  const jumpVerse = useRef(start.verse && start.verse > 1 ? start.verse : 0);
  const versesRef = useRef<string[]>([]);
  versesRef.current = verses;
  const tryJump = () => {
    const v = jumpVerse.current;
    const { h, content } = view.current;
    const all = versesRef.current;
    if (!v || !h || !content || all.length < v || content <= h) return;
    jumpVerse.current = 0;
    const total = all.reduce((n, t) => n + t.length + 4, 0);
    const before = all.slice(0, v - 1).reduce((n, t) => n + t.length + 4, 0);
    const y = Math.max(0, Math.min(content - h, (before / total) * (content - 140) - h * 0.18));
    setTimeout(() => scrollRef.current?.scrollTo({ y, animated: false }), 40);
  };
  const tryRestore = () => {
    const y = restoreY.current;
    const { h, content } = view.current;
    if (!y || !h || !content) return;
    restoreY.current = 0;
    const to = Math.min(y, Math.max(0, content - h));
    setTimeout(() => scrollRef.current?.scrollTo({ y: to, animated: false }), 30);
  };
  /** Lleva el versículo buscado arriba de todo (un poquito de aire arriba). */
  const onGoalLayout = (y: number) => {
    if (goalDone.current) return;
    goalDone.current = true;
    restoreY.current = 0;
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, y - 10), animated: false }), 60);
  };
  // Mientras la Biblia está a la vista queda anotado; si la app se cierra así, al abrirla vuelve acá.
  useFocusEffect(React.useCallback(() => {
    setBibleOpen(true, placeRef.current.book, placeRef.current.chapter);
    return () => setBibleOpen(false, placeRef.current.book, placeRef.current.chapter);
  }, []));
  const firstPlace = useRef(true);
  useEffect(() => {
    if (firstPlace.current) { firstPlace.current = false; return; }
    setBibleOpen(true, book, chapter);
  }, [book, chapter]);
  useEffect(() => { openedAt.current = Date.now(); atEnd.current = false; autoDone.current = false; }, [book, chapter]);
  const tryAutoMark = () => {
    if (autoDone.current || !inPlan || isRead || !verses.length) return;
    if (!atEnd.current || Date.now() - openedAt.current < 20000) return;
    autoDone.current = true;
    markRead();
  };
  useEffect(() => {
    const t = setInterval(tryAutoMark, 4000);
    return () => clearInterval(t);
  });
  const onEndCheck = (y: number) => {
    const { h, content } = view.current;
    if (content > 0 && y + h >= content - 160) { atEnd.current = true; tryAutoMark(); }
  };
  const goNext = () => {
    if (!next) return;
    // Pasar al capítulo siguiente es haber leído este. Con dos páginas se da vuelta la hoja: avanza dos.
    markRead();
    const after = pagesOn ? neighbor(next.book, next.chapter, 1) : null;
    open(after ?? next);
  };
  const goPrev = () => {
    if (!prev) return;
    const before = pagesOn ? neighbor(prev.book, prev.chapter, -1) : null;
    open(before ?? prev);
  };

  const bump = (dir: 1 | -1) => {
    const i = SIZES.indexOf(size);
    setSize(SIZES[Math.max(0, Math.min(SIZES.length - 1, (i < 0 ? 3 : i) + dir))]);
  };
  const toggle = (n: number) => { setCopied(false); setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n])); };
  const text = () => {
    const t = shareVerses(version, book, chapter, picked);
    return t ? `${t}\n${verseLink(WEB_URL, version, book, chapter, Math.min(...picked))}` : t;
  };
  const sorted = [...picked].sort((a, b) => a - b);
  const pickedStudy = study && sorted.length ? studyOfVerses(book, chapter, sorted) : [];

  /** Guarda un cambio (color, nota o guardado) en los versículos tocados. Se ve al instante; si falla, vuelve atrás. */
  const apply = (patch: Partial<Pick<BibleMark, 'color' | 'note' | 'saved' | 'underline'>>, on = sorted) => {
    const before = marks;
    const optimistic = { ...marks };
    for (const v of on) {
      const m: BibleMark = { ...(marks[v] ?? { book, chapter, verse: v, color: null, note: null, saved: false }), ...patch };
      if (!m.color && !m.note && !m.saved) delete optimistic[v]; else optimistic[v] = m;
    }
    setMarksState(optimistic);
    setMarks(book, chapter, before, on, patch).then(setMarksState).catch(() => setMarksState(before));
  };
  const allSaved = sorted.length > 0 && sorted.every((v) => marks[v]?.saved);
  const openNote = () => { setNoteText(marks[sorted[0]]?.note ?? ''); setNoteOpen(true); };

  // Solo se escucha la grabación de la Biblia Gómez (RVG). La voz del teléfono se sacó: sonaba mal.
  // Tocar mientras suena = pausa. Tocar de nuevo = sigue desde donde quedó (no desde el principio).
  const listen = () => {
    if (speaking >= 0 && !paused) { pauseNarration(); setPaused(true); return; }
    const url = narrReady ? narratedUrl(version.id, book, chapter) : null;
    if (!url) return;
    setSpeaking(0);
    setPaused(false);
    playNarration(url, () => { setSpeaking(-1); setPaused(false); setHeard(0); }, (part, playing) => {
      setHeard(part);
      setPaused(!playing && part < 1);
    });
  };

  const family = (bold = false) => (font.regular ? { fontFamily: bold ? font.bold : font.regular } : bold ? { fontWeight: '800' as const } : null);
  // Botón de arriba: en pantallas anchas lleva la palabra al lado del dibujito, así se entiende qué hace.
  const headBtn = (icon: IconName, word: string, label: string, onPress: () => void, on = false) => (
    <Pressable key={word} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} hitSlop={4}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: width >= 600 ? 12 : 9, borderRadius: 12, backgroundColor: on ? look.accent : 'transparent' }}>
      <Feather name={icon} size={19} color={on ? look.bg : look.text} />
      {width >= 600 ? <Text style={{ fontSize: 14, fontWeight: '800', color: on ? look.bg : look.text }}>{word}</Text> : null}
    </Pressable>
  );
  const plainBtn = (icon: IconName, label: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
      <Feather name={icon} size={22} color={look.text} />
    </Pressable>
  );
  const roundBtn = (icon: IconName, label: string, onPress: () => void, big = false, disabled = false) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={{ width: big ? 64 : 46, height: big ? 64 : 46, borderRadius: 32, backgroundColor: look.dark ? '#3A3F45' : '#FFFFFF', alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1,
        shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 4 }}>
      <Feather name={icon} size={big ? 26 : 22} color={look.text} />
    </Pressable>
  );
  const barBtn = (icon: IconName, label: string, onPress: () => void) => (
    <Pressable key={label} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ minWidth: 68, flexGrow: 1, alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 4 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.blueSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={19} color={colors.blueText} />
      </View>
      <Text style={{ fontSize: 11, fontWeight: '700', color: colors.text }} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
  const chip = (label: string, on: boolean, onPress: () => void, extra?: object) => (
    <Pressable key={label} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: on ? colors.blue : colors.border, backgroundColor: on ? colors.blueSoft : colors.bg }}>
      <Text style={[{ fontSize: 14, fontWeight: '700', color: on ? colors.blueText : colors.text }, extra]}>{label}</Text>
    </Pressable>
  );


  // Una tarjeta de "Vista" con un dibujito de cómo queda la pantalla. b = Biblia, b2 = la página siguiente, v = otra versión, n = notas.
  const viewCard = (m: typeof mode, title: string, hint: string, parts: string[], can: boolean) => {
    const on = mode === m;
    const part = (k: string, i: number) => (
      <View key={i} style={{ flex: 1, borderRadius: 4, backgroundColor: k === 'n' ? '#F6E7B8' : k === 'v' || k === 'c' ? colors.blueSoft : '#FFFFFF', borderWidth: 1, borderColor: colors.border, padding: 5, gap: 3 }}>
        {k === 'n'
          ? <Feather name="edit-3" size={12} color="#8A6D00" />
          : k === 'c' ? <Feather name="book-open" size={12} color={colors.blueText} />
          : [0, 1, 2, 3, 4].map((r) => <View key={r} style={{ height: 3, borderRadius: 2, width: r === 4 ? '60%' : '100%', backgroundColor: k === 'v' ? '#9DB8E8' : '#C9CDD2' }} />)}
      </View>
    );
    return (
      <Pressable key={m} disabled={!can} onPress={() => { setMode(m); if (m === 'una' || m === 'paginas' || m === 'comentario') setViewOpen(false); }} accessibilityRole="button" accessibilityState={{ selected: on, disabled: !can }}
        style={{ width: width >= 600 ? '48%' : '100%', flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: 14, borderWidth: on ? 2 : 1, borderColor: on ? colors.blue : colors.border, backgroundColor: on ? colors.blueSoft : colors.bg, opacity: can ? 1 : 0.45 }}>
        <View style={{ width: 78, height: 54, flexDirection: 'row', gap: 3, padding: 4, borderRadius: 8, backgroundColor: look.dark ? '#2A2E33' : '#EEF0F2' }}>{parts.map(part)}</View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: on ? colors.blueText : colors.text }}>{title}</Text>
          <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 18 }}>{can ? hint : tx('En una tablet o una computadora.')}</Text>
        </View>
        {on ? <Feather name="check-circle" size={20} color={colors.blueText} /> : null}
      </Pressable>
    );
  };
  const toolTile = (icon: IconName, title: string, hint: string, onPress: () => void) => (
    <Pressable key={title} onPress={() => { setToolsOpen(false); onPress(); }} accessibilityRole="button" accessibilityLabel={`${title}. ${hint}`}
      style={{ width: width >= 600 ? '31.5%' : '48%', minHeight: 104, padding: 12, gap: 6, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg }}>
      <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.blueSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={19} color={colors.blueText} />
      </View>
      <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{title}</Text>
      <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 16 }}>{hint}</Text>
    </Pressable>
  );
  const notesPanel = (
    <View style={wide ? { width: width >= 1100 ? '46%' : '50%', paddingBottom: embedded ? 0 : insets.bottom } : { height: '52%', borderTopWidth: 1, borderTopColor: look.line, paddingBottom: embedded ? 0 : insets.bottom }}>
      <BibleNotesPanel key={`${book}-${chapter}`} book={book} chapter={chapter} title={`${bookNameIn(version, book)} ${chapter}`} look={look} left={notesLeft} onClose={() => setNotesSide(false)} />
    </View>
  );

  const commentPanel = (
    <View style={wide ? { width: width >= 1100 ? '46%' : '50%', borderLeftWidth: 1, borderLeftColor: look.line, paddingBottom: embedded ? 0 : insets.bottom } : { height: '52%', borderTopWidth: 1, borderTopColor: look.line, paddingBottom: embedded ? 0 : insets.bottom }}>
      <BibleCommentaryPanel onClose={() => setCommentSide(false)} english={version.id === 'kjv'} bookName={bookNameIn(version, book)} book={book} chapter={chapter} verses={sorted} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: look.bg }}>
      <View style={{ paddingTop: insets.top + 8, paddingBottom: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 1, borderBottomColor: look.line, backgroundColor: look.bg }}>
        {!embedded ? (
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tx('Volver')} hitSlop={8} style={{ width: 36, height: 40, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="chevron-left" size={26} color={look.text} />
          </Pressable>
        ) : null}
        <Pressable onPress={() => { booksScrolled.current = false; setBookOpen(single ? null : book); setBooksOpen(true); }} accessibilityRole="button" accessibilityLabel={tx('Elegir libro y capítulo. Estás en {name}', { name: `${bookNameIn(version, book)} ${chapter}` })}
          style={{ paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, backgroundColor: look.dark ? '#FFFFFF14' : '#00000008', flexShrink: 1 }}>
          <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '800', color: look.text }}>{(single ? bookNameIn(version, book) : `${bookNameIn(version, book)} ${chapter}`).toUpperCase()}</Text>
        </Pressable>
        <Pressable onPress={() => (allowedVersions().length > 1 || COMING_VERSIONS.length ? setVersionsOpen(true) : undefined)} accessibilityRole="button" accessibilityLabel={tx('Versión: {name}', { name: version.name })}
          style={{ paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, backgroundColor: look.dark ? '#FFFFFF14' : '#00000008' }}>
          <Text style={{ fontSize: 15, fontWeight: '800', color: look.text }}>{second ? `${version.short} + ${second.short}` : version.short}</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        {studyAllowed ? (
          <Pressable onPress={() => router.push('/biblia/temas')} accessibilityRole="button" accessibilityLabel={tx('Biblia de estudio: los temas y sus colores')} hitSlop={6}
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 2 }}>
            {['#D62839', '#2E9E4F', '#2667D8'].map((c) => <View key={c} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c }} />)}
          </Pressable>
        ) : null}
        {headBtn('columns', tx('Vista'), tx('Vista: una página, dos páginas, dos versiones, comentario o notas al lado'), () => setViewOpen(true), mode !== 'una')}
        {fOn('biblia_buscar') ? headBtn('search', tx('Buscar'), tx('Buscar en la Biblia'), () => router.push({ pathname: '/biblia/buscar', params: { v: version.id } })) : null}
        {headBtn('type', tx('Letra'), tx('Letra, tamaño y fondo'), () => setMenu(true))}
        {headBtn('grid', tx('Más'), tx('Más herramientas de la Biblia'), () => setToolsOpen(true))}
      </View>
      <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column' }}>
      {sideOpen && notesLeft && wide ? notesPanel : null}
      <View style={{ flex: 1 }}>
      <ScrollView ref={scrollRef} key={`${book}-${chapter}`} style={{ flex: 1, backgroundColor: look.bg }} scrollEventThrottle={250}
        onLayout={(e) => { view.current.h = e.nativeEvent.layout.height; onEndCheck(0); tryRestore(); tryJump(); }}
        onContentSizeChange={(_, hgt) => { view.current.content = hgt; onEndCheck(0); tryRestore(); tryJump(); }}
        onScroll={(e) => { const y = e.nativeEvent.contentOffset.y; onEndCheck(y); setBibleScroll(book, chapter, y); }} contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 18, paddingBottom: insets.bottom + 120, width: '100%', maxWidth: second && width >= COMPARE_WIDE ? 1180 : 760, alignSelf: 'center' }}>
        {medidasOn && verses.length ? <ChapterExtras key={`x-${book}-${chapter}`} book={book} chapter={chapter} verses={verses} look={look} english={version.id === 'kjv'} /> : null}
        {note ? (
          <View style={{ backgroundColor: colors.greenSoft, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, marginBottom: 10 }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.greenText }}>{note}</Text>
          </View>
        ) : null}
        {rows && second ? (
          <>
            {/* Dos versiones a la vez. La que se lee va primero (o a la izquierda); la segunda, un poco más clarita. */}
            <View style={{ flexDirection: 'row', gap: 14, marginBottom: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: look.line }}>
              {twoCols ? (
                <>
                  <Text style={{ flex: 1, fontSize: 12, fontWeight: '800', color: look.accent }}>{version.name.toUpperCase()}</Text>
                  <Text style={{ flex: 1, fontSize: 12, fontWeight: '800', color: look.muted }}>{second.name.toUpperCase()}</Text>
                </>
              ) : (
                <Text style={{ flex: 1, fontSize: 12, color: look.muted, lineHeight: 17 }}>
                  {tx('Cada versículo está dos veces: primero en')} <Text style={{ fontWeight: '800', color: look.accent }}>{version.short}</Text> {tx('y abajo, más clarito, en')} <Text style={{ fontWeight: '800' }}>{second.short}</Text>.
                </Text>
              )}
            </View>
            {compareNotice(book, chapter, version.id, second.id) ? (
              <View style={{ backgroundColor: look.dark ? '#3A3320' : '#FFF4D6', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, marginBottom: 10 }}>
                <Text style={{ fontSize: 13, color: look.dark ? '#F1DFA8' : '#6B5200', lineHeight: 18 }}>{tx('En este capítulo las dos Biblias no cuentan igual los versículos. Algún versículo puede quedar al lado del de antes o del de después.')}</Text>
              </View>
            ) : null}
            {rows.map((r) => {
              const n = r.n;
              const on = picked.includes(n);
              const m = marks[n];
              const tags = study?.[n];
              const bg = speaking === n ? { backgroundColor: look.dark ? '#3A4A2A' : '#E4F3D8' } : markStyle(m, look.dark) ?? (tags ? { backgroundColor: studyBg(tags[0].topic.color, look.dark) } : null);
              const deco = on ? { textDecorationLine: 'underline' as const, textDecorationStyle: 'solid' as const, textDecorationColor: look.accent } : null;
              const fsB = twoCols ? fs : Math.round(fs * 0.9);
              const lhB = twoCols ? lh : Math.round(lh * 0.9);
              // Lo que se marca, copia y comparte es de la versión que se lee: si ahí no está ese número, no se puede tocar.
              const press = r.a != null ? () => toggle(n) : undefined;
              const cellA = (
                <Text onPress={press} accessibilityRole={press ? 'button' : undefined} accessibilityLabel={tx('Versículo {n}, {short}. {a}', { n, short: version.short, a: r.a ?? tx('No está en esta Biblia.') })} suppressHighlighting
                  style={[{ fontSize: fs, lineHeight: lh, color: look.text }, twoCols ? { flex: 1 } : null, family()]}>
                  {tags?.filter((h) => h.first).map((h) => <Text key={h.topic.id} style={{ fontSize: Math.round(fs * 0.8), color: h.topic.color }}>{h.topic.icono}{' '}</Text>)}
                  <Text style={[{ fontSize: fs, fontWeight: '800', color: look.accent }, family(true)]}>{n}{' '}</Text>
                  {!twoCols ? <Text style={{ fontSize: Math.round(fs * 0.6), fontWeight: '800', color: look.accent }}>{version.short}{'  '}</Text> : null}
                  {r.a != null ? <Text style={[bg, deco]}>{conMedidas(r.a, version.id === 'kjv' ? 'en' : 'es')}</Text> : <Text style={{ color: look.muted }}>—</Text>}
                  {m?.note ? <Text style={{ color: look.accent }}>{' ✎'}</Text> : null}
                  {m?.saved ? <Text style={{ color: look.accent }}>{' ★'}</Text> : null}
                </Text>
              );
              const cellB = (
                <Text onPress={press} accessibilityRole={press ? 'button' : undefined} accessibilityLabel={tx('Versículo {n}, {short}. {b}', { n, short: second.short, b: r.b ?? tx('No está en esta Biblia.') })} suppressHighlighting
                  style={[{ fontSize: fsB, lineHeight: lhB, color: look.muted }, twoCols ? { flex: 1 } : { marginTop: Math.round(fs * 0.12) }, family()]}>
                  {twoCols ? <Text style={[{ fontSize: fsB, fontWeight: '800' }, family(true)]}>{n}{' '}</Text>
                    : <Text style={{ fontSize: Math.round(fs * 0.6), fontWeight: '800' }}>{second.short}{'  '}</Text>}
                  {r.b != null ? <Text style={[bg, deco]}>{conMedidas(r.b, second.id === 'kjv' ? 'en' : 'es')}</Text> : <Text>—</Text>}
                </Text>
              );
              return (
                <View key={n} onLayout={goal === n ? (e) => onGoalLayout(e.nativeEvent.layout.y) : undefined} style={twoCols
                  ? { flexDirection: 'row', alignItems: 'flex-start', gap: 14, marginBottom: Math.round(fs * 0.45) }
                  : { marginBottom: Math.round(fs * 0.6), paddingBottom: Math.round(fs * 0.45), borderBottomWidth: 1, borderBottomColor: look.line }}>
                  {cellA}
                  {cellB}
                </View>
              );
            })}
          </>
        ) : (
          (() => {
            // Con un versículo buscado, el texto se parte ahí: así se sabe dónde empieza y se lo lleva arriba.
            const cut = goal && goal > 1 && goal <= verses.length ? goal - 1 : 0;
            const part = (from: number, to: number) => verses.slice(from, to).map((t, k) => {
              const i = from + k;
              const n = i + 1;
              const on = picked.includes(n);
              const m = marks[n];
              const tags = study?.[n];
              const bg = speaking === n ? { backgroundColor: look.dark ? '#3A4A2A' : '#E4F3D8' } : markStyle(m, look.dark) ?? (tags ? { backgroundColor: studyBg(tags[0].topic.color, look.dark) } : null);
              return (
                <Text key={n} onPress={() => toggle(n)} accessibilityLabel={tx('Versículo {n}. {t}', { n, t })} suppressHighlighting>
                  {byLine && i ? '\n' : null}
                  {tags?.filter((h) => h.first).map((h) => <Text key={h.topic.id} style={{ fontSize: Math.round(fs * 0.8), color: h.topic.color }}>{h.topic.icono}{'\u00A0'}</Text>)}
                  <Text style={{ fontSize: fs, fontWeight: '800', color: look.accent }}>{n}{'\u00A0'}</Text>
                  <Text style={[bg, on ? { textDecorationLine: 'underline', textDecorationStyle: 'solid', textDecorationColor: look.accent } : null]}>{conMedidas(t, version.id === 'kjv' ? 'en' : 'es')}</Text>
                  {m?.note ? <Text style={{ color: look.accent }}>{' ✎'}</Text> : null}
                  {m?.saved ? <Text style={{ color: look.accent }}>{' ★'}</Text> : null}
                  {' '}
                </Text>
              );
            });
            const style = [{ fontSize: fs, lineHeight: lh, color: look.text }, family()];
            if (!cut) return <Text style={style}>{part(0, verses.length)}</Text>;
            return (
              <>
                <Text style={style}>{part(0, cut)}</Text>
                <Text style={[style, { marginTop: byLine ? 0 : Math.round(lh * 0.2) }]} onLayout={(e) => onGoalLayout(e.nativeEvent.layout.y)}>{part(cut, verses.length)}</Text>
              </>
            );
          })()
        )}
        {!verses.length ? <Text style={{ fontSize: 14, color: look.muted, textAlign: 'center', marginVertical: 24 }}>{tx('Cargando el texto…')}</Text> : null}
        {inPlan ? (
          isRead ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10 }}>
              <Feather name="check-circle" size={16} color={look.accent} />
              <Text style={{ fontSize: 13, fontWeight: '700', color: look.accent }}>{tx('Leído en tu plan')}</Text>
            </View>
          ) : (
            <Button title={tx('Marcar como leído en mi plan')} icon="check" variant="ghost" small onPress={() => { markRead(); }} style={{ marginTop: 10 }} />
          )
        ) : null}
        <Text style={{ fontSize: 12, color: look.muted, textAlign: 'center', marginTop: 28 }}>{tx(version.notice)}{second ? `\n${tx(second.notice)}` : ''}</Text>
      </ScrollView>

      {/* Flotando abajo: capítulo anterior, escuchar y capítulo siguiente */}
      {!picked.length ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: (embedded ? 0 : insets.bottom) + 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22 }}>
          {roundBtn('chevron-left', pagesOn ? tx('Páginas anteriores') : tx('Capítulo anterior'), goPrev, false, !prev)}
          {narrReady > 0 && !!narratedUrl(version.id, book, chapter) && fOn('biblia_audio') ? (
            <View style={{ width: 76, height: 76, alignItems: 'center', justifyContent: 'center' }}>
              {/* Anillo alrededor del botón: se va llenando a medida que avanza el capítulo. */}
              {speaking >= 0 ? (
                <Svg width={76} height={76} style={{ position: 'absolute' }} pointerEvents="none">
                  <Circle cx={38} cy={38} r={35} stroke={look.dark ? '#4A5058' : '#DDE3DA'} strokeWidth={4} fill={look.dark ? '#2A2E33' : '#FFFFFF'} />
                  <Circle cx={38} cy={38} r={35} stroke={colors.green} strokeWidth={4} fill="none" strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 35}`} strokeDashoffset={2 * Math.PI * 35 * (1 - heard)} transform="rotate(-90 38 38)" />
                </Svg>
              ) : null}
              {roundBtn(speaking >= 0 && !paused ? 'pause' : 'play', speaking >= 0 && !paused ? tx('Pausar la lectura') : paused ? tx('Seguir escuchando') : tx('Escuchar el capítulo'), listen, true)}
            </View>
          ) : <View />}
          {roundBtn('chevron-right', pagesOn ? tx('Páginas siguientes') : tx('Capítulo siguiente'), goNext, false, !next)}
        </View>
      ) : null}
      </View>
      {pagesOn && next ? (
        <View style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: look.line }}>
          <ScrollView key={`p2-${next.book}-${next.chapter}`} style={{ flex: 1, backgroundColor: look.bg }}
            contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 18, paddingBottom: insets.bottom + 120, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: look.muted, marginBottom: 8 }}>{`${bookNameIn(version, next.book)} ${next.chapter}`.toUpperCase()}</Text>
            <Text style={[{ fontSize: fs, lineHeight: lh, color: look.text }, family()]}>
              {nextVerses.map((t, k) => {
                const n = k + 1;
                const m = nextMarks[n];
                return (
                  // Tocar un versículo de la segunda página da vuelta la hoja: ese capítulo pasa a la izquierda, con el versículo elegido.
                  <Text key={n} onPress={() => { setFirstVerse(n); open(next); }} accessibilityLabel={tx('Versículo {n}. {t}', { n, t })} suppressHighlighting>
                    {byLine && k ? '\n' : null}
                    <Text style={{ fontSize: fs, fontWeight: '800', color: look.accent }}>{n}{'\u00A0'}</Text>
                    <Text style={markStyle(m, look.dark)}>{t}</Text>
                    {m?.note ? <Text style={{ color: look.accent }}>{' ✎'}</Text> : null}
                    {m?.saved ? <Text style={{ color: look.accent }}>{' ★'}</Text> : null}
                    {' '}
                  </Text>
                );
              })}
            </Text>
            {!nextVerses.length ? <Text style={{ fontSize: 14, color: look.muted, textAlign: 'center', marginVertical: 24 }}>{tx('Cargando el texto…')}</Text> : null}
          </ScrollView>
        </View>
      ) : null}
      {sideOpen && (!notesLeft || !wide) ? notesPanel : null}
      {commentOn ? commentPanel : null}
      </View>

      {/* La lista de libros: se toca el libro y después el capítulo */}
      <Modal visible={booksOpen} animationType="slide" onRequestClose={() => setBooksOpen(false)}>
        <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingBottom: 8 }}>
            <Pressable onPress={() => setBooksOpen(false)} accessibilityRole="button" accessibilityLabel={tx('Cerrar')} hitSlop={8} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name="x" size={22} color={colors.text} />
            </Pressable>
            <Text style={{ flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800', color: colors.text, marginRight: 44 }}>{tx('Libros')}</Text>
          </View>
          {/* La lista abre ya puesta en el libro que se está leyendo (con sus capítulos abiertos), en su lugar de la Biblia:
              un poco para arriba están los libros de antes, un poco para abajo los de después. */}
          <ScrollView ref={booksScroll} contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 30, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
            {BOOKS.map((_, i) => {
              const isOpen = bookOpen === i;
              const one = chaptersIn(i) === 1;
              return (
                <View key={i} onLayout={i === book ? (e) => { if (!booksScrolled.current) { booksScrolled.current = true; const y = Math.max(0, e.nativeEvent.layout.y - 80) /* deja ver el libro de antes: se nota que arriba hay más */; requestAnimationFrame(() => booksScroll.current?.scrollTo({ y, animated: false })); } } : undefined}>
                  {i === OT_COUNT ? <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 10 }} /> : null}
                  <Pressable onPress={() => (one ? open({ book: i, chapter: 1 }) : setBookOpen(isOpen ? null : i))} accessibilityRole="button" accessibilityLabel={bookNameIn(version, i)} style={{ paddingVertical: 13 }}>
                    <Text style={{ fontSize: 20, fontWeight: i === book ? '800' : '500', color: colors.text }}>{bookNameIn(version, i).toUpperCase()}</Text>
                  </Pressable>
                  {isOpen ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 12 }}>
                      {Array.from({ length: chaptersIn(i) }, (_x, k) => k + 1).map((c) => {
                        const here = i === book && c === chapter;
                        return (
                          <Pressable key={c} onPress={() => open({ book: i, chapter: c })} accessibilityRole="button" accessibilityLabel={`${bookNameIn(version, i)} ${c}`}
                            style={{ minWidth: 50, height: 46, paddingHorizontal: 8, borderRadius: 12, backgroundColor: here ? colors.text : colors.input, alignItems: 'center', justifyContent: 'center' }}>
                            <Text style={{ fontSize: 16, fontWeight: '700', color: here ? colors.bg : colors.text }}>{c}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </Modal>

      {/* Elegir la versión */}
      <Modal visible={versionsOpen} transparent animationType="fade" onRequestClose={() => setVersionsOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' }} onPress={() => setVersionsOpen(false)} accessibilityLabel={tx('Cerrar')}>
          <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, paddingBottom: insets.bottom + 18, gap: 4 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text, marginBottom: 6 }}>{tx('Versión')}</Text>
            {allowedVersions().map((v) => (
              <Pressable key={v.id} onPress={() => { setVersionId(v.id); setVersionsOpen(false); }} accessibilityRole="button" accessibilityState={{ selected: v.id === version.id }}
                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 10 }}>
                <Text style={{ flex: 1, fontSize: 17, fontWeight: v.id === version.id ? '800' : '500', color: colors.text }}>{v.name}</Text>
                {v.id === version.id ? <Feather name="check" size={20} color={colors.text} /> : null}
              </Pressable>
            ))}
            {COMING_VERSIONS.map((v) => (
              <View key={v.id} accessibilityLabel={tx('{name}: próximamente', { name: v.name })} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 10 }}>
                <Text style={{ flex: 1, fontSize: 17, fontWeight: '500', color: colors.muted }}>{v.name}</Text>
                <View style={{ paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: colors.amberSoft }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: colors.amberText }}>{tx('Próximamente')}</Text>
                </View>
              </View>
            ))}
          </View>
        </Pressable>
      </Modal>

      {picked.length ? (
        // Lo que se puede hacer con los versículos tocados: arriba la cita, en el medio los colores, abajo las acciones.
        <View style={{ paddingTop: 10, paddingHorizontal: 14, paddingBottom: insets.bottom + 8, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%', maxWidth: 900, alignSelf: 'center' }}>
            <Text style={{ flex: 1, fontSize: 15, fontWeight: '800', color: colors.text }} numberOfLines={1}>{(shareVerses(version, book, chapter, picked) ?? '').split('\n').pop()?.replace(/^[—–-]\s*/, '')}</Text>
            <Pressable onPress={() => { setPicked([]); setCopied(false); }} accessibilityRole="button" accessibilityLabel={tx('Quitar selección')} hitSlop={10}
              style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.border }}>
              <Feather name="x" size={18} color={colors.text} />
            </Pressable>
          </View>
          {pickedStudy.length ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', width: '100%', maxWidth: 900, alignSelf: 'center' }}>
              {pickedStudy.filter((h, i, a) => a.findIndex((x) => x.topic.id === h.topic.id) === i).map((h) => (
                <Pressable key={h.topic.id} onPress={() => setStudyOpen(true)} accessibilityRole="button" accessibilityLabel={tx('Tema: {name}. Tocá para ver la explicación', { name: topicName(h.topic) })}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 11, borderRadius: 999, backgroundColor: h.topic.color }}>
                  <Text style={{ fontSize: 13, color: '#FFFFFF' }}>{h.topic.icono}</Text>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }}>{topicName(h.topic, true)}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {fOn('biblia_marcas') ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: '100%', maxWidth: 900, alignSelf: 'center' }} contentContainerStyle={{ alignItems: 'center', gap: 10 }}>
              <View style={{ flexDirection: 'row', padding: 3, borderRadius: 999, backgroundColor: colors.border }}>
                {[{ u: false, label: tx('Resaltar'), icon: 'edit-2' as const }, { u: true, label: tx('Subrayar'), icon: 'underline' as const }].map((o) => (
                  <Pressable key={o.label} onPress={() => markAs(o.u)} accessibilityRole="button" accessibilityState={{ selected: underline === o.u }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: underline === o.u ? colors.bg : 'transparent' }}>
                    <Feather name={o.icon} size={14} color={colors.text} />
                    <Text style={{ fontSize: 13, fontWeight: underline === o.u ? '800' : '600', color: colors.text }}>{o.label}</Text>
                  </Pressable>
                ))}
              </View>
              {MARK_COLORS.map((c) => {
                const on = sorted.every((v) => marks[v]?.color === c.id && !!marks[v]?.underline === underline);
                return (
                  <Pressable key={c.id} onPress={() => { if (!on) setLastColor(c.id); apply({ color: on ? null : c.id, underline }); }} accessibilityRole="button" accessibilityLabel={tx('Resaltar en {label}', { label: c.label.toLowerCase() })}
                    style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.dot, borderWidth: on ? 3 : 1, borderColor: on ? colors.text : colors.border }} />
                );
              })}
              {recentColors.map((c) => {
                const on = sorted.every((v) => marks[v]?.color === c && !!marks[v]?.underline === underline);
                return (
                  <Pressable key={c} onPress={() => { if (!on) setLastColor(c); apply({ color: on ? null : c, underline }); }} accessibilityRole="button" accessibilityLabel={tx('Resaltar con un color elegido')}
                    style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c, borderWidth: on ? 3 : 1, borderColor: on ? colors.text : colors.border }} />
                );
              })}
              <Pressable onPress={() => setPaletteOpen(true)} accessibilityRole="button" accessibilityLabel={tx('Elegir otro color')}
                style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="plus" size={18} color={colors.muted} />
              </Pressable>
              <Pressable onPress={() => apply({ color: null })} accessibilityRole="button" accessibilityLabel={tx('Quitar el color')}
                style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="slash" size={16} color={colors.muted} />
              </Pressable>
            </ScrollView>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: '100%', maxWidth: 900, alignSelf: 'center' }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between' }}>
            {fOn('biblia_marcas') ? barBtn('edit-3', marks[sorted[0]]?.note ? tx('Ver nota') : tx('Nota'), openNote) : null}
            {barBtn(copied ? 'check' : 'copy', copied ? tx('Copiado') : tx('Copiar'), () => { Clipboard.setStringAsync(text()).then(() => setCopied(true)).catch(() => undefined); })}
            {barBtn('share-2', tx('Compartir'), () => { shareText(text(), `${bookName(book)} ${chapter}`).catch(() => undefined); })}
            {fOn('biblia_marcas') ? barBtn('star', allSaved ? tx('Guardado') : tx('Guardar'), () => apply({ saved: !allSaved })) : null}
            {fOn('biblia_imagen') ? barBtn('image', tx('Imagen'), () => router.push({ pathname: '/biblia/imagen', params: { libro: String(book), cap: String(chapter), vs: sorted.join(','), v: version.id } })) : null}
            {fOn('biblia_comentarios') ? barBtn('book-open', tx('Comentario'), () => setCommentOpen('verso')) : null}
            {fOn('biblia_referencias') ? barBtn('link', tx('Referencias'), () => setRefsOpen(true)) : null}
            {/* Las palabras originales están unidas palabra por palabra al texto de la King James; en las versiones en español no coinciden. */}
            {fOn('biblia_originales') && version.id === 'kjv' ? barBtn('globe', wordsTitle(version), () => setWordsOpen(true)) : null}
          </ScrollView>
        </View>
      ) : null}

      <MedidaSheet value={medida} onClose={() => setMedida(null)} />
      <BibleCommentarySheet visible={!!commentOpen} onClose={() => setCommentOpen(null)} english={version.id === 'kjv'} bookName={bookNameIn(version, book)} book={book} chapter={chapter}
        verses={commentOpen === 'verso' ? sorted : []} />

      <BibleRefsSheet visible={refsOpen} onClose={() => setRefsOpen(false)} version={version} book={book} chapter={chapter} verses={sorted}
        onOpen={(r) => { setRefsOpen(false); router.push({ pathname: '/biblia/leer', params: { libro: String(r.book), cap: String(r.chapter), v: version.id, ver: String(r.verse) } }); }} />

      <BibleStudySheet visible={studyOpen && pickedStudy.length > 0} onClose={() => setStudyOpen(false)} version={version} book={book} chapter={chapter} verses={sorted}
        onOpen={(r) => { setStudyOpen(false); router.push({ pathname: '/biblia/leer', params: { libro: String(r.book), cap: String(r.chapter), v: version.id, ver: String(r.verse) } }); }}
        onTopic={(id) => { setStudyOpen(false); router.push({ pathname: '/biblia/tema', params: { id } }); }} />

      <BibleWordsSheet visible={wordsOpen} onClose={() => setWordsOpen(false)} version={version} book={book} chapter={chapter} verses={sorted}
        onOpen={(r) => { setWordsOpen(false); router.push({ pathname: '/biblia/leer', params: { libro: String(r.book), cap: String(r.chapter), v: version.id, ver: String(r.verse) } }); }} />

      {/* Letra, tamaño, fondo y espacio entre líneas */}
      <Modal visible={menu} transparent animationType="slide" onRequestClose={() => setMenu(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={() => setMenu(false)} accessibilityLabel={tx('Cerrar')} />
        <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '78%' }}>
          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 18, gap: 16, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.text }}>{tx('Letra, tamaño y fondo')}</Text>
              <Pressable onPress={() => setMenu(false)} accessibilityRole="button" accessibilityLabel={tx('Cerrar')} hitSlop={10}><Feather name="x" size={24} color={colors.muted} /></Pressable>
            </View>
            {/* Así queda: un versículo de muestra con la letra, el tamaño, el fondo y el espacio elegidos. */}
            <View style={{ backgroundColor: look.bg, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 16 }}>
              <Text style={[{ fontSize: fs, lineHeight: lh, color: look.text }, family()]}>
                <Text style={[{ fontSize: fs, fontWeight: '800', color: look.accent }, family(true)]}>{'1\u00A0'}</Text>
                {tx('En el principio era el Verbo, y el Verbo era con Dios, y el Verbo era Dios.')}
              </Text>
            </View>
            {studyAllowed ? (
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('BIBLIA DE ESTUDIO POR COLORES')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {chip(tx('Mostrar los colores'), studyShow, () => setStudyShow(true))}
                  {chip(tx('Leer sin colores'), !studyShow, () => setStudyShow(false))}
                  {chip(tx('Ver los temas'), false, () => { setMenu(false); router.push('/biblia/temas'); })}
                </View>
              </View>
            ) : null}
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('LOS VERSÍCULOS')}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {chip(tx('Seguido, como un libro'), !byLine, () => setByLine(false))}
                {chip(tx('Cada versículo en su renglón'), byLine, () => setByLine(true))}
              </View>
            </View>
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('TAMAÑO DE LA LETRA')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Button title="A" variant="outline" small disabled={size <= SIZES[0]} onPress={() => bump(-1)} style={{ width: 64 }} />
                <Text style={{ flex: 1, textAlign: 'center', fontSize: size, color: colors.text }}>{tx('Aa')}</Text>
                <Button title="A" variant="outline" disabled={size >= SIZES[SIZES.length - 1]} onPress={() => bump(1)} style={{ width: 64 }} />
              </View>
            </View>
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('LETRA')}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {BIBLE_FONTS.map((f) => chip(f.label, fontId === f.id, () => setFontId(f.id)))}
              </View>
              <Text style={{ fontSize: 12, color: colors.muted }}>{fontOf(fontId).hint}{fontId !== fontReady ? tx(' · cargando…') : ''}</Text>
            </View>
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('FONDO')}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {chip(tx('Automático'), themeId === 'auto', () => setThemeId('auto'))}
                {BIBLE_THEMES.map((t) => (
                  <Pressable key={t.id} onPress={() => setThemeId(t.id)} accessibilityRole="button" accessibilityLabel={tx('Fondo {label}', { label: t.label.toLowerCase() })} accessibilityState={{ selected: themeId === t.id }}
                    style={{ alignItems: 'center', gap: 4, width: 66 }}>
                    <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: t.bg, borderWidth: themeId === t.id ? 3 : 1, borderColor: themeId === t.id ? colors.blue : colors.border, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontSize: 16, fontWeight: '800', color: t.text }}>A</Text>
                    </View>
                    <Text style={{ fontSize: 11, color: colors.text, textAlign: 'center' }} numberOfLines={1}>{t.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('ESPACIO ENTRE LÍNEAS')}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {SPACINGS.map((s) => chip(s.label, spacing === s.id, () => setSpacing(s.id)))}
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>


      {/* Vista: cómo se reparte la pantalla. Con dibujitos para que se entienda de un vistazo. */}
      <Modal visible={viewOpen} transparent animationType="slide" onRequestClose={() => setViewOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={() => setViewOpen(false)} accessibilityLabel={tx('Cerrar')} />
        <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '85%' }}>
          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 18, gap: 12, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.text }}>{tx('Vista')}</Text>
              <Pressable onPress={() => setViewOpen(false)} accessibilityRole="button" accessibilityLabel={tx('Cerrar')} hitSlop={10}><Feather name="x" size={24} color={colors.muted} /></Pressable>
            </View>
            {!wide ? <Text style={{ fontSize: 13, color: colors.muted, marginTop: -6 }}>{tx('Dos páginas y notas al lado se usan en una tablet o una computadora.')}</Text> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {viewCard('una', tx('Una página'), tx('El capítulo solo, a pantalla completa.'), ['b'], true)}
              {viewCard('paginas', tx('Dos páginas'), tx('Como un libro abierto: este capítulo y el siguiente.'), ['b', 'b2'], wide && !!next)}
              {allowedVersions().length > 1 ? viewCard('versiones', tx('Dos versiones'), tx('El mismo capítulo en dos Biblias, versículo por versículo.'), ['b', 'v'], true) : null}
              {fOn('biblia_comentarios') ? viewCard('comentario', tx('Biblia y comentario'), wide ? tx('El capítulo a un lado y el comentario al otro. Tocá un versículo y el comentario va a ese versículo.') : tx('La Biblia arriba y el comentario abajo. Tocá un versículo y el comentario va a ese versículo.'), ['b', 'c'], true) : null}
              {fOn('biblia_marcas') ? (
                <Pressable key="cuaderno" onPress={() => { setViewOpen(false); router.push({ pathname: '/biblia/cuaderno', params: { libro: String(book), cap: String(chapter), version: version.id } } as never); }} accessibilityRole="button"
                  style={{ width: width >= 600 ? '48%' : '100%', flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg }}>
                  <View style={{ width: 78, height: 54, padding: 4, borderRadius: 8, backgroundColor: look.dark ? '#2A2E33' : '#EEF0F2' }}>
                    <View style={{ flex: 1, borderRadius: 4, backgroundColor: '#FFFDF7', borderWidth: 1, borderColor: colors.border, padding: 5, gap: 3 }}>
                      {[0, 1, 2].map((r) => <View key={r} style={{ height: 3, borderRadius: 2, width: '70%', backgroundColor: '#C9CDD2' }} />)}
                      <View style={{ position: 'absolute', right: 6, top: 8, width: 22, height: 3, borderRadius: 2, backgroundColor: '#1D5FBF', transform: [{ rotate: '-20deg' }] }} />
                      <View style={{ position: 'absolute', left: 4, top: 11, width: 30, height: 6, borderRadius: 2, backgroundColor: '#FFE24A', opacity: 0.6 }} />
                    </View>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{tx('Cuaderno')}</Text>
                    <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 18 }}>{tx('La Biblia como un libro: escribí encima del texto, en el margen y entre capítulos. Ideal con el Apple Pencil.')}</Text>
                  </View>
                  <Feather name="chevron-right" size={20} color={colors.muted} />
                </Pressable>
              ) : null}
              {fOn('biblia_marcas') ? viewCard('notas', tx('Biblia y notas'), wide ? tx('Escribí a mano o con teclado al lado del capítulo.') : tx('La Biblia arriba y tu hoja de notas abajo: con el teclado o con el dedo.'), notesLeft ? ['n', 'b'] : ['b', 'n'], true) : null}
            </View>
            {mode === 'versiones' && second ? (
              <View style={{ gap: 8, paddingTop: 4 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('LA SEGUNDA BIBLIA')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {allowedVersions().filter((v) => v.id !== version.id).map((v) => chip(v.name, second.id === v.id, () => setCompareId(v.id)))}
                </View>
                {!wide ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {chip(tx('Una debajo de la otra'), !compareCols, () => setCompareCols(false))}
                    {chip(tx('En dos columnas'), compareCols, () => setCompareCols(true))}
                  </View>
                ) : null}
                <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Lo que resaltás, anotás, copiás o compartís es de la {name}.', { name: version.name })}</Text>
              </View>
            ) : null}
            {mode === 'notas' ? (
              <View style={{ gap: 8, paddingTop: 4 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('LAS NOTAS VAN')}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {chip(tx('A la izquierda'), notesLeft, () => setNotesLeft(true))}
                  {chip(tx('A la derecha'), !notesLeft, () => setNotesLeft(false))}
                </View>
              </View>
            ) : null}
            {studyAllowed ? (
              <View style={{ gap: 8, paddingTop: 4 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('BIBLIA DE ESTUDIO POR COLORES')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {chip(tx('Mostrar los colores'), studyShow, () => setStudyShow(true))}
                  {chip(tx('Leer sin colores'), !studyShow, () => setStudyShow(false))}
                </View>
              </View>
            ) : null}
            {mode === 'paginas' ? <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Las flechas dan vuelta la hoja: avanzan dos capítulos. Tocá un versículo de la derecha para marcarlo.')}</Text> : null}
          </ScrollView>
        </View>
      </Modal>

      {/* Más: todas las herramientas de la Biblia, cada una con su dibujito y una línea que dice qué hace. */}
      <Modal visible={toolsOpen} transparent animationType="slide" onRequestClose={() => setToolsOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={() => setToolsOpen(false)} accessibilityLabel={tx('Cerrar')} />
        <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '85%' }}>
          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 18, gap: 12, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.text }}>{tx('Herramientas')}</Text>
              <Pressable onPress={() => setToolsOpen(false)} accessibilityRole="button" accessibilityLabel={tx('Cerrar')} hitSlop={10}><Feather name="x" size={24} color={colors.muted} /></Pressable>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {fOn('biblia_buscar') ? toolTile('search', tx('Buscar'), tx('Una palabra, una frase o una cita.'), () => router.push({ pathname: '/biblia/buscar', params: { v: version.id } })) : null}
              {fOn('biblia_buscar') ? toolTile('list', tx('Concordancia'), tx('Todos los versículos con una palabra.'), () => router.push({ pathname: '/biblia/concordancia', params: { v: version.id } })) : null}
              {fOn('biblia_comentarios') ? toolTile('book-open', tx('Comentarios'), tx('La Mies, Matthew Henry, JFB y John Gill sobre este capítulo.'), () => setCommentOpen('capitulo')) : null}
              {fOn('biblia_ayudas') ? toolTile('map', tx('Ayudas de estudio'), tx('Mapas, viajes, línea de tiempo y árbol genealógico.'), () => router.push('/estudio')) : null}
              {fOn('biblia_comentarios') ? toolTile('book', tx('Diccionario bíblico'), tx('Personas, lugares y palabras de la Biblia (Easton).'), () => router.push('/biblia/diccionario')) : null}
              {fOn('biblia_marcas') ? toolTile('bookmark', tx('Mis notas y resaltados'), tx('Todo lo que marcaste y escribiste.'), () => router.push('/biblia/marcas')) : null}
              {fOn('plan_lectura') ? toolTile('calendar', tx('Plan de lectura'), tx('Leé la Biblia con un plan, día por día.'), () => router.push('/plan-lectura')) : null}
              {narrReady > 0 && !!narratedUrl(version.id, book, chapter) && fOn('biblia_audio') ? toolTile('headphones', tx('Escuchar'), tx('Este capítulo leído en voz alta.'), listen) : null}
              {fOn('bosquejos') && canPreach(perms) ? toolTile('folder', tx('Mis bosquejos'), tx('Tu biblioteca de prédicas: por tema, por libro y con buscador.'), () => router.push('/bosquejos' as never)) : null}
              {studyAllowed ? toolTile('droplet', tx('Biblia de estudio La Mies'), tx('Los temas por colores, con sus versículos y notas.'), () => router.push('/biblia/temas')) : null}
              {studyAllowed ? toolTile(studyShow ? 'eye-off' : 'eye', studyShow ? tx('Leer sin colores') : tx('Mostrar los colores'), studyShow ? tx('Apaga los colores de la Biblia de estudio. Los volvés a prender acá mismo.') : tx('Prende otra vez los colores de la Biblia de estudio.'), () => setStudyShow(!studyShow)) : null}
              {fOn('biblia_marcas') ? toolTile('edit-3', tx('Cuaderno'), tx('Escribí encima de la Biblia, como en un libro.'), () => router.push({ pathname: '/biblia/cuaderno', params: { libro: String(book), cap: String(chapter), version: version.id } } as never)) : null}
              {toolTile('columns', tx('Vista'), tx('Una página, dos páginas, dos versiones, comentario o notas.'), () => setViewOpen(true))}
              {toolTile('type', tx('Letra y fondo'), tx('Tamaño, tipo de letra, fondo y espacio.'), () => setMenu(true))}
              {toolTile('info', tx('Acerca de los textos'), tx('De dónde sale cada versión.'), () => router.push('/biblia/textos'))}
            </View>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: colors.blueSoft, borderRadius: 12, padding: 12 }}>
              <Feather name="info" size={18} color={colors.blueText} />
              <Text style={{ flex: 1, fontSize: 14, color: colors.blueText, lineHeight: 20 }}>{tx('Tocá un versículo para resaltarlo, subrayarlo, anotar, copiarlo, compartirlo o ver sus referencias.')}</Text>
            </View>
          </ScrollView>
        </View>
      </Modal>
      {/* La nota del versículo */}
      {/* Elegir cualquier color para resaltar */}
      <Modal visible={paletteOpen} transparent animationType="slide" onRequestClose={() => setPaletteOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={() => setPaletteOpen(false)} accessibilityLabel={tx('Cerrar')} />
        <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, paddingBottom: insets.bottom + 18, gap: 12 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{tx('Elegí un color')}</Text>
          <Text style={{ fontSize: 13, color: colors.muted, marginTop: -6 }}>{underline ? tx('Mové el punto para elegir el color del subrayado.') : tx('Mové el punto para elegir el color del resaltado.')}</Text>
          {paletteOpen ? (
            <ColorWheel underline={underline} start={recentColors[0]} dark={look.dark} textColor={look.text} bg={look.bg}
              onPick={(c) => { setRecentColors((r) => addRecentColor(r, c)); setLastColor(c); apply({ color: c, underline }); setPaletteOpen(false); }} />
          ) : null}
        </View>
      </Modal>

      <Modal visible={noteOpen} transparent animationType="slide" onRequestClose={() => setNoteOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={() => setNoteOpen(false)} accessibilityLabel={tx('Cerrar')} />
        <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, paddingBottom: insets.bottom + 18, gap: 12 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{tx('Nota en {bookName} {chapter}:{sorted}', { bookName: bookName(book), chapter, sorted: sorted[0] })}</Text>
          <TextInput value={noteText} onChangeText={setNoteText} multiline autoFocus placeholder={tx('Escribí lo que querés recordar de este versículo')} placeholderTextColor={colors.muted}
            style={{ minHeight: 120, maxHeight: 260, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, fontSize: 16, color: colors.text, textAlignVertical: 'top' }} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {marks[sorted[0]]?.note ? <Button title={tx('Borrar')} icon="trash-2" variant="outline" onPress={() => { apply({ note: null }, [sorted[0]]); setNoteOpen(false); }} /> : null}
            <Button title={tx('Guardar la nota')} icon="check" style={{ flex: 1 }} onPress={() => { apply({ note: noteText.trim() || null }, [sorted[0]]); setNoteOpen(false); }} />
          </View>
          <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Solo vos ves tus notas. Quedan guardadas en tu cuenta y se ven en cualquier versión de la Biblia.')}</Text>
        </View>
      </Modal>
    </View>
  );
}
