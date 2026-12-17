// Una sala de chat en vivo (la de la iglesia, la de la salida o la de un ministerio). Lo nuevo aparece solo, abajo.
// Como WhatsApp: fotos, documentos, ubicación (y en tiempo real), encuestas, tildes de enviado / entregado / visto,
// "en línea" y "escribiendo…". Cada uno puede apagar el "en línea" y las confirmaciones de lectura en Ajustes.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { setChurchChatViewing } from '@/lib/chatUnread';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Face } from '@/components/Face';
import { ReplyBar, ReplyQuote, SwipeReply } from '@/components/SwipeReply';
import { showActions } from '@/components/ActionSheet';
import { AttachSheet, type AttachItem } from '@/components/AttachSheet';
import { LocationBubble } from '@/components/LocationBubble';
import { PollCard, PollComposer } from '@/components/ChatPoll';
import { Ticks } from '@/components/Ticks';
import { ReactionChips } from '@/components/ReactionChips';
import { REACTIONS, myReaction, useReactions } from '@/lib/reactions';
import {
  chatDelete, chatList, chatMarkRead, chatMyPrivacy, chatReceipts, chatSend, chatSendAttachment, chatPresencePrivate, chatSendLocation, chatTable, pollResults, presenceTopic, roomKey, ticksFor, votePoll,
  type ChatMessage, type ChatPrivacy, type ChatRoomKind, type PollOption, type Receipt, type RoomRef,
} from '@/lib/chat';
import { currentPlace, startLiveShare, stopLiveShare } from '@/lib/chatLive';
import { downloadUrl, pickChatDocument, pickChatImage, signedUrl, uploadChatVoice, type ChatAttachment } from '@/lib/files';
import { VoiceBubble, VoiceRecorder, isVoice, voiceAvailable } from '@/components/ChatVoice';
import { moderate, useHidden } from '@/lib/moderation';
import { errorMessage, supabase, uniqueChannel } from '@/lib/supabase';
import { isDemoNow } from '@/lib/demo';
import { useFocusedInterval } from '@/lib/useFocusedInterval';
import { fmtRelativeDay, fmtTime } from '@/lib/format';
import { useRefreshOnResume } from '@/lib/useRefreshOnResume';
import { useAuth } from '@/store/auth';
import { colors, themed } from '@/theme';
import { tx } from '@/lib/i18n';

type Features = { photo?: boolean; doc?: boolean; poll?: boolean; location?: boolean };

function sizeText(n: number | null): string {
  if (!n) return '';
  return n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

function ChatImage({ path, onOpen, onLong }: { path: string; onOpen: (url: string) => void; onLong?: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { signedUrl('chat', path).then(setUrl).catch(() => setUrl(null)); }, [path]);
  if (!url) return <View style={styles.imgBox}><ActivityIndicator color={colors.green} /></View>;
  return (
    <Pressable onPress={() => onOpen(url)} onLongPress={onLong} delayLongPress={300} accessibilityRole="imagebutton" accessibilityLabel={tx('Ver la foto grande')}>
      <Image source={{ uri: url }} style={styles.img} contentFit="cover" transition={150} />
    </Pressable>
  );
}

const SEND_LIVE = [15, 30, 60] as const;

export function ChatRoom({ room, ministryId = null, canAnnounce = false, empty, placeholder = tx('Escribí un mensaje…'), readOnly = false, features = {} }: {
  room: ChatRoomKind; ministryId?: string | null; canAnnounce?: boolean; empty: { title: string; text: string }; placeholder?: string; readOnly?: boolean; features?: Features;
}) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isHidden = useHidden();
  const { isStaff, church, profile } = useAuth();
  const ref: RoomRef = useMemo(() => ({ room, ministryId }), [room, ministryId]);
  const key = roomKey(ref);
  const [rows, setRows] = useState<ChatMessage[] | null>(null);
  const [polls, setPolls] = useState<Record<string, PollOption[]>>({});
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [privacy, setPrivacy] = useState<ChatPrivacy>({ show_online: true, read_receipts: true });
  const [online, setOnline] = useState<Record<string, string>>({});
  const [typing, setTyping] = useState<Record<string, { name: string; at: number }>>({});
  const [text, setText] = useState('');
  const [announce, setAnnounce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [more, setMore] = useState(true);
  const [composing, setComposing] = useState(false);
  const [menu, setMenu] = useState(false);
  const [info, setInfo] = useState<ChatMessage | null>(null);
  const [viewer, setViewer] = useState<string | null>(null);
  const loadingMore = useRef(false);
  const rowsRef = useRef<ChatMessage[] | null>(null);
  // Responder a un mensaje (deslizándolo o desde el menú): queda citado arriba de donde se escribe.
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const inputRef = useRef<React.ElementRef<typeof TextInput>>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const startReply = (m: ChatMessage) => { if (readOnly) return; setReplyTo(m); setTimeout(() => inputRef.current?.focus(), 50); };
  const goTo = (id: string | null | undefined) => {
    const i = (rowsRef.current ?? []).findIndex((x) => x.id === id);
    if (i >= 0) { try { listRef.current?.scrollToIndex({ index: i, viewPosition: 0.5, animated: true }); } catch { /* fuera de la lista */ } }
  };
  rowsRef.current = rows;
  const lastRead = useRef(0);
  const presenceRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastTyping = useRef(0);
  const myId = profile?.id ?? '';
  const rxReload = useRef<() => void>(() => undefined);
  // Reacciones: mantené apretado un mensaje y elegí una carita.
  const ids = useMemo(() => (rows ?? []).map((m) => m.id), [rows]);
  const reactErr = useCallback((e: unknown) => Alert.alert(tx('No se pudo reaccionar'), errorMessage(e)), []);
  const rx = useReactions(room, ids, profile?.display_name ?? tx('Vos'), reactErr);
  rxReload.current = rx.reload;
  const reactTo = (id: string, emoji: string) => {
    rx.toggle(id, emoji).then(() => presenceRef.current?.send({ type: 'broadcast', event: 'react', payload: { id: myId } }).catch(() => undefined));
  };

  const loadPolls = useCallback(() => {
    const ids = (rowsRef.current ?? []).filter((m) => m.kind === 'poll').map((m) => m.id).slice(0, 40);
    if (!ids.length) return;
    pollResults(ids).then((r) => setPolls((old) => ({ ...old, ...r }))).catch(() => undefined);
  }, []);

  const loadReceipts = useCallback(() => { chatReceipts(ref).then(setReceipts).catch(() => undefined); }, [ref]);

  // Con el chat de la iglesia en pantalla, el numerito del botón Chat queda en 0.
  useFocusEffect(useCallback(() => {
    if (room !== 'church' || readOnly) return undefined;
    setChurchChatViewing(true);
    return () => setChurchChatViewing(false);
  }, [room, readOnly]));

  // Abrí el chat y estás mirando: todo lo que hay queda visto.
  const markRead = useCallback(() => {
    if (readOnly || Date.now() - lastRead.current < 2500) return;
    lastRead.current = Date.now();
    chatMarkRead(ref).catch(() => undefined);
  }, [ref, readOnly]);

  const load = useCallback(() => {
    chatList(ref).then((r) => {
      setRows((old) => {
        // Se mantienen los mensajes viejos que ya se habían cargado más arriba.
        if (!old?.length) return r;
        const ids = new Set(r.map((m) => m.id));
        const oldest = r[r.length - 1]?.created_at;
        return [...r, ...old.filter((m) => !ids.has(m.id) && oldest && m.created_at < oldest)];
      });
      setTimeout(loadPolls, 0);
      rxReload.current();
      markRead();
    }).catch(() => setRows((old) => old ?? []));
  }, [ref, loadPolls, markRead]);

  useEffect(() => { chatMyPrivacy().then(setPrivacy).catch(() => undefined); }, []);

  useEffect(() => {
    load();
    loadReceipts();
    const filter = room === 'ministry' ? { filter: `ministry_id=eq.${ministryId}` } : room === 'group' ? { filter: `group_id=eq.${ministryId}` } : {};
    const ch = supabase
      .channel(uniqueChannel(`chat-${key}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: chatTable(room), ...filter }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [room, ministryId, key, load, loadReceipts]);
  useRefreshOnResume(() => { load(); loadReceipts(); });
  // Por si se corta el tiempo real (señal mala en la calle), se revisa cada tanto, pero solo con el chat a la vista.
  // Los votos y las tildes se ven por acá.
  useFocusedInterval(load, room === 'church' ? 12000 : 20000);
  useFocusedInterval(loadReceipts, 9000);

  // Quién está en línea y quién está escribiendo (si apagaste el "en línea", no aparecés pero sí ves a los demás).
  useEffect(() => {
    const churchId = church?.id;
    if (readOnly || !myId || !churchId || isDemoNow()) return;
    let closed = false;
    let ch: ReturnType<typeof supabase.channel> | null = null;
    (async () => {
      const isPrivate = await chatPresencePrivate(churchId);
      // Canal privado: la base revisa que la sala sea de mi iglesia y que yo esté en ella.
      if (isPrivate) { try { await supabase.realtime.setAuth(); } catch { /* sigue con la sesión que ya tenga */ } }
      if (closed) return;
      ch = supabase.channel(presenceTopic(churchId, ref, isPrivate), { config: { private: isPrivate, presence: { key: myId } } });
      presenceRef.current = ch;
      const mine = ch;
      mine.on('presence', { event: 'sync' }, () => {
        const st = mine.presenceState() as Record<string, { name?: string }[]>;
        const next: Record<string, string> = {};
        for (const [uid, metas] of Object.entries(st)) if (uid !== myId && metas[0]) next[uid] = metas[0].name ?? tx('Alguien');
        setOnline(next);
      }).on('broadcast', { event: 'typing' }, ({ payload }) => {
        const p = payload as { id?: string; name?: string };
        if (p?.id && p.id !== myId) setTyping((t) => ({ ...t, [p.id as string]: { name: p.name ?? tx('Alguien'), at: Date.now() } }));
      }).on('broadcast', { event: 'react' }, ({ payload }) => {
        if ((payload as { id?: string })?.id !== myId) rxReload.current();
      }).subscribe((status) => {
        if (status === 'SUBSCRIBED' && privacy.show_online) mine.track({ name: profile?.display_name ?? tx('Alguien') }).catch(() => undefined);
      });
    })().catch(() => undefined);
    // "Escribiendo…" se borra solo a los pocos segundos. Solo se vuelve a dibujar si alguien dejó de escribir.
    const t = setInterval(() => {
      setTyping((x) => { const n = Object.fromEntries(Object.entries(x).filter(([, v]) => Date.now() - v.at < 4500)); return Object.keys(n).length === Object.keys(x).length ? x : n; });
    }, 1500);
    return () => {
      closed = true;
      clearInterval(t);
      presenceRef.current = null;
      setOnline({});
      if (ch) supabase.removeChannel(ch);
    };
  }, [key, ref, myId, readOnly, church?.id, privacy.show_online, profile?.display_name]);

  const onType = (v: string) => {
    setText(v);
    if (v && Date.now() - lastTyping.current > 2500) {
      lastTyping.current = Date.now();
      presenceRef.current?.send({ type: 'broadcast', event: 'typing', payload: { id: myId, name: profile?.display_name ?? tx('Alguien') } }).catch(() => undefined);
    }
  };

  const loadOlder = () => {
    if (!rows?.length || !more || loadingMore.current) return;
    loadingMore.current = true;
    chatList(ref, rows[rows.length - 1].created_at)
      .then((r) => { if (r.length < 60) setMore(false); setRows((old) => [...(old ?? []), ...r.filter((m) => !(old ?? []).some((o) => o.id === m.id))]); setTimeout(loadPolls, 0); })
      .catch(() => undefined)
      .finally(() => { loadingMore.current = false; });
  };

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    try {
      await chatSend(ref, body, announce && canAnnounce, replyTo?.id ?? null);
      setText('');
      setAnnounce(false);
      setReplyTo(null);
      load();
    } catch (e) {
      Alert.alert(tx('No se envió'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const guard = async (fn: () => Promise<unknown>) => {
    setSending(true);
    try { await fn(); load(); } catch (e) { Alert.alert(tx('No se envió'), errorMessage(e)); } finally { setSending(false); }
  };
  const sendFile = (pick: () => Promise<ChatAttachment | null>) => {
    if (!church?.id) return;
    guard(async () => { const a = await pick(); if (a) { await chatSendAttachment(ref, a, text, replyTo?.id ?? null); setText(''); setReplyTo(null); } });
  };

  const [recording, setRecording] = useState(false);
  const sendVoice = async (uri: string) => {
    if (!church?.id) return;
    await chatSendAttachment(ref, await uploadChatVoice(church.id, uri), '', replyTo?.id ?? null);
    setReplyTo(null);
    load();
  };

  const liveChoice = () => showActions(tx('Ubicación en tiempo real'), tx('Los del chat ven cómo te movés en el mapa. Podés dejar de compartir cuando quieras.'), [
    ...SEND_LIVE.map((m) => ({ text: m === 60 ? tx('1 hora') : tx('{m} minutos', { m }), icon: 'radio' as const, onPress: () => guard(() => startLiveShare(ref, m)) })),
    { text: tx('Cancelar'), icon: 'x' as const },
  ]);

  const attachItems = (): AttachItem[] => {
    const cid = church?.id ?? '';
    return [
      ...(features.photo ? [
        { key: 'cam', label: tx('Cámara'), icon: 'camera' as const, color: '#E0457B', onPress: () => sendFile(() => pickChatImage(cid, 'camera')) },
        { key: 'photo', label: tx('Foto'), icon: 'image' as const, color: '#8E5BD9', onPress: () => sendFile(() => pickChatImage(cid, 'library')) },
      ] : []),
      ...(features.doc ? [{ key: 'doc', label: tx('Documento'), icon: 'file-text' as const, color: '#3F6FD8', onPress: () => sendFile(() => pickChatDocument(cid)) }] : []),
      ...(features.location ? [
        { key: 'here', label: tx('Mi ubicación'), icon: 'map-pin' as const, color: '#1FA463', onPress: () => guard(async () => { const p = await currentPlace(); await chatSendLocation(ref, p.lat, p.lng); }) },
        { key: 'pin', label: tx('Elegir lugar en el mapa'), icon: 'crosshair' as const, color: '#2A9D8F', onPress: () => router.push({ pathname: '/ubicacion', params: { room, ...(ministryId ? { ministry: ministryId } : {}) } } as unknown as Href) },
        { key: 'live', label: tx('Ubicación en tiempo real'), icon: 'radio' as const, color: '#E8743B', onPress: liveChoice },
      ] : []),
      ...(features.poll ? [{ key: 'poll', label: tx('Encuesta'), icon: 'bar-chart-2' as const, color: '#E0A100', onPress: () => setComposing(true) }] : []),
    ];
  };
  const canAttach = !readOnly && (features.photo || features.doc || features.poll || features.location);

  const vote = (optionId: string) => { votePoll(optionId).then(loadPolls).catch((e) => Alert.alert(tx('No se pudo votar'), errorMessage(e))); };

  const openFile = async (m: ChatMessage) => {
    const url = await downloadUrl('chat', m.attachment_path as string, m.attachment_name).catch(() => null);
    if (!url) return Alert.alert(tx('No se pudo abrir'), tx('Probá de nuevo cuando tengas señal.'));
    Linking.openURL(url).catch(() => Alert.alert(tx('No se pudo abrir'), tx('No hay una aplicación para abrir este archivo.')));
  };

  const excerpt = (m: ChatMessage) => (m.kind === 'image' ? tx('[Foto] {body}', { body: m.body }).trim() : m.kind === 'file' ? tx('[Documento] {attachment_name} {body}', { attachment_name: m.attachment_name ?? '', body: m.body }).trim() : m.kind === 'poll' ? tx('[Encuesta] {body}', { body: m.body }) : m.kind === 'location' || m.kind === 'live' ? tx('[Ubicación] {body}', { body: m.body }).trim() : m.body);
  const modKind = room === 'church' ? 'church_chat' : room === 'outing' ? 'outing_chat' : room === 'group' ? 'group_message' : 'ministry_message';

  const options = (m: ChatMessage) => {
    const acts = [
      ...(!readOnly ? [{ text: tx('Responder'), icon: 'corner-up-left' as const, onPress: () => startReply(m) }] : []),
      ...(m.body && m.kind !== 'poll' ? [{ text: tx('Copiar'), icon: 'copy' as const, onPress: () => { Clipboard.setStringAsync(m.body).catch(() => undefined); } }] : []),
      ...(m.mine && !readOnly ? [{ text: tx('Info (quién lo vio)'), icon: 'info' as const, onPress: () => { loadReceipts(); setInfo(m); } }] : []),
      ...(m.mine || isStaff ? [{
        text: tx('Borrar para todos'), icon: 'trash-2' as const, destructive: true,
        onPress: () => Alert.alert(tx('Borrar mensaje'), tx('¿Borrar este mensaje para todos?'), [
          { text: tx('Cancelar'), style: 'cancel' as const },
          { text: tx('Borrar'), style: 'destructive' as const, onPress: () => chatDelete(ref, m.id).then(load).catch((e) => Alert.alert(tx('No se pudo'), errorMessage(e))) },
        ]),
      }] : []),
      ...(!m.mine ? [{ text: tx('Denunciar o bloquear'), icon: 'flag' as const, onPress: () => moderate({ kind: modKind, targetId: m.id, authorId: m.user_id, authorName: m.name, excerpt: excerpt(m), onChange: load }) }] : []),
      { text: tx('Cancelar'), icon: 'x' as const },
    ];
    showActions(tx('Mensaje'), undefined, acts, readOnly ? undefined : { options: REACTIONS, current: myReaction(rx.map[m.id]), onPick: (e) => reactTo(m.id, e) });
  };

  const content = (m: ChatMessage) => {
    if (m.kind === 'poll') return <PollCard question={m.body} rows={polls[m.id]} mine={false} onVote={vote} onLong={() => options(m)} />;
    if (m.kind === 'location' || m.kind === 'live') return <LocationBubble m={m} onLong={() => options(m)} onStop={() => stopLiveShare(room, m.id).then(load).catch((e) => Alert.alert(tx('No se pudo'), errorMessage(e)))} />;
    return (
      <>
        {m.kind === 'announcement' ? <Text style={styles.annTag}>{tx('📢 ANUNCIO')}</Text> : null}
        {m.reply_to ? <ReplyQuote name={m.reply_name ?? null} body={m.reply_body ?? null} kind={m.reply_kind ?? null} onPress={() => goTo(m.reply_to)} /> : null}
        {m.kind === 'image' && m.attachment_path ? <ChatImage path={m.attachment_path} onOpen={setViewer} onLong={() => options(m)} /> : null}
        {m.kind === 'file' && isVoice(m.attachment_name) && m.attachment_path ? <VoiceBubble path={m.attachment_path} onLong={() => options(m)} /> : m.kind === 'file' ? (
          <Pressable onPress={() => openFile(m)} onLongPress={() => options(m)} delayLongPress={300} accessibilityRole="button" accessibilityLabel={tx('Abrir {attachment_name}', { attachment_name: m.attachment_name ?? tx('documento') })} style={styles.file}>
            <Feather name="file-text" size={26} color={colors.green} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }} numberOfLines={2}>{m.attachment_name ?? tx('Documento')}</Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>{tx('{sizeText}{pl}tocá para abrir', { sizeText: sizeText(m.attachment_size), pl: m.attachment_size ? ' · ' : '' })}</Text>
            </View>
          </Pressable>
        ) : null}
        {m.body ? <Text style={styles.body}>{m.body}</Text> : null}
      </>
    );
  };

  // Arriba del chat: quién está escribiendo, o quién está en línea.
  const typers = Object.values(typing).map((t) => t.name);
  const onlineNames = Object.values(online);
  const status = typers.length ? `${typers.slice(0, 2).join(' y ')} ${typers.length > 1 ? tx('están escribiendo…') : tx('está escribiendo…')}`
    : onlineNames.length ? tx('En línea: {onlineNames}{v1}', { onlineNames: onlineNames.slice(0, 3).join(', '), v1: onlineNames.length > 3 ? tx(' y {v1} más', { v1: onlineNames.length - 3 }) : '' }) : null;

  const infoReceipts = (m: ChatMessage) => {
    const t = new Date(m.created_at).getTime();
    const at = (v: string | null) => (v ? new Date(v).getTime() >= t : false);
    return {
      read: receipts.filter((r) => at(r.read_at)),
      delivered: receipts.filter((r) => !at(r.read_at) && at(r.delivered_at)),
      waiting: receipts.filter((r) => !at(r.read_at) && !at(r.delivered_at)),
    };
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bgSoft }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {status ? <Text style={styles.status} numberOfLines={1}>{status}</Text> : null}
      {rows === null ? (
        <ActivityIndicator style={{ marginTop: 40, flex: 1 }} color={colors.green} />
      ) : !rows.length ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 }}>
          <Feather name="message-circle" size={38} color={colors.muted} />
          <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{empty.title}</Text>
          <Text style={{ fontSize: 14, color: colors.muted, textAlign: 'center' }}>{empty.text}</Text>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          inverted
          onScrollToIndexFailed={() => undefined}
          data={rows ? rows.filter((m) => !isHidden(m.id)) : rows}
          keyExtractor={(m) => m.id}
          extraData={[polls, receipts, rx.map]}
          onEndReached={loadOlder}
          onEndReachedThreshold={0.3}
          contentContainerStyle={{ padding: 10, gap: 3 }}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item: m, index }) => {
            const older = rows[index + 1];
            const newDay = !older || new Date(older.created_at).toDateString() !== new Date(m.created_at).toDateString();
            const sameAuthor = !!older && older.user_id === m.user_id && !newDay;
            const ticks = m.mine ? ticksFor(m.created_at, receipts) : null;
            return (
              <View style={{ marginTop: sameAuthor ? 0 : 6 }}>
                {newDay ? <Text style={styles.day}>{fmtRelativeDay(m.created_at)}</Text> : null}
                <SwipeReply onReply={() => startReply(m)} disabled={readOnly}>
                <Pressable onLongPress={() => options(m)} delayLongPress={300}
                  style={[styles.row, m.mine && { justifyContent: 'flex-end' }]} accessibilityHint={tx('Deslizá para responder. Mantené apretado para más opciones')}>
                  {!m.mine ? (sameAuthor ? <View style={{ width: 32 }} /> : <Face name={m.name} path={m.photo_path} size={32} />) : null}
                  <View style={[styles.bubble, m.mine ? styles.mine : styles.theirs, m.kind === 'announcement' && styles.announce, (m.kind === 'poll' || m.kind === 'location' || m.kind === 'live') && { maxWidth: '88%' }]}>
                    {!m.mine && !sameAuthor ? <Text style={styles.name}>{m.name}</Text> : null}
                    {content(m)}
                    <View style={styles.meta}>
                      <Text style={styles.time}>{fmtTime(m.created_at)}</Text>
                      {ticks ? <Ticks state={ticks} /> : null}
                    </View>
                  </View>
                </Pressable>
                </SwipeReply>
                <ReactionChips list={rx.map[m.id]} mine={m.mine} indent={38} onToggle={readOnly ? undefined : (e) => reactTo(m.id, e)} />
              </View>
            );
          }}
        />
      )}
      {readOnly ? null : (
        <View style={[styles.inputRow, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {canAnnounce ? (
            <Pressable onPress={() => setAnnounce(!announce)} style={styles.annRow} accessibilityRole="checkbox" accessibilityState={{ checked: announce }}>
              <Feather name={announce ? 'check-square' : 'square'} size={18} color={colors.amberText} />
              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.amberText, flex: 1 }}>{tx('Mandar como anuncio (les llega aviso al teléfono a todos)')}</Text>
            </Pressable>
          ) : null}
          {replyTo ? <ReplyBar title={tx('Respondiendo a')} name={replyTo.mine ? tx('vos') : replyTo.name} body={replyTo.body || replyTo.attachment_name || ''} kind={replyTo.kind} onCancel={() => setReplyTo(null)} /> : null}
          {recording ? <View style={styles.inputLine}><VoiceRecorder onSend={sendVoice} onCancel={() => setRecording(false)} /></View> : (
          <View style={styles.inputLine}>
            <View style={styles.pill}>
              {canAttach ? (
                <Pressable onPress={() => setMenu(true)} disabled={sending} hitSlop={8} style={[styles.plus, sending && { opacity: 0.5 }]} accessibilityRole="button" accessibilityLabel={tx('Adjuntar')}>
                  {sending ? <ActivityIndicator color={colors.green} /> : <Feather name="plus" size={24} color={colors.muted} />}
                </Pressable>
              ) : <View style={{ width: 8 }} />}
              <TextInput ref={inputRef} value={text} onChangeText={onType} placeholder={placeholder} placeholderTextColor="#8B918C" multiline maxLength={room === 'ministry' || room === 'group' ? 4000 : 1000} style={styles.input} />
            </View>
            {voiceAvailable && !text.trim() && !busy && room !== 'outing' ? (
              <Pressable onPress={() => setRecording(true)} style={[styles.sendBtn, { backgroundColor: colors.violet }]} accessibilityRole="button" accessibilityLabel={tx('Grabar un mensaje de voz')}>
                <Feather name="mic" size={20} color="#FFF" />
              </Pressable>
            ) : (
            <Pressable onPress={send} disabled={busy || !text.trim()} style={[styles.sendBtn, announce && { backgroundColor: colors.amber }, (!text.trim() || busy) && { opacity: 0.5 }]} accessibilityRole="button" accessibilityLabel={tx('Enviar')}>
              {busy ? <ActivityIndicator color="#FFF" /> : <Feather name="send" size={19} color="#FFF" />}
            </Pressable>
            )}
          </View>
          )}
        </View>
      )}
      <AttachSheet visible={menu} items={attachItems()} onClose={() => setMenu(false)} />
      <Modal visible={!!viewer} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <Pressable style={styles.viewer} onPress={() => setViewer(null)} accessibilityLabel={tx('Cerrar la foto')}>
          {viewer ? <Image source={{ uri: viewer }} style={{ flex: 1 }} contentFit="contain" /> : null}
          <View style={[styles.close, { top: insets.top + 12 }]}><Feather name="x" size={24} color="#FFF" /></View>
        </Pressable>
      </Modal>
      <Modal visible={!!info} transparent animationType="slide" onRequestClose={() => setInfo(null)}>
        <Pressable style={styles.shade} onPress={() => setInfo(null)}>
          <Pressable onPress={() => undefined} style={[styles.infoSheet, { paddingBottom: insets.bottom + 14 }]}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{tx('Info del mensaje')}</Text>
            {!privacy.read_receipts ? <Text style={styles.hint}>{tx('Tenés apagadas las confirmaciones de lectura: no ves quién lo leyó (ni los demás ven si leíste). Se cambia en Ajustes → Chats.')}</Text> : null}
            <ScrollView style={{ maxHeight: 380 }}>
              {info ? ([['Visto por', infoReceipts(info).read, true], ['Entregado a', infoReceipts(info).delivered, false], [tx('Todavía no le llegó'), infoReceipts(info).waiting, false]] as const).map(([title, list, blue]) => (
                list.length ? (
                  <View key={title} style={{ gap: 6, marginTop: 12 }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: blue ? '#2E9BD6' : colors.muted, letterSpacing: 0.4 }}>{tx(title).toUpperCase()}</Text>
                    {list.map((r) => (
                      <View key={r.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Face name={r.name} path={r.photo_path} size={34} />
                        <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: colors.text }}>{r.name}</Text>
                        <Text style={{ fontSize: 12, color: colors.muted }}>{title === 'Visto por' && r.read_at ? `${fmtRelativeDay(r.read_at)} ${fmtTime(r.read_at)}` : title === 'Entregado a' && r.delivered_at ? fmtTime(r.delivered_at) : ''}</Text>
                      </View>
                    ))}
                  </View>
                ) : null
              )) : null}
              {!receipts.length ? <Text style={styles.hint}>{tx('Todavía no hay nadie más en este chat.')}</Text> : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
      {features.poll ? <PollComposer visible={composing} onClose={() => setComposing(false)} onDone={() => { setComposing(false); load(); }} /> : null}
    </KeyboardAvoidingView>
  );
}

const styles = themed(() => StyleSheet.create({
  status: { fontSize: 12, fontWeight: '700', color: colors.greenText, backgroundColor: colors.greenSoft, paddingHorizontal: 14, paddingVertical: 5 },
  day: { alignSelf: 'center', fontSize: 12, fontWeight: '700', color: colors.muted, backgroundColor: colors.bg, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 10, overflow: 'hidden', marginVertical: 8, textTransform: 'capitalize' },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  bubble: { maxWidth: '80%', borderRadius: 12, paddingHorizontal: 10, paddingTop: 6, paddingBottom: 4, gap: 2 },
  mine: { backgroundColor: colors.greenSoft, borderTopRightRadius: 4 },
  theirs: { backgroundColor: colors.bg, borderTopLeftRadius: 4 },
  announce: { backgroundColor: colors.amberSoft },
  annTag: { fontSize: 11, fontWeight: '900', color: colors.amberText, letterSpacing: 0.4 },
  name: { fontSize: 12, fontWeight: '800', color: colors.greenText },
  body: { fontSize: 16, lineHeight: 22, color: colors.text },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end' },
  time: { fontSize: 11, color: colors.muted },
  img: { width: 220, height: 220, borderRadius: 10 },
  imgBox: { width: 220, height: 220, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.greenSoft },
  file: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 10, minWidth: 220, backgroundColor: colors.bgSoft },
  inputRow: { paddingHorizontal: 8, paddingTop: 8, gap: 6, backgroundColor: colors.bgSoft },
  annRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 },
  inputLine: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  pill: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', backgroundColor: colors.bg, borderRadius: 24, minHeight: 48, borderWidth: 1, borderColor: colors.border },
  plus: { width: 44, height: 46, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, maxHeight: 120, paddingRight: 14, paddingTop: 13, paddingBottom: 12, fontSize: 16, color: colors.text },
  sendBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', paddingVertical: 60 },
  close: { position: 'absolute', right: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  shade: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  infoSheet: { backgroundColor: colors.bg, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, gap: 4, width: '100%', maxWidth: 560, alignSelf: 'center' },
  hint: { fontSize: 13, color: colors.muted, lineHeight: 18, marginTop: 8 },
}));
