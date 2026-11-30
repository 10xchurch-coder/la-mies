// Una clase: turnos de las próximas semanas (maestro, ayudante, material), maestros y alumnos.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Face } from '@/components/Face';
import { PickerModal } from '@/components/Picker';
import { Button, Card, Field, Loading, RowLink, SectionTitle, Tag } from '@/components/ui';
import {
  addPerson, classSchedule, classStudents, classTeachers, listClasses, listMaterials, listMembers, listPeople, listProfiles, saveSchedule, scheduleName,
} from '@/lib/api';
import { supabase, errorMessage } from '@/lib/supabase';
import { addDays, fmtDateShort, isoDate, upcomingDates } from '@/lib/format';
import { useAuth } from '@/store/auth';
import { colors } from '@/theme';
import type { ClassRow, ClassSchedule, ClassTeacher, Contact, Material, Profile } from '@/types';
import { tx } from '@/lib/i18n';
import { IfOn } from '@/components/IfOn';

const DOW: Record<string, number> = { sun: 0, sat: 6, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5 };

export default function Clase() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile, isStaff, can } = useAuth();
  const [k, setK] = useState<ClassRow | null | undefined>(undefined);
  const [teachers, setTeachers] = useState<ClassTeacher[]>([]);
  const [members, setMembers] = useState<Contact[]>([]);
  const [students, setStudents] = useState<Contact[]>([]);
  const [sched, setSched] = useState<ClassSchedule[]>([]);
  const [people, setPeople] = useState<Profile[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [allPeople, setAllPeople] = useState<Contact[]>([]);
  const [picker, setPicker] = useState<null | 'teacher' | 'helper' | 'student' | 'series'>(null);
  const [kidName, setKidName] = useState('');
  const [kidAge, setKidAge] = useState('');
  const [busy, setBusy] = useState(false);

  const dows = useMemo(() => (k?.days ?? ['sat', 'sun']).map((d) => DOW[d] ?? 0), [k]);
  const dates = useMemo(() => upcomingDates(dows, 8), [dows]);

  const load = useCallback(async () => {
    try {
      const [cs, t, s, p, m] = await Promise.all([
        listClasses(), classTeachers(id), classSchedule(id, isoDate(addDays(new Date(), -1)), isoDate(addDays(new Date(), 70))), listProfiles(), listMaterials(),
      ]);
      setK(cs.find((c) => c.id === id) ?? null);
      setTeachers(t);
      setSched(s);
      setPeople(p);
      setMaterials(m);
      listMembers().then(setMembers).catch(() => setMembers([]));
      classStudents(id).then(setStudents).catch(() => setStudents([]));
    } catch {
      setK(null);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const [anyTeacher, setAnyTeacher] = useState(false);
  useEffect(() => {
    if (!id) return;
    supabase.rpc('can_teach_class', { p_class: id }).then(({ data }) => setAnyTeacher(data === true));
  }, [id]);
  const isTeacher = teachers.some((t) => t.profile_id === profile?.id);
  const canManage = isStaff || can('ens.editar');
  // El que tiene un turno (maestro o ayudante) también toma asistencia, aunque no esté en la lista de maestros.
  const hasTurn = sched.some((s) => s.teacher_id === profile?.id || s.helper_id === profile?.id);
  const canStudents = isStaff || isTeacher;
  // Todo maestro toma asistencia en cualquier clase de la escuela, le toque o no ese día (lo decide el servidor).
  const canAttend = canStudents || hasTurn || anyTeacher;
  const nameOf = (pid: string | null) => people.find((p) => p.id === pid)?.display_name ?? null;
  // Nombres que el maestro no puede ver en las fichas (los trae el servidor, solo los nombres).
  const [extra, setExtra] = useState<{ turnos: Map<string, { t: string | null; h: string | null }>; maestros: Map<string, string> }>({ turnos: new Map(), maestros: new Map() });
  useEffect(() => {
    if (!id) return;
    supabase.rpc('class_people_names', { p_class: id }).then(({ data }) => {
      const turnos = new Map<string, { t: string | null; h: string | null }>(); const maestros = new Map<string, string>();
      for (const r of (data ?? []) as { kind: string; ref_date: string | null; ref_id: string; teacher_name: string | null; helper_name: string | null }[]) {
        if (r.kind === 'turno' && r.ref_date) turnos.set(r.ref_date, { t: r.teacher_name, h: r.helper_name });
        else if (r.kind === 'maestro' && r.teacher_name) maestros.set(r.ref_id, r.teacher_name);
      }
      setExtra({ turnos, maestros });
    });
  }, [id, sched]);
  const mainTeachers = teachers.filter((t) => !t.is_helper);
  const teacherName = (t: ClassTeacher) => (t.profile_id ? nameOf(t.profile_id) : members.find((m) => m.id === t.contact_id)?.name) ?? extra.maestros.get((t.profile_id ?? t.contact_id) as string) ?? tx('Maestro');
  const sameTeacher = (t: ClassTeacher, s: { teacher_id: string | null; teacher_contact_id: string | null }) => (t.profile_id ? t.profile_id === s.teacher_id : !!t.contact_id && t.contact_id === s.teacher_contact_id);

  // Última clase que pasó (o hoy), para tomar asistencia.
  const lastClassDate = useMemo(() => {
    const today = new Date();
    for (let back = 0; back < 7; back++) {
      const d = addDays(today, -back);
      if (dows.includes(d.getDay())) return isoDate(d);
    }
    return isoDate(today);
  }, [dows]);

  // Se elige entre los miembros de la iglesia, tengan o no la app. Si la tiene, queda unido a su cuenta (ve la clase y recibe los avisos).
  const addTeacher = async (cid: string | null, helper: boolean) => {
    setPicker(null);
    const c = members.find((m) => m.id === cid);
    if (!c) return;
    const { error } = c.profile_id
      ? await supabase.from('class_teachers').upsert({ class_id: id, profile_id: c.profile_id, is_helper: helper }, { onConflict: 'class_id,profile_id' })
      : await supabase.from('class_teachers').upsert({ class_id: id, contact_id: c.id, is_helper: helper }, { onConflict: 'class_id,contact_id' });
    if (error) Alert.alert(tx('No se pudo'), errorMessage(error));
    load();
  };

  const removeTeacher = (t: ClassTeacher) => {
    Alert.alert(tx('Quitar'), tx('¿Sacar a {teacherName} de esta clase?', { teacherName: teacherName(t) }), [
      { text: tx('Cancelar'), style: 'cancel' },
      { text: tx('Quitar'), style: 'destructive', onPress: async () => {
        const q = supabase.from('class_teachers').delete().eq('class_id', id);
        await (t.profile_id ? q.eq('profile_id', t.profile_id) : q.eq('contact_id', t.contact_id ?? ''));
        load();
      } },
    ]);
  };

  const addStudent = async (cid: string | null) => {
    setPicker(null);
    if (!cid) return;
    const { error } = await supabase.from('class_students').upsert({ class_id: id, contact_id: cid });
    if (error) Alert.alert(tx('No se pudo'), errorMessage(error));
    load();
  };

  const newKid = async () => {
    if (kidName.trim().length < 2) return;
    setBusy(true);
    try {
      const p = await addPerson({ name: kidName.trim(), age: kidAge ? Number(kidAge) : null, status: 'visitor', interest: 'some' });
      await addStudent(p.id);
      setKidName('');
      setKidAge('');
    } catch (e) {
      Alert.alert(tx('No se pudo'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  /** Reparte a los maestros por turno en las fechas que todavía no tienen maestro. */
  const rotateTeachers = async () => {
    if (!mainTeachers.length) {
      Alert.alert(tx('Primero agregá maestros a la clase'));
      return;
    }
    const last = [...sched].filter((s) => s.teacher_id || s.teacher_contact_id).sort((a, b) => a.on_date.localeCompare(b.on_date)).pop();
    let i = last ? Math.max(0, mainTeachers.findIndex((t) => sameTeacher(t, last)) + 1) : 0;
    // Mismo maestro el sábado y el domingo del mismo fin de semana; alterna cada semana.
    let lastWeek = '';
    for (const d of dates) {
      const existing = sched.find((s) => s.on_date === d);
      if (existing?.teacher_id || existing?.teacher_contact_id) continue;
      const dt = new Date(`${d}T12:00:00`);
      const weekKey = isoDate(addDays(dt, -((dt.getDay() + 1) % 7)));
      if (lastWeek && weekKey !== lastWeek) i++;
      lastWeek = weekKey;
      const who = mainTeachers[i % mainTeachers.length];
      await saveSchedule(who.profile_id ? { class_id: id, on_date: d, teacher_id: who.profile_id } : { class_id: id, on_date: d, teacher_id: null, teacher_contact_id: who.contact_id ?? null });
    }
    load();
  };

  /** Asigna los capítulos de una serie, en orden, a las próximas fechas sin material. */
  const fillMaterial = async (startId: string | null) => {
    setPicker(null);
    const start = materials.find((m) => m.id === startId);
    if (!start) return;
    const series = materials.filter((m) => m.series === start.series && m.chapter_order >= start.chapter_order).sort((a, b) => a.chapter_order - b.chapter_order);
    let j = 0;
    let lastWeek = '';
    for (const d of dates) {
      if (sched.find((s) => s.on_date === d)?.material_id) continue;
      const dt = new Date(`${d}T12:00:00`);
      const weekKey = isoDate(addDays(dt, -((dt.getDay() + 1) % 7)));
      if (lastWeek && weekKey !== lastWeek) j++;
      lastWeek = weekKey;
      if (!series[j]) break;
      await saveSchedule({ class_id: id, on_date: d, material_id: series[j].id });
    }
    load();
  };

  if (k === undefined) return <Loading />;
  if (!k) return <View style={{ flex: 1 }}><Header title={tx('Clase')} back /><Text style={{ padding: 24, color: colors.text }}>{tx('No se encontró.')}</Text></View>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={k.name} subtitle={`${students.length} ${students.length === 1 ? tx('alumno') : tx('alumnos')} · ${mainTeachers.length} ${mainTeachers.length === 1 ? tx('maestro') : tx('maestros')}`} back />
      <Screen>
        {canAttend ? (
          <Button title={tx('Tomar asistencia · {fmtDateShort}', { fmtDateShort: fmtDateShort(lastClassDate) })} icon="check-square" onPress={() => router.push({ pathname: '/clase/asistencia', params: { id, date: lastClassDate } })} />
        ) : null}

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <IfOn feature="clase_lecciones"><Button title={tx('Lecciones')} icon="book-open" variant="outline" small onPress={() => router.push({ pathname: '/clase/lecciones', params: { id } } as never)} style={{ flex: 1 }} /></IfOn>
          <IfOn feature="clase_versiculos"><Button title={tx('Versículos')} icon="award" variant="outline" small onPress={() => router.push({ pathname: '/clase/versiculos', params: { id } } as never)} style={{ flex: 1 }} /></IfOn>
        </View>

        <SectionTitle>{tx('Próximas clases')}</SectionTitle>
        <Card style={{ padding: 0 }}>
          {dates.map((d) => {
            const s = sched.find((x) => x.on_date === d);
            const m = materials.find((x) => x.id === s?.material_id);
            const mine = s?.teacher_id === profile?.id || s?.helper_id === profile?.id;
            return (
              <RowLink
                key={d}
                icon={mine ? 'star' : 'calendar'}
                title={`${fmtDateShort(d)} · ${scheduleName(s, 'teacher', (p) => nameOf(p) ?? undefined) ?? extra.turnos.get(d)?.t ?? tx('Sin maestro')}${(scheduleName(s, 'helper', (p) => nameOf(p) ?? undefined) ?? extra.turnos.get(d)?.h) ? ` + ${scheduleName(s, 'helper', (p) => nameOf(p) ?? undefined) ?? extra.turnos.get(d)?.h}` : ''}`}
                subtitle={m ? `${m.series} · ${m.title}` : tx('Sin material asignado')}
                onPress={
                  canManage
                    ? () => router.push({ pathname: '/clase/turno', params: { id, date: d } })
                    : m ? () => router.push({ pathname: '/material/[id]', params: { id: m.id } }) : undefined
                }
              />
            );
          })}
        </Card>
        {canManage ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title={tx('Alternar maestros')} icon="repeat" variant="outline" small onPress={rotateTeachers} style={{ flex: 1 }} />
            <Button title={tx('Material en orden')} icon="list" variant="outline" small onPress={() => setPicker('series')} style={{ flex: 1 }} />
          </View>
        ) : null}
        {canManage ? <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>{tx('“Alternar maestros” llena las fechas vacías turnándolos por semana. “Material en orden” asigna los capítulos de una serie, uno por semana, desde el que elijas. El lunes a la mañana cada maestro recibe el aviso con su capítulo.')}</Text> : null}

        <SectionTitle right={canStudents ? <Text onPress={() => router.push({ pathname: '/material/nuevo', params: { classId: id } })} style={{ color: colors.green, fontWeight: '800', fontSize: 13 }}>{tx('+ Agregar')}</Text> : undefined}>{tx('Material de la clase')}</SectionTitle>
        {(() => {
          const mine = materials.filter((m) => m.class_id === id || !m.class_id);
          if (!mine.length) return <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Todavía no hay material. {pl}', { pl: canStudents ? tx('Tocá “+ Agregar” para subir un capítulo, un PDF o un texto.') : '' })}</Text>;
          const bySeries = new Map<string, Material[]>();
          for (const m of mine) bySeries.set(m.series, [...(bySeries.get(m.series) ?? []), m]);
          return [...bySeries.entries()].map(([series, list]) => (
            <Card key={series} style={{ padding: 0 }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted, paddingHorizontal: 14, paddingTop: 10 }}>{series}</Text>
              {list.sort((a, b) => a.chapter_order - b.chapter_order).map((m) => (
                <RowLink key={m.id} icon={m.file_path ? 'file-text' : 'book-open'} title={m.title} subtitle={m.file_name ?? (m.body ? tx('Texto para leer') : undefined)} onPress={() => router.push({ pathname: '/material/[id]', params: { id: m.id } })} />
              ))}
            </Card>
          ));
        })()}

        <SectionTitle>{tx('Maestros')}</SectionTitle>
        <Card style={{ padding: 0 }}>
          {teachers.map((t) => (
            <RowLink key={t.profile_id ?? t.contact_id} icon="user" title={teacherName(t)} subtitle={`${t.is_helper ? tx('Ayudante') : tx('Maestro')}${t.profile_id ? '' : tx(' · sin la app')}${canManage ? tx(' · tocá para quitarlo de la clase') : ''}`} onPress={canManage ? () => removeTeacher(t) : undefined} />
          ))}
          {!teachers.length ? <Text style={{ padding: 14, color: colors.muted }}>{tx('Todavía no hay maestros.')}</Text> : null}
        </Card>
        {canManage ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title={tx('Agregar maestro')} icon="user-plus" variant="outline" small onPress={() => setPicker('teacher')} style={{ flex: 1 }} />
            <Button title={tx('Agregar ayudante')} icon="user-plus" variant="outline" small onPress={() => setPicker('helper')} style={{ flex: 1 }} />
          </View>
        ) : null}

        <SectionTitle>{tx('Alumnos')}</SectionTitle>
        {canStudents ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {students.map((s) => (
                <Pressable key={s.id} onPress={() => router.push({ pathname: '/contacto/[id]', params: { id: s.id } })} style={{ width: 72, alignItems: 'center', gap: 4 }}>
                  <Face name={s.name} path={s.photo_path} size={56} />
                  <Text numberOfLines={2} style={{ fontSize: 11, fontWeight: '600', textAlign: 'center', color: colors.text }}>{s.name}{s.age != null ? ` (${s.age})` : ''}</Text>
                </Pressable>
              ))}
            </View>
            <Card style={{ gap: 10 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{tx('Agregar un alumno nuevo')}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Field label={tx('Nombre')} value={kidName} onChangeText={setKidName} style={{ flex: 1 }} autoCapitalize="words" />
                <Field label={tx('Edad')} keyboardType="number-pad" value={kidAge} onChangeText={(t) => setKidAge(t.replace(/\D/g, ''))} style={{ width: 70 }} />
              </View>
              <Button title={tx('Agregar')} small onPress={newKid} loading={busy} disabled={kidName.trim().length < 2} />
              <Button title={tx('Elegir de las personas cargadas')} variant="ghost" small onPress={() => { listPeople().then(setAllPeople).catch(() => undefined); setPicker('student'); }} />
            </Card>
          </>
        ) : (
          <Text style={{ fontSize: 13, color: colors.muted }}>{tx('La lista de alumnos la ven los maestros de la clase y los líderes.')}</Text>
        )}
        {isTeacher ? <Tag text={tx('Sos maestro de esta clase')} tone="green" /> : null}
        {canManage ? <Button title={tx('Cambiar nombre, días o edades')} icon="settings" variant="ghost" onPress={() => router.push({ pathname: '/clase/editar', params: { id } } as never)} /> : null}
      </Screen>

      <PickerModal visible={picker === 'teacher' || picker === 'helper'} title={picker === 'helper' ? tx('Elegí el ayudante') : tx('Elegí el maestro')}
        items={members.filter((m) => !teachers.some((t) => (m.profile_id && t.profile_id === m.profile_id) || t.contact_id === m.id)).map((m) => ({ id: m.id, title: m.name, subtitle: m.profile_id ? undefined : tx('No tiene la app'), photo: m.photo_path }))}
        onClose={() => setPicker(null)} onPick={(cid) => addTeacher(cid, picker === 'helper')} />
      <PickerModal visible={picker === 'student'} title={tx('Elegí el alumno')}
        items={allPeople.filter((p) => !students.some((s) => s.id === p.id)).map((p) => ({ id: p.id, title: p.name, subtitle: p.age != null ? tx('{age} años', { age: p.age }) : undefined, photo: p.photo_path }))}
        onClose={() => setPicker(null)} onPick={addStudent} />
      <PickerModal visible={picker === 'series'} title={tx('¿Desde qué capítulo?')}
        items={materials.map((m) => ({ id: m.id, title: m.title, subtitle: m.series, face: false }))} onClose={() => setPicker(null)} onPick={fillMaterial} />
    </View>
  );
}
