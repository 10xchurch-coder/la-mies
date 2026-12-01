// La Mies Central · Lista de espera: las iglesias que se anotaron en lamies.app y esperan su invitación.
// Cada una tiene sus botones de WhatsApp con el mensaje ya escrito: el primer contacto y la invitación.
// Solo una iglesia "Invitada" puede crear su iglesia sola en /empezar (lo decide la base, 0097).
import React, { useMemo, useState } from 'react';
import { Alert, Linking, Text, View } from 'react-native';
import { Chips, LoadError, useCentralLoad } from '@/components/central/CentralUI';
import { DeskPage, Panel } from '@/components/desk/DeskShell';
import { Button, Field, Loading, Tag } from '@/components/ui';
import { ESPERA_ORDER, ESPERA_STATUS, esperaWhatsApp, type EsperaStatus } from '@/lib/central';
import { esperaAbrir, esperaList, esperaUpdate, useCentralRole, type EsperaRow } from '@/lib/centralData';
import { fmtDayYear } from '@/lib/format';
import { WEB_URL } from '@/lib/share';
import { errorMessage } from '@/lib/supabase';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

const SIGNUP_URL = `${WEB_URL}/empezar?invitado=1`;

export default function CentralEspera() {
  const role = useCentralRole();
  const { data, error, reload } = useCentralLoad(esperaList);
  const [filter, setFilter] = useState<'all' | EsperaStatus>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [nota, setNota] = useState('');
  const [busy, setBusy] = useState(false);

  const filas = data?.filas ?? [];
  const rows = useMemo(() => filas.filter((r) => filter === 'all' || r.estado === filter), [filas, filter]);
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); reload(); } catch (e) { Alert.alert(tx('No se pudo'), errorMessage(e)); } finally { setBusy(false); } };

  const title = tx('Lista de espera');
  if (error && !data) return <DeskPage title={title}><LoadError text={error} onRetry={reload} /></DeskPage>;
  if (!data) return <DeskPage title={title}><Loading /></DeskPage>;

  const wa = (r: EsperaRow, kind: 'hola' | 'invitar') => {
    const url = esperaWhatsApp(r, kind, SIGNUP_URL);
    if (!url) { Alert.alert(tx('No se pudo'), tx('El número de WhatsApp no está completo.')); return; }
    Linking.openURL(url).catch(() => undefined);
    const next: EsperaStatus | null = kind === 'invitar' ? (r.estado === 'activa' ? null : 'invitado') : (r.estado === 'nuevo' ? 'contactado' : null);
    if (next) run(() => esperaUpdate(r.id, { estado: next }));
  };

  const card = (r: EsperaRow) => {
    const st = ESPERA_STATUS[r.estado];
    const open = openId === r.id;
    const place = [r.ciudad, r.provincia, r.pais !== 'AR' ? r.pais : null].filter(Boolean).join(', ');
    return (
      <Panel key={r.id} title={r.iglesia} hint={`${place} · ${tx('se anotó el {date}', { date: fmtDayYear(r.created_at) })}`}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Tag text={st.label} tone={st.tone} />
          {r.tamano ? <Tag text={tx('{n} personas', { n: r.tamano })} tone="gray" /> : null}
          {r.origen ? <Tag text={tx('Vino de: {o}', { o: r.origen })} tone="gray" /> : null}
        </View>
        <Text selectable style={{ fontSize: 14, color: colors.text, lineHeight: 21 }}>
          <Text style={{ fontWeight: '800' }}>{r.pastor}</Text>{'  ·  '}{r.whatsapp}{'  ·  '}{r.email}
        </Text>
        {r.nota ? <Text style={{ fontSize: 13, color: colors.muted }}><Text style={{ fontWeight: '800' }}>{tx('Nota:')} </Text>{r.nota}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button title={tx('Escribirle por WhatsApp')} icon="message-circle" small variant="ghost" disabled={busy} onPress={() => wa(r, 'hola')} />
          {r.estado !== 'activa' ? <Button title={tx('Invitar por WhatsApp')} icon="send" small disabled={busy} onPress={() => wa(r, 'invitar')} /> : null}
          <Button title={open ? tx('Cerrar') : tx('Anotar')} small variant="ghost" onPress={() => { setOpenId(open ? null : r.id); setNota(r.nota ?? ''); }} />
        </View>
        <Chips<EsperaStatus> value={r.estado} onChange={(v) => { run(() => esperaUpdate(r.id, { estado: v })); }} options={ESPERA_ORDER.map((s) => ({ value: s, label: ESPERA_STATUS[s].label }))} />
        {open ? (
          <View style={{ gap: 10 }}>
            <Field label={tx('Nota del equipo')} hint={tx('(solo la ve el equipo de La Mies)')} value={nota} onChangeText={setNota} multiline maxLength={500} />
            <Button title={tx('Guardar')} icon="check" small disabled={busy} onPress={() => run(async () => { await esperaUpdate(r.id, { nota }); setOpenId(null); })} />
          </View>
        ) : null}
      </Panel>
    );
  };

  return (
    <DeskPage title={title} subtitle={tx('Las iglesias que se anotaron en lamies.app. Solo las que están "Invitada" pueden crear su iglesia sola.')}>
      <Panel title={data.abierta ? tx('Cualquier iglesia puede anotarse sola') : tx('Las iglesias entran solo por invitación')}
        hint={data.abierta ? tx('No hace falta invitarlas: /empezar crea la iglesia en el momento.') : tx('Las demás quedan en esta lista hasta que las invites.')}>
        {role === 'owner' ? (
          <View style={{ flexDirection: 'row' }}>
            <Button small variant="ghost" title={data.abierta ? tx('Volver a la lista de espera') : tx('Dejar que se anoten solas')} disabled={busy}
              onPress={() => run(() => esperaAbrir(!data.abierta))} />
          </View>
        ) : null}
      </Panel>
      <Chips<'all' | EsperaStatus> value={filter} onChange={setFilter}
        options={[{ value: 'all', label: tx('Todas'), count: filas.length }, ...ESPERA_ORDER.map((s) => ({ value: s, label: ESPERA_STATUS[s].label, count: filas.filter((r) => r.estado === s).length }))]} />
      {rows.length ? rows.map(card) : <Text style={{ fontSize: 14, color: colors.muted, paddingVertical: 20 }}>{tx('Todavía no se anotó ninguna iglesia. Se anotan en lamies.app.')}</Text>}
    </DeskPage>
  );
}
