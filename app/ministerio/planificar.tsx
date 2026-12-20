// Armar el mes: el líder elige las reuniones y las tareas, y la app reparte a la gente del ministerio por igual.
// Se ve la propuesta antes de guardar. Lo que ya estaba cargado en esas fechas no se toca.
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Field } from '@/components/ui';
import { listPeople, listServices, ministryPeopleRows } from '@/lib/api';
import { planDuties } from '@/lib/servirPlan';
import { supabase, errorMessage } from '@/lib/supabase';
import { dayName, fmtDateOnly, isoDate } from '@/lib/format';
import { colors } from '@/theme';
import type { ChurchService, Contact } from '@/types';
import { tx, txList } from '@/lib/i18n';

const MONTHS = txList(['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']);

export default function PlanificarMinisterio() {
  const router = useRouter();
  const { ministry } = useLocalSearchParams<{ ministry: string }>();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear(), m: (now.getMonth() + 1) % 12 });
  const [services, setServices] = useState<ChurchService[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [tasks, setTasks] = useState('');
  const [arrive, setArrive] = useState('');
  const [people, setPeople] = useState<Contact[]>([]);
  const [existing, setExisting] = useState<{ on_date: string; task: string; contact_id: string | null }[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([listServices(), ministryPeopleRows({ ministryId: ministry }), listPeople()]).then(([s, mp, all]) => {
      setServices(s);
      const main = s.filter((x) => x.main).map((x) => x.id);
      setPicked(main.length ? main : s.slice(0, 1).map((x) => x.id));
      const ids = new Set(mp.map((x) => x.contact_id));
      setPeople(all.filter((c) => ids.has(c.id)).sort((a, b) => a.name.localeCompare(b.name)));
    }).catch(() => undefined);
    // Las tareas que ya usa el ministerio, para no escribirlas de nuevo.
    supabase.from('duties').select('on_date, task, contact_id').eq('ministry_id', ministry).order('on_date', { ascending: false }).limit(400)
      .then(({ data }) => {
        const rows = (data ?? []) as { on_date: string; task: string; contact_id: string | null }[];
        setExisting(rows);
        const used = [...new Set(rows.map((r) => r.task))].slice(0, 4);
        if (used.length) setTasks(used.join(', '));
      });
  }, [ministry]);

  const dates = useMemo(() => {
    const dows = services.filter((s) => picked.includes(s.id)).map((s) => s.dow);
    const out: string[] = [];
    for (let d = 1; d <= 31; d++) {
      const x = new Date(ym.y, ym.m, d, 12);
      if (x.getMonth() !== ym.m) break;
      if (dows.includes(x.getDay())) out.push(isoDate(x));
    }
    return out;
  }, [services, picked, ym]);
  const taskList = tasks.split(/[,\n]+/).map((t) => t.trim()).filter(Boolean);
  const plan = useMemo(() => {
    const already: Record<string, number> = {};
    for (const r of existing) if (r.contact_id) already[r.contact_id] = (already[r.contact_id] ?? 0) + 1;
    const taken = new Set(existing.map((r) => `${r.on_date}|${r.task}`));
    return planDuties({ dates, tasks: taskList, people: people.map((p) => p.id), already }).filter((x) => !taken.has(`${x.on_date}|${x.task}`));
  }, [dates, tasks, people, existing]); // eslint-disable-line react-hooks/exhaustive-deps
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? '';

  const save = async () => {
    if (!plan.length) return;
    setBusy(true);
    try {
      const rows = plan.map((x) => {
        const c = people.find((p) => p.id === x.person);
        return { ministry_id: ministry, on_date: x.on_date, task: x.task, contact_id: x.person, profile_id: c?.profile_id ?? null, arrive_time: arrive.trim() || null };
      });
      const { error } = await supabase.from('duties').insert(rows);
      if (error) throw error;
      Alert.alert(tx('Listo'), tx('Se cargaron {n} turnos. Los que usan la app reciben el aviso el lunes y la noche anterior.', { n: rows.length }));
      router.back();
    } catch (e) {
      Alert.alert(tx('No se pudo guardar'), errorMessage(e));
    } finally { setBusy(false); }
  };

  const chip = (on: boolean, label: string, onPress: () => void) => (
    <Pressable key={label} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: on ? colors.green : colors.border, backgroundColor: on ? colors.greenSoft : colors.bg }}>
      <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{label}</Text>
    </Pressable>
  );
  const months = [0, 1, 2].map((k) => { const d = new Date(now.getFullYear(), now.getMonth() + k, 1); return { y: d.getFullYear(), m: d.getMonth() }; });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Armar el mes')} subtitle={tx('Reparte los turnos por igual')} back />
      <Screen>
        <Text style={{ fontSize: 13, fontWeight: '600', color: colors.label }}>{tx('Mes')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {months.map((x) => chip(x.y === ym.y && x.m === ym.m, `${MONTHS[x.m]} ${x.y}`, () => setYm(x)))}
        </View>
        <Text style={{ fontSize: 13, fontWeight: '600', color: colors.label }}>{tx('Reuniones')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {services.map((s) => chip(picked.includes(s.id), `${s.name} (${dayName(s.dow)})`, () => setPicked(picked.includes(s.id) ? picked.filter((x) => x !== s.id) : [...picked, s.id])))}
        </View>
        <Field label={tx('Tareas de cada reunión')} hint={tx('(separadas por coma)')} placeholder={tx('Ej: puerta, pasillo, ofrenda')} value={tasks} onChangeText={setTasks} />
        <Field label={tx('Hora de llegada')} hint={tx('(opcional)')} placeholder={tx('Ej: 18:00')} value={arrive} onChangeText={setArrive} />
        {!people.length ? (
          <Text style={{ fontSize: 14, color: colors.red }}>{tx('El ministerio no tiene gente todavía. Agregala en la pestaña "Gente".')}</Text>
        ) : (
          <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Se reparte entre {n} personas del ministerio. Lo que ya estaba cargado no se toca.', { n: people.length })}</Text>
        )}
        {plan.length ? (
          <Card style={{ gap: 8 }}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{tx('Propuesta ({n} turnos)', { n: plan.length })}</Text>
            {dates.map((d) => {
              const list = plan.filter((x) => x.on_date === d);
              if (!list.length) return null;
              return (
                <View key={d} style={{ gap: 2 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.greenText }}>{`${dayName(new Date(`${d}T12:00:00`).getDay())} ${fmtDateOnly(d)}`}</Text>
                  {list.map((x) => <Text key={x.task} style={{ fontSize: 14, color: colors.text }}>{`${x.task}: ${nameOf(x.person)}`}</Text>)}
                </View>
              );
            })}
          </Card>
        ) : null}
        <Button title={tx('Guardar los turnos')} icon="check" onPress={save} loading={busy} disabled={!plan.length} />
      </Screen>
    </View>
  );
}
