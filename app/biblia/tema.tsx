// Un tema de la Biblia de estudio: de qué se trata, lo esencial (en el orden para presentarlo),
// los pasajes que suelen preguntar con su explicación, y todos los pasajes en el orden de la Biblia.
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Header, Screen } from '@/components/Screen';
import { Button } from '@/components/ui';
import { PassageCard, TopicDot } from '@/components/BibleStudyBits';
import { versionOf } from '@/lib/bible';
import { gospelStep, studyBg, studyTopic, studyTopics, topicKeys, topicName, topicPassages, topicQuestions, type StudyPassage } from '@/lib/bibleEstudio';
import { useStudyBible } from '@/lib/bibleEstudioAccess';
import { useBibleReady } from '@/lib/bibleReady';
import { loadBiblePrefs } from '@/lib/bibleStore';
import { colors, getThemeMode } from '@/theme';
import { tx } from '@/lib/i18n';

type Tab = 'esencial' | 'preguntan' | 'todos';
const STEP = 25;

export default function TemaBiblia() {
  const router = useRouter();
  const allowed = useStudyBible();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const topic = studyTopic(id);
  const [versionId, setVersionId] = useState<string | undefined>();
  const [tab, setTab] = useState<Tab>('esencial');
  const [shown, setShown] = useState(STEP);
  useEffect(() => { loadBiblePrefs().then((p) => setVersionId(p.version)); }, []);
  useEffect(() => { setShown(STEP); }, [tab, id]);
  // El texto se muestra en la versión que la persona lee; si es la RV1909 (cuenta distinto algunos versículos), va la Gómez.
  const reading = versionOf(versionId);
  const version = reading.id === 'rv1909' ? versionOf('rvg') : reading;
  const lists = useMemo(() => (topic ? { esencial: topicKeys(topic.id), preguntan: topicQuestions(topic.id), todos: topicPassages(topic.id) } : null), [topic]);
  const list: StudyPassage[] = lists ? lists[tab].slice(0, shown) : [];
  useBibleReady(list.map((p) => [version.id, p.b]));
  if (!allowed || !topic || !lists) return <Redirect href="/biblia" />;
  const dark = getThemeMode() === 'dark';
  const step = gospelStep(topic.id);
  const gospel = studyTopics().filter((t) => t.grupo === 'evangelio');
  const nextStep = step && step < gospel.length ? gospel[step] : null;
  const open = (p: StudyPassage) => router.push({ pathname: '/biblia/leer', params: { libro: String(p.b), cap: String(p.c), ver: String(p.v), v: version.id } });
  const tabs: { id: Tab; label: string; n: number }[] = [
    { id: 'esencial', label: tx('Lo esencial'), n: lists.esencial.length },
    ...(lists.preguntan.length ? [{ id: 'preguntan' as Tab, label: tx('Suelen preguntar'), n: lists.preguntan.length }] : []),
    { id: 'todos', label: tx('Todos'), n: lists.todos.length },
  ];
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={topicName(topic, true)} subtitle={step ? tx('El evangelio · paso {step} de 6', { step }) : tx('Para crecer')} back />
      <Screen>
        <View style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, backgroundColor: studyBg(topic.color, dark) }}>
          <TopicDot topic={topic} size={48} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>{topicName(topic)}</Text>
            <Text style={{ fontSize: 15, lineHeight: 21, color: colors.text }}>{topic.resumen}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {tabs.map((t) => {
            const on = tab === t.id;
            return (
              <Pressable key={t.id} onPress={() => setTab(t.id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 9, borderRadius: 12, borderWidth: 2, borderColor: on ? topic.color : colors.border, backgroundColor: colors.bg }}>
                <Text style={{ fontSize: 17, fontWeight: '900', color: colors.text }}>{t.n}</Text>
                <Text style={{ fontSize: 12, fontWeight: '700', color: on ? colors.text : colors.muted }} numberOfLines={1}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ fontSize: 13, color: colors.muted }}>
          {tab === 'esencial' ? tx('Los pasajes más claros, en el orden para mostrarlos. Tocá uno para abrirlo en la Biblia.')
            : tab === 'preguntan' ? tx('Pasajes que algunos usan para decir lo contrario, con su explicación.')
              : tx('Todos los pasajes del tema, de Génesis a Apocalipsis.')}
        </Text>
        {list.map((p, i) => <PassageCard key={`${tab}-${i}`} topic={topic} passage={p} version={version} onOpen={() => open(p)} step={tab === 'esencial' ? i + 1 : undefined} />)}
        {lists[tab].length > shown ? <Button title={tx('Ver más ({v1})', { v1: lists[tab].length - shown })} variant="outline" icon="chevron-down" onPress={() => setShown(shown + STEP * 2)} /> : null}
        {nextStep ? (
          <Pressable onPress={() => router.replace({ pathname: '/biblia/tema', params: { id: nextStep.id } })} accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: studyBg(nextStep.color, dark), marginTop: 6 }}>
            <TopicDot topic={nextStep} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: colors.text, opacity: 0.7 }}>{tx('SIGUIENTE PASO DEL EVANGELIO')}</Text>
              <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{step + 1}. {topicName(nextStep)}</Text>
            </View>
          </Pressable>
        ) : null}
      </Screen>
    </View>
  );
}
