// Armar la hoja de oración para imprimir. Se llena sola con los pedidos que ya tienen una semana (por tema),
// y la iglesia cambia lo que quiera: textos, temas, qué pedidos van, ministerios, provincias y países. Se guarda solo.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking, Platform, Pressable, Share, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Header, Screen } from '@/components/Screen';
import { PrayerSheetView } from '@/components/PrayerSheetView';
import { Button, Card, Field, Loading, SectionTitle, Segmented, Toggle } from '@/components/ui';
import {
  CAT_LABEL, PRAYER_CATS, SPANISH_COUNTRIES, buildSheet, loadSheet, newSheetLink, regionShort, regionWord, countryName, saveSheet,
  DEFAULT_CLOSING, DEFAULT_INTRO, type PrayerCat, type SheetConfig, type SheetData,
} from '@/lib/prayerSheet';
import { WEB_URL } from '@/lib/share';
import { errorMessage } from '@/lib/supabase';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

function Pill({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
      style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: on ? colors.green : colors.input, backgroundColor: on ? colors.greenSoft : colors.bg, justifyContent: 'center' }}>
      <Text style={{ fontSize: 13, fontWeight: on ? '800' : '500', color: on ? colors.greenText : colors.muted, textDecorationLine: on ? 'none' : 'line-through' }}>{label}</Text>
    </Pressable>
  );
}

const toggleIn = (list: string[] | undefined, v: string) => (list ?? []).includes(v) ? (list ?? []).filter((x) => x !== v) : [...(list ?? []), v];

export default function OracionHoja() {
  const router = useRouter();
  const [data, setData] = useState<SheetData | null | undefined>(undefined);
  const [cfg, setCfg] = useState<SheetConfig>({});
  const [saved, setSaved] = useState<'ok' | 'saving' | 'error'>('ok');
  const first = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { loadSheet().then((d) => { setData(d); setCfg(d?.config ?? {}); }).catch(() => setData(null)); }, []);
  // Se guarda solo, un momento después del último cambio.
  useEffect(() => {
    if (data === undefined || data === null) return;
    if (first.current) { first.current = false; return; }
    setSaved('saving');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { saveSheet(cfg).then(() => setSaved('ok')).catch(() => setSaved('error')); }, 900);
  }, [cfg, data]);

  const sheet = useMemo(() => (data ? buildSheet({ ...data, config: cfg }) : null), [data, cfg]);
  const set = (patch: Partial<SheetConfig>) => setCfg((c) => ({ ...c, ...patch }));
  const edit = (id: string, patch: { body?: string; category?: PrayerCat }) => setCfg((c) => ({ ...c, edits: { ...(c.edits ?? {}), [id]: { ...(c.edits?.[id] ?? {}), ...patch } } }));

  if (data === undefined) return <View style={{ flex: 1, backgroundColor: colors.bg }}><Header title={tx('Hoja de oración')} back /><Loading /></View>;
  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Header title={tx('Hoja de oración')} back />
        <Screen><Card><Text style={{ fontSize: 15, color: colors.text }}>{tx('La hoja de oración la arman el pastor, la secretaría o quien modera la oración.')}</Text></Card></Screen>
      </View>
    );
  }

  const link = (token: string) => `${WEB_URL}/hoja-oracion?t=${token}`;
  const open = () => {
    if (!data.token) return;
    if (Platform.OS === 'web') router.push({ pathname: '/hoja-oracion', params: { t: data.token } } as unknown as Href);
    else Linking.openURL(link(data.token)).catch((e) => Alert.alert(tx('No se pudo abrir'), errorMessage(e)));
  };
  const share = () => { if (data.token) Share.share({ message: tx('Hoja de oración de {church}: {url}', { church: data.church, url: link(data.token) }) }).catch(() => undefined); };
  const relink = () => newSheetLink().then((t) => { setData((d) => (d ? { ...d, token: t } : d)); Alert.alert(tx('Listo'), tx('El enlace anterior ya no anda.')); }).catch((e) => Alert.alert(tx('No se pudo'), errorMessage(e)));
  const extra = cfg.extra ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Hoja de oración')} subtitle={saved === 'saving' ? tx('Guardando…') : saved === 'error' ? tx('No se pudo guardar. Revisá la conexión.') : tx('Se guarda sola')} back />
      <Screen>
        <Card style={{ gap: 10 }}>
          <Text style={{ fontSize: 14, color: colors.text, lineHeight: 20 }}>{tx('Se llena sola con los pedidos que llegaron hace una semana o más y todavía no fueron respondidos. Cambiá lo que quieras: se guarda solo.')}</Text>
          <Button title={Platform.OS === 'web' ? tx('Ver e imprimir (o guardar PDF)') : tx('Abrir para imprimir o guardar PDF')} icon="printer" onPress={open} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title={tx('Compartir enlace')} icon="share-2" variant="outline" small style={{ flex: 1 }} onPress={share} />
            <Button title={tx('Enlace nuevo')} icon="refresh-cw" variant="ghost" small style={{ flex: 1 }} onPress={relink} />
          </View>
        </Card>

        <Card style={{ gap: 10 }}>
          <SectionTitle>{tx('Textos')}</SectionTitle>
          <Field label={tx('Título')} value={cfg.title ?? ''} onChangeText={(v) => set({ title: v })} placeholder={tx('Pedidos de oración')} maxLength={80} />
          <Field label={tx('Arriba')} value={cfg.intro ?? DEFAULT_INTRO()} onChangeText={(v) => set({ intro: v })} multiline maxLength={600} />
          <Field label={tx('Abajo')} value={cfg.closing ?? DEFAULT_CLOSING()} onChangeText={(v) => set({ closing: v })} multiline maxLength={600} />
          <Toggle label={tx('Poner el nombre de quien pidió')} value={cfg.showNames !== false} onChange={(v) => set({ showNames: v })} />
        </Card>

        <Card style={{ gap: 12 }}>
          <SectionTitle>{tx('Pedidos ({n})', { n: data.requests.length + extra.length })}</SectionTitle>
          {!data.requests.length ? <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Todavía no hay pedidos con una semana o más.')}</Text> : null}
          {data.requests.map((r) => {
            const e = cfg.edits?.[r.id] ?? {};
            const hidden = (cfg.hidden ?? []).includes(r.id);
            return (
              <View key={r.id} style={{ gap: 6, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border, opacity: hidden ? 0.5 : 1 }}>
                <Text style={{ fontSize: 12, color: colors.muted }}>{r.author ?? tx('Sin nombre')} · {new Date(r.created_at).toLocaleDateString('es-AR')}</Text>
                <Field label={tx('Pedido')} value={e.body ?? r.body} onChangeText={(v) => edit(r.id, { body: v })} multiline maxLength={500} />
                <Segmented options={PRAYER_CATS.map((c) => ({ value: c, label: CAT_LABEL[c] }))} value={e.category ?? r.category} onChange={(v) => edit(r.id, { category: v as PrayerCat })} />
                <Toggle label={tx('Va en la hoja')} value={!hidden} onChange={() => set({ hidden: toggleIn(cfg.hidden, r.id) })} />
              </View>
            );
          })}
          {extra.map((x, i) => (
            <View key={x.id} style={{ gap: 6, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Field label={tx('Pedido agregado')} value={x.body} onChangeText={(v) => set({ extra: extra.map((y, j) => (j === i ? { ...y, body: v } : y)) })} multiline maxLength={500} />
              <Segmented options={PRAYER_CATS.map((c) => ({ value: c, label: CAT_LABEL[c] }))} value={x.category} onChange={(v) => set({ extra: extra.map((y, j) => (j === i ? { ...y, category: v as PrayerCat } : y)) })} />
              <Button title={tx('Sacar')} icon="x" variant="ghost" small onPress={() => set({ extra: extra.filter((_, j) => j !== i) })} />
            </View>
          ))}
          <Button title={tx('Agregar un pedido')} icon="plus" variant="outline" small onPress={() => set({ extra: [...extra, { id: `x${Date.now()}`, category: 'otro', body: '' }] })} />
        </Card>

        <Card style={{ gap: 10 }}>
          <SectionTitle>{tx('Ministerios')}</SectionTitle>
          <Toggle label={tx('Poner los ministerios')} value={cfg.showMinistries !== false} onChange={(v) => set({ showMinistries: v })} />
          {cfg.showMinistries !== false ? (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {data.ministries.map((m) => <Pill key={m.id} label={m.name} on={!(cfg.hiddenMinistries ?? []).includes(m.id)} onPress={() => set({ hiddenMinistries: toggleIn(cfg.hiddenMinistries, m.id) })} />)}
              </View>
              <Field label={tx('Otros (uno por renglón)')} value={(cfg.extraMinistries ?? []).join('\n')} onChangeText={(v) => set({ extraMinistries: v.split('\n') })} multiline placeholder={tx('Ej: Los misioneros que apoyamos')} />
            </>
          ) : null}
        </Card>

        {data.regions.length ? (
          <Card style={{ gap: 10 }}>
            <SectionTitle>{tx('{word} de {country}', { word: regionWord(data.country), country: countryName(data.country) })}</SectionTitle>
            <Toggle label={tx('Ponerlas con su bandera')} value={cfg.showRegions !== false} onChange={(v) => set({ showRegions: v })} />
            {cfg.showRegions !== false ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {data.regions.map((r) => <Pill key={r.name} label={regionShort(r.name)} on={!(cfg.hiddenRegions ?? []).includes(r.name)} onPress={() => set({ hiddenRegions: toggleIn(cfg.hiddenRegions, r.name) })} />)}
              </View>
            ) : null}
          </Card>
        ) : null}

        <Card style={{ gap: 10 }}>
          <SectionTitle>{tx('Países de habla hispana')}</SectionTitle>
          <Toggle label={tx('Ponerlos con su bandera')} value={cfg.showCountries !== false} onChange={(v) => set({ showCountries: v })} />
          {cfg.showCountries !== false ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {SPANISH_COUNTRIES.map((c) => <Pill key={c.code} label={c.name} on={!(cfg.hiddenCountries ?? []).includes(c.code)} onPress={() => set({ hiddenCountries: toggleIn(cfg.hiddenCountries, c.code) })} />)}
            </View>
          ) : null}
        </Card>

        <SectionTitle>{tx('Así queda')}</SectionTitle>
        {sheet ? <View style={{ borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}><PrayerSheetView sheet={sheet} /></View> : null}
      </Screen>
    </View>
  );
}
