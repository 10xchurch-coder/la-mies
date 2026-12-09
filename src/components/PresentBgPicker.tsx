// Fondo de una parte de la lista del culto (canción, pasaje, texto o prédica): elegir una foto de la colección
// de la iglesia o de las que trae la app, cuánto se oscurece, y usarlo en toda la lista.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui';
import { APP_BGS, addChurchBg, bgUrl, listChurchBgs, removeChurchBg, sameBg, type ChurchBg } from '@/lib/presentBg';
import { photoUrl } from '@/lib/backgrounds';
import { presentUrl } from '@/lib/files';
import { DIMS, DIM_DEFAULT, type PresentBg } from '@/lib/present';
import { errorMessage } from '@/lib/supabase';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

function ChurchThumb({ b, w, on, onPress, onLong }: { b: ChurchBg; w: number; on: boolean; onPress: () => void; onLong: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { let alive = true; presentUrl(b.path).then((u) => { if (alive) setUrl(u); }).catch(() => undefined); return () => { alive = false; }; }, [b.path]);
  return (
    <Pressable onPress={onPress} onLongPress={onLong} delayLongPress={400} accessibilityRole="button" accessibilityLabel={b.name}
      style={{ width: w, height: (w * 9) / 16, borderRadius: 8, overflow: 'hidden', borderWidth: 3, borderColor: on ? colors.green : 'transparent', backgroundColor: '#222' }}>
      {url ? <Image source={{ uri: url }} style={{ flex: 1 }} contentFit="cover" /> : <ActivityIndicator style={{ flex: 1 }} color="#FFF" />}
    </Pressable>
  );
}

/** La colección: primero las fotos de la iglesia (se suben y se borran acá), después las de la app. */
export function BgGallery({ visible, churchId, current, onPick, onClose }: {
  visible: boolean; churchId: string; current: PresentBg | null | undefined; onPick: (bg: PresentBg) => void; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [mine, setMine] = useState<ChurchBg[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (visible) listChurchBgs().then(setMine).catch(() => setMine([])); }, [visible]);
  const inner = Math.min(width, 900) - 32;
  const cols = inner >= 640 ? 4 : inner >= 420 ? 3 : 2;
  const w = Math.floor((inner - (cols - 1) * 10) / cols);
  const upload = async () => {
    setBusy(true);
    try { const b = await addChurchBg(churchId); if (b) { setMine((m) => [b, ...(m ?? [])]); onPick({ media: { path: b.path, name: b.name } }); } }
    catch (e) { Alert.alert(tx('No se pudo subir'), errorMessage(e)); }
    finally { setBusy(false); }
  };
  const remove = (b: ChurchBg) => Alert.alert(tx('¿Borrar este fondo?'), tx('Se saca de la colección de la iglesia. Las partes que lo usaban quedan con fondo negro.'), [
    { text: tx('Cancelar'), style: 'cancel' },
    { text: tx('Borrar'), style: 'destructive', onPress: () => removeChurchBg(b).then(() => setMine((m) => (m ?? []).filter((x) => x.id !== b.id))).catch((e) => Alert.alert(tx('No se pudo'), errorMessage(e))) },
  ]);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, gap: 10 }}>
          <Text style={{ flex: 1, fontSize: 20, fontWeight: '800', color: colors.text }}>{tx('Fondos')}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={tx('Cerrar')} style={{ padding: 6 }}>
            <Feather name="x" size={24} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 14, width: '100%', maxWidth: 900, alignSelf: 'center' }}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{tx('Colección de la iglesia')}</Text>
          <Button title={busy ? tx('Subiendo…') : tx('Subir una foto')} icon="upload" onPress={upload} loading={busy} />
          {mine === null ? <ActivityIndicator color={colors.green} /> : !mine.length ? (
            <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 19 }}>{tx('Todavía no hay fondos de la iglesia. Subí fotos de la iglesia, de un paisaje o de un diseño: quedan guardadas para todas las listas.')}</Text>
          ) : (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {mine.map((b) => (
                  <ChurchThumb key={b.id} b={b} w={w} on={!!current && 'media' in current && current.media.path === b.path}
                    onPress={() => onPick({ media: { path: b.path, name: b.name } })} onLong={() => remove(b)} />
                ))}
              </View>
              <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Mantené apretada una foto para borrarla.')}</Text>
            </>
          )}
          <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 8 }}>{tx('Fotos de la app')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {APP_BGS.map((id) => {
              const on = sameBg(current, { photo: id });
              return (
                <Pressable key={id} onPress={() => onPick({ photo: id })} accessibilityRole="button" accessibilityLabel={tx('Foto de fondo')}
                  style={{ width: w, height: (w * 9) / 16, borderRadius: 8, overflow: 'hidden', borderWidth: 3, borderColor: on ? colors.green : 'transparent', backgroundColor: '#222' }}>
                  <Image source={{ uri: photoUrl(id, 400, 225, 60) }} style={{ flex: 1 }} contentFit="cover" />
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

/** La parte de fondo dentro de una canción, un pasaje, un texto o la prédica. */
export function BgField({ bg, dim, churchId, onChange, onAll }: {
  bg: PresentBg | null | undefined; dim: number | undefined; churchId: string;
  onChange: (bg: PresentBg | null, dim: number) => void;
  /** Usar este mismo fondo en todas las canciones, pasajes y textos de la lista. */
  onAll: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const d = typeof dim === 'number' ? dim : DIM_DEFAULT;
  useEffect(() => { let alive = true; bgUrl(bg, true).then((u) => { if (alive) setUrl(u); }); return () => { alive = false; }; }, [bg]);
  const dimLabel = (v: number) => (v <= 0.3 ? tx('Suave') : v >= 0.7 ? tx('Fuerte') : tx('Normal'));
  return (
    <View style={{ gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.bgSoft }}>
      <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{tx('Fondo')}</Text>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={tx('Elegir fondo')}
          style={{ width: 112, height: 63, borderRadius: 8, overflow: 'hidden', backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
          {bg && url ? <Image source={{ uri: url }} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
          {bg ? <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: `rgba(0,0,0,${d})` }} /> : null}
          <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>{bg ? tx('Aa') : tx('Negro')}</Text>
        </Pressable>
        <View style={{ flex: 1, gap: 8 }}>
          <Button small title={bg ? tx('Cambiar fondo') : tx('Elegir fondo')} icon="image" variant="outline" onPress={() => setOpen(true)} />
          {bg ? <Button small title={tx('Sin fondo (negro)')} variant="ghost" onPress={() => onChange(null, d)} /> : null}
        </View>
      </View>
      {bg ? (
        <>
          <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>{tx('Oscurecer la foto')}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {DIMS.map((v) => {
              const on = Math.abs(v - d) < 0.05;
              return (
                <Pressable key={v} onPress={() => onChange(bg, v)} accessibilityRole="button" accessibilityState={{ selected: on }}
                  style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, borderWidth: 2, borderColor: on ? colors.green : colors.border, backgroundColor: on ? colors.greenSoft : colors.bg }}>
                  <Text style={{ fontSize: 14, fontWeight: on ? '800' : '600', color: on ? colors.greenText : colors.text }}>{dimLabel(v)}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>{tx('Más oscuro se lee mejor de lejos.')}</Text>
          <Button small title={tx('Usar este fondo en toda la lista')} icon="copy" variant="outline" onPress={onAll} />
        </>
      ) : null}
      <BgGallery visible={open} churchId={churchId} current={bg} onClose={() => setOpen(false)} onPick={(b) => { onChange(b, d); setOpen(false); }} />
    </View>
  );
}
