// La Biblia de estudio por colores: la lista de temas con su color. Arriba, los seis colores del evangelio en orden;
// abajo, los temas para crecer. Tocar un tema abre todos sus pasajes.
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { TopicDot } from '@/components/BibleStudyBits';
import { gospelStep, studyBg, studyTopics, studyTotals, topicName, topicPassages, type StudyTopic } from '@/lib/bibleEstudio';
import { useStudyBible } from '@/lib/bibleEstudioAccess';
import { colors, getThemeMode } from '@/theme';
import { tx } from '@/lib/i18n';

export default function TemasBiblia() {
  const router = useRouter();
  const allowed = useStudyBible();
  if (!allowed) return <Redirect href="/biblia" />;
  const dark = getThemeMode() === 'dark';
  const topics = studyTopics();
  const totals = studyTotals();
  const row = (t: StudyTopic) => {
    const step = gospelStep(t.id);
    return (
      <Pressable key={t.id} onPress={() => router.push({ pathname: '/biblia/tema', params: { id: t.id } })} accessibilityRole="button" accessibilityLabel={topicName(t)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: studyBg(t.color, dark) }}>
        <TopicDot topic={t} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{step ? `${step}. ` : ''}{topicName(t)}</Text>
          <Text style={{ fontSize: 13, color: colors.text, opacity: 0.75 }}>{tx('{n} pasajes', { n: topicPassages(t.id).length })}</Text>
        </View>
        <Feather name="chevron-right" size={20} color={colors.text} />
      </Pressable>
    );
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Biblia de estudio La Mies')} subtitle={tx('Cada tema, un color')} back />
      <Screen>
        <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>
          {tx('Al leer, los versículos de estos temas aparecen pintados con su color y su dibujito. Tocá el versículo para ver la explicación y seguir el tema por toda la Biblia.')}
        </Text>
        <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted, marginTop: 6 }}>{tx('EL EVANGELIO, EN ORDEN')}</Text>
        <Text style={{ fontSize: 13, color: colors.muted, marginTop: -4 }}>{tx('Para presentar el evangelio, seguí los colores del 1 al 6.')}</Text>
        {topics.filter((t) => t.grupo === 'evangelio').map(row)}
        <Text style={{ fontSize: 13, fontWeight: '800', color: colors.muted, marginTop: 10 }}>{tx('PARA CRECER')}</Text>
        <Text style={{ fontSize: 13, color: colors.muted, marginTop: -4 }}>{tx('Los temas principales para discipular a un creyente nuevo.')}</Text>
        {topics.filter((t) => t.grupo === 'crecer').map(row)}
        <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center', marginTop: 10 }}>
          {tx('{t} temas · {p} pasajes · {v} versículos marcados', { t: totals.topics, p: totals.passages, v: totals.verses })}
          {'\n'}{tx('Notas escritas para la Biblia de estudio de La Mies. Texto: Reina Valera Gómez.')}
        </Text>
      </Screen>
    </View>
  );
}
