// Programas de devocionales: los de La Mies (para todo el año) y los que la iglesia guardó o subió.
// Se usa uno entero desde una fecha, o solo los días que se elijan. También se borran los propios.
import React, { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Empty, Field, Loading, SectionTitle, Segmented, Tag } from '@/components/ui';
import { devProgramApply, devProgramDays, devProgramDelete, devPrograms, type DevProgram, type DevProgramDay } from '@/lib/api';
import { addDays, isoDate } from '@/lib/format';
import { parseDay, showDay } from '@/lib/personas';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

function futureDay(text: string): string | undefined {
  const m = text.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return undefined;
  return parseDay(`${m[1]}/${m[2]}/${m[3]}`, new Date(3000, 0, 1)) ?? undefined;
}
const confirmDo = (title: string, text: string, ok: string, go: () => void) => {
  if (Platform.OS === 'web') { if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${text}`)) go(); return; }
  Alert.alert(title, text, [{ text: tx('Cancelar'), style: 'cancel' }, { text: ok, onPress: go }]);
};

export default function ProgramasDevocionales() {
  const router = useRouter();
  const [list, setList] = useState<DevProgram[] | null>(null);
  const [open, setOpen] = useState<DevProgram | null>(null);
  const [days, setDays] = useState<DevProgramDay[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [mode, setMode] = useState<'all' | 'some'>('all');
  const [start, setStart] = useState(showDay(isoDate(addDays(new Date(), 1))));
  const [replace, setReplace] = useState<'keep' | 'replace'>('keep');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => { devPrograms().then(setList).catch(() => setList([])); }, []);
  useFocusEffect(load);

  const openProgram = (p: DevProgram) => { setOpen(p); setDays(null); setPicked(new Set()); setMode('all'); devProgramDays(p.id).then(setDays).catch(() => setDays([])); };

  const apply = () => {
    if (!open) return;
    const s = futureDay(start);
    if (!s) return Alert.alert(tx('Revisá la fecha'), tx('Escribila así: 01/01/2027.'));
    const idx = mode === 'some' ? [...picked].sort((a, b) => a - b) : undefined;
    if (mode === 'some' && !idx?.length) return Alert.alert(tx('Elegí los días'), tx('Tocá los días del programa que querés usar.'));
    const n = idx ? idx.length : open.days;
    confirmDo(tx('¿Usar este programa?'), tx('Se cargan {n} días desde el {start}, uno por día.{rep}', { n, start, rep: replace === 'replace' ? tx(' Los días que ya tienen algo se reemplazan.') : tx(' Los días que ya tienen algo quedan como están.') }), tx('Usar'), () => {
      setBusy(true);
      devProgramApply(open.id, s, replace === 'replace', idx).then((r) => {
        Alert.alert(tx('¡Listo!'), tx('Nuevos: {n}. Reemplazados: {r}. Quedaron como estaban: {k}.', { n: r.new, r: r.replaced, k: r.kept }));
        router.back();
      }).catch((e) => Alert.alert(tx('No se pudo'), e instanceof Error ? e.message : '')).finally(() => setBusy(false));
    });
  };

  const remove = (p: DevProgram) => confirmDo(tx('¿Borrar el programa?'), tx('Se borra “{name}”. Los días que ya cargaste en el calendario no cambian.', { name: p.name }), tx('Borrar'), () => {
    devProgramDelete(p.id).then(() => { setOpen(null); load(); }).catch((e) => Alert.alert(tx('No se pudo'), e instanceof Error ? e.message : ''));
  });

  if (open) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Header title={open.name} subtitle={tx('{n} días', { n: open.days })} back />
        <Screen>
          <Button title={tx('Volver a los programas')} icon="arrow-left" variant="ghost" small onPress={() => setOpen(null)} />
          {open.description ? <Card><Text style={{ fontSize: 14, color: colors.text, lineHeight: 20 }}>{open.description}</Text></Card> : null}
          <Card style={{ gap: 10 }}>
            <Segmented options={[{ value: 'all', label: tx('Todo el programa') }, { value: 'some', label: tx('Solo algunos días') }]} value={mode} onChange={(v) => setMode(v as 'all' | 'some')} />
            <Field label={tx('¿Desde qué día?')} value={start} onChangeText={setStart} placeholder="dd/mm/aaaa" keyboardType="numbers-and-punctuation" maxLength={10} />
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.label }}>{tx('Si un día ya tiene devocional:')}</Text>
            <Segmented options={[{ value: 'keep', label: tx('Dejar el que está') }, { value: 'replace', label: tx('Reemplazarlo') }]} value={replace} onChange={(v) => setReplace(v as 'keep' | 'replace')} />
            <Button title={mode === 'some' ? tx('Usar los {n} elegidos', { n: picked.size }) : tx('Usar todo el programa')} icon="check" onPress={apply} loading={busy} />
            {open.church_id ? <Button title={tx('Borrar este programa')} icon="trash-2" variant="ghost" small onPress={() => remove(open)} /> : null}
          </Card>
          <SectionTitle>{tx('Los días')}</SectionTitle>
          {days === null ? <Loading /> : (
            <Card style={{ padding: 0 }}>
              {days.map((d, i) => {
                const on = picked.has(d.idx);
                return (
                  <Pressable key={d.idx} disabled={mode !== 'some'} onPress={() => setPicked((o) => { const n = new Set(o); if (n.has(d.idx)) n.delete(d.idx); else n.add(d.idx); return n; })}
                    style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, backgroundColor: on ? colors.greenSoft : undefined }}>
                    {mode === 'some' ? <Feather name={on ? 'check-square' : 'square'} size={20} color={on ? colors.green : colors.muted} /> : null}
                    <Text style={{ width: 52, fontSize: 12, fontWeight: '800', color: colors.muted }}>{tx('Día {n}', { n: d.idx + 1 })}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{d.reference}</Text>
                      {d.message ? <Text style={{ fontSize: 12, color: colors.muted }} numberOfLines={1}>{d.message}</Text> : null}
                    </View>
                  </Pressable>
                );
              })}
            </Card>
          )}
        </Screen>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Programas de devocionales')} subtitle={tx('Elegí uno y se carga solo')} back />
      <Screen>
        <Card style={{ gap: 6 }}>
          <Text style={{ fontSize: 14, color: colors.text, lineHeight: 20 }}>{tx('Podés usar un programa hecho, subir el tuyo desde un archivo, o escribir cada día a mano.')}</Text>
          <Button title={tx('Subir mi programa (archivo)')} icon="upload" variant="outline" small onPress={() => router.push('/admin/devocionales/subir' as Href)} />
        </Card>
        {list === null ? <Loading /> : !list.length ? <Empty icon="layers" title={tx('Todavía no hay programas')} /> : list.map((p) => (
          <Pressable key={p.id} onPress={() => openProgram(p)} accessibilityRole="button">
            <Card style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ flex: 1, fontSize: 16, fontWeight: '800', color: colors.text }}>{p.name}</Text>
                <Tag text={p.church_id ? tx('De tu iglesia') : tx('De La Mies')} tone={p.church_id ? 'blue' : 'green'} />
              </View>
              <Text style={{ fontSize: 13, color: colors.muted }}>{tx('{n} días', { n: p.days })}</Text>
              {p.description ? <Text style={{ fontSize: 13, color: colors.text }} numberOfLines={3}>{p.description}</Text> : null}
            </Card>
          </Pressable>
        ))}
      </Screen>
    </View>
  );
}
