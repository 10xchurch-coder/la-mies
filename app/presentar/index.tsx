// Modo presentación: la pantalla del que maneja (operador). Arma la lista del culto y manda cada diapositiva al proyector.
// Para iglesias que no tienen otro programa: letras del Cancionero, pasajes de la Biblia, fotos, videos,
// cuenta regresiva y música. Se usa desde la computadora y también desde una tablet.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Image, PanResponder, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Header } from '@/components/Screen';
import { Btn, D, Label, Panel, Pill, typeColor } from '@/components/PresentUi';
import { PresentSlide } from '@/components/PresentSlide';
import { StageMini } from '@/components/StageMini';
import { deviceKind, usePresentControl } from '@/lib/presentControl';
import { isYouTube, parseYouTube, ytPath, ytThumb } from '@/lib/youtube';
import { BgField } from '@/components/PresentBgPicker';
import { bgUrl } from '@/lib/presentBg';
import { useChurchLogo } from '@/components/BrandFooter';
import { Button, Card, Empty, Field, Loading, Tag, Toggle } from '@/components/ui';
import { createPresentSet, deletePresentSet, getPresentSet, listPresentSets, listSongs, savePresentSet } from '@/lib/api';
import { allowedVersions, versionOf } from '@/lib/bible';
import { useBibleReady } from '@/lib/bibleReady';
import { pickPresentMedia, presentUrl, removePresentFiles } from '@/lib/files';
import {
  BG_TYPES, BLACK, ITEM_TYPES, SECS_MAX, SECS_MIN, SPEEDS, autoMs, autoNext, autoOf, cleanItems, clock, itemSlides, itemTitle, newId, newItem, parsePassage, stageOf, step, typeInfo,
  type AnnouncementsItem, type LiveSlide, type PresentBg, type LiveState, type MediaRef, type GroupSlide, type PresentItem, type PresentItemType, type RemoteCommand, type Slide,
} from '@/lib/present';
import { createGroup, deleteGroup, getGroup, getServicePlanEntries, listGroups, listServicePlans, loadAnnouncementCards, saveGroup, type PresentGroup, type ServicePlanRow } from '@/lib/presentData';
import { planToItems } from '@/lib/presentExtras';
import { openPresentLink, type LinkStatus, type PresentLink } from '@/lib/presentSync';
import { canPresent } from '@/lib/perms';
import { searchKey } from '@/lib/songs';
import { errorMessage } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import { colors } from '@/theme';
import type { Song } from '@/types';
import { tx, txLocale } from '@/lib/i18n';

type IconName = React.ComponentProps<typeof Feather>['name'];
const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';
const QUICK = 'quick'; // la búsqueda rápida de versículos (no es parte de la lista)
const LIVE_RED = '#D93025';
// La Mies para la computadora (carpeta desktop/, se arma con el workflow "Escritorio").
const DESKTOP_REL = 'https://github.com/10xchurch-coder/la-mies/releases/download/escritorio-v0.2.3/';
const DESKTOP_MAC = `${DESKTOP_REL}La-Mies-Mac.dmg`;
const DESKTOP_WIN = `${DESKTOP_REL}La-Mies-Windows.exe`;

const opened: Partial<Record<'salida' | 'escenario', Window | null>> = {}; // las ventanas que abrió este operador
let toldManual = false;
// Movimiento suave y parejo de la lista (como ProPresenter): una animación propia, que se corta si llega otra.
let scrollAnim = 0;
function glide(box: HTMLElement, target: number) {
  cancelAnimationFrame(scrollAnim);
  const from = box.scrollTop; const dist = target - from;
  if (Math.abs(dist) < 2) return;
  const ms = Math.min(420, 220 + Math.abs(dist) * 0.25);
  const t0 = performance.now();
  const stepFn = (now: number) => {
    const k = Math.min(1, (now - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3); // empieza rápido y frena suave
    box.scrollTop = from + dist * e;
    if (k < 1) scrollAnim = requestAnimationFrame(stepFn);
  };
  scrollAnim = requestAnimationFrame(stepFn);
}
function scrollBoxOf(node: HTMLElement): HTMLElement | null {
  let box: HTMLElement | null = node.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  return box;
} // el aviso de "llevala a mano" se muestra una sola vez por sesión
type ScreenInfo = { label?: string; isPrimary?: boolean; availLeft: number; availTop: number; availWidth: number; availHeight: number; width: number; height: number };

/** Abre la ventana. Con `scr`, la abre ya puesta en esa pantalla (proyector, tele) y ocupándola toda. */
function openWindow(which: 'salida' | 'escenario', scr: ScreenInfo | null, waited: boolean) {
  // La app en la web vive dentro de una carpeta (/la-mies): hay que sumarla a la dirección.
  const base = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');
  const feat = scr
    ? `popup=yes,fullscreen=yes,left=${scr.availLeft},top=${scr.availTop},width=${scr.availWidth},height=${scr.availHeight}`
    : 'popup=yes,width=1280,height=720';
  // Si ya había una ventana abierta (por ejemplo en la pantalla equivocada, o en pantalla completa), se cierra y se abre otra:
  // el navegador y la app de la computadora no mueven una ventana que ya está en pantalla completa, y con el mismo nombre
  // reusan la vieja sin ponerla en la pantalla nueva.
  const prev = opened[which];
  if (prev && !prev.closed) { try { prev.close(); } catch { /* ya no está */ } }
  const w = window.open(`${base}/presentar/${which}`, `lamies-${which}-${Date.now().toString(36)}`, feat);
  opened[which] = w;
  if (!w) {
    // Si recién se pidió el permiso de pantallas, el navegador pide tocar otra vez.
    if (waited) Alert.alert(tx('Tocá el botón otra vez'), tx('Ya tenemos permiso para ver tus pantallas. Tocá de nuevo y la ventana se abre en la pantalla que elijas.'));
    else Alert.alert(tx('El navegador no dejó abrir la ventana'), tx('Permití las ventanas emergentes para esta página y probá de nuevo.'));
    return;
  }
  if (scr) { try { w.moveTo(scr.availLeft, scr.availTop); w.resizeTo(scr.availWidth, scr.availHeight); w.focus(); } catch { /* el navegador no deja */ } }
}

/** Abre la pantalla de salida: en la computadora, en otra ventana. Si hay más pantallas conectadas (proyector, teles), pregunta en cuál. */
async function openOutput(which: 'salida' | 'escenario' = 'salida') {
  if (!isWeb) { router.push(`/presentar/${which}` as Href); return; }
  // En La Mies para la computadora (Mac y Windows) la app pregunta las pantallas sin pedir permiso al navegador.
  const desk = (window as unknown as { lamiesDesktop?: { screens: () => Promise<{ current: number; screens: (ScreenInfo & { id: number })[] }> } }).lamiesDesktop;
  const getScreens = desk
    ? async () => { const d = await desk.screens(); return { screens: d.screens as ScreenInfo[], currentScreen: (d.screens.find((x) => x.id === d.current) ?? d.screens[0]) as ScreenInfo }; }
    : (window as unknown as { getScreenDetails?: () => Promise<{ screens: ScreenInfo[]; currentScreen: ScreenInfo }> }).getScreenDetails;
  if (!getScreens) {
    // Safari y Firefox no dejan elegir la pantalla: se abre la ventana y se lleva a mano.
    openWindow(which, null, false);
    const many = (window.screen as Screen & { isExtended?: boolean }).isExtended;
    const safari = /^((?!chrome|android|crios|edg).)*safari/i.test(navigator.userAgent);
    if ((many || safari) && !toldManual) {
      toldManual = true;
      const mac = /mac/i.test(navigator.platform || navigator.userAgent);
      Alert.alert(
        tx('Para mandarla a otra pantalla'),
        tx('Este navegador no deja elegir la pantalla. Con la app La Mies para la computadora (o con Google Chrome) te pregunta en cuál pantalla mostrarla. Si no, llevá la ventana a mano: en la Mac, menú Ventana → "Mover a" y el nombre de la pantalla.'),
        [
          { text: mac ? tx('Bajar la app para Mac') : tx('Bajar la app para Windows'), onPress: () => { window.open(mac ? DESKTOP_MAC : DESKTOP_WIN, '_blank'); } },
          { text: tx('OK'), style: 'cancel' as const },
        ],
      );
    }
    return;
  }
  const t0 = Date.now();
  let details: { screens: ScreenInfo[]; currentScreen: ScreenInfo } | null = null;
  try { details = await getScreens.call(window); } catch { details = null; }
  const waited = Date.now() - t0 > 1500;
  if (!details) {
    openWindow(which, null, waited);
    Alert.alert(tx('No tenemos permiso para ver tus pantallas'), tx('Por eso la ventana se abre en esta misma pantalla. Para elegir el proyector o la tele, tocá el candado al lado de la dirección, permití "Administración de ventanas" y probá de nuevo.'));
    return;
  }
  const others = details.screens.filter((x) => x !== details!.currentScreen);
  if (!others.length) {
    openWindow(which, null, waited);
    Alert.alert(tx('No encontré otra pantalla'), tx('La computadora ve una sola pantalla. Revisá el cable del proyector o la tele y que las pantallas estén en modo "extendido", no "duplicado". Mientras tanto, la ventana se abrió acá.'));
    return;
  }
  const name = (x: ScreenInfo, i: number) => `${x.label || tx('Pantalla {n}', { n: i + 1 })} (${x.width}×${x.height})`;
  if (others.length === 1) {
    // Hay una sola pantalla más: se abre ahí directo, y se avisa dónde (si la tele está apagada o en otra entrada, parece que no pasó nada).
    openWindow(which, others[0], waited);
    Alert.alert(
      tx('Se abrió en la otra pantalla'),
      tx('La ventana está en: {screen}. Si no la ves, revisá que esa tele o proyector esté prendido y en la entrada de la computadora.', { screen: name(others[0], 0) }),
      [
        { text: tx('Traerla a esta pantalla'), onPress: () => openWindow(which, null, false) },
        { text: tx('OK'), style: 'cancel' as const },
      ],
    );
    return;
  }
  Alert.alert(
    which === 'salida' ? tx('¿En cuál pantalla va la salida?') : tx('¿En cuál pantalla va la vista de escenario?'),
    tx('Elegí la pantalla. La ventana se abre ahí y la ocupa toda.'),
    [
      ...others.map((x, i) => ({ text: name(x, i), onPress: () => openWindow(which, x, false) })),
      { text: tx('En esta misma pantalla'), onPress: () => openWindow(which, null, false) },
      { text: tx('Cancelar'), style: 'cancel' as const },
    ],
  );
}

type Ctrl = ReturnType<typeof usePresentControl>;

/** Activa este aparato para manejar la pantalla. */
async function askControl(ctrl: Ctrl, who: string) {
  const r = await ctrl.take(`${who ? `${who} · ` : ''}${deviceKind()}`);
  if (!r.ok) Alert.alert(tx('No se pudo'), r.error ?? tx('Probá de nuevo.'));
}

export default function Presentar() {
  const { church, perms, profile } = useAuth();
  const [setId, setSetId] = useState<string | null>(null);
  const ctrl = usePresentControl();
  if (!church) return <Loading />;
  if (!canPresent(perms, profile)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Header title={tx('Modo presentación')} back />
        <Empty icon="lock" title={tx('Necesitás permiso')} text={tx('El pastor te puede dar el permiso para manejar la pantalla. Pedíselo: lo activa desde Roles y permisos.')} />
      </View>
    );
  }
  return setId
    ? <Operator key={setId} setId={setId} churchId={church.id} churchName={church.name} onClose={() => setSetId(null)} ctrl={ctrl} who={profile?.display_name ?? ''} />
    : <Sets onOpen={setSetId} ctrl={ctrl} who={profile?.display_name ?? ''} />;
}

// ---------------------------------------------------------------------------------------------
// Elegir o crear la lista del culto
// ---------------------------------------------------------------------------------------------
function Sets({ onOpen, ctrl, who }: { onOpen: (id: string) => void; ctrl: Ctrl; who: string }) {
  const [rows, setRows] = useState<{ id: string; name: string; updated_at: string }[] | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { listPresentSets().then(setRows).catch(() => setRows((o) => o ?? [])); }, []);
  useEffect(load, [load]);

  const create = async () => {
    const today = new Date().toLocaleDateString(txLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
    setBusy(true);
    try { onOpen(await createPresentSet(name.trim() || tx('Culto del {today}', { today }))); }
    catch (e) { Alert.alert(tx('No se pudo crear la lista'), errorMessage(e)); }
    finally { setBusy(false); }
  };
  const remove = (id: string, label: string) => {
    Alert.alert(tx('¿Borrar esta lista?'), tx('"{label}" se borra con sus fotos, videos y audios. Las canciones del Cancionero no se tocan.', { label }), [
      { text: tx('Cancelar'), style: 'cancel' },
      { text: tx('Borrar'), style: 'destructive', onPress: async () => {
        try {
          const full = await getPresentSet(id);
          const media = cleanItems(full?.items).flatMap(mediaOf);
          await deletePresentSet(id);
          removePresentFiles(media.map((m) => m.path));
          load();
        } catch (e) { Alert.alert(tx('No se pudo borrar'), errorMessage(e)); }
      } },
    ]);
  };

  const role = (icon: IconName, title: string, text: string, onPress: () => void) => (
    <Pressable key={title} onPress={onPress} accessibilityRole="button"
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({ flex: 1, minWidth: 200, gap: 6, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: D.border, backgroundColor: hovered ? D.hover : D.panel })}>
      <Feather name={icon} size={20} color={D.text} />
      <Text style={{ fontSize: 14, fontWeight: '800', color: D.text }}>{title}</Text>
      <Text style={{ fontSize: 12, color: D.muted, lineHeight: 17 }}>{text}</Text>
    </Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: D.bg }}>
      <Header title={tx('Modo presentación')} subtitle={tx('Letras, Biblia, fotos y videos en el proyector')} back />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 18, width: '100%', maxWidth: 760, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        {ctrl.ready ? (
          ctrl.isCtrl ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: '#123524', borderWidth: 1, borderColor: D.green }}>
              <Feather name="check-circle" size={20} color={D.green} />
              <Text style={{ flex: 1, fontSize: 14, fontWeight: '800', color: D.text }}>{tx('Este aparato maneja la pantalla')}</Text>
              <Btn title={tx('Desactivar')} kind="quiet" onPress={() => ctrl.release()} />
            </View>
          ) : (
            <View style={{ gap: 10, padding: 14, borderRadius: 12, backgroundColor: D.panel, borderWidth: 1, borderColor: D.border }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: D.text }}>{tx('Este aparato solo mira')}</Text>
              <Text style={{ fontSize: 12.5, color: D.muted, lineHeight: 18 }}>
                {ctrl.list?.length
                  ? tx('Manejan la pantalla: {names}. Desde acá podés ver lo que pasa, pero no cambiarlo.', { names: ctrl.list.map((c) => c.device_name || tx('Otro aparato')).join(', ') })
                  : tx('Todavía ningún aparato está activado para manejar la pantalla. Activá el que va a pasar las diapositivas.')}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Btn title={tx('Ver la pantalla principal')} icon="monitor" kind="primary" onPress={() => router.push('/presentar/salida' as Href)} />
                <Btn title={tx('Ver la vista de escenario')} icon="eye" kind="primary" onPress={() => router.push('/presentar/escenario' as Href)} />
                <Btn title={tx('Activar este aparato para manejar')} icon="sliders" onPress={() => askControl(ctrl, who)} />
              </View>
            </View>
          )
        ) : null}
        <View style={{ gap: 8 }}>
          <Label>{tx('1 · ELEGÍ LA LISTA DEL CULTO')}</Label>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput value={name} onChangeText={setName} placeholder={tx('Nombre de una lista nueva (opcional)')} placeholderTextColor={D.faint} onSubmitEditing={create}
              style={[{ flex: 1, height: 40, paddingHorizontal: 12, borderRadius: 9, backgroundColor: D.panel, borderWidth: 1, borderColor: D.border, color: D.text, fontSize: 14 }, isWeb ? ({ outlineStyle: 'none' } as object) : null]} />
            <Btn title={tx('Nueva lista')} icon="plus" kind="primary" onPress={create} loading={busy} style={{ height: 40 }} />
          </View>
          {rows === null ? <Loading /> : !rows.length ? (
            <Text style={{ fontSize: 13, color: D.muted, lineHeight: 19, paddingVertical: 6 }}>{tx('Todavía no hay listas. Creá una y sumale canciones, pasajes, fotos y videos.')}</Text>
          ) : (
            <View style={{ borderRadius: 12, borderWidth: 1, borderColor: D.border, backgroundColor: D.panel, overflow: 'hidden' }}>
              {rows.map((r, i) => (
                <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: i ? 1 : 0, borderTopColor: D.border }}>
                  <Pressable onPress={() => onOpen(r.id)} accessibilityRole="button"
                    style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: hovered ? D.hover : 'transparent' })}>
                    <Feather name="list" size={16} color={D.muted} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14.5, fontWeight: '800', color: D.text }}>{r.name}</Text>
                      <Text style={{ fontSize: 11.5, color: D.muted }}>{tx('Último cambio: {toLocaleDateString}', { toLocaleDateString: new Date(r.updated_at).toLocaleDateString(txLocale(), { day: 'numeric', month: 'long' }) })}</Text>
                    </View>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: D.blue }}>{tx('Abrir')}</Text>
                  </Pressable>
                  <Btn icon="trash-2" kind="quiet" hint={tx('Borrar lista')} onPress={() => remove(r.id, r.name)} style={{ marginRight: 6 }} />
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={{ gap: 8 }}>
          <Label>{tx('2 · ¿ESTE APARATO VA CONECTADO A UNA PANTALLA?')}</Label>
          <Text style={{ fontSize: 12.5, color: D.muted, lineHeight: 18 }}>{tx('Lo normal: una computadora maneja la lista y otra pantalla (proyector o tele) la muestra. Si este aparato es esa otra pantalla, elegí qué es:')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {role('monitor', tx('Pantalla del proyector'), tx('Muestra la letra y la Biblia a la iglesia.'), () => openOutput('salida'))}
            {role('eye', tx('Vista de escenario'), tx('Para los que cantan y el que predica: lo que sigue y la hora.'), () => openOutput('escenario'))}
            {role('smartphone', tx('Control remoto'), tx('Pasar las diapositivas desde el teléfono.'), () => router.push('/presentar/control' as Href))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const mediaOf = (i: PresentItem): MediaRef[] =>
  (i.type === 'image' || i.type === 'video' || i.type === 'music') ? (i.media ? [i.media] : []) : i.type === 'song' ? (i.audio ? [i.audio] : []) : [];

// ---------------------------------------------------------------------------------------------
// El operador
// ---------------------------------------------------------------------------------------------
function Operator({ setId, churchId, churchName, onClose, ctrl, who }: { setId: string; churchId: string; churchName: string; onClose: () => void; ctrl: Ctrl; who: string }) {
  // Solo los aparatos de control cambian la pantalla. Los demás pueden armar la lista pero no mandar nada.
  const ctrlRef = useRef(ctrl.isCtrl);
  ctrlRef.current = ctrl.isCtrl || !ctrl.ready;
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= 980;
  const logo = useChurchLogo();
  const [name, setName] = useState('');
  const [items, setItems] = useState<PresentItem[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const [adding, setAdding] = useState(false);
  const [liveAt, setLiveAtState] = useState<{ id: string; slide: number } | null>(null);
  // También en una referencia: si llegan dos "siguiente" seguidos (tecla rápida, control remoto), el segundo
  // tiene que partir de donde dejó el primero y no de lo que todavía muestra la pantalla.
  const liveAtRef = useRef<{ id: string; slide: number } | null>(null);
  const setLiveAt = (p: { id: string; slide: number } | null) => { liveAtRef.current = p; setLiveAtState(p); };
  const [live, setLive] = useState<LiveState>(BLACK);
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState<LinkStatus>('conectando');
  const [saving, setSaving] = useState<'ok' | 'saving' | 'error'>('ok');
  const [sound, setSound] = useState<{ id: string; name: string; playing: boolean } | null>(null);
  const [retry, setRetry] = useState(0);
  const [plans, setPlans] = useState<ServicePlanRow[] | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [planBusy, setPlanBusy] = useState(false);
  const [refreshing, setRefreshing] = useState<string | null>(null);
  // Búsqueda rápida de versículos (como en ProPresenter): se escriben una o varias citas y salen al aire sin tocar la lista.
  const [quickQ, setQuickQ] = useState('');
  const [quickPer, setQuickPer] = useState(1);
  const quickInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  // Lo último de la lista y del nombre, para los cambios que terminan más tarde (subir un archivo, traer los anuncios):
  // así no pisan lo que se cambió mientras tanto.
  const itemsRef = useRef<PresentItem[]>([]);
  const nameRef = useRef('');
  const alive = useRef(true);
  const cardsReq = useRef<Record<string, number>>({});
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  // --- Cargar ---
  useEffect(() => {
    getPresentSet(setId).then((s) => {
      if (!s) { setMissing(true); return; }
      const list = cleanItems(s.items);
      itemsRef.current = list;
      nameRef.current = s.name;
      setName(s.name);
      setItems(list);
      setSel(list[0]?.id ?? null);
      // Los anuncios se traen de nuevo cada vez que se abre la lista (si no hay conexión, quedan los guardados).
      list.filter((i) => i.type === 'announcements').forEach((i) => refreshCards(i.id, true));
      // Los grupos de anuncios también: lo último que se cambió en el grupo.
      list.filter((i) => i.type === 'group').forEach((i) => refreshGroup(i.id));
    }).catch(() => setMissing(true));
    listSongs().then(setSongs).catch(() => setSongs([]));
    // El orden del culto es otra parte de la app: si todavía no está, el botón no aparece.
    listServicePlans(churchId).then((p) => { if (alive.current) setPlans(p); }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setId, churchId]);

  // --- Guardar solo, un momento después de cada cambio ---
  const pending = useRef<{ name: string; items: PresentItem[] } | null>(null);
  const touch = (n: string, list: PresentItem[]) => { pending.current = { name: n, items: list }; };
  useEffect(() => {
    if (!pending.current) return;
    setSaving('saving');
    const t = setTimeout(() => {
      const p = pending.current;
      if (!p) return;
      pending.current = null;
      savePresentSet(setId, p.name, p.items)
        .then(() => { if (alive.current && !pending.current) setSaving('ok'); })
        .catch(() => {
          pending.current = pending.current ?? p;
          if (!alive.current) return;
          setSaving('error');
          // Se prueba de nuevo solo en unos segundos (por ejemplo, si se cortó el wifi un momento).
          setTimeout(() => { if (alive.current) setRetry((n) => n + 1); }, 6000);
        });
    }, 1200);
    return () => clearTimeout(t);
  }, [items, name, setId, retry]);
  // Si cierran la pestaña con algo sin guardar, se manda igual.
  useEffect(() => {
    if (!isWeb) return;
    const flush = () => { const p = pending.current; if (p) { pending.current = null; savePresentSet(setId, p.name, p.items).catch(() => undefined); } };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [setId]);
  // Al salir, lo que faltaba guardar se guarda igual.
  useEffect(() => () => { const p = pending.current; if (p) savePresentSet(setId, p.name, p.items).catch(() => undefined); }, [setId]);

  const change = (list: PresentItem[]) => { itemsRef.current = list; touch(nameRef.current, list); setItems(list); };
  const patch = (id: string, part: Partial<PresentItem>) => change(itemsRef.current.map((i) => (i.id === id ? ({ ...i, ...part } as PresentItem) : i)));
  const rename = (n: string) => { nameRef.current = n; touch(n, itemsRef.current); setName(n); };

  /** Trae de la app los anuncios y los eventos de una parte "Anuncios de la app". `quiet`: sin avisar si falla. */
  const refreshCards = async (id: string, quiet = false) => {
    const it = itemsRef.current.find((i) => i.id === id);
    if (!it || it.type !== 'announcements') return;
    if (!quiet) setRefreshing(id);
    const mine = (cardsReq.current[id] = (cardsReq.current[id] ?? 0) + 1);
    try {
      const cards = await loadAnnouncementCards(it);
      // Si mientras tanto se pidió otra vez (cambiaron los días), vale el último pedido.
      if (!alive.current || cardsReq.current[id] !== mine) return;
      const now = itemsRef.current.find((i) => i.id === id);
      if (!now || now.type !== 'announcements') return;
      const same = JSON.stringify(now.cards) === JSON.stringify(cards);
      // Si no cambió nada no se vuelve a guardar la lista.
      if (same && quiet) return;
      patch(id, { cards, loadedAt: Date.now() } as Partial<PresentItem>);
    } catch (e) {
      if (!quiet && alive.current) Alert.alert(tx('No se pudieron traer los anuncios'), errorMessage(e));
    } finally { if (alive.current && !quiet && cardsReq.current[id] === mine) setRefreshing(null); }
  };

  /** Trae lo último de un grupo de anuncios (si no hay conexión, queda la copia guardada en la lista). */
  const refreshGroup = async (id: string) => {
    const it = itemsRef.current.find((i) => i.id === id);
    if (!it || it.type !== 'group' || !it.groupId) return;
    try {
      const g = await getGroup(it.groupId);
      if (!alive.current || !g) return;
      const now = itemsRef.current.find((i) => i.id === id);
      if (!now || now.type !== 'group') return;
      if (now.title === g.name && now.secs === g.secs && JSON.stringify(now.slides) === JSON.stringify(g.slides)) return;
      patch(id, { title: g.name, secs: g.secs, slides: g.slides, loadedAt: Date.now() } as Partial<PresentItem>);
    } catch { /* sin conexión: queda lo guardado */ }
  };

  // Los pasajes en una versión que se baja de a un libro (King James) se arman de nuevo cuando el libro llega.
  const bibleReady = useBibleReady([
    ...(items ?? []).flatMap((i) => { const r = i.type === 'passage' ? parsePassage(i.ref) : null; return r && i.type === 'passage' ? [[i.version, r.book] as [string, number]] : []; }),
    ...quickQ.split(/[;\n]+/).flatMap((x) => { const r = parsePassage(x.trim()); return r ? [[versionOf(undefined).id, r.book] as [string, number]] : []; }),
  ]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const quick = useMemo(() => {
    const parts = quickQ.split(/[;\n]+/).map((x) => x.trim()).filter(Boolean);
    const version = versionOf(undefined).id;
    const ok: PresentItem[] = []; const bad: string[] = [];
    parts.forEach((ref, k) => {
      if (!parsePassage(ref)) { bad.push(ref); return; }
      ok.push({ ...(newItem('passage') as Extract<PresentItem, { type: 'passage' }>), id: `quick-${k}`, ref, version, perSlide: quickPer });
    });
    return { items: ok, bad, slides: ok.flatMap((i) => itemSlides(i, versionOf(i.type === 'passage' ? i.version : undefined))) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickQ, quickPer, bibleReady]);
  const slides = useMemo(() => {
    const m = new Map((items ?? []).map((i) => [i.id, itemSlides(i, versionOf(i.type === 'passage' ? i.version : undefined))]));
    m.set(QUICK, quick.slides);
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, bibleReady, quick]);

  // --- Hablar con la pantalla y con el control remoto ---
  const link = useRef<PresentLink | null>(null);
  const liveRef = useRef<LiveState>(BLACK);
  const lastSlide = useRef<LiveState | null>(null);
  const actions = useRef<Record<RemoteCommand, () => void>>({ next: () => undefined, prev: () => undefined, black: () => undefined, logo: () => undefined });
  // Varios aparatos con el modo presentación abierto: manda el último que tocó algo. Los demás dejan de repetir lo suyo
  // (si no, cada uno repetía su diapositiva cada 5 segundos y la pantalla saltaba de una a otra) y muestran lo que está al aire.
  const leader = useRef(false); // manda recién cuando este aparato cambia algo (no al abrirse)
  const seen = useRef(new Set<string>());
  const [other, setOther] = useState(false);
  useEffect(() => {
    const l: PresentLink = openPresentLink(churchId, {
      onStatus: (st) => {
        setStatus(st);
        // Apenas vuelve la conexión, los otros aparatos reciben lo que está en pantalla (sin esperar el próximo aviso).
        if (st === 'conectado' && leader.current && liveRef.current.at > 0) setTimeout(() => link.current?.sendState({ ...liveRef.current, at: Date.now() }), 0);
      },
      onCommand: (c) => { if (ctrlRef.current) actions.current[c](); },
      onState: (s) => {
        // Lo que repite otro aparato que ya vimos (un "latido" viejo) no cambia nada.
        if (s.stamp === liveRef.current.stamp || seen.current.has(s.stamp)) return;
        seen.current.add(s.stamp);
        // Otro aparato cambió la pantalla recién: ahora manda él. Este muestra lo mismo y deja de repetir lo suyo.
        if (liveRef.current.at > 0 && s.at < liveRef.current.at - 2000) return; // algo más viejo que lo nuestro
        leader.current = false;
        liveRef.current = s;
        if (s.mode === 'slide') lastSlide.current = s;
        setLive(s);
        setOther(true);
      },
    });
    link.current = l;
    // Si se recargó la página en medio del culto, se sigue con lo que ya está en pantalla (no se pone en negro).
    const last = l.lastLocal();
    if (last && Date.now() - last.at < 6 * 3600 * 1000) {
      liveRef.current = last; setLive(last); if (last.mode === 'slide') lastSlide.current = last;
      seen.current.add(last.stamp);
      // Y se recuerda en qué diapositiva de esta lista se estaba, para que "Siguiente" siga desde ahí.
      const at = readPos(setId);
      if (at && at.stamp === last.stamp) setLiveAt({ id: at.id, slide: at.slide });
    }
    // Se repite cada 5 segundos por si un aparato se conectó tarde o se le cortó la señal.
    const beat = setInterval(() => { if (leader.current && liveRef.current.at > 0) l.sendState({ ...liveRef.current, at: Date.now() }); }, 5000);
    return () => { clearInterval(beat); l.close(); link.current = null; };
  }, [churchId, setId]);

  const push = useCallback((s: LiveState) => {
    if (!ctrlRef.current) {
      Alert.alert(tx('Este aparato solo mira'), tx('Solo los aparatos activados para manejar pueden cambiar la pantalla.'), [
        { text: tx('Activar este aparato para manejar'), onPress: () => askControl(ctrl, who) },
        { text: tx('OK'), style: 'cancel' as const },
      ]);
      return;
    }
    seen.current.add(s.stamp);
    leader.current = true;
    setOther(false);
    liveRef.current = s;
    if (s.mode === 'slide') lastSlide.current = s;
    setLive(s);
    link.current?.sendState(s);
  }, []);

  const req = useRef(0);
  const slidesRef = useRef(slides);
  slidesRef.current = slides;
  // `hold`: la tocaron a mano en un grupo que da vueltas: queda quieta esa sola (no pasa a la siguiente) hasta tocar "Seguir".
  const show = useCallback(async (id: string, index: number, hold = false) => {
    if (!ctrlRef.current) { push(liveRef.current); return; } // avisa que este aparato solo mira
    const s: Slide | undefined = slidesRef.current.get(id)?.[index];
    if (!s) return;
    const mine = ++req.current;
    let out: LiveSlide;
    if (s.kind === 'image' || s.kind === 'video') {
      const url = await presentUrl(s.media.path).catch(() => null);
      if (mine !== req.current) return;
      if (!url) { Alert.alert(tx('No se pudo abrir el archivo'), tx('Revisá la conexión y probá de nuevo.')); return; }
      out = s.kind === 'image' ? { kind: 'image', url } : { kind: 'video', url, playing: true, startedAt: Date.now(), gain: videoGainRef.current };
    } else if (s.kind === 'countdown') {
      out = { kind: 'countdown', endsAt: Date.now() + s.minutes * 60000, message: s.message };
    } else {
      // Letra o pasaje sobre una foto: se manda el link de la foto (la pantalla la baja sola).
      const it = itemsRef.current.find((i) => i.id === id);
      const url = s.kind === 'text' && it?.bg ? await bgUrl(it.bg) : null;
      if (mine !== req.current) return;
      out = url && s.kind === 'text' ? { ...s, bg: url, dim: it?.dim ?? 0.5 } : s;
    }
    setLiveAt({ id, slide: index });
    if (id !== QUICK) setSel(id);
    setPaused(hold);
    // Para la vista de escenario: qué parte es y qué diapositiva sigue.
    const list = itemsRef.current;
    // Los versículos de la búsqueda rápida también le muestran a los de atrás lo que sigue.
    const stage = id === QUICK
      ? stageOf([{ title: tx('Versículo'), slides: slidesRef.current.get(QUICK) ?? [], loop: false }], { item: 0, slide: index })
      : stageOf(
        list.map((i) => ({ title: itemTitle(i), slides: slidesRef.current.get(i.id) ?? [], loop: !!autoOf(i)?.loop })),
        { item: list.findIndex((i) => i.id === id), slide: index },
      );
    const stamp = newId();
    writePos(setId, { id, slide: index, stamp });
    push({ v: 1, mode: 'slide', slide: out, stamp, at: Date.now(), ...(stage ? { stage } : {}) });
  }, [push, setId]);

  const move = (dir: 1 | -1) => {
    const list = items ?? [];
    const counts = list.map((i) => slides.get(i.id)?.length ?? 0);
    const cur = liveAtRef.current;
    // Si lo que está al aire es la búsqueda rápida, se pasa dentro de esos versículos.
    if (cur?.id === QUICK) {
      const n = slides.get(QUICK)?.length ?? 0;
      const to = cur.slide + dir;
      if (to >= 0 && to < n) show(QUICK, to);
      return;
    }
    const at = cur ? list.findIndex((i) => i.id === cur.id) : -1;
    let next = step(counts, at >= 0 && cur ? { item: at, slide: cur.slide } : null, dir);
    // Si todavía no hay nada en pantalla, arranca por la parte elegida.
    if (at < 0 && dir === 1) {
      const chosen = list.findIndex((i) => i.id === sel);
      if (chosen >= 0 && counts[chosen] > 0) next = { item: chosen, slide: 0 };
    }
    if (next) show(list[next.item].id, next.slide, !!autoOf(list[next.item])?.loop);
  };
  const toggleMode = (mode: 'black' | 'logo') => {
    if (liveRef.current.mode === mode) {
      // Tocar de nuevo vuelve a lo que estaba.
      if (lastSlide.current) {
        const stamp = newId();
        if (liveAtRef.current) writePos(setId, { ...liveAtRef.current, stamp });
        push({ ...lastSlide.current, stamp, at: Date.now() });
      }
      return;
    }
    // En negro o con el logo, la vista de escenario sigue mostrando lo que viene.
    const stage = lastSlide.current?.stage;
    push({ v: 1, mode, slide: null, stamp: newId(), at: Date.now(), ...(stage ? { stage } : {}) });
  };
  actions.current = { next: () => move(1), prev: () => move(-1), black: () => toggleMode('black'), logo: () => toggleMode('logo') };

  // --- Teclado (en la computadora) ---
  useEffect(() => {
    if (!isWeb) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      // "/" o "V": escribir un versículo para mostrarlo ya.
      if (k === '/' || k === 'v') { e.preventDefault(); quickInput.current?.focus(); return; }
      const c: RemoteCommand | null =
        k === 'arrowright' || k === 'arrowdown' || k === ' ' || k === 'pagedown' ? 'next'
        : k === 'arrowleft' || k === 'arrowup' || k === 'pageup' ? 'prev'
        : k === 'b' ? 'black' : k === 'l' ? 'logo' : null;
      if (!c) return;
      e.preventDefault();
      e.stopPropagation();
      // Con la tecla apretada, Negro y Logo no parpadean (se toma una sola vez).
      if (e.repeat && (c === 'black' || c === 'logo')) return;
      actions.current[c]();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // --- Avance automático de la letra ---
  const liveItem = liveAt ? (items ?? []).find((i) => i.id === liveAt.id) ?? null : null;
  const auto = live.mode === 'slide' ? autoOf(liveItem) : null;
  const autoId = auto ? liveItem?.id : undefined;
  const autoWait = auto?.ms ?? 0;
  const autoLoop = !!auto?.loop;
  const liveSlideIndex = liveAt?.slide ?? -1;
  const autoTotal = autoId ? slides.get(autoId)?.length ?? 0 : 0;
  useEffect(() => {
    if (!autoId || paused) return;
    // La última de una canción queda quieta; los anuncios vuelven a empezar.
    const next = autoNext(autoTotal, liveSlideIndex, autoLoop);
    if (next === null) return;
    const t = setTimeout(() => show(autoId, next), autoWait);
    return () => clearTimeout(t);
  }, [autoId, autoWait, autoLoop, autoTotal, liveSlideIndex, paused, live.stamp, show]);

  // --- Música y pistas (suenan en este aparato, el del operador) ---
  const player = useRef<AudioPlayer | null>(null);
  const stopSound = useCallback(() => {
    try { player.current?.pause(); player.current?.remove(); } catch { /* ya estaba cerrado */ }
    player.current = null;
    setSound(null);
  }, []);
  useEffect(() => {
    if (Platform.OS !== 'web') setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true }).catch(() => undefined);
    return () => { try { player.current?.pause(); player.current?.remove(); } catch { /* nada */ } };
  }, []);
  const playSound = async (id: string, media: MediaRef) => {
    stopSound();
    const url = await presentUrl(media.path).catch(() => null);
    if (!url) { Alert.alert(tx('No se pudo abrir el audio'), tx('Revisá la conexión y probá de nuevo.')); return; }
    try {
      const p = createAudioPlayer({ uri: url });
      player.current = p;
      p.play();
      setSound({ id, name: media.name, playing: true });
    } catch { Alert.alert(tx('No se pudo reproducir el audio')); }
  };
  const toggleSound = () => {
    const p = player.current;
    if (!p || !sound) return;
    if (sound.playing) p.pause(); else p.play();
    setSound({ ...sound, playing: !sound.playing });
  };

  const setVideoRef = useRef<(p: { gain?: number }) => void>(() => undefined);
  const setVideo = (part: { playing?: boolean; restart?: boolean; gain?: number }) => {
    const s = live.slide;
    if (live.mode !== 'slide' || !s || s.kind !== 'video') return;
    if (part.gain !== undefined) { videoGainRef.current = part.gain; setVideoGain(part.gain); try { localStorage.setItem('lamies-video-gain', String(part.gain)); } catch { /* */ } }
    push({ ...live, slide: { ...s, playing: part.playing ?? s.playing, startedAt: part.restart ? Date.now() : s.startedAt, gain: part.gain ?? s.gain }, stamp: newId(), at: Date.now() });
  };
  setVideoRef.current = setVideo;

  // --- Cambios en la lista ---
  const add = (type: PresentItemType) => {
    const it = newItem(type);
    change([...itemsRef.current, it]);
    setSel(it.id);
    setEdit(true);
    setAdding(false);
    if (type === 'announcements') refreshCards(it.id);
  };
  /** Trae un orden del culto y suma sus partes al final de la lista. */
  const importPlan = async (plan: ServicePlanRow) => {
    setPlanBusy(true);
    try {
      const entries = await getServicePlanEntries(plan.id);
      if (!alive.current) return;
      const fresh = entries ? planToItems(entries, songs ?? []) : [];
      if (!fresh.length) { Alert.alert(tx('Ese orden del culto está vacío'), tx('Cargale las partes y probá de nuevo.')); return; }
      change([...itemsRef.current, ...fresh]);
      setSel(fresh[0].id);
      setEdit(false);
      setPlanOpen(false);
      fresh.filter((i) => i.type === 'announcements').forEach((i) => refreshCards(i.id, true));
      fresh.filter((i) => i.type === 'group').forEach((i) => refreshGroup(i.id));
      const noLyrics = fresh.filter((i) => i.type === 'song' && !i.songId).length;
      Alert.alert(
        fresh.length === 1 ? tx('Se sumó 1 parte') : tx('Se sumaron {n} partes', { n: fresh.length }),
        noLyrics ? tx('{v1} en el Cancionero. Tocala y elegila a mano.', { v1: noLyrics === 1 ? tx('Hay 1 canción que no encontré') : tx('Hay {noLyrics} canciones que no encontré', { noLyrics }) }) : tx('Revisá la lista antes de empezar.'),
      );
    } finally { if (alive.current) setPlanBusy(false); }
  };
  const removeItem = (it: PresentItem) => {
    Alert.alert(tx('¿Quitar de la lista?'), itemTitle(it), [
      { text: tx('Cancelar'), style: 'cancel' },
      { text: tx('Quitar'), style: 'destructive', onPress: () => {
        const list = itemsRef.current.filter((i) => i.id !== it.id);
        change(list);
        removePresentFiles(mediaOf(it).map((m) => m.path));
        if (sound?.id === it.id) stopSound();
        if (liveAt?.id === it.id) setLiveAt(null);
        setSel(list[0]?.id ?? null);
        setEdit(false);
      } },
    ]);
  };
  const shift = (id: string, dir: 1 | -1) => {
    const list = [...itemsRef.current];
    const i = list.findIndex((x) => x.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    change(list);
  };
  /** Arrastrar una parte de la lista (en la computadora): se suelta encima de otra y queda en ese lugar. */
  const moveTo = (id: string, to: number) => {
    const list = [...itemsRef.current];
    const from = list.findIndex((x) => x.id === id);
    if (from < 0 || from === to) return;
    const [it] = list.splice(from, 1);
    list.splice(to > from ? to - 1 : to, 0, it);
    change(list);
  };
  const [dragId, setDragId] = useState<string | null>(null);
  // En el teléfono y la tablet: mantener apretado el ≡ y arrastrar para cambiar el orden.
  const rowH = useRef(52);
  const [ndrag, setNdrag] = useState<{ id: string; from: number; dy: number } | null>(null);
  const ndragRef = useRef<{ id: string; from: number; dy: number } | null>(null);
  const dragTarget = (d: { from: number; dy: number }, n: number) => Math.max(0, Math.min(n - 1, d.from + Math.round(d.dy / rowH.current)));
  const panFor = (id: string, i: number) => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: () => { const d = { id, from: i, dy: 0 }; ndragRef.current = d; setNdrag(d); },
    onPanResponderMove: (_e, g) => { if (!ndragRef.current) return; const d = { ...ndragRef.current, dy: g.dy }; ndragRef.current = d; setNdrag(d); },
    onPanResponderRelease: () => {
      const d = ndragRef.current; ndragRef.current = null; setNdrag(null);
      if (!d) return;
      const to = dragTarget(d, itemsRef.current.length);
      if (to !== d.from) moveTo(d.id, to > d.from ? to + 1 : to);
    },
    onPanResponderTerminate: () => { ndragRef.current = null; setNdrag(null); },
  }).panHandlers;
  // Volumen de los videos (se recuerda en esta computadora). Más de 100% amplifica el sonido del video.
  const [videoGain, setVideoGain] = useState<number>(() => { try { const v = Number(localStorage.getItem('lamies-video-gain')); return Number.isFinite(v) && v >= 0 && v <= 4 && localStorage.getItem('lamies-video-gain') !== null ? v : 1; } catch { return 1; } });
  const videoGainRef = useRef(videoGain);
  const gainTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Mover el deslizador: el número cambia ya; a la pantalla se manda como mucho 6 veces por segundo. */
  const setVideoGainLive = (g: number) => {
    setVideoGain(g);
    videoGainRef.current = g;
    if (gainTimer.current) return;
    gainTimer.current = setTimeout(() => { gainTimer.current = null; setVideoRef.current({ gain: videoGainRef.current }); }, 150);
  };
  const [dropAt, setDropAt] = useState<number | null>(null);

  /** Suma a la lista los pasajes de la búsqueda rápida (después de la parte elegida). */
  const addQuick = () => {
    if (!quick.items.length) return;
    const fresh = quick.items.map((i) => ({ ...i, id: newId() }));
    const list = [...itemsRef.current];
    const at = list.findIndex((i) => i.id === sel);
    list.splice(at >= 0 ? at + 1 : list.length, 0, ...fresh);
    change(list);
    setSel(fresh[0].id);
    setQuickQ('');
  };

  // Al ir pasando las diapositivas, el centro se mueve solo para que la que está en vivo y las que siguen se vean siempre.
  const centerScroll = useRef<unknown>(null);
  type Measurable = { measureLayout: (rel: never, ok: (x: number, y: number, w: number, h: number) => void, fail: () => void) => void };
  const liveTile = useRef<Measurable | null>(null);
  const viewH = useRef(0);
  const scrollY = useRef(0);
  useEffect(() => {
    if (live.mode !== 'slide' || !liveAt) return;
    const t = setTimeout(() => {
      const el = (isWeb ? document.getElementById('pres-live-tile') : liveTile.current) as unknown;
      if (!el) return;
      if (isWeb) {
        const node = el as HTMLElement;
        const box = scrollBoxOf(node);
        if (!box) return;
        // La fila de la diapositiva en vivo queda siempre a la misma altura (un cuarto desde arriba): así la lista corre
        // pareja, fila por fila, y abajo se ven las que siguen.
        const top = node.getBoundingClientRect().top - box.getBoundingClientRect().top;
        const target = Math.max(0, Math.min(box.scrollHeight - box.clientHeight, box.scrollTop + top - box.clientHeight * 0.25));
        if (Math.abs(target - box.scrollTop) > 8) glide(box, target);
        return;
      }
      const sv = centerScroll.current as unknown as { getInnerViewRef?: () => unknown; getInnerViewNode?: () => unknown; scrollTo: (o: { y: number; animated: boolean }) => void } | null;
      const inner = sv?.getInnerViewRef?.() ?? sv?.getInnerViewNode?.();
      if (!sv || inner == null) return;
      (el as Measurable).measureLayout(inner as never, (_x, y) => {
        const H = viewH.current || 600;
        const target = Math.max(0, y - H * 0.25);
        if (Math.abs(target - scrollY.current) > 8) sv.scrollTo({ y: target, animated: true });
      }, () => undefined);
    }, 60);
    return () => clearTimeout(t);
  }, [liveAt?.id, liveAt?.slide, live.mode]);
  // Al elegir otra parte (o al empezar la canción que sigue), la lista larga va al principio de esa parte: la barra arriba
  // y la primera diapositiva a la vista.
  const partRefs = useRef<Record<string, Measurable | null>>({});
  useEffect(() => {
    if (!sel) return;
    if (liveAtRef.current?.id === sel) return; // la parte cambió porque pasó la diapositiva en vivo: la lista la sigue sola
    const t = setTimeout(() => {
      if (isWeb) {
        const node = document.getElementById(`pres-part-${sel}`);
        if (!node) return;
        const box = scrollBoxOf(node);
        if (!box) return;
        glide(box, Math.max(0, box.scrollTop + node.getBoundingClientRect().top - box.getBoundingClientRect().top - 8));
        return;
      }
      const el = partRefs.current[sel];
      const sv = centerScroll.current as unknown as { getInnerViewRef?: () => unknown; getInnerViewNode?: () => unknown; scrollTo: (o: { y: number; animated: boolean }) => void } | null;
      const inner = sv?.getInnerViewRef?.() ?? sv?.getInnerViewNode?.();
      if (!el || !sv || inner == null) return;
      el.measureLayout(inner as never, (_x, y) => sv.scrollTo({ y: Math.max(0, y - 8), animated: true }), () => undefined);
    }, 80);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel]);
  const followProps = {
    ref: centerScroll as never,
    onLayout: (e: { nativeEvent: { layout: { height: number } } }) => { viewH.current = e.nativeEvent.layout.height; },
    onScroll: (e: { nativeEvent: { contentOffset: { y: number } } }) => { scrollY.current = e.nativeEvent.contentOffset.y; },
    scrollEventThrottle: 64,
    scrollEnabled: ndrag === null, // mientras se arrastra una parte, la pantalla no se mueve
  };

  if (missing) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Header title={tx('Modo presentación')} back />
        <Empty icon="alert-circle" title={tx('No se pudo abrir la lista')} text={tx('Revisá la conexión y probá de nuevo.')} />
        <View style={{ padding: 16 }}><Button title={tx('Volver a las listas')} variant="outline" onPress={onClose} /></View>
      </View>
    );
  }
  if (!items) return <Loading />;

  const selected = items.find((i) => i.id === sel) ?? null;

  // ---------- Lo que sigue ----------
  const nextPos = (() => {
    const cur = liveAt;
    if (cur?.id === QUICK) { const n = slides.get(QUICK)?.length ?? 0; return cur.slide + 1 < n ? { id: QUICK, slide: cur.slide + 1 } : null; }
    const counts = items.map((i) => slides.get(i.id)?.length ?? 0);
    const at = cur ? items.findIndex((i) => i.id === cur.id) : -1;
    const n = step(counts, at >= 0 && cur ? { item: at, slide: cur.slide } : null, 1);
    return n ? { id: items[n.item].id, slide: n.slide } : null;
  })();
  const nextSlide = nextPos ? slides.get(nextPos.id)?.[nextPos.slide] : undefined;
  const nextItem = nextPos && nextPos.id !== QUICK ? items.find((i) => i.id === nextPos.id) : undefined;

  // ---------- La consola: oscura, chica y clara ----------
  const liveOn = live.mode === 'slide';


  const quickOn = liveAt?.id === QUICK && liveOn;
  const searching = !!quickQ.trim();
  const mid = !wide && width >= 700; // tablet parada: la lista y las diapositivas lado a lado, lo en vivo arriba en una franja
  const rightW = wide ? 340 : Math.min(width - 24, 560);
  const previewW = wide ? rightW - 26 : mid ? 300 : Math.min(width - 48, 380);
  const statusColor = ctrl.ready && !ctrl.isCtrl ? D.faint : other ? '#E0A100' : status === 'conectado' ? D.green : status === 'conectando' ? '#E0A100' : D.faint;
  const statusText = ctrl.ready && !ctrl.isCtrl ? tx('Este aparato solo mira') : other ? tx('Otro aparato cambió la pantalla') : status === 'conectado' ? tx('Pantallas conectadas') : status === 'conectando' ? tx('Conectando…') : tx('Sin conexión con otras pantallas');

  // Arriba: volver, el nombre, buscar un versículo y abrir las pantallas.
  const topBar = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 8 + insets.top, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: D.border, backgroundColor: D.panel, flexWrap: wide ? 'nowrap' : 'wrap' }}>
      <Btn icon="chevron-left" kind="quiet" onPress={onClose} hint={tx('Volver a las listas')} />
      <View style={{ minWidth: wide ? 160 : 110, flexShrink: 1 }}>
        <TextInput value={name} onChangeText={rename} placeholder={tx('Nombre de la lista')} placeholderTextColor={D.faint} accessibilityLabel={tx('Nombre de la lista')}
          style={[{ fontSize: 16, fontWeight: '800', color: D.text, paddingVertical: 2 }, isWeb ? ({ outlineStyle: 'none' } as object) : null]} />
        <Text style={{ fontSize: 11, color: saving === 'error' ? '#FF8B8E' : D.faint }}>{saving === 'ok' ? tx('Guardado') : saving === 'saving' ? tx('Guardando…') : tx('No se guardó')}</Text>
      </View>
      <View style={{ flex: 1, minWidth: wide ? 240 : 150, flexDirection: 'row', alignItems: 'center', gap: 8, height: 36, paddingHorizontal: 10, borderRadius: 9, backgroundColor: D.bg, borderWidth: 1, borderColor: quickOn ? D.live : searching ? D.blue : D.border }}>
        <Feather name="search" size={15} color={D.muted} />
        <TextInput ref={quickInput} value={quickQ} onChangeText={setQuickQ} autoCorrect={false} autoCapitalize="words"
          placeholder={tx('Buscar un versículo… (Juan 3:16)')} placeholderTextColor={D.faint} accessibilityLabel={tx('Buscar un versículo para mostrar')}
          onSubmitEditing={() => { if (quick.slides.length) show(QUICK, 0); }} returnKeyType="go"
          style={[{ flex: 1, fontSize: 14, fontWeight: '600', color: D.text }, isWeb ? ({ outlineStyle: 'none' } as object) : null]} />
        {searching ? <Pressable onPress={() => setQuickQ('')} accessibilityLabel={tx('Borrar')} hitSlop={8}><Feather name="x" size={15} color={D.muted} /></Pressable>
          : isWeb ? <Text style={{ fontSize: 11, fontWeight: '800', color: D.faint, borderWidth: 1, borderColor: D.border, borderRadius: 4, paddingHorizontal: 5 }}>V</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: statusColor }} accessibilityLabel={statusText} />
        {wide ? <Text style={{ fontSize: 12, color: D.muted }} numberOfLines={1}>{statusText}</Text> : null}
      </View>
      <Btn title={width >= 600 ? tx('Pantalla') : undefined} hint={tx('Pantalla')} icon="monitor" onPress={() => openOutput('salida')} />
      <Btn title={wide ? tx('Escenario') : undefined} hint={tx('Escenario')} icon="eye" onPress={() => openOutput('escenario')} />
    </View>
  );

  // Izquierda: el orden del culto.
  const playlist = (
    <View style={{ gap: 4 }}>
      <Label right={<Text style={{ fontSize: 11, color: D.faint }}>{items.length ? tx('{n} partes', { n: items.length }) : ''}</Text>}>{tx('ORDEN DEL CULTO')}</Label>
      {!items.length ? <Text style={{ fontSize: 13, color: D.muted, lineHeight: 19, paddingVertical: 8 }}>{tx('Vacío. Tocá "Agregar" o traé el orden del culto.')}</Text> : null}
      {items.map((it, i) => {
        const on = it.id === sel && !searching;
        const isLive = liveAt?.id === it.id && liveOn;
        const c = typeColor(it.type);
        const row = (
          <Pressable key={it.id} testID="presentar-parte" onPress={() => { setSel(it.id); setEdit(false); if (searching) setQuickQ(''); }} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({ flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8, paddingRight: 8, paddingLeft: 0, borderRadius: 8,
              backgroundColor: on ? D.panel2 : hovered ? D.hover : 'transparent', borderWidth: 1, borderColor: isLive ? D.live : on ? D.border : 'transparent' })}>
            <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: c, marginLeft: 2 }} />
            <Text style={{ width: 16, fontSize: 11, fontWeight: '700', color: D.faint, textAlign: 'right' }}>{i + 1}</Text>
            <Feather name={typeInfo(it.type).icon as IconName} size={15} color={c} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: D.text }} numberOfLines={1}>{itemTitle(it)}</Text>
              <Text style={{ fontSize: 11, color: D.muted }} numberOfLines={1}>{typeInfo(it.type).label}</Text>
            </View>
            {sound?.id === it.id ? <Feather name="volume-2" size={14} color={c} /> : null}
            {isLive ? <Pill text={tx('EN VIVO')} color={D.live} solid /> : isWeb && items.length > 1 ? <Feather name="menu" size={13} color={D.faint} /> : null}
            {!isWeb && items.length > 1 ? (
              <View {...panFor(it.id, i)} hitSlop={8} accessibilityLabel={tx('Mantené apretado y arrastrá para mover')} style={{ paddingHorizontal: 8, paddingVertical: 6 }}>
                <Feather name="menu" size={18} color={ndrag?.id === it.id ? D.blue : D.muted} />
              </View>
            ) : null}
          </Pressable>
        );
        if (!isWeb) {
          // Mientras se arrastra: la parte sigue al dedo y las otras se corren para hacerle lugar.
          let dy = 0;
          if (ndrag) {
            const to = dragTarget(ndrag, items.length);
            if (ndrag.id === it.id) dy = ndrag.dy;
            else if (ndrag.from < to && i > ndrag.from && i <= to) dy = -rowH.current;
            else if (to < ndrag.from && i >= to && i < ndrag.from) dy = rowH.current;
          }
          return (
            <View key={it.id} onLayout={i === 0 ? (e) => { rowH.current = e.nativeEvent.layout.height + 4; } : undefined}
              style={{ transform: [{ translateY: dy }], zIndex: ndrag?.id === it.id ? 10 : 0, elevation: ndrag?.id === it.id ? 6 : 0, opacity: ndrag?.id === it.id ? 0.9 : 1 }}>
              {row}
            </View>
          );
        }
        const line = (at: number) => dragId && dropAt === at && dragId !== it.id ? `2px solid ${D.blue}` : '2px solid transparent';
        return React.createElement('div', {
          key: it.id, draggable: true,
          onDragStart: (e: { dataTransfer: DataTransfer }) => { setDragId(it.id); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', it.id); } catch { /* */ } },
          onDragOver: (e: { preventDefault: () => void; currentTarget: HTMLElement; clientY: number }) => {
            e.preventDefault();
            const r = e.currentTarget.getBoundingClientRect();
            setDropAt(e.clientY > r.top + r.height / 2 ? i + 1 : i);
          },
          onDrop: (e: { preventDefault: () => void }) => { e.preventDefault(); if (dragId && dropAt !== null) moveTo(dragId, dropAt); setDragId(null); setDropAt(null); },
          onDragEnd: () => { setDragId(null); setDropAt(null); },
          style: { display: 'flex', flexDirection: 'column', alignSelf: 'stretch', borderTop: line(i), borderBottom: i === items.length - 1 ? line(i + 1) : '2px solid transparent', cursor: 'grab', opacity: dragId === it.id ? 0.5 : 1, margin: '-2px 0' },
        }, row);
      })}
      <View style={{ height: 6 }} />
      {adding ? (
        <View style={{ gap: 6, padding: 8, borderRadius: 10, backgroundColor: D.panel2 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: D.muted }}>{tx('¿Qué agregás?')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {ITEM_TYPES.map((t) => (
              <Pressable key={t.type} onPress={() => add(t.type)} accessibilityRole="button"
                style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({ width: '48%', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 9, paddingVertical: 8, borderRadius: 8, backgroundColor: hovered ? D.hover : D.bg })}>
                <Feather name={t.icon as IconName} size={14} color={typeColor(t.type)} />
                <Text style={{ flex: 1, fontSize: 12.5, fontWeight: '700', color: D.text }} numberOfLines={1}>{t.label}</Text>
              </Pressable>
            ))}
          </View>
          <Btn title={tx('Cancelar')} kind="quiet" onPress={() => setAdding(false)} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Btn title={tx('Agregar')} icon="plus" kind="primary" onPress={() => setAdding(true)} flex={1} />
          {plans !== null ? <Btn icon="download" hint={tx('Traer el orden del culto')} title={wide ? tx('Orden del culto') : undefined} onPress={() => { setPlanOpen(!planOpen); listServicePlans(churchId).then((p) => { if (alive.current && p) setPlans(p); }).catch(() => undefined); }} on={planOpen} /> : null}
        </View>
      )}
      {planOpen && !adding && plans ? (
        <View style={{ gap: 4, padding: 8, borderRadius: 10, backgroundColor: D.panel2 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: D.muted }}>{tx('Traer el orden del culto de…')}</Text>
          {!plans.length ? <Text style={{ fontSize: 12.5, color: D.muted, lineHeight: 18 }}>{tx('Todavía no hay un orden del culto cargado para estos días.')}</Text> : null}
          {plans.map((p) => (
            <Pressable key={p.id} onPress={() => { if (!planBusy) importPlan(p); }} accessibilityRole="button"
              style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 8, backgroundColor: hovered ? D.hover : D.bg, opacity: planBusy ? 0.5 : 1 })}>
              <Feather name="calendar" size={14} color={D.muted} />
              <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: D.text }} numberOfLines={2}>{planDay(p.service_date)}{p.title ? ` · ${p.title}` : ''}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );

  // Una diapositiva para tocar: el número arriba con el color de la parte; en rojo la que está en vivo, en azul la que sigue.
  const tile = (s: Slide, i: number, id: string, w: number, color: string, bg?: PresentBg | null, dim?: number) => {
    const on = liveAt?.id === id && liveAt.slide === i && liveOn;
    const nx = !on && nextPos?.id === id && nextPos.slide === i;
    const label = s.kind === 'text' ? (id === QUICK ? s.footer : s.label) : null;
    return (
      <Pressable key={`${id}-${i}`} ref={on ? (liveTile as never) : undefined} nativeID={on ? 'pres-live-tile' : undefined} onPress={() => show(id, i, !!autoOf(itemsRef.current.find((x) => x.id === id))?.loop)} accessibilityRole="button" accessibilityLabel={tx('Mostrar diapositiva {v1}', { v1: i + 1 })}
        style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({ width: w, borderRadius: 9, overflow: 'hidden', borderWidth: 2, borderColor: on ? D.live : nx ? D.blue : hovered ? D.muted : D.border, backgroundColor: D.bg })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 7, paddingVertical: 4, backgroundColor: on ? D.live : D.panel2 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: on ? '#fff' : color }} />
          <Text style={{ flex: 1, fontSize: 11, fontWeight: '800', color: on ? '#fff' : D.muted }} numberOfLines={1}>{i + 1}{label ? ` · ${label}` : ''}</Text>
          {on ? <Text style={{ fontSize: 10, fontWeight: '900', color: '#fff' }}>{tx('EN VIVO')}</Text> : nx ? <Text style={{ fontSize: 10, fontWeight: '900', color: D.blue }}>{tx('SIGUE')}</Text> : null}
        </View>
        <Thumb slide={s} width={w - 4} bg={bg} dim={dim} />
      </Pressable>
    );
  };

  // Centro: lo elegido (o el versículo buscado) con sus diapositivas.
  const tileW = wide ? 232 : mid ? Math.floor((width - 240 - 24 - 28 - 16) / 2) : Math.floor((Math.min(width, 720) - 24 - 30 - 10) / 2) - 2;
  // Una parte del culto dentro de la lista larga: la barra que la separa y sus diapositivas.
  const partView = (selected: PresentItem, idx: number) => {
    const list = slides.get(selected.id) ?? [];
    const isSel = selected.id === sel;
    return (
      <View key={selected.id} nativeID={`pres-part-${selected.id}`} ref={(r) => { partRefs.current[selected.id] = r as unknown as Measurable | null; }} style={{ gap: 10 }}>
      {/* La barra que separa una parte de la otra: color de la parte, número, nombre. Tocala para elegir esa parte. */}
      <Pressable onPress={() => { if (!isSel) { setSel(selected.id); setEdit(false); } }} accessibilityRole="button" accessibilityLabel={itemTitle(selected)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 9,
          backgroundColor: isSel ? D.panel2 : D.panel, borderLeftWidth: 5, borderLeftColor: typeColor(selected.type), borderWidth: 1, borderColor: isSel ? D.muted : D.border }}>
        <Text style={{ fontSize: 13, fontWeight: '900', color: D.muted, minWidth: 18 }}>{idx + 1}</Text>
        <Pill text={typeInfo(selected.type).label.toUpperCase()} color={typeColor(selected.type)} />
        <Text style={{ flex: 1, fontSize: 16, fontWeight: '800', color: D.text }} numberOfLines={1}>{itemTitle(selected)}</Text>
        {/* Grupos de anuncios: un toque y pasan solas desde la primera, dando vueltas. */}
        {selected.type === 'group' && list.length > 1 ? (
          <Btn title={tx('Pasar solas')} icon="play" kind="primary" onPress={() => show(selected.id, 0, false)} hint={tx('Mostrar las diapositivas una tras otra, cada {secs} seg, dando vueltas', { secs: selected.secs })} />
        ) : null}
        {isSel ? (
          <>
            {/* En el teléfono no entran: se ordena arrastrando el ≡ de la lista y se borra desde "Editar". */}
            {wide || mid ? (
              <>
                <Btn icon="arrow-up" kind="quiet" onPress={() => shift(selected.id, -1)} hint={tx('Subir en la lista')} />
                <Btn icon="arrow-down" kind="quiet" onPress={() => shift(selected.id, 1)} hint={tx('Bajar en la lista')} />
                <Btn icon="trash-2" kind="quiet" onPress={() => removeItem(selected)} hint={tx('Quitar de la lista')} />
              </>
            ) : null}
            <Btn title={edit ? tx('Listo') : tx('Editar')} icon={edit ? 'check' : 'edit-2'} kind={edit ? 'primary' : 'plain'} onPress={() => setEdit((e) => !e)} />
          </>
        ) : <Text style={{ fontSize: 12, color: D.faint }}>{tx('{n} diap.', { n: list.length })}</Text>}
      </Pressable>
      {isSel ? (
        <>
      {/* Una línea que dice cómo anda esta parte */}
      {selected.type === 'song' && list.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={{ flex: 1, fontSize: 12.5, color: D.muted }}>
            {selected.auto ? tx('La letra pasa sola cada {v1} segundos.', { v1: Math.round(autoMs(selected.secs, selected.speed) / 100) / 10 }) : tx('Pasás la letra con Siguiente (o la flecha).')}
          </Text>
          {selected.audio ? <Btn title={tx('Empezar con la pista')} icon="headphones" onPress={() => { show(selected.id, 0); playSound(selected.id, selected.audio!); }} /> : null}
        </View>
      ) : null}
      {selected.type === 'announcements' ? (
        <Text style={{ fontSize: 12.5, color: D.muted, lineHeight: 18 }}>
          {list.length
            ? tx('Pasan solos cada {secs} segundos y dan vueltas hasta que pasás a otra parte. {cardsWhen}', { secs: selected.secs, cardsWhen: cardsWhen(selected) })
            : refreshing === selected.id ? tx('Buscando los anuncios…') : tx('No hay anuncios ni eventos en estos días. Tocá "Editar" para elegir más días.')}
        </Text>
      ) : null}
      {selected.type === 'video' && selected.media && !isWeb ? (
        <Text style={{ fontSize: 12.5, color: D.muted, lineHeight: 18 }}>{tx('Los videos se ven cuando la pantalla está abierta en una computadora. En tablet o teléfono todavía no.')}</Text>
      ) : null}
      {selected.type === 'music' ? (
        selected.media ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, backgroundColor: D.panel2 }}>
            <Feather name="headphones" size={16} color={typeColor('music')} />
            <Text style={{ flex: 1, fontSize: 13, color: D.text }} numberOfLines={1}>{selected.media.name}</Text>
            {sound?.id === selected.id ? (
              <>
                <Btn title={sound.playing ? tx('Pausar') : tx('Seguir##reproducir')} icon={sound.playing ? 'pause' : 'play'} onPress={toggleSound} />
                <Btn title={tx('Parar')} icon="square" kind="danger" onPress={stopSound} />
              </>
            ) : <Btn title={tx('Reproducir')} icon="play" kind="primary" onPress={() => playSound(selected.id, selected.media!)} />}
          </View>
        ) : !edit ? <Text style={{ fontSize: 13, color: D.muted }}>{tx('Todavía no subiste el audio. Tocá "Editar".')}</Text> : null
      ) : null}

      {edit && !wide && !mid ? <Btn title={tx('Quitar de la lista')} icon="trash-2" kind="danger" onPress={() => removeItem(selected)} /> : null}
      {edit ? (
        // Para editar se usa la hoja clara de siempre (formularios), dentro de la consola.
        <View style={{ gap: 12, padding: 14, borderRadius: 10, backgroundColor: colors.bg }}>
          <Editor item={selected} songs={songs} churchId={churchId} patch={(p) => patch(selected.id, p)} slideCount={list.length}
            refresh={() => refreshCards(selected.id)} refreshing={refreshing === selected.id} />
          {BG_TYPES.includes(selected.type) ? (
            <BgField bg={selected.bg} dim={selected.dim} churchId={churchId}
              onChange={(bg, dim) => patch(selected.id, (bg ? { bg, dim } : { bg: null, dim: undefined }) as Partial<PresentItem>)}
              onAll={() => {
                const all = itemsRef.current.filter((i) => BG_TYPES.includes(i.type)).length;
                change(itemsRef.current.map((i) => (BG_TYPES.includes(i.type) ? ({ ...i, bg: selected.bg ?? null, dim: selected.dim } as PresentItem) : i)));
                Alert.alert(tx('Listo'), tx('Ahora las {all} canciones, pasajes y textos de esta lista usan este fondo.', { all }));
              }} />
          ) : null}
        </View>
      ) : null}

        </>
      ) : null}
      {selected.type !== 'music' ? (
        list.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{list.map((s, i) => tile(s, i, selected.id, tileW, typeColor(selected.type), selected.bg, selected.dim))}</View>
        ) : !edit && selected.type !== 'announcements' ? <Text style={{ fontSize: 13, color: D.muted }}>{tx('Esta parte todavía no tiene nada para mostrar. Tocá "Editar".')}</Text> : null
      ) : null}
      </View>
    );
  };
  const center = searching ? (
    <Panel>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Pill text={tx('VERSÍCULO')} color={typeColor('passage')} />
        <Text style={{ flex: 1, fontSize: 16, fontWeight: '800', color: D.text }} numberOfLines={1}>{quickQ}</Text>
        <Text style={{ fontSize: 12, color: D.muted }}>{tx('Por diapositiva')}</Text>
        {[1, 2, 3].map((n) => <Btn key={n} title={String(n)} on={quickPer === n} onPress={() => setQuickPer(n)} />)}
        <Btn title={tx('Agregar a la lista')} icon="plus" onPress={addQuick} disabled={!quick.items.length} />
        <Btn title={quickOn ? tx('En vivo') : tx('Mostrar (Enter)')} icon="play" kind="live" on={quickOn} onPress={() => show(QUICK, 0)} disabled={!quick.slides.length} />
      </View>
      {quick.bad.length ? <Text style={{ fontSize: 13, color: '#FF8B8E' }}>{tx('No encontré: {x}. Escribilo así: Juan 3:16-18', { x: quick.bad.join(', ') })}</Text> : null}
      {quick.slides.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{quick.slides.map((sl, i) => tile(sl, i, QUICK, tileW, typeColor('passage')))}</View>
      ) : !quick.bad.length ? <Text style={{ fontSize: 13, color: D.muted }}>{tx('Escribí la cita: alcanza con el principio del libro (jua 3:16, rom 6:23, 1 cor 13). Varias: separalas con punto y coma.')}</Text> : null}
    </Panel>
  ) : !(items ?? []).length ? (
    <Panel style={{ alignItems: 'center', paddingVertical: 40 }}>
      <Feather name="monitor" size={30} color={D.faint} />
      <Text style={{ fontSize: 16, fontWeight: '800', color: D.text }}>{tx('Elegí una parte del orden del culto')}</Text>
      <Text style={{ fontSize: 13, color: D.muted, textAlign: 'center', maxWidth: 420, lineHeight: 19 }}>{tx('O agregá una canción o un pasaje para empezar. Para un versículo rápido, escribilo arriba.')}</Text>
    </Panel>
  ) : (
    <Panel>
      {/* En el teléfono se ve solo la parte elegida (justo debajo del orden del culto); en la tablet y la computadora, todo el culto. */}
      {(items ?? []).map((it, i) => (!wide && !mid && it.id !== (sel ?? items?.[0]?.id) ? null : partView(it, i)))}
    </Panel>
  );

  // Derecha: lo que está en vivo y los botones para manejarlo.
  const livePanel = (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 8 }}>
        <Label dot={D.live} right={live.mode === 'black' ? <Pill text={tx('NEGRO')} color={D.muted} solid /> : live.mode === 'logo' ? <Pill text={tx('LOGO')} color={D.blue} solid /> : null}>{tx('EN VIVO')}</Label>
        <View style={{ borderRadius: 10, overflow: 'hidden', borderWidth: 2, borderColor: liveOn ? D.live : D.border, alignSelf: 'center' }}>
          <PresentSlide live={live} width={previewW} height={Math.round((previewW * 9) / 16)} logoUrl={logo} churchName={churchName} />
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Btn icon="arrow-left" hint={tx('Anterior')} onPress={() => move(-1)} style={{ width: 54 }} />
          <Btn title={tx('Siguiente')} icon="arrow-right" kind="primary" onPress={() => move(1)} flex={1} style={{ height: 40 }} />
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Btn title={tx('Negro')} icon="square" on={live.mode === 'black'} onPress={() => toggleMode('black')} flex={1} />
          <Btn title={tx('Logo')} icon="home" on={live.mode === 'logo'} onPress={() => toggleMode('logo')} flex={1} />
        </View>
      </View>

      {auto ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 9, backgroundColor: D.panel2 }}>
          <Feather name={paused ? 'pause-circle' : 'refresh-cw'} size={15} color={D.muted} />
          <Text style={{ flex: 1, fontSize: 12, color: D.muted }}>
            {paused ? (autoLoop ? tx('Queda quieta esta diapositiva. Tocá ▶ para que pasen solas.') : tx('La letra está en pausa.'))
              : tx('{pl} cada {v1} segundos.', { pl: autoLoop ? tx('Los anuncios pasan solos') : tx('La letra pasa sola'), v1: Math.round(autoWait / 100) / 10 })}
          </Text>
          <Btn icon={paused ? 'play' : 'pause'} hint={paused ? tx('Seguir##reproducir') : tx('Pausar')} onPress={() => setPaused((p) => !p)} />
        </View>
      ) : null}
      {liveOn && live.slide?.kind === 'video' ? (
        <View style={{ gap: 8, padding: 8, borderRadius: 9, backgroundColor: D.panel2 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Btn title={live.slide.playing ? tx('Pausar video') : tx('Seguir video')} icon={live.slide.playing ? 'pause' : 'play'} onPress={() => setVideo({ playing: !(live.slide as { playing: boolean }).playing })} flex={1} />
            <Btn icon="rotate-ccw" hint={tx('Desde el principio')} onPress={() => setVideo({ playing: true, restart: true })} />
          </View>
          {!live.slide.url.includes('youtube') ? (
            <View style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Feather name={videoGain === 0 ? 'volume-x' : 'volume-2'} size={14} color={D.muted} />
                <Text style={{ flex: 1, fontSize: 12, color: D.muted }}>{tx('Volumen del video')}</Text>
                <Text style={{ fontSize: 12, fontWeight: '800', color: videoGain > 1 ? '#FF8A3D' : D.text }}>{`${Math.round(videoGain * 100)}%`}</Text>
              </View>
              {isWeb ? (
                React.createElement('input', {
                  type: 'range', min: 0, max: 400, step: 5, value: Math.round(videoGain * 100), 'aria-label': tx('Volumen del video'),
                  onChange: (e: { target: { value: string } }) => setVideoGainLive(Number(e.target.value) / 100),
                  style: { width: '100%', accentColor: D.blue, height: 22, cursor: 'pointer' },
                })
              ) : (
                <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap' }}>
                  {[0.5, 1, 1.5, 2, 3].map((g) => <Btn key={g} title={`${Math.round(g * 100)}%`} on={videoGain === g} onPress={() => setVideoGainLive(g)} />)}
                </View>
              )}
              {videoGain > 2 ? <Text style={{ fontSize: 11, color: D.muted }}>{tx('Muy alto puede sonar distorsionado.')}</Text> : null}
            </View>
          ) : null}
        </View>
      ) : null}
      {sound ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 9, backgroundColor: D.panel2 }}>
          <Feather name="volume-2" size={15} color={typeColor('music')} />
          <Text style={{ flex: 1, fontSize: 12, color: D.text }} numberOfLines={1}>{sound.playing ? tx('Sonando') : tx('En pausa')}: {sound.name}</Text>
          <Btn icon={sound.playing ? 'pause' : 'play'} hint={sound.playing ? tx('Pausar') : tx('Seguir##reproducir')} onPress={toggleSound} />
          <Btn icon="square" kind="danger" hint={tx('Parar')} onPress={stopSound} />
        </View>
      ) : null}

      <View style={{ gap: 6 }}>
        <Label dot={D.blue}>{tx('SIGUE')}{nextItem && nextItem.id !== liveAt?.id ? ` · ${itemTitle(nextItem)}` : ''}</Label>
        {nextSlide ? (
          <Pressable onPress={() => show(nextPos!.id, nextPos!.slide)} accessibilityRole="button" accessibilityLabel={tx('Mostrar lo que sigue')}
            style={{ alignSelf: 'center', borderRadius: 9, overflow: 'hidden', borderWidth: 2, borderColor: D.border }}>
            <Thumb slide={nextSlide} width={wide ? previewW : Math.round(previewW * 0.55)} bg={nextItem?.bg} dim={nextItem?.dim} />
          </Pressable>
        ) : <Text style={{ fontSize: 12, color: D.faint }}>{tx('Nada más en la lista.')}</Text>}
      </View>
      {wide ? <View style={{ gap: 6 }}>
        <Label>{tx('ESCENARIO · lo que ven los de adelante')}</Label>
        <View style={{ alignSelf: 'center', borderRadius: 9, overflow: 'hidden', borderWidth: 1, borderColor: D.border }}>
          <StageMini live={live} width={previewW} logoUrl={logo} churchName={churchName} />
        </View>
      </View> : null}
      <Text style={{ fontSize: 11, color: D.faint, lineHeight: 16 }}>
        {isWeb
          ? tx('Teclado: → o espacio pasa · ← vuelve · B negro · L logo · V versículo.')
          : tx('Tocá "Pantalla" en el otro aparato (el que va al proyector) para que muestre lo que mandás desde acá.')}
      </Text>
      {isWeb && wide && !(window as unknown as { lamiesDesktop?: unknown }).lamiesDesktop ? (
        <Pressable onPress={() => { const mac = /Mac/i.test(navigator.userAgent); window.open(mac ? DESKTOP_MAC : DESKTOP_WIN, '_blank'); }} accessibilityRole="link"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Feather name="download" size={13} color={D.muted} />
          <Text style={{ flex: 1, fontSize: 11, color: D.muted }}>{tx('La Mies para la computadora: manda la salida al proyector sola.')}</Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: D.bg }}>
      {topBar}
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <ScrollView scrollEnabled={ndrag === null} style={{ width: 270, flexGrow: 0, borderRightWidth: 1, borderRightColor: D.border }} contentContainerStyle={{ padding: 10, gap: 8 }} keyboardShouldPersistTaps="handled">{playlist}</ScrollView>
          <ScrollView {...followProps} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 12 }} keyboardShouldPersistTaps="handled">{center}</ScrollView>
          <ScrollView style={{ width: rightW, flexGrow: 0, borderLeftWidth: 1, borderLeftColor: D.border, backgroundColor: D.panel }} contentContainerStyle={{ padding: 12, gap: 12 }} keyboardShouldPersistTaps="handled">{livePanel}</ScrollView>
        </View>
      ) : mid ? (
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', gap: 12, padding: 12, borderBottomWidth: 1, borderBottomColor: D.border, backgroundColor: D.panel }}>
            <View style={{ gap: 6 }}>
              <Label dot={D.live}>{tx('EN VIVO')}</Label>
              <View style={{ borderRadius: 10, overflow: 'hidden', borderWidth: 2, borderColor: liveOn ? D.live : D.border }}>
                <PresentSlide live={live} width={previewW} height={Math.round((previewW * 9) / 16)} logoUrl={logo} churchName={churchName} />
              </View>
            </View>
            <View style={{ flex: 1, gap: 8, justifyContent: 'flex-end' }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Btn icon="arrow-left" hint={tx('Anterior')} onPress={() => move(-1)} style={{ width: 54, height: 44 }} />
                <Btn title={tx('Siguiente')} icon="arrow-right" kind="primary" onPress={() => move(1)} flex={1} style={{ height: 44 }} />
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Btn title={tx('Negro')} icon="square" on={live.mode === 'black'} onPress={() => toggleMode('black')} flex={1} />
                <Btn title={tx('Logo')} icon="home" on={live.mode === 'logo'} onPress={() => toggleMode('logo')} flex={1} />
              </View>
              {nextSlide ? (
                <Pressable onPress={() => show(nextPos!.id, nextPos!.slide)} accessibilityRole="button" accessibilityLabel={tx('Mostrar lo que sigue')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ borderRadius: 7, overflow: 'hidden', borderWidth: 1, borderColor: D.border }}><Thumb slide={nextSlide} width={120} bg={nextItem?.bg} dim={nextItem?.dim} /></View>
                  <Text style={{ flex: 1, fontSize: 12, color: D.muted }} numberOfLines={2}><Text style={{ fontWeight: '800', color: D.blue }}>{tx('SIGUE')}</Text>{nextItem && nextItem.id !== liveAt?.id ? ` · ${itemTitle(nextItem)}` : ''}</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
          <View style={{ flex: 1, flexDirection: 'row' }}>
            <ScrollView scrollEnabled={ndrag === null} style={{ width: 240, flexGrow: 0, borderRightWidth: 1, borderRightColor: D.border }} contentContainerStyle={{ padding: 10, gap: 8 }} keyboardShouldPersistTaps="handled">{playlist}</ScrollView>
            <ScrollView {...followProps} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 12 }} keyboardShouldPersistTaps="handled">{center}</ScrollView>
          </View>
        </View>
      ) : (
        <ScrollView {...followProps} contentContainerStyle={{ padding: 12, gap: 14, width: '100%', maxWidth: 720, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <Panel>{livePanel}</Panel>
          <Panel>{playlist}</Panel>
          {center}
        </ScrollView>
      )}
    </View>
  );
}

/** "dom 29/11" */
function planDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const day = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][new Date(y, m - 1, d).getDay()];
  return `${day} ${d}/${m}`;
}

/** "Actualizado hoy a las 10:32." */
function cardsWhen(item: AnnouncementsItem): string {
  if (!item.loadedAt) return '';
  const d = new Date(item.loadedAt);
  const today = new Date().toDateString() === d.toDateString();
  const time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  return tx('Actualizado {v1} a las {time}.', { v1: today ? tx('hoy') : tx('el {d}/{m}', { d: d.getDate(), m: d.getMonth() + 1 }), time });
}

// En la computadora se recuerda en qué diapositiva de la lista se estaba, por si se recarga la página en medio del culto.
type SavedPos = { id: string; slide: number; stamp: string };
const posKey = (setId: string) => `lamies-presentar-pos-${setId}`;
function writePos(setId: string, p: SavedPos) {
  if (!isWeb) return;
  try { window.sessionStorage.setItem(posKey(setId), JSON.stringify(p)); } catch { /* modo privado */ }
}
function readPos(setId: string): SavedPos | null {
  if (!isWeb) return null;
  try {
    const p = JSON.parse(window.sessionStorage.getItem(posKey(setId)) ?? 'null') as Partial<SavedPos> | null;
    return p && typeof p.id === 'string' && typeof p.slide === 'number' && typeof p.stamp === 'string' ? (p as SavedPos) : null;
  } catch { return null; }
}

/** Una diapositiva en chiquito, tal como va a salir. */
function Thumb({ slide, width, bg, dim }: { slide: Slide; width: number; bg?: PresentBg | null; dim?: number }) {
  const [url, setUrl] = useState<string | null>(null);
  const [bgU, setBgU] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!bg || slide.kind !== 'text') { setBgU(null); return; }
    bgUrl(bg, true).then((u) => { if (alive) setBgU(u); });
    return () => { alive = false; };
  }, [bg, slide.kind]);
  const path = slide.kind === 'image' ? slide.media.path : null;
  useEffect(() => {
    let alive = true;
    if (!path) { setUrl(null); return; }
    presentUrl(path).then((u) => { if (alive) setUrl(u); }).catch(() => undefined);
    return () => { alive = false; };
  }, [path]);
  const s: LiveSlide =
    slide.kind === 'countdown' ? { kind: 'text', text: clock(slide.minutes * 60), label: null, footer: slide.message || null }
    : slide.kind === 'image' ? (url ? { kind: 'image', url } : { kind: 'text', text: tx('Foto'), label: null, footer: slide.media.name })
    : slide.kind === 'video' && isYouTube(slide.media.path) ? { kind: 'image', url: ytThumb(slide.media.path.split(':')[1]) }
    : slide.kind === 'video' ? { kind: 'text', text: tx('Video'), label: null, footer: slide.media.name }
    : bgU && slide.kind === 'text' ? { ...slide, bg: bgU, dim: dim ?? 0.5 } : slide;
  return <PresentSlide live={{ v: 1, mode: 'slide', slide: s, stamp: 'mini', at: 0 }} width={width} height={Math.round((width * 9) / 16)} />;
}

function Stepper({ label, value, text, onChange, min, max, by = 1 }: { label: string; value: number; text: string; onChange: (n: number) => void; min: number; max: number; by?: number }) {
  const btn = (icon: IconName, to: number, say: string) => (
    <Pressable onPress={() => onChange(Math.min(max, Math.max(min, to)))} accessibilityRole="button" accessibilityLabel={say}
      style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: colors.bgSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Feather name={icon} size={20} color={colors.green} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: colors.text }}>{label}</Text>
      {btn('minus', value - by, tx('Menos: {label}', { label }))}
      <Text style={{ minWidth: 76, fontSize: 15, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{text}</Text>
      {btn('plus', value + by, tx('Más: {label}', { label }))}
    </View>
  );
}

function Chips<T extends string | number>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={String(o.value)} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, borderWidth: 2, borderColor: on ? colors.green : colors.border, backgroundColor: on ? colors.greenSoft : colors.bg }}>
            <Text style={{ fontSize: 14, fontWeight: on ? '800' : '600', color: on ? colors.greenText : colors.text }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Subir, cambiar o quitar un archivo (foto, video o audio). */
function MediaField({ kind, media, churchId, onChange }: { kind: 'image' | 'video' | 'audio'; media: MediaRef | null; churchId: string; onChange: (m: MediaRef | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
  const yt = parseYouTube(link);
  const useLink = () => {
    if (!yt) { Alert.alert(tx('Ese link no es de YouTube'), tx('Copiá el link del video en YouTube (Compartir → Copiar enlace) y pegalo acá.')); return; }
    if (media) removePresentFiles([media.path]);
    onChange({ path: ytPath(yt.id, yt.start), name: tx('Video de YouTube') });
    setLink('');
  };
  const word = kind === 'image' ? 'foto' : kind === 'video' ? 'video' : 'audio';
  const pick = async () => {
    setBusy(true);
    try {
      const m = await pickPresentMedia(churchId, kind);
      if (m) { if (media) removePresentFiles([media.path]); onChange(m); }
    } catch (e) { Alert.alert(tx('No se pudo subir'), errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 8 }}>
      {media ? <Text style={{ fontSize: 14, color: colors.text }}>{tx('Archivo:')} <Text style={{ fontWeight: '700' }}>{media.name}</Text>{media.path.startsWith('local:') ? tx(' (guardado en esta computadora)') : ''}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title={busy ? tx('Subiendo…') : media ? tx('Cambiar {word}', { word }) : tx('Subir {word}', { word })} icon="upload" variant={media ? 'outline' : 'primary'} onPress={pick} loading={busy} style={{ flex: 1 }} />
        {media ? <Button title={tx('Quitar')} variant="danger" onPress={() => { removePresentFiles([media.path]); onChange(null); }} /> : null}
      </View>
      {kind === 'video' ? (
        <View style={{ gap: 6, padding: 10, borderRadius: 10, backgroundColor: colors.bgSoft }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>{tx('O un video de YouTube')}</Text>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <TextInput value={link} onChangeText={setLink} onSubmitEditing={useLink} placeholder={tx('Pegá el link: https://youtu.be/…')} placeholderTextColor="#8B918C" autoCapitalize="none" autoCorrect={false}
              accessibilityLabel={tx('Link de YouTube')} style={{ flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, color: colors.text, backgroundColor: colors.bg }} />
            <Button small title={tx('Usar')} icon="youtube" onPress={useLink} disabled={!link.trim()} />
          </View>
          {yt ? <Image source={{ uri: ytThumb(yt.id) }} style={{ width: 160, height: 90, borderRadius: 6 }} /> : null}
          <Text style={{ fontSize: 11, color: colors.muted, lineHeight: 16 }}>{tx('Necesita internet. Si el link tiene la hora (t=90), empieza desde ahí. Algunos videos no dejan mostrarse fuera de YouTube; puede haber publicidad.')}</Text>
        </View>
      ) : null}
      <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>
        {kind === 'video'
          ? tx('Usá videos en MP4. Hasta 50 MB se suben a internet. Uno más grande se guarda solo en esta computadora: se ve en las pantallas abiertas desde esta misma computadora. El video se ve en la computadora; en una tablet o un teléfono todavía no.')
          : tx('Hasta 50 MB.{v1}', { v1: kind === 'audio' ? tx(' Usá MP3. Subí solo música que tu iglesia puede usar.') : '' })}
      </Text>
    </View>
  );
}

/** Elegir una canción del Cancionero de la iglesia. */
function SongPicker({ songs, onPick }: { songs: Song[] | null; onPick: (s: Song) => void }) {
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const k = searchKey(q);
    const all = songs ?? [];
    if (!k) return all.slice(0, 60);
    // Primero las que tienen eso en el nombre; después las que lo tienen en la letra.
    const byName = all.filter((s) => searchKey(`${s.title} ${s.author ?? ''}`).includes(k));
    const byLyrics = all.filter((s) => !byName.includes(s) && searchKey(s.lyrics).includes(k));
    return [...byName, ...byLyrics].slice(0, 60);
  }, [songs, q]);
  if (songs === null) return <Loading />;
  if (!songs.length) {
    return (
      <View style={{ gap: 8 }}>
        <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>{tx('El Cancionero está vacío. Primero cargá ahí las canciones con su letra.')}</Text>
        <Button title={tx('Ir al Cancionero')} icon="music" variant="outline" onPress={() => router.push('/canciones' as Href)} />
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      {/* El buscador bien visible arriba (antes era del mismo color que el fondo y no se veía). */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 2, borderColor: colors.green }}>
        <Feather name="search" size={20} color={colors.green} />
        <TextInput value={q} onChangeText={setQ} placeholder={tx('Buscar canción por nombre…')} placeholderTextColor="#8B918C" autoFocus
          accessibilityLabel={tx('Buscar canción por nombre')} style={[{ flex: 1, fontSize: 16, fontWeight: '600', color: colors.text }, isWeb ? ({ outlineStyle: 'none' } as object) : null]} autoCorrect={false} />
        {q ? <Pressable onPress={() => setQ('')} hitSlop={8} accessibilityLabel={tx('Borrar búsqueda')}><Feather name="x-circle" size={18} color={colors.muted} /></Pressable> : null}
      </View>
      <Text style={{ fontSize: 12, color: colors.muted }}>{q ? tx('{n} encontradas', { n: shown.length }) : tx('{n} canciones en el Cancionero', { n: songs.length })}</Text>
      {!shown.length ? <Text style={{ fontSize: 14, color: colors.muted }}>{tx('No encontré ninguna con eso.')}</Text> : null}
      {shown.map((s) => (
        <Pressable key={s.id} onPress={() => onPick(s)} accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border }}>
          <Feather name="music" size={16} color={colors.green} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{s.title}</Text>
            {s.author ? <Text style={{ fontSize: 12, color: colors.muted }}>{s.author}</Text> : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const GROUP_SECS = [5, 8, 10, 15, 20, 30];

/**
 * Un grupo de anuncios: elegir cuál (o crear uno) y armar sus diapositivas (fotos o textos) y cada cuántos segundos pasan.
 * Lo que se cambia acá se guarda en el grupo: se ve igual en todos los cultos que lo usan.
 */
function GroupEditor({ item, churchId, patch }: { item: Extract<PresentItem, { type: 'group' }>; churchId: string; patch: (p: Partial<PresentItem>) => void }) {
  const [groups, setGroups] = useState<PresentGroup[] | null>(null);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [tTitle, setTTitle] = useState('');
  const [tBody, setTBody] = useState('');
  const [adding, setAdding] = useState(false);
  const saveT = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { listGroups().then(setGroups).catch(() => setGroups([])); }, []);
  const box = { gap: 12, padding: 12, borderRadius: 12, backgroundColor: colors.bgSoft } as const;

  // Cambia el grupo (guardado con una pausita, para no guardar en cada letra) y la copia de esta lista.
  const change = (next: { name?: string; secs?: number; slides?: GroupSlide[] }) => {
    if (!item.groupId) return;
    const g = { id: item.groupId, name: next.name ?? item.title, secs: next.secs ?? item.secs, slides: next.slides ?? item.slides };
    patch({ title: g.name, secs: g.secs, slides: g.slides, loadedAt: Date.now() } as Partial<PresentItem>);
    setGroups((list) => (list ?? []).map((x) => (x.id === g.id ? { ...x, ...g } : x)));
    if (saveT.current) clearTimeout(saveT.current);
    saveT.current = setTimeout(() => { saveGroup(g).catch((e) => Alert.alert(tx('No se pudo guardar el grupo'), errorMessage(e))); }, 600);
  };
  const use = (g: PresentGroup) => patch({ groupId: g.id, title: g.name, secs: g.secs, slides: g.slides, loadedAt: Date.now() } as Partial<PresentItem>);
  const create = async () => {
    setBusy(true);
    try { const g = await createGroup(newName || tx('Anuncios')); setGroups((l) => [...(l ?? []), g]); use(g); setNewName(''); }
    catch (e) { Alert.alert(tx('No se pudo crear el grupo'), errorMessage(e)); } finally { setBusy(false); }
  };
  const addPhoto = async () => {
    setBusy(true);
    try { const m = await pickPresentMedia(churchId, 'image'); if (m) change({ slides: [...item.slides, { id: newId(), kind: 'image', media: m }] }); }
    catch (e) { Alert.alert(tx('No se pudo subir'), errorMessage(e)); } finally { setBusy(false); }
  };
  const addText = () => {
    if (!tTitle.trim() && !tBody.trim()) return;
    change({ slides: [...item.slides, { id: newId(), kind: 'text', title: tTitle.trim(), body: tBody.trim() }] });
    setTTitle(''); setTBody(''); setAdding(false);
  };
  const moveSlide = (i: number, d: -1 | 1) => {
    const j = i + d; if (j < 0 || j >= item.slides.length) return;
    const a = [...item.slides]; [a[i], a[j]] = [a[j], a[i]]; change({ slides: a });
  };
  const removeSlide = (i: number) => {
    const g = item.slides[i];
    Alert.alert(tx('¿Quitar esta diapositiva del grupo?'), tx('Se quita en todos los cultos que usan este grupo.'), [
      { text: tx('Cancelar'), style: 'cancel' },
      { text: tx('Quitar'), style: 'destructive', onPress: () => change({ slides: item.slides.filter((_, k) => k !== i) }) },
    ]);
    void g;
  };
  const removeGroup = () => {
    if (!item.groupId) return;
    const gid = item.groupId;
    Alert.alert(tx('¿Borrar el grupo "{name}"?', { name: item.title }), tx('Se borra para todos los cultos. Las listas que lo tenían se quedan con lo último que mostraron.'), [
      { text: tx('Cancelar'), style: 'cancel' },
      { text: tx('Borrar'), style: 'destructive', onPress: async () => {
        try { await deleteGroup(gid); setGroups((l) => (l ?? []).filter((x) => x.id !== gid)); patch({ groupId: null } as Partial<PresentItem>); }
        catch (e) { Alert.alert(tx('No se pudo borrar'), errorMessage(e)); }
      } },
    ]);
  };

  if (!item.groupId) {
    return (
      <View style={box}>
        <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{tx('Elegí un grupo de anuncios')}</Text>
        <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>{tx('Un grupo es como una carpeta de diapositivas: lo armás una vez y lo agregás a cualquier culto. Pasan solas y vuelven a empezar.')}</Text>
        {groups === null ? <Loading /> : groups.map((g) => (
          <Pressable key={g.id} onPress={() => use(g)} accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg }}>
            <Feather name="layers" size={18} color={colors.green} />
            <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: colors.text }}>{g.name}</Text>
            <Text style={{ fontSize: 12, color: colors.muted }}>{tx('{n} diap. · {secs} seg', { n: g.slides.length, secs: g.secs })}</Text>
          </Pressable>
        ))}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}><Field label={tx('Grupo nuevo')} value={newName} onChangeText={setNewName} placeholder={tx('Ej: Anuncios de enero')} /></View>
          <Button title={tx('Crear')} icon="plus" onPress={create} loading={busy} />
        </View>
      </View>
    );
  }

  return (
    <View style={box}>
      <Field label={tx('Nombre del grupo')} value={item.title} onChangeText={(name) => change({ name })} />
      <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{tx('Cada cuántos segundos pasa a la siguiente')}</Text>
      <Chips options={GROUP_SECS.map((v) => ({ value: v, label: tx('{v} seg', { v }) }))} value={GROUP_SECS.includes(item.secs) ? item.secs : -1} onChange={(secs) => change({ secs })} />
      <Stepper label={tx('Otro tiempo')} value={item.secs} text={tx('{secs} seg', { secs: item.secs })} min={SECS_MIN} max={SECS_MAX} onChange={(secs) => change({ secs })} />

      <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{tx('Diapositivas ({n})', { n: item.slides.length })}</Text>
      {item.slides.map((g, i) => (
        <View key={g.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }}>
          <Feather name={g.kind === 'image' ? 'image' : 'type'} size={16} color={colors.muted} />
          <Text style={{ flex: 1, fontSize: 14, color: colors.text }} numberOfLines={1}>{g.kind === 'image' ? g.media.name : g.title || g.body}</Text>
          <Pressable onPress={() => moveSlide(i, -1)} hitSlop={6} accessibilityLabel={tx('Subir')}><Feather name="arrow-up" size={18} color={i === 0 ? colors.border : colors.muted} /></Pressable>
          <Pressable onPress={() => moveSlide(i, 1)} hitSlop={6} accessibilityLabel={tx('Bajar')}><Feather name="arrow-down" size={18} color={i === item.slides.length - 1 ? colors.border : colors.muted} /></Pressable>
          <Pressable onPress={() => removeSlide(i)} hitSlop={6} accessibilityLabel={tx('Quitar')}><Feather name="trash-2" size={18} color={colors.red} /></Pressable>
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title={tx('Agregar foto o diseño')} icon="image" onPress={addPhoto} loading={busy} style={{ flex: 1 }} />
        <Button title={tx('Agregar texto')} icon="type" variant="outline" onPress={() => setAdding((a) => !a)} style={{ flex: 1 }} />
      </View>
      {adding ? (
        <View style={{ gap: 8 }}>
          <Field label={tx('Título')} value={tTitle} onChangeText={setTTitle} placeholder={tx('Ej: Campamento de jóvenes')} />
          <Field label={tx('Texto')} value={tBody} onChangeText={setTBody} multiline placeholder={tx('Ej: Sábado 10 de enero. Anotate con tu líder.')} />
          <Button title={tx('Agregar al grupo')} icon="check" onPress={addText} disabled={!tTitle.trim() && !tBody.trim()} />
        </View>
      ) : null}
      <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>
        {tx('Al aire pasan solas y vuelven a empezar. Si tocás una diapositiva, queda quieta esa sola; tocá "Seguir" para que vuelvan a pasar. Lo que cambies se guarda en el grupo y se ve en todos los cultos que lo usan.')}
      </Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button small title={tx('Usar otro grupo')} icon="repeat" variant="ghost" onPress={() => patch({ groupId: null } as Partial<PresentItem>)} />
        <Button small title={tx('Borrar el grupo')} icon="trash-2" variant="ghost" onPress={removeGroup} />
      </View>
    </View>
  );
}

function Editor({ item, songs, churchId, patch, slideCount, refresh, refreshing }: {
  item: PresentItem; songs: Song[] | null; churchId: string; patch: (p: Partial<PresentItem>) => void; slideCount: number;
  /** Solo para "Anuncios de la app": traerlos de nuevo. */
  refresh: () => void; refreshing: boolean;
}) {
  const [choosing, setChoosing] = useState(false);
  const box = { gap: 12, padding: 12, borderRadius: 12, backgroundColor: colors.bgSoft } as const;
  switch (item.type) {
    case 'song': {
      if (!item.songId || choosing) {
        return (
          <View style={box}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{tx('Elegí la canción')}</Text>
            <SongPicker songs={songs} onPick={(s) => { patch({ songId: s.id, title: s.title, lyrics: s.lyrics } as Partial<PresentItem>); setChoosing(false); }} />
            {choosing ? <Button small title={tx('Cancelar')} variant="ghost" onPress={() => setChoosing(false)} /> : null}
          </View>
        );
      }
      return (
        <View style={box}>
          <Button small title={tx('Elegir otra canción')} icon="repeat" variant="outline" onPress={() => setChoosing(true)} />
          <Field label={tx('Letra para la pantalla')} value={item.lyrics} onChangeText={(lyrics) => patch({ lyrics } as Partial<PresentItem>)} multiline style={{ minHeight: 220 }} />
          <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>
            {tx('Cada estrofa es una diapositiva: dejá una línea vacía entre una y otra. Lo que cambies acá es solo para esta lista; el Cancionero queda igual.')}
          </Text>
          <Toggle label={tx('Avance automático')} hint={tx('La letra pasa sola, sin tocar nada.')} value={item.auto} onChange={(auto) => patch({ auto } as Partial<PresentItem>)} />
          {item.auto ? (
            <>
              <Stepper label={tx('Tiempo por diapositiva')} value={item.secs} text={tx('{secs} seg', { secs: item.secs })} min={SECS_MIN} max={SECS_MAX} onChange={(secs) => patch({ secs } as Partial<PresentItem>)} />
              <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{tx('Velocidad')}</Text>
              <Chips options={SPEEDS.map((v) => ({ value: v, label: v === 1 ? tx('Normal') : `${v}x` }))} value={item.speed} onChange={(speed) => patch({ speed } as Partial<PresentItem>)} />
              <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Así, cada diapositiva queda {v1} segundos.', { v1: Math.round(autoMs(item.secs, item.speed) / 100) / 10 })}</Text>
            </>
          ) : null}
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{tx('Pista para cantar')} <Text style={{ color: colors.muted, fontWeight: '500' }}>{tx('(opcional)')}</Text></Text>
          <MediaField kind="audio" media={item.audio} churchId={churchId} onChange={(audio) => patch({ audio } as Partial<PresentItem>)} />
        </View>
      );
    }
    case 'passage': {
      const ok = !!parsePassage(item.ref) && slideCount > 0;
      return (
        <View style={box}>
          <Field label={tx('Cita')} value={item.ref} onChangeText={(ref) => patch({ ref } as Partial<PresentItem>)} placeholder={tx('Juan 3:16-18')} autoCorrect={false} />
          {item.ref.trim() && !ok ? <Text style={{ fontSize: 13, color: colors.red }}>{tx('No encontré ese pasaje. Escribilo así: Juan 3:16-18')}</Text> : null}
          {ok ? <Text style={{ fontSize: 13, color: colors.greenText }}>{slideCount} {slideCount === 1 ? tx('diapositiva') : tx('diapositivas')}</Text> : null}
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{tx('Versículos en cada diapositiva')}</Text>
          <Chips options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))} value={item.perSlide} onChange={(perSlide) => patch({ perSlide } as Partial<PresentItem>)} />
          {allowedVersions().length > 1 ? (
            <Chips options={allowedVersions().map((v) => ({ value: v.id as string, label: v.short }))} value={item.version} onChange={(version) => patch({ version } as Partial<PresentItem>)} />
          ) : <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Texto: {name}, la Biblia que trae la app.', { name: allowedVersions()[0].name })}</Text>}
        </View>
      );
    }
    case 'countdown':
      return (
        <View style={box}>
          <Stepper label={tx('Minutos')} value={item.minutes} text={tx('{minutes} min', { minutes: item.minutes })} min={1} max={180} onChange={(minutes) => patch({ minutes } as Partial<PresentItem>)} />
          <Field label={tx('Mensaje')} hint={tx('(se ve abajo del reloj y queda al llegar a cero)')} value={item.message} onChangeText={(message) => patch({ message } as Partial<PresentItem>)} placeholder={tx('Ya empezamos')} />
          <Text style={{ fontSize: 12, color: colors.muted }}>{tx('El reloj arranca cuando mandás la diapositiva a la pantalla.')}</Text>
        </View>
      );
    case 'image':
    case 'video':
    case 'music':
      return (
        <View style={box}>
          <Field label={tx('Nombre en la lista')} value={item.title} onChangeText={(title) => patch({ title } as Partial<PresentItem>)} />
          <MediaField kind={item.type === 'music' ? 'audio' : item.type} media={item.media} churchId={churchId}
            onChange={(media) => patch({ media, ...(media && (!item.title.trim() || item.title === typeInfo(item.type).label) ? { title: media.name.replace(/\.[A-Za-z0-9]+$/, '') } : {}) } as Partial<PresentItem>)} />
        </View>
      );
    case 'text':
      return (
        <View style={box}>
          <Field label={tx('Nombre en la lista')} value={item.title} onChangeText={(title) => patch({ title } as Partial<PresentItem>)} />
          <Field label={tx('Texto')} value={item.body} onChangeText={(body) => patch({ body } as Partial<PresentItem>)} multiline style={{ minHeight: 180 }} />
          <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Dejá una línea vacía para pasar a otra diapositiva.')}</Text>
        </View>
      );
    case 'notice':
      return (
        <View style={box}>
          <Field label={tx('Título')} value={item.title} onChangeText={(title) => patch({ title } as Partial<PresentItem>)} placeholder={tx('Reunión de jóvenes')} />
          <Field label={tx('Detalle')} value={item.body} onChangeText={(body) => patch({ body } as Partial<PresentItem>)} multiline placeholder={tx('Sábado a las 19 en la iglesia')} />
        </View>
      );
    case 'announcements': {
      // Al cambiar qué se muestra, se traen de nuevo.
      const set = (p: Partial<AnnouncementsItem>) => { patch(p as Partial<PresentItem>); refresh(); };
      return (
        <View style={box}>
          <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 19 }}>
            {tx('La app arma sola una diapositiva por cada anuncio y por cada evento del calendario. Sirve para dejar pasando antes del culto.')}
          </Text>
          <Toggle label={tx('Anuncios')} hint={tx('Solo los que se mandaron a toda la iglesia.')} value={item.anns} onChange={(anns) => set({ anns })} />
          {item.anns ? <Stepper label={tx('De los últimos')} value={item.days} text={item.days === 1 ? tx('1 día') : tx('{days} días', { days: item.days })} min={1} max={60} onChange={(days) => set({ days })} /> : null}
          <Toggle label={tx('Eventos del calendario')} hint={tx('Los que vienen.')} value={item.events} onChange={(events) => set({ events })} />
          {item.events ? (
            <>
              <Stepper label={tx('De los próximos')} value={item.ahead} text={item.ahead === 1 ? tx('1 día') : tx('{ahead} días', { ahead: item.ahead })} min={1} max={90} onChange={(ahead) => set({ ahead })} />
              <Toggle label={tx('Reuniones de todas las semanas')} hint={tx('Las que cargaste como reunión semanal en el calendario.')} value={item.weekly} onChange={(weekly) => set({ weekly })} />
            </>
          ) : null}
          <Stepper label={tx('Tiempo por diapositiva')} value={item.secs} text={tx('{secs} seg', { secs: item.secs })} min={SECS_MIN} max={SECS_MAX} onChange={(secs) => patch({ secs } as Partial<PresentItem>)} />
          <Button small title={refreshing ? tx('Buscando…') : tx('Actualizar ahora')} icon="refresh-cw" variant="outline" onPress={refresh} loading={refreshing} />
          <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>
            {tx('{slideCount} {pl}. {cardsWhen} Se actualizan solas cada vez que abrís esta lista.', { slideCount, pl: slideCount === 1 ? tx('diapositiva') : tx('diapositivas'), cardsWhen: cardsWhen(item) })}
          </Text>
        </View>
      );
    }
    case 'group': return <GroupEditor item={item} churchId={churchId} patch={patch} />;
    case 'sermon':
      return (
        <View style={box}>
          <Field label={tx('Bosquejo')} value={item.outline} onChangeText={(outline) => patch({ outline } as Partial<PresentItem>)} multiline style={{ minHeight: 260 }} autoCorrect={false}
            placeholder={tx('El amor de Dios\n1. Dios ama a todos (Juan 3:16)\n- Nadie queda afuera\n2. Dios lo demostró (Romanos 5:8)\n1 Juan 4:9-10')} />
          <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>
            {tx('Pegá el bosquejo. La primera línea es el título. Cada línea es una diapositiva; las que empiezan con guion (-) llevan arriba el punto al que pertenecen. Las citas (Juan 3:16-18, Ro 5:8; 1 Jn 1:9) se abren solas con el texto de la Biblia de la app. Dejá solo lo que querés que se vea.')}
          </Text>
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{tx('Versículos en cada diapositiva')}</Text>
          <Chips options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))} value={item.perSlide} onChange={(perSlide) => patch({ perSlide } as Partial<PresentItem>)} />
          <Text style={{ fontSize: 12, color: colors.muted }}>
            {tx('{slideCount} {pl} · Texto: {name}, la Biblia que trae la app.', { slideCount, pl: slideCount === 1 ? tx('diapositiva') : tx('diapositivas'), name: versionOf(item.version).name })}
          </Text>
        </View>
      );
  }
}
