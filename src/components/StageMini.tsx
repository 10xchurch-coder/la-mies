// La vista de escenario en chico, para que el que maneja vea lo mismo que ven los de atrás (los que cantan y el que predica):
// la hora, lo que está ahora (grande, en blanco) y lo que sigue (abajo, más chico, en amarillo).
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { fitFont, slideWords, type LiveState } from '@/lib/present';
import { tx } from '@/lib/i18n';

const YELLOW = '#FFD54A';
const SOFT = '#9AA39C';

export function StageMini({ live, width }: { live: LiveState; width: number; logoUrl?: string | null; churchName?: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(id); }, []);
  const h = Math.round((width * 9) / 16);
  const pad = Math.round(h * 0.04);
  const clock = Math.round(h * 0.1);
  const small = Math.max(8, Math.round(h * 0.045));
  const textW = width - pad * 2;
  const bodyH = h - clock * 1.25 - pad * 3;
  const stage = live.stage;
  const next = stage?.next ?? null;
  const nowText = live.mode === 'slide' && live.slide ? slideWords(live.slide as never).text : null;
  const nowH = next ? bodyH * 0.64 : bodyH;
  const nowSize = nowText ? 0.85 * fitFont(nowText, textW * 0.97, Math.max(16, nowH - small * 2), h / 7) : 0;
  const nextSize = next ? 0.85 * Math.min(nowSize ? nowSize * 0.62 : h / 12, fitFont(next, textW * 0.97, Math.max(12, bodyH - nowH - small * 2.4), h / 12)) : 0;
  const mode = live.mode === 'black' ? tx('PANTALLA EN NEGRO') : live.mode === 'logo' ? tx('LOGO EN PANTALLA') : null;
  return (
    <View style={{ width, height: h, backgroundColor: '#000', padding: pad, gap: pad * 0.5 }} accessibilityLabel={tx('Vista de escenario')}>
      <Text style={{ color: '#fff', fontSize: clock, lineHeight: clock * 1.2, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{`${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`}</Text>
      <View style={next ? { height: nowH, flexShrink: 0, gap: 1 } : { flex: 1, gap: 1 }}>
        <Text style={{ color: SOFT, fontSize: small, fontWeight: '800' }} numberOfLines={1}>{mode ?? (stage?.item ? `${tx('AHORA')} · ${stage.item}${stage.total > 1 ? tx(' · {n} de {total}', { n: stage.n, total: stage.total }) : ''}` : tx('AHORA'))}</Text>
        <View style={{ flex: 1, justifyContent: 'center', overflow: 'hidden' }}>
          {nowText ? <Text style={{ color: '#fff', fontSize: nowSize, lineHeight: nowSize * 1.25, fontWeight: '800' }}>{nowText}</Text> : null}
        </View>
      </View>
      {next ? (
        <View style={{ flex: 1, gap: 1, borderTopWidth: 1, borderTopColor: '#2B332E', paddingTop: 2 }}>
          <Text style={{ color: YELLOW, fontSize: small, fontWeight: '800' }} numberOfLines={1}>{stage?.nextLabel ? tx('SIGUE · {replace}', { replace: stage.nextLabel.replace(/^Sigue:\s*/i, '') }) : tx('SIGUE')}</Text>
          <Text style={{ color: YELLOW, fontSize: nextSize, lineHeight: nextSize * 1.25, fontWeight: '700' }}>{next}</Text>
        </View>
      ) : null}
    </View>
  );
}
