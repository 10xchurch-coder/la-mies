// La hoja de notas al lado de la Biblia (tablets): se escribe a mano (Apple Pencil, lápiz o el dedo) o con el teclado.
// Una hoja por capítulo. Se guarda sola unos segundos después de cada cambio y al cambiar de capítulo.
// Arriba queda limpio: las herramientas se abren tocando la barrita (o el dibujito de la herramienta) y se esconden solas al escribir.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Image, Modal, PanResponder, Platform, Pressable, ScrollView, Text, TextInput, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import { loadPage, pageImageUrl, savePage, savePageImage } from '@/lib/biblePages';
import { PencilCanvas, pencilKitReady, type PencilRef } from '@/components/PencilCanvas';
import { DEFAULT_PAPER, HIGHLIGHT_COLORS, INK_COLORS, INK_SIZES, PAPER_COLORS, PAPER_GAPS, cleanPaper, strokePath, toolStyle,
  type BiblePage, type InkStroke, type InkTool, type Paper, type PaperLines } from '@/lib/inkPath';
import { ColorWheel } from '@/components/ColorWheel';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';
import { router } from 'expo-router';
import { useAuth } from '@/store/auth';
import { useFeatures } from '@/lib/useFeatures';
import { canPreach } from '@/lib/bosquejos';

type Look = { bg: string; text: string; muted: string; accent: string; line: string; dark: boolean };
type Mode = 'mano' | 'teclado';
type Tool = InkTool | 'borrador';

const PAPER_KEY = 'lamies.notas.hoja';
const PEN_KEY = 'lamies.notas.lapices';
const TOOLS: { id: Tool; label: () => string }[] = [
  { id: 'pluma', label: () => tx('Pluma') },
  { id: 'lapiz', label: () => tx('Lápiz') },
  { id: 'marcador', label: () => tx('Marcador') },
  { id: 'resaltador', label: () => tx('Resaltador') },
  { id: 'borrador', label: () => tx('Borrador') },
];
type Pens = Record<InkTool, { c: string; s: number }>;
const DEFAULT_PENS: Pens = {
  pluma: { c: INK_COLORS[0], s: INK_SIZES[0] }, lapiz: { c: '#4A4F57', s: INK_SIZES[1] },
  marcador: { c: INK_COLORS[1], s: INK_SIZES[1] }, resaltador: { c: HIGHLIGHT_COLORS[0], s: INK_SIZES[1] },
};

function ask(title: string, text: string, yes: string, go: () => void) {
  if (Platform.OS === 'web') { if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${text}`)) go(); return; }
  Alert.alert(title, text, [{ text: tx('Cancelar'), style: 'cancel' }, { text: yes, style: 'destructive', onPress: go }]);
}

/** Un trazo con el estilo de su herramienta. El lápiz lleva una segunda línea finita corrida para que se vea "granulado". */
function StrokeView({ s, k, color }: { s: InkStroke; k: number; color: string }) {
  const st = toolStyle(s.t, s.s * k);
  const d = strokePath(s.p, k);
  return (
    <>
      <Path d={d} stroke={color} strokeOpacity={st.opacity} strokeWidth={st.width} strokeLinecap={st.cap} strokeLinejoin="round" fill="none" />
      {s.t === 'lapiz' ? <Path d={d} stroke={color} strokeOpacity={0.25} strokeWidth={Math.max(0.8, st.width * 0.45)} strokeLinecap="round" strokeLinejoin="round" fill="none" translateX={0.7} translateY={0.5} /> : null}
    </>
  );
}

/** Los trazos ya terminados: se dibujan una sola vez (no en cada movimiento). El resaltador va abajo de todo. */
const Strokes = React.memo(function Strokes({ strokes, k, mapColor }: { strokes: InkStroke[]; k: number; mapColor: (c: string) => string }) {
  const under = strokes.filter((s) => s.t === 'resaltador');
  const over = strokes.filter((s) => s.t !== 'resaltador');
  return <>{[...under, ...over].map((s, i) => <StrokeView key={i} s={s} k={k} color={mapColor(s.c)} />)}</>;
});

/** El dibujito de cada herramienta: una raya de muestra con su estilo y el color que tiene. */
function ToolIcon({ tool, color, ink, size = 44 }: { tool: Tool; color: string; ink: string; size?: number }) {
  if (tool === 'borrador') return <Feather name="delete" size={size * 0.48} color={ink} />;
  const st = toolStyle(tool, tool === 'resaltador' ? 3 : tool === 'marcador' ? 3.2 : 3.4);
  return (
    <Svg width={size} height={size * 0.7}>
      <Path d={`M${size * 0.12} ${size * 0.45} Q${size * 0.32} ${size * 0.1} ${size * 0.5} ${size * 0.35} T${size * 0.88} ${size * 0.25}`}
        stroke={color} strokeOpacity={tool === 'resaltador' ? 0.6 : st.opacity} strokeWidth={tool === 'resaltador' ? 11 : st.width} strokeLinecap={st.cap} fill="none" />
    </Svg>
  );
}

export function BibleNotesPanel({ book, chapter, title, look, left, onClose }: { book: number; chapter: number; title: string; look: Look; left?: boolean; onClose: () => void }) {
  const [page, setPage] = useState<BiblePage | null>(null);
  const { perms } = useAuth();
  const { on: featureOn } = useFeatures();
  // Del estudio a la biblioteca: lo escrito con el teclado pasa a un bosquejo nuevo (con el pasaje ya puesto).
  const toOutline = canPreach(perms) && featureOn('bosquejos') ? () => {
    const text = (page?.body ?? '').trim();
    if (!text) { Alert.alert(tx('No hay texto para pasar'), tx('Para pasar tus notas a un bosquejo, escribilas con el teclado (lo escrito a mano no se puede pasar).')); return; }
    router.push({ pathname: '/bosquejos/[id]', params: { id: 'nuevo', pasaje: title, texto: text } });
  } : null;
  const [error, setError] = useState('');
  const [state, setState] = useState<'' | 'guardando' | 'guardado' | 'error'>('');
  const [mode, setMode] = useState<Mode>('mano');
  const [tool, setTool] = useState<Tool>('pluma');
  const [pens, setPens] = useState<Pens>(DEFAULT_PENS);
  const [custom, setCustom] = useState<string[]>([]);
  const [paper, setPaper] = useState<Paper>(DEFAULT_PAPER);
  const [tray, setTray] = useState(false);
  const [paperOpen, setPaperOpen] = useState(false);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [live, setLive] = useState<number[]>([]);
  const history = useRef<InkStroke[][]>([]);
  const future = useRef<InkStroke[][]>([]);
  const latest = useRef<BiblePage | null>(null);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // La hoja (líneas, espacio, color) y las lapiceras se recuerdan en el teléfono para todas las hojas.
  useEffect(() => {
    AsyncStorage.getItem(PAPER_KEY).then((r) => r && setPaper(cleanPaper(JSON.parse(r)))).catch(() => undefined);
    AsyncStorage.getItem(PEN_KEY).then((r) => {
      if (!r) return;
      const o = JSON.parse(r) as { pens?: Partial<Pens>; custom?: string[] };
      setPens((p) => ({ ...p, ...(o.pens ?? {}) }));
      if (Array.isArray(o.custom)) setCustom(o.custom.filter((c) => /^#[0-9a-fA-F]{6}$/.test(c)).slice(0, 6));
    }).catch(() => undefined);
  }, []);
  const savePaper = (p: Paper) => { setPaper(p); AsyncStorage.setItem(PAPER_KEY, JSON.stringify(p)).catch(() => undefined); };
  const savePens = (p: Pens, c = custom) => { setPens(p); setCustom(c); AsyncStorage.setItem(PEN_KEY, JSON.stringify({ pens: p, custom: c })).catch(() => undefined); };

  useEffect(() => {
    let alive = true;
    loadPage(book, chapter)
      .then((p) => {
        if (!alive) return;
        setPage(p); latest.current = p;
        if (p.body.trim() && !(p.ink && p.ink.strokes.length)) setMode('teclado');
      })
      .catch(() => alive && setError(tx('No se pudo abrir tu hoja de notas. Revisá la conexión.')));
    return () => { alive = false; };
  }, [book, chapter]);

  const flush = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const p = latest.current;
    if (!p || !dirty.current) return;
    dirty.current = false;
    setState('guardando');
    savePage(p).then(() => setState('guardado')).catch(() => { dirty.current = true; setState('error'); });
  }, []);
  useEffect(() => () => flush(), [flush]);

  const change = useCallback((next: BiblePage) => {
    latest.current = next; setPage(next); dirty.current = true; setState('');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1500);
  }, [flush]);

  // Los trazos se guardan en el tamaño de la hoja en que se escribieron; si la hoja cambia de ancho (girar la tablet), se escalan.
  const strokes = page?.ink?.strokes ?? [];
  const k = box.w && page?.ink?.w ? box.w / page.ink.w : 1;

  const setStrokes = (next: InkStroke[], remember = true) => {
    const p = latest.current;
    if (!p) return;
    if (remember) { history.current.push(p.ink?.strokes ?? []); if (history.current.length > 60) history.current.shift(); future.current = []; }
    change({ ...p, ink: { ...(p.ink ?? {}), w: p.ink?.w || box.w || 1, strokes: next } });
  };
  const undo = () => { const prev = history.current.pop(); if (prev) { future.current.push(strokes); setStrokes(prev, false); } };
  const redo = () => { const nx = future.current.pop(); if (nx) { history.current.push(strokes); setStrokes(nx, false); } };

  // ---- iPad: la hoja de Apple (PencilKit). Lo de antes (trazos de la hoja común) se ve abajo, como estaba.
  const pk = pencilKitReady;
  const pkRef = useRef<PencilRef>(null);
  const [pkReady, setPkReady] = useState(false);
  const [pkHas, setPkHas] = useState(false);
  const pkKey = useRef('');
  const pkQuiet = useRef(false);
  const pkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const imgTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const boxRef = useRef(box);
  boxRef.current = box;

  // Al abrir un capítulo: se carga su dibujo en la hoja de Apple y aparece la barra de herramientas.
  useEffect(() => {
    if (!pk || !pkReady || mode !== 'mano' || !page) return;
    const key = `${page.book}-${page.chapter}`;
    if (pkKey.current === key) { pkRef.current?.showToolPicker(); return; }
    pkKey.current = key;
    pkQuiet.current = true;
    const data = page.ink?.pk;
    const done = () => { setTimeout(() => { pkQuiet.current = false; }, 400); pkRef.current?.showToolPicker(); };
    pkRef.current?.clear();
    setPkHas(!!data);
    if (data) pkRef.current?.loadBase64Data(data).then(done, done); else done();
  }, [pk, pkReady, mode, page]);
  // La hoja de Apple tarda un momento en estar lista después de aparecer.
  const pkShown = pk && !!page && mode === 'mano';
  useEffect(() => {
    if (!pkShown) { setPkReady(false); pkKey.current = ''; return; }
    const t = setTimeout(() => setPkReady(true), 350);
    return () => clearTimeout(t);
  }, [pkShown]);
  useEffect(() => () => { pkRef.current?.hideToolPicker(); }, []);

  const pkSaveImage = useCallback(() => {
    if (imgTimer.current) clearTimeout(imgTimer.current);
    imgTimer.current = setTimeout(async () => {
      const p = latest.current;
      if (!p?.ink?.pk || !pkRef.current) return;
      try {
        const png = await pkRef.current.getBase64PngData({ scale: 1 });
        const img = await savePageImage(p.book, p.chapter, png);
        const now = latest.current;
        if (now && now.book === p.book && now.chapter === p.chapter && now.ink?.pk) change({ ...now, ink: { ...now.ink, img, iw: boxRef.current.w, ih: boxRef.current.h } });
      } catch { /* la foto es solo para otros aparatos: si falla, se intenta en el próximo cambio */ }
    }, 5000);
  }, [change]);

  const pkChanged = useCallback(() => {
    if (pkQuiet.current) return;
    setPkHas(true);
    if (pkTimer.current) clearTimeout(pkTimer.current);
    pkTimer.current = setTimeout(async () => {
      const p = latest.current;
      if (!p || !pkRef.current) return;
      const data = await pkRef.current.getBase64Data().catch(() => null);
      if (data == null) return;
      // Un dibujo vacío de Apple ocupa unos pocos bytes: si se borró todo, la hoja queda sin dibujo.
      const empty = data.length < 300;
      if (empty) setPkHas(false);
      const ink = { ...(p.ink ?? { w: boxRef.current.w || 1, strokes: [] }), pk: empty ? undefined : data, img: empty ? undefined : p.ink?.img };
      change({ ...p, ink });
      if (!empty) pkSaveImage();
    }, 1200);
  }, [change, pkSaveImage]);

  // En el teléfono, Android o la compu: la foto de lo que se escribió en el iPad.
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const img = !pk ? page?.ink?.img : undefined;
  useEffect(() => {
    setImgUrl(null);
    if (img) pageImageUrl(img).then(setImgUrl).catch(() => setImgUrl(null));
  }, [img]);

  const pen = tool === 'borrador' ? null : pens[tool];
  // Para el pan responder (se crea una sola vez): siempre lo último.
  const st = useRef({ tool, pen, k, strokes, setStrokes });
  st.current = { tool, pen, k, strokes, setStrokes };
  const pts = useRef<number[]>([]);
  const frame = useRef<number | null>(null);

  const at = (e: GestureResponderEvent) => [e.nativeEvent.locationX, e.nativeEvent.locationY];
  const eraseAt = (x: number, y: number) => {
    const { k: kk, strokes: ss, setStrokes: set } = st.current;
    const r = 16;
    const keep = ss.filter((s) => {
      for (let i = 0; i < s.p.length; i += 2) { if (Math.abs(s.p[i] * kk - x) < r && Math.abs(s.p[i + 1] * kk - y) < r) return false; }
      return true;
    });
    if (keep.length !== ss.length) set(keep);
  };

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      setTray(false);
      const [x, y] = at(e);
      if (st.current.tool === 'borrador') { eraseAt(x, y); return; }
      pts.current = [x, y]; setLive([x, y]);
    },
    onPanResponderMove: (e) => {
      const [x, y] = at(e);
      if (st.current.tool === 'borrador') { eraseAt(x, y); return; }
      const p = pts.current; const n = p.length;
      if (n >= 2 && Math.abs(p[n - 2] - x) + Math.abs(p[n - 1] - y) < 1.5) return;
      p.push(x, y);
      if (frame.current == null) frame.current = requestAnimationFrame(() => { frame.current = null; setLive([...pts.current]); });
    },
    onPanResponderRelease: () => {
      const { tool: t, pen: pn, k: kk, strokes: ss, setStrokes: set } = st.current;
      if (t === 'borrador' || !pn) return;
      const p = pts.current.map((v) => Math.round((v / kk) * 10) / 10);
      pts.current = []; setLive([]);
      if (p.length >= 2) set([...ss, { c: pn.c, s: pn.s / kk, p, t }]);
    },
    onPanResponderTerminate: () => { pts.current = []; setLive([]); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  const clearAll = () => ask(tx('Borrar lo escrito a mano'), tx('Se borra todo lo que escribiste a mano en este capítulo. Lo escrito con el teclado queda.'), tx('Borrar'), () => { setStrokes([]); if (pk) pkRef.current?.clear(); setPaperOpen(false); });

  // Colores de la hoja y de la tinta según el fondo: en la hoja oscura, la tinta negra se ve blanca.
  const paperDark = paper.bg === '#24282D';
  const rule = PAPER_COLORS.find((c) => c.id === paper.bg)?.rule ?? '#E6E1D3';
  const mapColor = useCallback((c: string) => (paperDark && c === INK_COLORS[0] ? '#F2F2F2' : c), [paperDark]);
  const inkText = paperDark ? '#F2F2F2' : '#1F2328';
  const ui = look.text;
  const chrome = look.dark ? '#1B1E22' : '#F3F1EA';
  const raised = look.dark ? '#2A2E33' : '#FFFFFF';

  const setPen = (patch: Partial<{ c: string; s: number }>) => { if (tool !== 'borrador') savePens({ ...pens, [tool]: { ...pens[tool], ...patch } }); };
  const palette = tool === 'resaltador' ? HIGHLIGHT_COLORS : INK_COLORS;

  const iconBtn = (icon: React.ComponentProps<typeof Feather>['name'], label: string, onPress: () => void, disabled?: boolean, on?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected: on }} hitSlop={4}
      style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : 1, backgroundColor: on ? (look.dark ? '#FFFFFF22' : '#00000010') : 'transparent' }}>
      <Feather name={icon} size={19} color={ui} />
    </Pressable>
  );
  const status = state === 'guardando' ? tx('Guardando…') : state === 'guardado' ? tx('Guardado') : state === 'error' ? tx('Sin guardar: revisá la conexión') : '';

  // La hoja con sus líneas (renglones, puntos o cuadros).
  const gap = paper.gap;
  const paperLines = box.w ? (() => {
    const rows = Math.floor(box.h / gap), cols = Math.floor(box.w / gap);
    if (paper.lines === 'renglones') return Array.from({ length: rows }, (_, i) => <Line key={`r${i}`} x1={0} x2={box.w} y1={(i + 1) * gap} y2={(i + 1) * gap} stroke={rule} strokeWidth={1} />);
    if (paper.lines === 'cuadros') return [
      ...Array.from({ length: rows }, (_, i) => <Line key={`r${i}`} x1={0} x2={box.w} y1={(i + 1) * gap} y2={(i + 1) * gap} stroke={rule} strokeWidth={1} />),
      ...Array.from({ length: cols }, (_, i) => <Line key={`c${i}`} y1={0} y2={box.h} x1={(i + 1) * gap} x2={(i + 1) * gap} stroke={rule} strokeWidth={1} />),
    ];
    if (paper.lines === 'puntos') {
      const out: React.ReactNode[] = [];
      for (let r = 1; r <= rows; r++) for (let c = 1; c <= cols; c++) out.push(<Circle key={`${r}-${c}`} cx={c * gap} cy={r * gap} r={1.4} fill={rule} />);
      return out;
    }
    return null;
  })() : null;

  // Muestra chiquita de una hoja para el menú "Hoja".
  const linesThumb = (l: PaperLines) => (
    <Svg width={56} height={40}>
      {l === 'renglones' || l === 'cuadros' ? [10, 20, 30].map((y) => <Line key={y} x1={4} x2={52} y1={y} y2={y} stroke="#B9BEC5" strokeWidth={1} />) : null}
      {l === 'cuadros' ? [14, 28, 42].map((x) => <Line key={x} y1={4} y2={36} x1={x} x2={x} stroke="#B9BEC5" strokeWidth={1} />) : null}
      {l === 'puntos' ? [10, 20, 30].flatMap((y) => [12, 24, 36, 48].map((x) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={1.5} fill="#9AA0A8" />)) : null}
    </Svg>
  );
  const choice = (key: string, on: boolean, onPress: () => void, children: React.ReactNode, label: string) => (
    <Pressable key={key} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }}
      style={{ alignItems: 'center', gap: 6, padding: 8, borderRadius: 12, borderWidth: on ? 2 : 1, borderColor: on ? colors.blue : colors.border, backgroundColor: on ? colors.blueSoft : colors.bg, minWidth: 78 }}>
      {children}
      <Text style={{ fontSize: 12, fontWeight: on ? '800' : '600', color: colors.text }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: chrome, ...(left ? { borderRightWidth: 1, borderRightColor: look.line } : { borderLeftWidth: 1, borderLeftColor: look.line }) }}>
      {/* Arriba, una sola fila limpia: título, deshacer/rehacer, a mano o teclado, la hoja y cerrar. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 14, paddingRight: 6, paddingTop: 8, paddingBottom: 4 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '800', color: ui }}>{tx('Mis notas · {place}', { place: title })}</Text>
          <Text numberOfLines={1} style={{ fontSize: 12, color: state === 'error' ? colors.red : look.muted }}>{status || ' '}</Text>
        </View>
        {mode === 'mano' ? iconBtn('corner-up-left', tx('Deshacer'), pk ? () => pkRef.current?.undo() : undo, pk ? false : !history.current.length) : null}
        {mode === 'mano' ? iconBtn('corner-up-right', tx('Rehacer'), pk ? () => pkRef.current?.redo() : redo, pk ? false : !future.current.length) : null}
        {iconBtn(mode === 'mano' ? 'type' : 'pen-tool', mode === 'mano' ? tx('Escribir con teclado') : tx('Escribir a mano'), () => { flush(); if (mode === 'mano') pkRef.current?.hideToolPicker(); setMode(mode === 'mano' ? 'teclado' : 'mano'); setTray(false); })}
        {iconBtn('sliders', tx('La hoja: líneas, espacio y color'), () => setPaperOpen(true))}
        {toOutline ? iconBtn('folder-plus', tx('Pasar a mis bosquejos'), () => { flush(); toOutline(); }) : null}
        {iconBtn('x', tx('Cerrar las notas'), () => { flush(); pkRef.current?.hideToolPicker(); onClose(); })}
      </View>

      {mode === 'mano' ? (
        <>
          <View style={{ flex: 1 }}>
          {/* La barrita: muestra la herramienta de ahora; al tocarla se abren todas. (En iPad está la barra de Apple.) */}
          {!pk ? <Pressable onPress={() => setTray((v) => !v)} accessibilityRole="button" accessibilityLabel={tray ? tx('Esconder las herramientas') : tx('Mostrar las herramientas')} accessibilityState={{ expanded: tray }}
            style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 6, paddingRight: 12, height: 36, borderRadius: 18, backgroundColor: raised, borderWidth: 1, borderColor: look.line, marginTop: 2 }}>
            <ToolIcon tool={tool} color={pen ? mapColor(pen.c) : ui} ink={ui} size={38} />
            <Text style={{ fontSize: 13, fontWeight: '800', color: ui }}>{TOOLS.find((t) => t.id === tool)!.label()}</Text>
            <Feather name={tray ? 'chevron-up' : 'chevron-down'} size={16} color={look.muted} />
          </Pressable> : null}
          {tray && !pk ? (
            // Flota arriba de la hoja (no la empuja): así lo escrito no se corre al abrir o cerrar las herramientas.
            <View style={{ position: 'absolute', top: 44, left: 12, right: 12, zIndex: 10, padding: 10, gap: 10, borderRadius: 16, backgroundColor: raised, borderWidth: 1, borderColor: look.line,
              shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                {TOOLS.map((t) => {
                  const on = tool === t.id;
                  return (
                    <Pressable key={t.id} onPress={() => setTool(t.id)} accessibilityRole="button" accessibilityLabel={t.label()} accessibilityState={{ selected: on }}
                      style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 4, borderRadius: 12, backgroundColor: on ? (look.dark ? '#FFFFFF1A' : '#0000000C') : 'transparent' }}>
                      <View style={{ height: 30, justifyContent: 'center' }}><ToolIcon tool={t.id} color={t.id === 'borrador' ? ui : mapColor(pens[t.id as InkTool].c)} ink={ui} size={44} /></View>
                      <Text style={{ fontSize: 11, fontWeight: on ? '800' : '600', color: ui }}>{t.label()}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {pen ? (
                <>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 8 }}>
                    {[...palette, ...custom].map((c) => (
                      <Pressable key={c} onPress={() => setPen({ c })} accessibilityRole="button" accessibilityLabel={tx('Color')} accessibilityState={{ selected: pen.c === c }} hitSlop={2}
                        style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: pen.c === c ? 2.5 : 0, borderColor: ui }}>
                        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: mapColor(c), borderWidth: 1, borderColor: '#00000018' }} />
                      </Pressable>
                    ))}
                    <Pressable onPress={() => setWheelOpen(true)} accessibilityRole="button" accessibilityLabel={tx('Elegir cualquier color')} hitSlop={2}
                      style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: look.line }}>
                      <Feather name="plus" size={17} color={ui} />
                    </Pressable>
                  </ScrollView>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: look.muted, width: 52 }}>{tx('Grosor')}</Text>
                    {INK_SIZES.map((s) => {
                      const w = toolStyle(tool as InkTool, s).width;
                      return (
                        <Pressable key={s} onPress={() => setPen({ s })} accessibilityRole="button" accessibilityLabel={tx('Grosor {n}', { n: INK_SIZES.indexOf(s) + 1 })} accessibilityState={{ selected: pen.s === s }}
                          style={{ flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: pen.s === s ? (look.dark ? '#FFFFFF1A' : '#0000000C') : 'transparent' }}>
                          <View style={{ width: '60%', height: Math.min(18, Math.max(2, w)), borderRadius: 9, backgroundColor: mapColor(pen.c), opacity: toolStyle(tool as InkTool, s).opacity }} />
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : (
                <Text style={{ fontSize: 13, color: look.muted }}>{tx('Pasá el borrador por un trazo para borrarlo entero.')}</Text>
              )}
            </View>
          ) : null}

          <View onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} {...(pk ? {} : pan.panHandlers)}
            style={[{ flex: 1, margin: 12, marginTop: 8, borderRadius: 14, backgroundColor: paper.bg, overflow: 'hidden', borderWidth: 1, borderColor: look.line },
              Platform.OS === 'web' ? ({ touchAction: 'none', cursor: tool === 'borrador' ? 'cell' : 'crosshair', userSelect: 'none' } as object) : null]}>
            {box.w ? (
              <Svg width={box.w} height={box.h} pointerEvents="none">
                {paperLines}
              </Svg>
            ) : null}
            {box.w && imgUrl && page?.ink?.iw ? (
              <Image source={{ uri: imgUrl }} pointerEvents="none" resizeMode="stretch"
                style={{ position: 'absolute', left: 0, top: 0, width: box.w, height: (box.w * (page.ink.ih ?? box.h)) / page.ink.iw }} />
            ) : null}
            {box.w ? (
              <Svg width={box.w} height={box.h} pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0 }}>
                <Strokes strokes={strokes} k={k} mapColor={mapColor} />
                {live.length && pen ? <StrokeView s={{ c: pen.c, s: pen.s, p: live, t: tool as InkTool }} k={1} color={mapColor(pen.c)} /> : null}
              </Svg>
            ) : null}
            {pk && page ? (
              <PencilCanvas ref={pkRef} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} onChange={pkChanged} />
            ) : null}
            {!strokes.length && !live.length && !pkHas && !imgUrl && box.w && page ? (
              <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: '40%', alignItems: 'center', paddingHorizontal: 30 }}>
                <Feather name="pen-tool" size={26} color={paperDark ? '#9AA0A8' : '#8A8F98'} />
                <Text style={{ marginTop: 8, fontSize: 15, color: paperDark ? '#9AA0A8' : '#8A8F98', textAlign: 'center' }}>{pk ? tx('Escribí acá con el Apple Pencil.') : tx('Escribí acá con el lápiz o con el dedo.')}</Text>
              </View>
            ) : null}
            {!page ? <Text style={{ margin: 16, fontSize: 15, color: error ? colors.red : '#8A8F98' }}>{error || tx('Abriendo tu hoja…')}</Text> : null}
          </View>
          </View>
          {page?.body.trim() ? (
            <Pressable onPress={() => setMode('teclado')} accessibilityRole="button">
              <Text numberOfLines={1} style={{ marginHorizontal: 16, marginBottom: 10, marginTop: -4, fontSize: 13, color: look.muted }}>{tx('Con teclado: {text}', { text: page.body.trim() })}</Text>
            </Pressable>
          ) : null}
        </>
      ) : !page ? (
        <Text style={{ margin: 16, fontSize: 15, color: error ? colors.red : look.muted }}>{error || tx('Abriendo tu hoja…')}</Text>
      ) : (
        <TextInput value={page.body} onChangeText={(t) => change({ ...page, body: t.slice(0, 20000) })} onBlur={flush} multiline
          placeholder={tx('Escribí lo que Dios te muestra en este capítulo…')} placeholderTextColor={paperDark ? '#9AA0A8' : '#8A8F98'} textAlignVertical="top"
          style={{ flex: 1, margin: 12, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: look.line, backgroundColor: paper.bg, color: inkText, fontSize: 17, lineHeight: 26 }} />
      )}

      {/* La hoja: líneas, espacio y color de fondo. */}
      <Modal visible={paperOpen} transparent animationType="fade" onRequestClose={() => setPaperOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', alignItems: 'center', justifyContent: 'center', padding: 20 }} onPress={() => setPaperOpen(false)} accessibilityLabel={tx('Cerrar')}>
          <Pressable onPress={() => undefined} style={{ width: '100%', maxWidth: 460, backgroundColor: colors.bg, borderRadius: 20, padding: 18, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.text }}>{tx('La hoja')}</Text>
              <Pressable onPress={() => setPaperOpen(false)} accessibilityRole="button" accessibilityLabel={tx('Cerrar')} hitSlop={10}><Feather name="x" size={22} color={colors.muted} /></Pressable>
            </View>
            <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('LÍNEAS')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {([['nada', tx('Sin líneas')], ['renglones', tx('Renglones')], ['puntos', tx('Puntos')], ['cuadros', tx('Cuadrícula')]] as [PaperLines, string][]).map(([l, label]) =>
                choice(l, paper.lines === l, () => savePaper({ ...paper, lines: l }), linesThumb(l), label))}
            </View>
            {paper.lines !== 'nada' ? (
              <>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('ESPACIO')}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {PAPER_GAPS.map((g, i) => (
                    <Pressable key={g} onPress={() => savePaper({ ...paper, gap: g })} accessibilityRole="button" accessibilityState={{ selected: paper.gap === g }}
                      style={{ flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center', borderWidth: paper.gap === g ? 2 : 1, borderColor: paper.gap === g ? colors.blue : colors.border, backgroundColor: paper.gap === g ? colors.blueSoft : colors.bg }}>
                      <Text style={{ fontSize: 14, fontWeight: paper.gap === g ? '800' : '600', color: colors.text }}>{[tx('Angosto'), tx('Normal'), tx('Ancho')][i]}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
            <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted }}>{tx('COLOR DE LA HOJA')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {PAPER_COLORS.map((c) => (
                <Pressable key={c.id} onPress={() => savePaper({ ...paper, bg: c.id })} accessibilityRole="button" accessibilityLabel={tx(c.label)} accessibilityState={{ selected: paper.bg === c.id }}
                  style={{ alignItems: 'center', gap: 4, width: 58 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: c.id, borderWidth: paper.bg === c.id ? 3 : 1, borderColor: paper.bg === c.id ? colors.blue : colors.border }} />
                  <Text style={{ fontSize: 11, color: colors.text }}>{tx(c.label)}</Text>
                </Pressable>
              ))}
            </View>
            {strokes.length || pkHas ? (
              <Pressable onPress={clearAll} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 }}>
                <Feather name="trash-2" size={18} color={colors.red} />
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.red }}>{tx('Borrar todo lo escrito a mano')}</Text>
              </Pressable>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Cualquier color, con la misma rueda que se usa para resaltar versículos. */}
      <Modal visible={wheelOpen} transparent animationType="fade" onRequestClose={() => setWheelOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', alignItems: 'center', justifyContent: 'center', padding: 20 }} onPress={() => setWheelOpen(false)} accessibilityLabel={tx('Cerrar')}>
          <Pressable onPress={() => undefined} style={{ width: '100%', maxWidth: 380, backgroundColor: colors.bg, borderRadius: 20, padding: 18, gap: 12 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{tx('Elegí un color')}</Text>
            {wheelOpen && pen ? (
              <ColorWheel ink underline={false} start={pen.c.toLowerCase()} dark={look.dark} textColor={colors.text} bg={paper.bg}
                onPick={(c) => { const next = [c, ...custom.filter((x) => x !== c)].slice(0, 6); savePens({ ...pens, [tool]: { ...pens[tool as InkTool], c } }, next); setWheelOpen(false); }} />
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
