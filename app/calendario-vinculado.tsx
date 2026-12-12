// Ajustes → Vincular un calendario: el calendario de Google o de Apple de la iglesia aparece solo en la app.
// Se pega el enlace del calendario (iCal / webcal), se prueba, y desde ahí se actualiza cada hora.
// Las actividades que dicen "potencial" (u otras palabras que se elijan) no se pasan.
import React, { useCallback, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Field, Loading, Segmented, SectionTitle, Toggle } from '@/components/ui';
import { DEFAULT_SKIP } from '@/lib/ics';
import { errorMessage, supabase } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import { colors } from '@/theme';
import { tx, txLocale } from '@/lib/i18n';

type Feed = { id: string; name: string | null; url: string; skip_words: string; active: boolean; last_sync_at: string | null; last_status: string | null; last_count: number | null };
type PItem = { title: string; starts_at: string; ends_at: string | null; all_day: boolean; weekly: boolean; yearly: boolean };
type Preview = { items: PItem[]; skipped: { title: string; starts_at: string }[] };

const when = (x: { starts_at: string; all_day?: boolean; ends_at?: string | null }) => {
  const d = new Date(x.starts_at);
  const day = d.toLocaleDateString(txLocale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  if (x.ends_at && x.all_day) return `${day} → ${new Date(x.ends_at).toLocaleDateString(txLocale(), { day: 'numeric', month: 'short' })}`;
  return x.all_day ? day : `${day} · ${d.toLocaleTimeString(txLocale(), { hour: '2-digit', minute: '2-digit' })}`;
};

async function call(body: object): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.functions.invoke('sincronizar-calendario', { body });
  if (error) throw error;
  return (data ?? {}) as Record<string, unknown>;
}

export default function CalendarioVinculado() {
  const { can } = useAuth();
  const allowed = can('cal.editar');
  const [feeds, setFeeds] = useState<Feed[] | null>(null);
  const [how, setHow] = useState<'apple' | 'google'>('apple');
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [skip, setSkip] = useState(DEFAULT_SKIP.join(', '));
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    supabase.from('calendar_feeds').select('id, name, url, skip_words, active, last_sync_at, last_status, last_count').order('created_at')
      .then(({ data, error }) => setFeeds(error ? [] : ((data ?? []) as Feed[])));
  }, []);
  useFocusEffect(load);

  const test = async () => {
    if (!url.trim()) { Alert.alert(tx('Falta el enlace'), tx('Pegá el enlace del calendario.')); return; }
    setBusy('probar'); setPreview(null);
    try {
      const r = await call({ preview: true, url: url.trim(), skip });
      if (!r.ok) Alert.alert(tx('No se pudo leer'), String(r.error ?? ''));
      else setPreview({ items: r.items as PItem[], skipped: r.skipped as Preview['skipped'] });
    } catch (e) { Alert.alert(tx('No se pudo leer'), errorMessage(e)); }
    finally { setBusy(null); }
  };

  const link = async () => {
    setBusy('vincular');
    try {
      const { data, error } = await supabase.from('calendar_feeds').insert({ url: url.trim(), name: name.trim() || null, skip_words: skip.trim() }).select('id').single();
      if (error) throw error;
      const r = await call({ feed_id: (data as { id: string }).id });
      if (!r.ok) Alert.alert(tx('Se vinculó, pero no se pudo leer'), String(r.error ?? ''));
      else Alert.alert(tx('¡Listo!'), tx('Se pasaron {n} actividades. Desde ahora se actualiza solo cada hora.', { n: Number(r.count ?? 0) }));
      setUrl(''); setName(''); setPreview(null);
      load();
    } catch (e) { Alert.alert(tx('No se pudo vincular'), errorMessage(e)); }
    finally { setBusy(null); }
  };

  const syncNow = async (f: Feed) => {
    setBusy(f.id);
    try {
      const r = await call({ feed_id: f.id });
      if (!r.ok) Alert.alert(tx('No se pudo leer'), String(r.error ?? ''));
      load();
    } catch (e) { Alert.alert(tx('No se pudo'), errorMessage(e)); }
    finally { setBusy(null); }
  };

  const setActive = async (f: Feed, active: boolean) => {
    await supabase.from('calendar_feeds').update({ active }).eq('id', f.id);
    load();
  };

  const unlink = (f: Feed) =>
    Alert.alert(tx('Desvincular'), tx('¿Qué hacemos con las actividades que vinieron de este calendario?'), [
      { text: tx('Cancelar'), style: 'cancel' },
      { text: tx('Dejarlas'), onPress: async () => {
        await supabase.from('events').update({ source_id: null }).like('source_id', `feed:${f.id}:%`);
        await supabase.from('calendar_feeds').delete().eq('id', f.id);
        load();
      } },
      { text: tx('Borrarlas'), style: 'destructive', onPress: async () => {
        await supabase.from('events').delete().like('source_id', `feed:${f.id}:%`);
        await supabase.from('calendar_feeds').delete().eq('id', f.id);
        load();
      } },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Vincular un calendario')} subtitle={tx('Google o Apple, siempre al día')} back />
      <Screen>
        {!allowed ? <Text style={{ color: colors.muted }}>{tx('Solo quienes editan el calendario pueden vincularlo.')}</Text> : feeds === null ? <Loading /> : (
          <>
            <Card style={{ gap: 6, backgroundColor: colors.greenSoft, borderColor: colors.green }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.greenText }}>{tx('¿Cómo funciona?')}</Text>
              <Text style={{ fontSize: 13, color: colors.text }}>{tx('Pegás el enlace del calendario de la iglesia. Todo lo que está ahí aparece en la app, y cada hora se fija si hay algo nuevo, cambiado o borrado.')}</Text>
              <Text style={{ fontSize: 13, color: colors.text }}>{tx('Lo que dice "potencial" no se pasa: todavía no está confirmado.')}</Text>
            </Card>

            {feeds.length ? <SectionTitle>{tx('Calendarios vinculados')}</SectionTitle> : null}
            {feeds.map((f) => {
              const err = f.last_status?.startsWith('error');
              return (
                <Card key={f.id} style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Feather name="link" size={16} color={colors.green} />
                    <Text style={{ flex: 1, fontSize: 15, fontWeight: '800', color: colors.text }} numberOfLines={1}>{f.name || tx('Calendario de la iglesia')}</Text>
                  </View>
                  <Text style={{ fontSize: 12, color: err ? colors.redText : colors.muted }}>
                    {f.last_sync_at ? tx('Última vez: {when}', { when: new Date(f.last_sync_at).toLocaleString(txLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }) : tx('Todavía no se leyó')}
                    {f.last_status ? `\n${f.last_status.replace(/^ok: /, '')}` : ''}
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.muted }}>{tx('No se pasan: {w}', { w: f.skip_words || '—' })}</Text>
                  <Toggle label={tx('Actualizar solo cada hora')} value={f.active} onChange={(v) => setActive(f, v)} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button title={busy === f.id ? tx('Leyendo…') : tx('Actualizar ahora')} icon="refresh-cw" variant="outline" disabled={!!busy} onPress={() => syncNow(f)} style={{ flex: 1 }} />
                    <Button title={tx('Desvincular')} icon="x" variant="ghost" onPress={() => unlink(f)} />
                  </View>
                </Card>
              );
            })}

            <SectionTitle>{feeds.length ? tx('Vincular otro') : tx('Vincular el calendario')}</SectionTitle>
            <Segmented value={how} onChange={setHow} options={[{ value: 'apple', label: tx('Apple (iCloud)') }, { value: 'google', label: tx('Google') }]} />
            <Card style={{ gap: 4 }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>{tx('Dónde está el enlace')}</Text>
              {how === 'apple' ? (
                <>
                  <Text style={{ fontSize: 13, color: colors.text }}>{tx('1. En la Mac, abrí Calendario.')}</Text>
                  <Text style={{ fontSize: 13, color: colors.text }}>{tx('2. Clic derecho en el calendario de la iglesia → Compartir calendario.')}</Text>
                  <Text style={{ fontSize: 13, color: colors.text }}>{tx('3. Marcá "Calendario público" y copiá el enlace (empieza con webcal://).')}</Text>
                </>
              ) : (
                <>
                  <Text style={{ fontSize: 13, color: colors.text }}>{tx('1. En la computadora, abrí Google Calendar.')}</Text>
                  <Text style={{ fontSize: 13, color: colors.text }}>{tx('2. Al lado del calendario de la iglesia: ⋮ → Configuración y uso compartido.')}</Text>
                  <Text style={{ fontSize: 13, color: colors.text }}>{tx('3. Bajá hasta "Dirección secreta en formato iCal" y copiala.')}</Text>
                </>
              )}
            </Card>
            <Field label={tx('Enlace del calendario')} value={url} onChangeText={(v) => { setUrl(v); setPreview(null); }} placeholder="webcal://… o https://…/basic.ics" autoCapitalize="none" autoCorrect={false} />
            <Field label={tx('Nombre (opcional)')} value={name} onChangeText={setName} placeholder={tx('Calendario de la iglesia')} />
            <Field label={tx('No pasar lo que diga')} hint={tx('Palabras separadas por coma.')} value={skip} onChangeText={(v) => { setSkip(v); setPreview(null); }} autoCapitalize="none" />
            <Button title={busy === 'probar' ? tx('Leyendo…') : tx('Probar el enlace')} icon="eye" variant="outline" disabled={!!busy} onPress={test} />

            {preview ? (
              <Card style={{ gap: 6 }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{tx('Se van a pasar {n} actividades', { n: preview.items.length })}</Text>
                {preview.items.slice(0, 40).map((x, i) => (
                  <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
                    <Feather name="check" size={14} color={colors.green} style={{ marginTop: 2 }} />
                    <Text style={{ flex: 1, fontSize: 13, color: colors.text }}>
                      <Text style={{ fontWeight: '800' }}>{x.title}</Text>{'  '}<Text style={{ color: colors.muted }}>{x.weekly ? tx('cada semana') : x.yearly ? tx('todos los años') : when(x)}</Text>
                    </Text>
                  </View>
                ))}
                {preview.items.length > 40 ? <Text style={{ fontSize: 12, color: colors.muted }}>{tx('y {n} más', { n: preview.items.length - 40 })}</Text> : null}
                {preview.skipped.length ? (
                  <>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: colors.amberText, marginTop: 6 }}>{tx('No se pasan ({n})', { n: preview.skipped.length })}</Text>
                    {preview.skipped.map((x, i) => (
                      <Pressable key={i} style={{ flexDirection: 'row', gap: 8 }}>
                        <Feather name="x" size={14} color={colors.amber} style={{ marginTop: 2 }} />
                        <Text style={{ flex: 1, fontSize: 13, color: colors.muted }}>{x.title}  ·  {when(x)}</Text>
                      </Pressable>
                    ))}
                  </>
                ) : null}
                <Button title={busy === 'vincular' ? tx('Vinculando…') : tx('Vincular y pasar todo')} icon="link" disabled={!!busy} onPress={link} />
              </Card>
            ) : null}
          </>
        )}
      </Screen>
    </View>
  );
}
