// El cuaderno: la Biblia como un libro de papel donde se escribe encima del texto, en el margen y en el espacio que queda
// entre un capítulo y el siguiente. Todo en una sola hoja que se desliza (tablet y compu; en el celular también anda).
// Con el Apple Pencil: el lápiz escribe y el dedo mueve la hoja. Sin lápiz: tocá la manito para escribir con el dedo.
// Cada capítulo guarda cómo estaba armada su página (versión, letra, renglones, margen) para que lo escrito no se corra.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line, Path } from 'react-native-svg';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { allowedVersions, bookNameIn, chapterText, chaptersIn, versionOf } from '@/lib/bible';
import { useBibleReady } from '@/lib/bibleReady';
import { loadPage, pageImageUrl, savePage, savePageImage } from '@/lib/biblePages';
import { PencilCanvas, pencilKitReady, type PencilRef } from '@/components/PencilCanvas';
import { HIGHLIGHT_COLORS, INK_COLORS, INK_SIZES, strokePath, toolStyle, type BiblePage, type InkStroke, type InkTool, type Lay, type Sobre } from '@/lib/inkPath';
import { BORDE, FINALES, LETRAS, MARGENES, PAGINA, RENGLONES, loadLay, saveLay, touches } from '@/lib/cuaderno';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

type Tool = InkTool | 'borrador';
type Pen = { tool: Tool; color: string; size: number };
type PageApi = { get: () => InkStroke[]; set: (s: InkStroke[]) => void };

const PAPEL = '#FFFDF7', RENGLON = '#E9E3D2', TINTA = '#23262B';

// En la web, con qué se tocó por última vez (mouse, lápiz o dedo): el navegador lo dice antes que el toque llegue acá.
let ultimoPuntero = 'mouse';
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => { ultimoPuntero = (e as PointerEvent).pointerType || 'mouse'; }, true);
}

/** ¿Este toque escribe? El Apple Pencil sí (en iPad trae presión; el dedo no). Con la manito prendida, también el dedo. */
function escribe(e: GestureResponderEvent, dedo: boolean): boolean {
  if (dedo) return true;
  const n = e.nativeEvent as unknown as { force?: number };
  if (Platform.OS === 'web') return ultimoPuntero !== 'touch'; // el mouse y el lápiz escriben; el dedo en la web, solo con la manito
  if (Platform.OS === 'ios') return (n.force ?? 0) > 0;
  return false;
}

function Trazo({ s, k }: { s: InkStroke; k: number }) {
  const st = toolStyle(s.t, s.s * k);
  return <Path d={strokePath(s.p, k)} stroke={s.c} strokeOpacity={st.opacity} strokeWidth={st.width} strokeLinecap={st.cap} strokeLinejoin="round" fill="none" />;
}
const Trazos = React.memo(function Trazos({ strokes, k }: { strokes: InkStroke[]; k: number }) {
  const under = strokes.filter((s) => s.t === 'resaltador');
  const over = strokes.filter((s) => s.t !== 'resaltador');
  return <>{[...under, ...over].map((s, i) => <Trazo key={i} s={s} k={k} />)}</>;
});

/** Un capítulo: su página con el texto, el margen, el espacio para escribir al final y la tinta encima. */
const Capitulo = React.memo(function Capitulo({ book, chapter, lay, W, pen, dedo, onDraw, register, pushUndo, first }: {
  book: number; chapter: number; lay: Lay; W: number; pen: Pen; dedo: boolean; first: boolean;
  onDraw: (on: boolean) => void; register: (key: string, api: PageApi | null) => void; pushUndo: (key: string, prev: InkStroke[]) => void;
}) {
  const key = `${book}-${chapter}`;
  const [page, setPage] = useState<BiblePage | null>(null);
  const [err, setErr] = useState(false);
  const [estado, setEstado] = useState<'' | 'guardando' | 'guardado' | 'error'>('');
  const latest = useRef<BiblePage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);

  useEffect(() => {
    let alive = true;
    loadPage(book, chapter).then((p) => { if (alive) { latest.current = p; setPage(p); } }).catch(() => alive && setErr(true));
    return () => { alive = false; };
  }, [book, chapter]);

  // La página usa cómo estaba armada cuando se escribió; si todavía no tiene nada, usa lo elegido ahora.
  const L = page?.ink?.sobre?.lay ?? lay;
  const pw = L.pw ?? PAGINA; // la página se agranda o achica entera para llenar el ancho
  const s = W / pw;
  const version = versionOf(L.v);
  const ready = useBibleReady([[L.v, book]]);
  const verses = useMemo(() => chapterText(version, book, chapter), [version, book, chapter, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const strokes = page?.ink?.sobre?.strokes ?? [];

  const flush = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const p = latest.current;
    if (!p || !dirty.current) return;
    dirty.current = false;
    setEstado('guardando');
    savePage(p).then(() => setEstado('guardado')).catch(() => { dirty.current = true; setEstado('error'); });
  }, []);
  useEffect(() => () => flush(), [flush]);

  const setSobre = useCallback((part: Partial<Sobre>) => {
    const p = latest.current;
    if (!p) return;
    const old = p.ink?.sobre;
    const next: Sobre = { lay: old?.lay ?? lay, strokes: old?.strokes ?? [], ...(old ?? {}), ...part };
    const empty = !next.strokes.length && !next.pk;
    const ink = { ...(p.ink ?? { w: PAGINA, strokes: [] }), sobre: empty ? undefined : next };
    const np = { ...p, ink };
    latest.current = np; setPage(np); dirty.current = true; setEstado('');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1200);
  }, [lay, flush]);
  const setStrokes = useCallback((next: InkStroke[]) => setSobre({ strokes: next }), [setSobre]);

  // ---- iPad con Apple Pencil: la hoja de Apple encima de la página (el lápiz escribe, el dedo mueve)
  const pkRef = useRef<PencilRef>(null);
  const pkOn = pencilKitReady;
  const [pageH, setPageH] = useState(0);
  const pkLoaded = useRef(false);
  const pkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const imgTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!pkOn || !page || !pageH || pkLoaded.current) return;
    const t = setTimeout(async () => {
      const b64 = latest.current?.ink?.sobre?.pk;
      if (b64) { try { await pkRef.current?.loadBase64Data(b64); } catch { /* hoja vacía */ } }
      pkLoaded.current = true;
      if (first) pkRef.current?.showToolPicker();
    }, 350);
    return () => clearTimeout(t);
  }, [pkOn, page, pageH, first]);
  const pkChanged = () => {
    if (!pkLoaded.current) return;
    if (pkTimer.current) clearTimeout(pkTimer.current);
    pkTimer.current = setTimeout(async () => {
      const data = await pkRef.current?.getBase64Data().catch(() => '');
      const empty = !data || data.length < 300;
      setSobre({ pk: empty ? undefined : data, img: empty ? undefined : latest.current?.ink?.sobre?.img });
      if (imgTimer.current) clearTimeout(imgTimer.current);
      if (empty) return;
      // la foto, para ver lo escrito en el celular, Android o la compu
      imgTimer.current = setTimeout(async () => {
        try {
          const png = await pkRef.current?.getBase64PngData({ scale: 1 });
          if (!png) return;
          const img = await savePageImage(book, chapter, png, '-c');
          setSobre({ img, iw: pw, ih: Math.round(pageH / s) });
        } catch { /* se intenta de nuevo con el próximo cambio */ }
      }, 5000);
    }, 700);
  };
  useEffect(() => () => { if (pkTimer.current) clearTimeout(pkTimer.current); if (imgTimer.current) clearTimeout(imgTimer.current); }, []);

  // En otros aparatos: la foto de lo escrito en el iPad.
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const imgPath = page?.ink?.sobre?.img;
  useEffect(() => {
    if (pkOn || !imgPath) { setImgUrl(null); return; }
    let alive = true;
    pageImageUrl(imgPath).then((u) => alive && setImgUrl(u)).catch(() => undefined);
    return () => { alive = false; };
  }, [pkOn, imgPath]);

  useEffect(() => {
    register(key, { get: () => latest.current?.ink?.sobre?.strokes ?? [], set: setStrokes });
    return () => register(key, null);
  }, [key, register, setStrokes]);

  // ---- escribir
  const [live, setLive] = useState<number[]>([]);
  const pts = useRef<number[]>([]);
  const origin = useRef({ x: 0, y: 0 });
  const erased = useRef(false);
  const at = (e: GestureResponderEvent) => [(e.nativeEvent.pageX - origin.current.x) / s, (e.nativeEvent.pageY - origin.current.y) / s];
  const borrar = (x: number, y: number) => {
    const cur = latest.current?.ink?.sobre?.strokes ?? [];
    const keep = cur.filter((st) => !touches(st, x, y, 16));
    if (keep.length !== cur.length) { if (!erased.current) { pushUndo(key, cur); erased.current = true; } setStrokes(keep); }
  };
  const start = (e: GestureResponderEvent) => {
    onDraw(true);
    origin.current = { x: e.nativeEvent.pageX - e.nativeEvent.locationX, y: e.nativeEvent.pageY - e.nativeEvent.locationY };
    const [x, y] = at(e);
    if (pen.tool === 'borrador') { erased.current = false; borrar(x, y); return; }
    pts.current = [+x.toFixed(1), +y.toFixed(1)];
    setLive(pts.current);
  };
  const move = (e: GestureResponderEvent) => {
    const [x, y] = at(e);
    if (pen.tool === 'borrador') { borrar(x, y); return; }
    const n = pts.current.length;
    if (n >= 2 && Math.abs(pts.current[n - 2] - x) + Math.abs(pts.current[n - 1] - y) < 1.2) return;
    pts.current = [...pts.current, +x.toFixed(1), +y.toFixed(1)];
    setLive(pts.current);
  };
  const end = () => {
    onDraw(false);
    if (pen.tool !== 'borrador' && pts.current.length >= 2) {
      const cur = latest.current?.ink?.sobre?.strokes ?? [];
      pushUndo(key, cur);
      setStrokes([...cur, { c: pen.color, s: pen.size, p: pts.current, t: pen.tool }]);
    }
    pts.current = []; setLive([]);
  };

  const textW = (pw - BORDE * 2 - L.m) * s;
  const lineH = L.f * L.lh * s;
  const [box, setBox] = useState({ y: 0, h: 0 });
  const textEnd = box.y + box.h;
  const blank = L.e * s;
  const renglones = Math.floor(blank / lineH);
  const liveSt = pen.tool !== 'borrador' ? toolStyle(pen.tool, pen.size * s) : null;

  return (
    <View onLayout={(e) => setPageH(e.nativeEvent.layout.height)} style={{ width: W, marginBottom: 14, backgroundColor: PAPEL }}>
      <View style={{ paddingTop: 40 * s, paddingLeft: BORDE * s, width: W }}>
        <Text style={{ width: textW, fontSize: 30 * s, fontWeight: '800', color: TINTA, marginBottom: 18 * s }}>{bookNameIn(version, book)} {chapter}</Text>
        <View onLayout={(e) => setBox({ y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height })} style={{ width: textW }}>
          {verses.length ? (
            <Text style={{ fontSize: L.f * s, lineHeight: lineH, color: TINTA }}>
              {verses.map((v, i) => (
                <Text key={i}><Text style={{ fontSize: L.f * 0.62 * s, fontWeight: '800', color: '#9A8F78' }}>{i + 1} </Text>{v}{'  '}</Text>
              ))}
            </Text>
          ) : <Text style={{ fontSize: 16 * s, color: '#9A8F78' }}>{err ? tx('No se pudo abrir. Revisá la conexión.') : tx('Cargando…')}</Text>}
        </View>
        <View style={{ height: blank }} />
      </View>
      {/* renglones suaves en el espacio para escribir del final y la raya del margen */}
      <Svg pointerEvents="none" width={W} height={textEnd + blank} style={{ position: 'absolute', left: 0, top: 0 }}>
        {L.m ? <Line x1={(pw - BORDE - L.m + 14) * s} x2={(pw - BORDE - L.m + 14) * s} y1={30 * s} y2={textEnd + blank - 20 * s} stroke={RENGLON} strokeWidth={1.2} /> : null}
        {Array.from({ length: renglones }, (_, i) => {
          const y = textEnd + lineH * (i + 1);
          return <Line key={i} x1={BORDE * s} x2={(pw - BORDE) * s} y1={y} y2={y} stroke={RENGLON} strokeWidth={1} />;
        })}
      </Svg>
      {imgUrl && page?.ink?.sobre?.iw ? (
        <Image source={{ uri: imgUrl }} style={{ position: 'absolute', left: 0, top: 0, width: W, height: (page.ink.sobre.ih ?? 0) * (W / page.ink.sobre.iw) }} resizeMode="stretch" pointerEvents="none" />
      ) : null}
      {pkOn ? (
        <>
          {strokes.length ? <Svg pointerEvents="none" width={W} height={pageH || 1} style={{ position: 'absolute', left: 0, top: 0 }}><Trazos strokes={strokes} k={s} /></Svg> : null}
          {pageH ? (
            <PencilCanvas ref={pkRef} policy={dedo ? 'anyinput' : 'pencilonly'} onChange={pkChanged}
              style={{ position: 'absolute', left: 0, top: 0, width: pw, height: pageH / s, transform: [{ scale: s }], transformOrigin: 'top left' }} />
          ) : null}
        </>
      ) : (
      <View
        style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
        onStartShouldSetResponder={(e) => !!page && escribe(e, dedo)}
        onMoveShouldSetResponder={(e) => !!page && escribe(e, dedo)}
        onResponderTerminationRequest={() => false}
        onResponderGrant={start} onResponderMove={move} onResponderRelease={end} onResponderTerminate={end}>
        <Svg pointerEvents="none" width={W} height="100%">
          <Trazos strokes={strokes} k={s} />
          {live.length >= 2 && liveSt ? <Path d={strokePath(live, s)} stroke={pen.color} strokeOpacity={liveSt.opacity} strokeWidth={liveSt.width} strokeLinecap={liveSt.cap} strokeLinejoin="round" fill="none" /> : null}
        </Svg>
      </View>
      )}
      {estado ? (
        <Text style={{ position: 'absolute', right: 12 * s, bottom: 8 * s, fontSize: 11, color: estado === 'error' ? colors.red : '#9A8F78' }}>
          {estado === 'guardando' ? tx('Guardando…') : estado === 'guardado' ? tx('Guardado') : tx('No se guardó. Revisá la conexión.')}
        </Text>
      ) : null}
    </View>
  );
});

const TOOLS: { id: Tool; icon: React.ComponentProps<typeof Feather>['name']; label: () => string }[] = [
  { id: 'pluma', icon: 'pen-tool', label: () => tx('Pluma') },
  { id: 'lapiz', icon: 'edit-2', label: () => tx('Lápiz') },
  { id: 'marcador', icon: 'edit-3', label: () => tx('Marcador') },
  { id: 'resaltador', icon: 'minus', label: () => tx('Resaltador') },
  { id: 'borrador', icon: 'delete', label: () => tx('Borrador') },
];

export default function Cuaderno() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ libro?: string; cap?: string; version?: string }>();
  const book = Math.max(0, Number(params.libro ?? 42) || 0);
  const [first, setFirst] = useState(Math.max(1, Number(params.cap ?? 1) || 1));
  const [lay, setLay] = useState<Lay | null>(null);
  useEffect(() => { loadLay(versionOf(params.version).id).then(setLay); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Las páginas nuevas se arman del ancho de esta pantalla; las ya escritas se agrandan o achican enteras.
  const W = Math.round(width);
  const [tool, setTool] = useState<Tool>('pluma');
  const [colorsOf, setColorsOf] = useState<Record<InkTool, string>>({ pluma: INK_COLORS[0], lapiz: '#4A4F57', marcador: INK_COLORS[1], resaltador: HIGHLIGHT_COLORS[0] });
  const [sizeIx, setSizeIx] = useState(0);
  const [dedo, setDedo] = useState(Platform.OS === 'android');
  const [scroll, setScroll] = useState(true);
  const [armar, setArmar] = useState(false);

  const pen: Pen = { tool, color: tool === 'borrador' ? '#000' : colorsOf[tool], size: INK_SIZES[sizeIx] };
  const pages = useRef<Record<string, PageApi>>({});
  const undo = useRef<{ key: string; prev: InkStroke[] }[]>([]);
  const redo = useRef<{ key: string; prev: InkStroke[] }[]>([]);
  const [, bump] = useState(0);
  const register = useCallback((k: string, api: PageApi | null) => { if (api) pages.current[k] = api; else delete pages.current[k]; }, []);
  const pushUndo = useCallback((k: string, prev: InkStroke[]) => { undo.current.push({ key: k, prev }); if (undo.current.length > 80) undo.current.shift(); redo.current = []; bump((n) => n + 1); }, []);
  const onDraw = useCallback((on: boolean) => setScroll(!on), []);
  const back = (from: typeof undo, to: typeof undo) => {
    const it = from.current.pop();
    if (!it) return;
    const api = pages.current[it.key];
    if (api) { to.current.push({ key: it.key, prev: api.get() }); api.set(it.prev); }
    bump((n) => n + 1);
  };

  const caps = useMemo(() => Array.from({ length: Math.max(0, chaptersIn(book) - first + 1) }, (_, i) => first + i), [book, first]);
  const version = versionOf(lay?.v ?? params.version);

  const opt = (on: boolean, label: string, onPress: () => void) => (
    <Pressable key={label} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: on ? colors.blue : colors.border, backgroundColor: on ? colors.blueSoft : colors.bg }}>
      <Text style={{ fontSize: 14, fontWeight: '700', color: on ? colors.blueText : colors.text }}>{label}</Text>
    </Pressable>
  );
  const setL = (p: Partial<Lay>) => { if (!lay) return; const n = { ...lay, ...p }; setLay(n); saveLay(n); };
  const palette = tool === 'resaltador' ? HIGHLIGHT_COLORS : INK_COLORS.slice(0, 6);

  return (
    <View style={{ flex: 1, backgroundColor: '#D9D4C7' }}>
      <Header title={tx('Cuaderno')} subtitle={`${bookNameIn(version, book)} · ${tx('escribí donde quieras')}`} back
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            {pencilKitReady ? (
              <Pressable onPress={() => setDedo(!dedo)} accessibilityRole="switch" accessibilityState={{ checked: dedo }} accessibilityLabel={tx('Escribir con el dedo')} hitSlop={8}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: dedo ? colors.amberSoft : colors.bgSoft }}>
                <Feather name={dedo ? 'edit-3' : 'move'} size={16} color={dedo ? colors.amberText : colors.text} />
                <Text style={{ fontSize: 12, fontWeight: '800', color: dedo ? colors.amberText : colors.muted }}>{dedo ? tx('El dedo escribe') : tx('El dedo mueve')}</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => setArmar(true)} accessibilityRole="button" accessibilityLabel={tx('Armar el cuaderno')} hitSlop={10}><Feather name="sliders" size={22} color={colors.text} /></Pressable>
          </View>
        } />
      {lay ? (
        <FlatList
          data={caps}
          keyExtractor={(c) => `${book}-${c}`}
          scrollEnabled={scroll}
          initialNumToRender={2}
          windowSize={5}
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          contentContainerStyle={{ paddingTop: 10, paddingBottom: (pencilKitReady ? 120 : 140) + insets.bottom }}
          ListHeaderComponent={first > 1 ? (
            <Pressable onPress={() => setFirst(first - 1)} style={{ alignSelf: 'center', marginBottom: 16, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.7)' }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>{tx('↑ Capítulo {n}', { n: first - 1 })}</Text>
            </Pressable>
          ) : undefined}
          ListFooterComponent={book + 1 < 66 ? (
            <Pressable onPress={() => router.setParams({ libro: String(book + 1), cap: '1' })} style={{ alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.8)' }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>{tx('Seguir con {libro} →', { libro: bookNameIn(version, book + 1) })}</Text>
            </Pressable>
          ) : undefined}
          renderItem={({ item }) => (
            <Capitulo book={book} chapter={item} lay={{ ...lay, pw: W }} W={W} pen={pen} dedo={dedo} onDraw={onDraw} register={register} pushUndo={pushUndo} first={item === first} />
          )}
        />
      ) : null}

      {/* Las herramientas, abajo y flotando (en el iPad con Apple Pencil se usa la barra de Apple) */}
      {pencilKitReady ? null : <View style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 12, alignItems: 'center' }} pointerEvents="box-none">
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center', gap: 6, padding: 8, borderRadius: 18, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, maxWidth: width - 16,
          shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 5 }}>
          {TOOLS.map((t) => (
            <Pressable key={t.id} onPress={() => setTool(t.id)} accessibilityRole="button" accessibilityLabel={t.label()} accessibilityState={{ selected: tool === t.id }}
              style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: tool === t.id ? colors.blueSoft : 'transparent' }}>
              <Feather name={t.icon} size={19} color={tool === t.id ? colors.blueText : colors.text} />
              {t.id !== 'borrador' ? <View style={{ position: 'absolute', bottom: 5, width: 14, height: 3, borderRadius: 2, backgroundColor: colorsOf[t.id] }} /> : null}
            </Pressable>
          ))}
          <View style={{ width: 1, height: 28, backgroundColor: colors.border }} />
          {tool !== 'borrador' ? palette.map((c) => (
            <Pressable key={c} onPress={() => setColorsOf({ ...colorsOf, [tool]: c })} accessibilityRole="button" accessibilityLabel={tx('Color')}
              style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: c, borderWidth: colorsOf[tool as InkTool] === c ? 3 : 1, borderColor: colorsOf[tool as InkTool] === c ? colors.blue : colors.border }} />
          )) : null}
          {tool !== 'borrador' ? [0, 1, 2].map((i) => (
            <Pressable key={i} onPress={() => setSizeIx(i)} accessibilityRole="button" accessibilityLabel={tx('Grosor')}
              style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: sizeIx === i ? colors.blueSoft : 'transparent' }}>
              <View style={{ width: 4 + i * 4, height: 4 + i * 4, borderRadius: 8, backgroundColor: colors.text }} />
            </Pressable>
          )) : null}
          <View style={{ width: 1, height: 28, backgroundColor: colors.border }} />
          <Pressable onPress={() => back(undo, redo)} disabled={!undo.current.length} accessibilityLabel={tx('Deshacer')} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', opacity: undo.current.length ? 1 : 0.35 }}>
            <Feather name="rotate-ccw" size={19} color={colors.text} />
          </Pressable>
          <Pressable onPress={() => back(redo, undo)} disabled={!redo.current.length} accessibilityLabel={tx('Rehacer')} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', opacity: redo.current.length ? 1 : 0.35 }}>
            <Feather name="rotate-cw" size={19} color={colors.text} />
          </Pressable>
          <Pressable onPress={() => setDedo(!dedo)} accessibilityRole="switch" accessibilityState={{ checked: dedo }} accessibilityLabel={tx('Escribir con el dedo')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 36, paddingHorizontal: 10, borderRadius: 12, backgroundColor: dedo ? colors.amberSoft : 'transparent' }}>
            <Feather name={dedo ? 'edit-3' : 'move'} size={17} color={dedo ? colors.amberText : colors.text} />
            <Text style={{ fontSize: 12, fontWeight: '800', color: dedo ? colors.amberText : colors.muted }}>{dedo ? tx('El dedo escribe') : tx('El dedo mueve')}</Text>
          </Pressable>
        </View>
      </View>}

      <Modal visible={armar} transparent animationType="slide" onRequestClose={() => setArmar(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={() => setArmar(false)} />
        <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '85%' }}>
          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 18, gap: 12, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.text }}>{tx('Armar el cuaderno')}</Text>
              <Pressable onPress={() => setArmar(false)} accessibilityLabel={tx('Cerrar')} hitSlop={10}><Feather name="x" size={24} color={colors.muted} /></Pressable>
            </View>
            {lay ? (
              <>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('LETRA')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {LETRAS.map((l) => opt(lay.f === l.f, l.id === 'chica' ? tx('Chica') : l.id === 'mediana' ? tx('Mediana') : tx('Grande'), () => setL({ f: l.f })))}
                </View>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('ESPACIO ENTRE RENGLONES (para escribir entre líneas)')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {RENGLONES.map((l) => opt(lay.lh === l.lh, l.id === 'normal' ? tx('Normal') : l.id === 'amplio' ? tx('Amplio') : tx('Muy amplio'), () => setL({ lh: l.lh })))}
                </View>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('MARGEN PARA ESCRIBIR AL COSTADO')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {MARGENES.map((l) => opt(lay.m === l.m, l.id === 'sin' ? tx('Sin margen') : l.id === 'angosto' ? tx('Angosto') : tx('Ancho'), () => setL({ m: l.m })))}
                </View>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('ESPACIO AL FINAL DE CADA CAPÍTULO')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {FINALES.map((l) => opt(lay.e === l.e, l.id === 'poco' ? tx('Poco') : l.id === 'medio' ? tx('Medio') : tx('Mucho'), () => setL({ e: l.e })))}
                </View>
                {allowedVersions().length > 1 ? (
                  <>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('VERSIÓN')}</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {allowedVersions().map((v) => opt(lay.v === v.id, v.name, () => setL({ v: v.id })))}
                    </View>
                  </>
                ) : null}
                <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 19 }}>
                  {tx('Los capítulos donde ya escribiste quedan como estaban (misma letra, versión y espacios), así lo escrito no se corre de las palabras. Lo nuevo se arma así.')}
                </Text>
              </>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
