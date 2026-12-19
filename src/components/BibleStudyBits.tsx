// Piezas chicas de la Biblia de estudio por colores que se repiten: el punto del tema y la tarjeta de un pasaje.
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { BibleVersion } from '@/lib/bible';
import { passageEnd, studyBg, type StudyPassage, type StudyTopic } from '@/lib/bibleEstudio';
import { refLabel, refText } from '@/lib/bibleStudy';
import { colors, getThemeMode } from '@/theme';
import { tx } from '@/lib/i18n';

/** El círculo de color con el ícono del tema. */
export function TopicDot({ topic, size = 38 }: { topic: StudyTopic; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: topic.color, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: Math.round(size * 0.5), color: '#FFFFFF' }}>{topic.icono}</Text>
    </View>
  );
}

export const passageRef = (p: StudyPassage) => ({ book: p.b, chapter: p.c, verse: p.v, end: passageEnd(p) });

/** Un pasaje con su cita, el texto completo, y abajo la nota. Tocarlo lo abre en la Biblia. */
export function PassageCard({ topic, passage, version, onOpen, step }: { topic: StudyTopic; passage: StudyPassage; version: BibleVersion; onOpen: () => void; step?: number }) {
  const dark = getThemeMode() === 'dark';
  const r = passageRef(passage);
  const text = refText(version, r);
  const label = refLabel(version, r);
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${label}. ${text}. ${passage.n}`}
      style={{ borderRadius: 14, borderWidth: 1, borderColor: colors.border, borderLeftWidth: 5, borderLeftColor: topic.color, backgroundColor: colors.bg, padding: 12, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {step ? (
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: topic.color, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 12, fontWeight: '900', color: '#FFFFFF' }}>{step}</Text>
          </View>
        ) : null}
        <Text style={{ flex: 1, fontSize: 16, fontWeight: '800', color: colors.text }}>{label}</Text>
        {passage.q ? (
          <View style={{ paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, backgroundColor: colors.amberSoft }}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: colors.amberText }}>{tx('Suelen preguntar')}</Text>
          </View>
        ) : null}
        <Feather name="chevron-right" size={18} color={colors.muted} />
      </View>
      <Text style={{ fontSize: 15, lineHeight: 22, color: text ? colors.text : colors.muted, backgroundColor: text ? studyBg(topic.color, dark) : undefined, borderRadius: 6, paddingVertical: 4, paddingHorizontal: 6 }}>
        {text || tx('Cargando…')}
      </Text>
      <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>{passage.n}</Text>
    </Pressable>
  );
}
