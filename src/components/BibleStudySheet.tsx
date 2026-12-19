// La hoja que se abre al tocar el tema de un versículo marcado: de qué color es, qué enseña ese pasaje,
// el pasaje anterior y el siguiente del mismo tema (para seguir la cadena) y lo esencial del tema.
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Button } from '@/components/ui';
import { PassageCard, TopicDot, passageRef } from '@/components/BibleStudyBits';
import type { BibleVersion } from '@/lib/bible';
import { chainNeighbor, gospelStep, studyOfVerses, topicKeys, topicName, topicPassages, type StudyHit, type StudyPassage } from '@/lib/bibleEstudio';
import { useBibleReady } from '@/lib/bibleReady';
import { refLabel, type Ref } from '@/lib/bibleStudy';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

export function BibleStudySheet({ visible, onClose, version, book, chapter, verses, onOpen, onTopic }: {
  visible: boolean; onClose: () => void; version: BibleVersion; book: number; chapter: number; verses: number[];
  onOpen: (r: Ref) => void; onTopic: (id: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const hits = visible ? studyOfVerses(book, chapter, verses) : [];
  const [at, setAt] = useState(0);
  const key = verses.join(',');
  useEffect(() => { if (visible) setAt(0); }, [visible, key, book, chapter]);
  const hit: StudyHit | undefined = hits[Math.min(at, hits.length - 1)];
  const keys = hit ? topicKeys(hit.topic.id).filter((p) => p !== hit.passage) : [];
  useBibleReady(keys.map((p) => [version.id, p.b]));
  if (!hit) return null;
  const { topic, passage } = hit;
  const prev = chainNeighbor(passage, -1);
  const next = chainNeighbor(passage, 1);
  const list = topicPassages(topic.id);
  const step = gospelStep(topic.id);
  const go = (p: StudyPassage) => onOpen(passageRef(p));
  const chainBtn = (p: StudyPassage | null, dir: 1 | -1) => (
    <Pressable onPress={() => p && go(p)} disabled={!p} accessibilityRole="button" accessibilityLabel={p ? tx('{dir} del tema: {ref}', { dir: dir === 1 ? tx('Siguiente') : tx('Anterior'), ref: refLabel(version, passageRef(p)) }) : undefined}
      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: dir === 1 ? 'flex-end' : 'flex-start', paddingVertical: 10, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1.5, borderColor: p ? topic.color : colors.border, opacity: p ? 1 : 0.4 }}>
      {dir === -1 ? <Feather name="chevron-left" size={18} color={colors.text} /> : null}
      <View style={{ flexShrink: 1, alignItems: dir === 1 ? 'flex-end' : 'flex-start' }}>
        <Text style={{ fontSize: 11, fontWeight: '800', color: colors.muted }}>{dir === 1 ? tx('SIGUIENTE') : tx('ANTERIOR')}</Text>
        <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>{p ? refLabel(version, passageRef(p)) : '—'}</Text>
      </View>
      {dir === 1 ? <Feather name="chevron-right" size={18} color={colors.text} /> : null}
    </Pressable>
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={onClose} accessibilityLabel={tx('Cerrar')} />
      <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '86%' }}>
        <View style={{ height: 6, backgroundColor: topic.color, borderTopLeftRadius: 20, borderTopRightRadius: 20 }} />
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 18, gap: 12, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
          {hits.length > 1 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {hits.map((h, i) => (
                <Pressable key={`${h.topic.id}-${i}`} onPress={() => setAt(i)} accessibilityRole="button" accessibilityState={{ selected: i === at }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, borderWidth: 2, borderColor: i === at ? h.topic.color : colors.border }}>
                  <Text style={{ fontSize: 14, color: h.topic.color }}>{h.topic.icono}</Text>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>{topicName(h.topic, true)}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <TopicDot topic={topic} size={46} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted }}>{step ? tx('EL EVANGELIO · PASO {step} DE 6', { step }) : tx('PARA CRECER')}</Text>
              <Text style={{ fontSize: 19, fontWeight: '800', color: colors.text }}>{topicName(topic)}</Text>
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={tx('Cerrar')} hitSlop={10}><Feather name="x" size={24} color={colors.muted} /></Pressable>
          </View>
          <View style={{ borderRadius: 14, backgroundColor: colors.input, padding: 14, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ flex: 1, fontSize: 16, fontWeight: '800', color: colors.text }}>{refLabel(version, passageRef(passage))}</Text>
              {passage.q ? (
                <View style={{ paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, backgroundColor: colors.amberSoft }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: colors.amberText }}>{tx('Suelen preguntar')}</Text>
                </View>
              ) : null}
            </View>
            <Text style={{ fontSize: 16, lineHeight: 23, color: colors.text }}>{passage.n}</Text>
          </View>
          <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted }}>{tx('SEGUIR ESTE TEMA POR LA BIBLIA · {i} DE {n}', { i: list.indexOf(passage) + 1, n: list.length })}</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {chainBtn(prev, -1)}
            {chainBtn(next, 1)}
          </View>
          <Button title={tx('Ver todo el tema')} icon="list" variant="outline" onPress={() => onTopic(topic.id)} />
          {keys.length ? <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted, marginTop: 4 }}>{tx('LO ESENCIAL DE ESTE TEMA')}</Text> : null}
          {keys.map((p, i) => <PassageCard key={i} topic={topic} passage={p} version={version} onOpen={() => go(p)} />)}
        </ScrollView>
      </View>
    </Modal>
  );
}
