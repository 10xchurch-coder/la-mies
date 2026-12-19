// La hoja de notas al lado de la Biblia (tablets): se escribe con el teclado o a mano (Apple Pencil, lápiz o el dedo).
// Una hoja por capítulo. Se guarda sola unos segundos después de cada cambio y al cambiar de capítulo.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, PanResponder, Platform, Pressable, Text, TextInput, View, type GestureResponderEvent } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { Feather } from '@expo/vector-icons';
import { INK_COLORS, INK_SIZES, isEmptyPage, loadPage, savePage, strokePath, type BiblePage, type Ink, type InkStroke } from '@/lib/biblePages';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

type Look = { bg: string; text: string; muted: string; accent: string; line: string; dark: boolean };
type Mode = 'mano' | 'teclado';
type Tool = 'lapiz' | 'borrador';

const PAPER = '#FFFDF7';
const RULE = '#E6E1D3';

function ask(title: string, text: string, yes: string, go: () => void) {
  if (Platform.OS === 'web') { if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${text}`)) go(); return; }
  Alert.alert(title, text, [{ text: tx('Cancelar'), style: 'cancel' }, { text: yes, style: 'destructive', onPress: go }]);
}

/** Los trazos ya terminados: se dibujan una sola vez (no en cada movimiento del lápiz). */
const Strokes = React.memo(function Strokes({ strokes, k }: { strokes: InkStroke[]; k: number }) {
  return (
    <>
      {strokes.map((s, i) => (
        <Path key={i} d={strokePath(s.p, k)} stroke={s.c} strokeWidth={s.s * k} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      ))}
    </>
  );
});

export function BibleNotesPanel({ book, chapter, title, look, left, onClose }: { book: number; chapter: number; title: string; look: Look; left?: boolean; onClose: () => void }) {
  const [page, setPage] = useState<BiblePage | null>(null);
  const [error, setError] = useState('');
  const [state, setState] = useState<'' | 'guardando' | 'guardado' | 'error'>('');
  const [mode, setMode] = useState<Mode>('mano');
  const [tool, setTool] = useState<Tool>('lapiz');
  const [color, setColor] = useState(INK_COLORS[0]);
  const [size, setSize] = useState(INK_SIZES[0]);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [live, setLive] = useState<number[]>([]);
  const history = useRef<InkStroke[][]>([]);
  const latest = useRef<BiblePage | null>(null);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  // Al cambiar de capítulo o cerrar la hoja, se guarda lo que falta.
  useEffect(() => () => flush(), [flush]);

  const change = useCallback((next: BiblePage) => {
    latest.current = next; setPage(next); dirty.current = true; setState('');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1500);
  }, [flush]);

  // Los trazos se guardan en el tamaño de la hoja en que se escribieron; si la hoja cambia de ancho (girar la tablet), se escalan.
  const ink: Ink = page?.ink ?? { w: box.w || 1, strokes: [] };
  const k = box.w && ink.w ? box.w / ink.w : 1;
  const strokes = ink.strokes;

  const setStrokes = (next: InkStroke[], remember = true) => {
    if (!page) return;
    if (remember) { history.current.push(strokes); if (history.current.length > 40) history.current.shift(); }
    change({ ...page, ink: { w: page.ink?.w || box.w || 1, strokes: next } });
  };

  // Para el pan responder (se crea una sola vez): siempre lo último.
  const st = useRef({ tool, color, size, k, strokes, setStrokes });
  st.current = { tool, color, size, k, strokes, setStrokes };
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
      if (st.current.tool === 'borrador') return;
      const { k: kk, color: c, size: s, strokes: ss, setStrokes: set } = st.current;
      const p = pts.current.map((v) => Math.round((v / kk) * 10) / 10);
      pts.current = []; setLive([]);
      if (p.length >= 2) set([...ss, { c, s: s / kk, p }]);
    },
    onPanResponderTerminate: () => { pts.current = []; setLive([]); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  const undo = () => { const prev = history.current.pop(); if (prev) setStrokes(prev, false); };
  const clearAll = () => ask(tx('Borrar lo escrito a mano'), tx('Se borra todo lo que escribiste a mano en este capítulo. Lo escrito con el teclado queda.'), tx('Borrar'), () => setStrokes([]));

  const paper = look.dark ? '#24282D' : PAPER;
  const rule = look.dark ? '#3A3F45' : RULE;
  const ink0 = look.dark ? '#F2F2F2' : INK_COLORS[0];
  const shown = (c: string) => (c === INK_COLORS[0] ? ink0 : c);

  const tab = (m: Mode, icon: React.ComponentProps<typeof Feather>['name'], label: string) => (
    <Pressable onPress={() => { if (m === 'mano') flush(); setMode(m); }} accessibilityRole="button" accessibilityState={{ selected: mode === m }}
      style={{ flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 10, backgroundColor: mode === m ? (look.dark ? '#FFFFFF22' : '#FFFFFF') : 'transparent' }}>
      <Feather name={icon} size={15} color={look.text} />
      <Text style={{ fontSize: 14, fontWeight: '800', color: look.text }}>{label}</Text>
    </Pressable>
  );
  const toolBtn = (icon: React.ComponentProps<typeof Feather>['name'], label: string, on: boolean, onPress: () => void, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on, disabled }} hitSlop={4}
      style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? (look.dark ? '#FFFFFF2A' : '#00000012') : 'transparent', opacity: disabled ? 0.35 : 1 }}>
      <Feather name={icon} size={18} color={look.text} />
    </Pressable>
  );

  const drawn = useMemo(() => strokes.map((s) => (s.c === INK_COLORS[0] ? { ...s, c: ink0 } : s)), [strokes, ink0]);
  const rows = box.h ? Math.floor(box.h / 34) : 0;
  const status = state === 'guardando' ? tx('Guardando…') : state === 'guardado' ? tx('Guardado') : state === 'error' ? tx('Sin guardar: revisá la conexión') : '';

  return (
    <View style={{ flex: 1, backgroundColor: look.dark ? '#1B1E22' : '#F3F1EA', ...(left ? { borderRightWidth: 1, borderRightColor: look.line } : { borderLeftWidth: 1, borderLeftColor: look.line }) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6 }}>
        <Feather name="edit-3" size={18} color={look.accent} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '800', color: look.text }}>{tx('Mis notas · {place}', { place: title })}</Text>
          {status ? <Text style={{ fontSize: 12, color: state === 'error' ? colors.red : look.muted }}>{status}</Text> : null}
        </View>
        <Pressable onPress={() => { flush(); onClose(); }} accessibilityRole="button" accessibilityLabel={tx('Cerrar las notas')} hitSlop={8} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="x" size={22} color={look.muted} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', marginHorizontal: 14, padding: 3, borderRadius: 12, backgroundColor: look.dark ? '#FFFFFF12' : '#0000000D' }}>
        {tab('mano', 'pen-tool', tx('A mano'))}
        {tab('teclado', 'type', tx('Con teclado'))}
      </View>

      {error ? (
        <Text style={{ margin: 16, fontSize: 15, color: colors.red }}>{error}</Text>
      ) : !page ? (
        <Text style={{ margin: 16, fontSize: 15, color: look.muted }}>{tx('Abriendo tu hoja…')}</Text>
      ) : mode === 'teclado' ? (
        <TextInput value={page.body} onChangeText={(t) => change({ ...page, body: t.slice(0, 20000) })} onBlur={flush} multiline
          placeholder={tx('Escribí lo que Dios te muestra en este capítulo…')} placeholderTextColor={look.muted} textAlignVertical="top"
          style={{ flex: 1, margin: 14, padding: 16, borderRadius: 14, backgroundColor: paper, color: look.text, fontSize: 17, lineHeight: 26 }} />
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4, paddingHorizontal: 12, paddingTop: 10 }}>
            {toolBtn('edit-2', tx('Lápiz'), tool === 'lapiz', () => setTool('lapiz'))}
            {toolBtn('delete', tx('Borrador: tocá un trazo para borrarlo'), tool === 'borrador', () => setTool('borrador'))}
            <View style={{ width: 1, height: 24, backgroundColor: look.line, marginHorizontal: 4 }} />
            {INK_COLORS.map((c) => (
              <Pressable key={c} onPress={() => { setColor(c); setTool('lapiz'); }} accessibilityRole="button" accessibilityLabel={tx('Color')} accessibilityState={{ selected: color === c }} hitSlop={3}
                style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: color === c && tool === 'lapiz' ? 2 : 0, borderColor: look.text }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: shown(c) }} />
              </Pressable>
            ))}
            <View style={{ width: 1, height: 24, backgroundColor: look.line, marginHorizontal: 4 }} />
            {INK_SIZES.map((s) => (
              <Pressable key={s} onPress={() => { setSize(s); setTool('lapiz'); }} accessibilityRole="button" accessibilityLabel={s === INK_SIZES[0] ? tx('Punta fina') : s === INK_SIZES[1] ? tx('Punta mediana') : tx('Punta gruesa')}
                accessibilityState={{ selected: size === s }} hitSlop={3}
                style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: size === s ? (look.dark ? '#FFFFFF2A' : '#00000012') : 'transparent' }}>
                <View style={{ width: s + 4, height: s + 4, borderRadius: 99, backgroundColor: look.text }} />
              </Pressable>
            ))}
            <View style={{ flex: 1 }} />
            {toolBtn('rotate-ccw', tx('Deshacer'), false, undo, !history.current.length)}
            {toolBtn('trash-2', tx('Borrar todo lo escrito a mano'), false, clearAll, !strokes.length)}
          </View>
          <View onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} {...pan.panHandlers}
            style={[{ flex: 1, margin: 14, marginTop: 8, borderRadius: 14, backgroundColor: paper, overflow: 'hidden' }, Platform.OS === 'web' ? ({ touchAction: 'none', cursor: tool === 'borrador' ? 'cell' : 'crosshair', userSelect: 'none' } as object) : null]}>
            {box.w ? (
              <Svg width={box.w} height={box.h} pointerEvents="none">
                {Array.from({ length: rows }, (_, i) => <Line key={i} x1={0} x2={box.w} y1={(i + 1) * 34} y2={(i + 1) * 34} stroke={rule} strokeWidth={1} />)}
                <Strokes strokes={drawn} k={k} />
                {live.length ? <Path d={strokePath(live)} stroke={shown(color)} strokeWidth={size} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
              </Svg>
            ) : null}
            {!strokes.length && !live.length && box.w ? (
              <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: '40%', alignItems: 'center', paddingHorizontal: 30 }}>
                <Feather name="pen-tool" size={26} color={look.muted} />
                <Text style={{ marginTop: 8, fontSize: 15, color: look.muted, textAlign: 'center' }}>{tx('Escribí acá con el lápiz o con el dedo.')}</Text>
              </View>
            ) : null}
          </View>
        </>
      )}
      {page && !isEmptyPage(page) && mode === 'mano' && page.body.trim() ? (
        <Text numberOfLines={2} style={{ marginHorizontal: 16, marginBottom: 10, fontSize: 13, color: look.muted }}>{tx('Con teclado: {text}', { text: page.body.trim() })}</Text>
      ) : null}
    </View>
  );
}
