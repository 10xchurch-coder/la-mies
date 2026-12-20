// Modo presentación: dibuja lo que va al proyector (fondo negro, letra blanca grande y centrada).
// Se usa en la pantalla de salida (a todo tamaño) y en las miniaturas del operador (chiquito).
import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { clock, fitFont, type LiveSlide, type LiveState } from '@/lib/present';
import { tx } from '@/lib/i18n';
import { LOCAL_URL_PREFIX, localMediaUrl } from '@/lib/localMedia';
import { ytFromUrl, ytThumb } from '@/lib/youtube';

type Props = {
  live: LiveState;
  width: number;
  height: number;
  /** true en la pantalla de salida: acá sí se reproduce el video y corre la cuenta regresiva. */
  output?: boolean;
  /** Diferencia entre el reloj del operador y el de este aparato, en milisegundos. */
  clockOffset?: number;
  logoUrl?: string | null;
  churchName?: string;
};

const WHITE = '#FFFFFF';
const SOFT = '#C9D1CB';

function useTick(on: boolean, ms: number): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setN((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [on, ms]);
  return n;
}

function Countdown({ slide, width, height, offset }: { slide: Extract<LiveSlide, { kind: 'countdown' }>; width: number; height: number; offset: number }) {
  useTick(true, 250);
  const left = (slide.endsAt - (Date.now() + offset)) / 1000;
  const done = left <= 0;
  const big = Math.min(height * 0.42, width * 0.26);
  return (
    <View style={{ alignItems: 'center', gap: height * 0.03 }}>
      {done && slide.message ? null : (
        <Text style={{ color: WHITE, fontSize: big, fontWeight: '800', fontVariant: ['tabular-nums'], lineHeight: big * 1.1 }}>{clock(left)}</Text>
      )}
      {slide.message ? (
        <Text style={{ color: done ? WHITE : SOFT, fontSize: done ? fitFont(slide.message, width * 0.86, height * 0.6, height / 6) : Math.max(10, height * 0.07), fontWeight: '700', textAlign: 'center', paddingHorizontal: width * 0.05 }}>
          {slide.message}
        </Text>
      ) : null}
    </View>
  );
}

/** El video en la web. Si el navegador no deja arrancar con sonido, arranca mudo y pide un toque. */
/** Un video de YouTube en la pantalla de salida. Se maneja desde el operador (pausa, desde el principio) por mensajes al reproductor. */
function YouTubeFrame({ slide }: { slide: Extract<LiveSlide, { kind: 'video' }> }) {
  const ref = useRef<HTMLIFrameElement | null>(null);
  const yt = ytFromUrl(slide.url);
  const send = (func: string, args: unknown[] = []) => {
    try { ref.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*'); } catch { /* todavía no cargó */ }
  };
  useEffect(() => { send(slide.playing ? 'playVideo' : 'pauseVideo'); }, [slide.playing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { send('seekTo', [yt?.start ?? 0, true]); send('playVideo'); }, [slide.startedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const origin = typeof window !== 'undefined' ? `&origin=${encodeURIComponent(window.location.origin)}` : '';
  return React.createElement('iframe', {
    ref, src: `${slide.url}${origin}`, title: 'YouTube',
    allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture',
    onLoad: () => { if (!slide.playing) send('pauseVideo'); },
    style: { width: '100%', height: '100%', border: 0, backgroundColor: '#000' },
  });
}

function WebVideo({ slide }: { slide: Extract<LiveSlide, { kind: 'video' }> }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [muted, setMuted] = useState(false);
  // Un video guardado en esta computadora (no subido): se abre desde acá.
  const local = slide.url.startsWith(LOCAL_URL_PREFIX);
  const [src, setSrc] = useState<string | null>(local ? null : slide.url);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (!local) { setSrc(slide.url); return; }
    let alive = true;
    localMediaUrl(slide.url).then((u) => { if (!alive) return; if (u) setSrc(u); else setMissing(true); });
    return () => { alive = false; };
  }, [slide.url, local]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    try { el.currentTime = 0; } catch { /* todavía no cargó */ }
  }, [slide.startedAt]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!slide.playing) { el.pause(); return; }
    el.play().catch(() => {
      el.muted = true;
      setMuted(true);
      el.play().catch(() => undefined);
    });
  }, [slide.playing, slide.startedAt, src]);
  // Más fuerte que el 100% del video: el sonido pasa por un amplificador de la computadora (Web Audio).
  const amp = useRef<{ ctx: AudioContext; gain: GainNode } | null>(null);
  const gain = typeof slide.gain === 'number' && Number.isFinite(slide.gain) ? Math.min(4, Math.max(0, slide.gain)) : 1;
  useEffect(() => {
    const el = ref.current;
    if (!el || !src) return;
    if (gain <= 1 && !amp.current) { el.volume = gain; return; }
    try {
      if (!amp.current) {
        const Ctx = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
          ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) { el.volume = Math.min(1, gain); return; }
        const ctx = new Ctx();
        const node = ctx.createGain();
        ctx.createMediaElementSource(el).connect(node).connect(ctx.destination);
        amp.current = { ctx, gain: node };
      }
      el.volume = 1;
      amp.current.gain.gain.value = gain;
      amp.current.ctx.resume().catch(() => undefined);
    } catch { el.volume = Math.min(1, gain); }
  }, [gain, src]);
  const unmute = () => { const el = ref.current; if (el) { el.muted = false; setMuted(false); } amp.current?.ctx.resume().catch(() => undefined); };
  if (missing) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 }}><Text style={{ color: '#fff', fontSize: 22, fontWeight: '700', textAlign: 'center' }}>{tx('Este video está guardado en la computadora del que maneja la presentación. Para verlo acá, abrí esta pantalla en esa misma computadora.')}</Text></View>;
  }
  return (
    <View style={{ width: '100%', height: '100%' }}>
      {React.createElement('video', {
        ref, src: src ?? undefined, playsInline: true, preload: 'auto', crossOrigin: 'anonymous',
        style: { width: '100%', height: '100%', objectFit: 'contain', backgroundColor: '#000' },
      })}
      {muted ? (
        <Pressable onPress={unmute} accessibilityRole="button" style={{ position: 'absolute', left: 0, right: 0, bottom: 24, alignItems: 'center' }}>
          <Text style={{ color: '#000', backgroundColor: '#FFD54A', fontSize: 18, fontWeight: '800', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, overflow: 'hidden' }}>
            {tx('Tocá acá para prender el sonido')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Note({ icon, text, height, big }: { icon: React.ComponentProps<typeof Feather>['name']; text: string; height: number; big?: boolean }) {
  const fs = big ? Math.max(12, Math.min(34, height * 0.045)) : Math.max(9, Math.min(22, height * 0.09));
  return (
    <View style={{ alignItems: 'center', gap: fs * 0.4, paddingHorizontal: 8 }}>
      <Feather name={icon} size={fs * 2} color={SOFT} />
      <Text style={{ color: SOFT, fontSize: fs, lineHeight: fs * 1.4, fontWeight: '700', textAlign: 'center' }}>{text}</Text>
    </View>
  );
}

export function PresentSlide({ live, width, height, output, clockOffset = 0, logoUrl, churchName }: Props) {
  const box = { width, height, backgroundColor: '#000000', alignItems: 'center' as const, justifyContent: 'center' as const, overflow: 'hidden' as const };
  if (live.mode === 'black' || (live.mode === 'slide' && !live.slide)) return <View style={box} />;
  if (live.mode === 'logo') {
    return (
      <View style={box}>
        {logoUrl ? (
          <Image source={{ uri: logoUrl }} style={{ width: width * 0.5, height: height * 0.5 }} resizeMode="contain" />
        ) : (
          <Text style={{ color: WHITE, fontSize: fitFont(churchName || tx('La Mies'), width * 0.8, height * 0.5, height / 7), fontWeight: '800', textAlign: 'center' }}>{churchName || tx('La Mies')}</Text>
        )}
      </View>
    );
  }
  const s = live.slide!;
  if (s.kind === 'image') {
    return <View style={box}><Image source={{ uri: s.url }} style={{ width, height }} resizeMode="contain" /></View>;
  }
  if (s.kind === 'video') {
    const yt = ytFromUrl(s.url);
    if (!output) {
      // En las vistas previas: la foto del video de YouTube (o el aviso de video).
      if (yt) {
        return (
          <View style={box}>
            <Image source={{ uri: ytThumb(yt.id) }} style={{ width, height }} resizeMode="cover" />
            <View style={{ position: 'absolute', bottom: height * 0.06, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: 'rgba(0,0,0,0.7)' }}>
              <Text style={{ color: '#fff', fontSize: Math.max(9, height * 0.07), fontWeight: '800' }}>{s.playing ? tx('YouTube en pantalla') : tx('YouTube en pausa')}</Text>
            </View>
          </View>
        );
      }
      return <View style={box}><Note icon="film" text={s.playing ? tx('Video en pantalla') : tx('Video en pausa')} height={height} /></View>;
    }
    // En la tablet y el teléfono la app todavía no puede reproducir videos: se avisa claro, sin asustar a la iglesia.
    if (Platform.OS !== 'web') {
      return (
        <View style={box}>
          <Note icon="film" big height={height}
            text={tx('Acá va un video.\nEn la tablet o el teléfono todavía no se pueden ver.\nPara mostrarlo, abrí la pantalla de salida en una computadora (en el navegador).')} />
        </View>
      );
    }
    return <View style={box}>{yt ? <YouTubeFrame key={s.url} slide={s} /> : <WebVideo key={s.url} slide={s} />}</View>;
  }
  if (s.kind === 'countdown') {
    return <View style={box}><Countdown slide={s} width={width} height={height} offset={clockOffset} /></View>;
  }
  if (s.kind === 'notice') {
    const titleSize = fitFont(s.title || ' ', width * 0.86, height * 0.3, height / 7);
    const bodySize = fitFont(s.body || ' ', width * 0.84, height * 0.46, height / 11);
    return (
      <View style={[box, { paddingHorizontal: width * 0.06, gap: height * 0.05 }]}>
        {s.title ? <Text style={{ color: '#FFD54A', fontSize: titleSize, lineHeight: titleSize * 1.2, fontWeight: '800', textAlign: 'center' }}>{s.title}</Text> : null}
        {s.body ? <Text style={{ color: WHITE, fontSize: bodySize, lineHeight: bodySize * 1.3, fontWeight: '600', textAlign: 'center' }}>{s.body}</Text> : null}
      </View>
    );
  }
  // Texto: la letra de una canción, un pasaje, un punto de la prédica o texto libre.
  const head = typeof s.head === 'string' && s.head.trim() ? s.head.trim() : null;
  const size = fitFont(s.text, width * 0.88, height * ((s.footer ? 0.7 : 0.84) - (head ? 0.14 : 0)), height / 6.5);
  const foot = Math.max(7, height * 0.05);
  // Con foto de fondo: la foto oscurecida atrás y una sombra suave en la letra, para que se lea de lejos.
  const bg = typeof s.bg === 'string' && s.bg ? s.bg : null;
  const shadow = bg ? { textShadowColor: 'rgba(0,0,0,0.75)', textShadowOffset: { width: 0, height: Math.max(1, height * 0.004) }, textShadowRadius: Math.max(2, height * 0.012) } : null;
  return (
    <View style={[box, { paddingHorizontal: width * 0.06 }]}>
      {bg ? <Image source={{ uri: bg }} style={{ position: 'absolute', left: 0, top: 0, width, height }} resizeMode="cover" /> : null}
      {bg ? <View style={{ position: 'absolute', left: 0, top: 0, width, height, backgroundColor: `rgba(0,0,0,${typeof s.dim === 'number' ? s.dim : 0.5})` }} /> : null}
      {head ? <Text numberOfLines={2} style={[{ color: '#FFD54A', fontSize: foot, lineHeight: foot * 1.25, fontWeight: '700', textAlign: 'center', marginBottom: height * 0.04 }, shadow]}>{head}</Text> : null}
      <Text style={[{ color: WHITE, fontSize: size, lineHeight: size * 1.3, fontWeight: '700', textAlign: 'center' }, shadow]}>{s.text}</Text>
      {s.footer ? <Text style={[{ color: bg ? '#E8EDE9' : SOFT, fontSize: foot, fontWeight: '600', textAlign: 'center', marginTop: height * 0.05 }, shadow]}>{s.footer}</Text> : null}
    </View>
  );
}
