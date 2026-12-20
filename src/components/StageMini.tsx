// La vista de escenario en chico, para que el que maneja vea lo mismo que ven los de atrás (los que cantan y el que predica):
// la hora, lo que sigue (grande) y lo que está ahora en la pantalla de adelante.
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { PresentSlide } from '@/components/PresentSlide';
import { fitFont, type LiveState } from '@/lib/present';
import { tx } from '@/lib/i18n';

const YELLOW = '#FFD54A';
const SOFT = '#9AA39C';

export function StageMini({ live, width, logoUrl, churchName }: { live: LiveState; width: number; logoUrl?: string | null; churchName: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(id); }, []);
  const h = Math.round((width * 9) / 16);
  const pad = Math.round(h * 0.04);
  const clock = Math.round(h * 0.11);
  const nowW = Math.round(width * 0.3);
  const nowH = Math.round((nowW * 9) / 16);
  const small = Math.max(8, Math.round(h * 0.045));
  const nextW = width - nowW - pad * 3;
  const nextH = h - clock * 1.3 - pad * 3 - small * 2;
  const stage = live.stage;
  const next = stage?.next ?? null;
  const nextSize = next ? fitFont(next, nextW * 0.96, Math.max(20, nextH), h / 6) : 0;
  return (
    <View style={{ width, height: h, backgroundColor: '#000', padding: pad, gap: pad * 0.6 }} accessibilityLabel={tx('Vista de escenario')}>
      <Text style={{ color: '#fff', fontSize: clock, lineHeight: clock * 1.2, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{`${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`}</Text>
      <View style={{ flex: 1, flexDirection: 'row', gap: pad }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={{ color: YELLOW, fontSize: small, fontWeight: '800' }} numberOfLines={1}>{tx('SIGUE')}</Text>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            {next ? <Text style={{ color: '#fff', fontSize: nextSize, lineHeight: nextSize * 1.3, fontWeight: '700' }}>{next}</Text>
              : <Text style={{ color: SOFT, fontSize: small, fontWeight: '700' }}>{tx('No hay más diapositivas en la lista.')}</Text>}
          </View>
        </View>
        <View style={{ width: nowW, gap: 2 }}>
          <Text style={{ color: SOFT, fontSize: small, fontWeight: '800' }} numberOfLines={1}>{tx('AHORA')}</Text>
          <View style={{ borderWidth: 1, borderColor: live.mode !== 'slide' ? '#D93025' : '#2B332E', borderRadius: 3, overflow: 'hidden' }}>
            <PresentSlide live={live} width={nowW - 2} height={nowH - 2} logoUrl={logoUrl} churchName={churchName} />
          </View>
        </View>
      </View>
    </View>
  );
}
