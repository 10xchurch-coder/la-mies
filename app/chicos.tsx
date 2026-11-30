// Para los chicos: los libros de Abi y Tito, el libro para colorear, el material de la clase y la presentación.
// Todo gratis. Se abre el PDF en el navegador del teléfono, donde se puede guardar, imprimir o compartir.
import React, { useMemo } from 'react';
import { Linking, Pressable, Share, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Card, SectionTitle } from '@/components/ui';
import { KIDS_PAGE, KIND_ICON, kidsBooks, readyFirst, wixImage, type KidsBook, type KidsDownload } from '@/lib/kidsBooks';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

function open(url: string) {
  Linking.openURL(url).catch(() => undefined);
}

function DownloadRow({ d }: { d: KidsDownload }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={tx('Descargar {title}', { title: d.title })}
      onPress={() => open(d.url)}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: d.forWho === 'maestro' ? colors.blueSoft : colors.amberSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={KIND_ICON[d.kind]} size={20} color={d.forWho === 'maestro' ? colors.blue : colors.amber} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{d.title}</Text>
        <Text style={{ fontSize: 13, color: colors.muted }}>{d.detail} · {tx('PDF de {n} MB', { n: String(d.sizeMb).replace('.', ',') })}</Text>
      </View>
      <Feather name="download" size={20} color={colors.green} />
    </Pressable>
  );
}

function ReadyBook({ b }: { b: KidsBook }) {
  const family = b.downloads.filter((d) => d.forWho === 'familia');
  const teacher = b.downloads.filter((d) => d.forWho === 'maestro');
  return (
    <View style={{ gap: 10 }}>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <Image source={{ uri: wixImage(b.cover, 900, 900) }} style={{ width: '100%', aspectRatio: 1 }} contentFit="cover" accessibilityLabel={tx('Tapa del libro {title}', { title: b.title })} />
        <View style={{ padding: 16, gap: 6 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: colors.blue, letterSpacing: 0.6 }}>{tx('ABI Y TITO · {lesson}', { lesson: b.lesson.toUpperCase() })}</Text>
          <Text style={{ fontSize: 22, fontWeight: '900', color: colors.text }}>{b.title}</Text>
          <Text style={{ fontSize: 15, color: colors.label, lineHeight: 21 }}>{b.blurb}</Text>
          <Text style={{ fontSize: 13, color: colors.muted }}>{b.ages}</Text>
        </View>
      </Card>
      {family.length ? (
        <>
          <SectionTitle>{tx('Para leer y pintar en casa')}</SectionTitle>
          <Card style={{ padding: 0 }}>{family.map((d) => <DownloadRow key={d.kind} d={d} />)}</Card>
        </>
      ) : null}
      {teacher.length ? (
        <>
          <SectionTitle>{tx('Para los maestros')}</SectionTitle>
          <Card style={{ padding: 0 }}>{teacher.map((d) => <DownloadRow key={d.kind} d={d} />)}</Card>
        </>
      ) : null}
    </View>
  );
}

function SoonBook({ b }: { b: KidsBook }) {
  return (
    <View style={{ flex: 1, minWidth: 140, gap: 6 }}>
      <View style={{ borderRadius: 14, overflow: 'hidden' }}>
        <Image source={{ uri: wixImage(b.cover, 500, 500) }} style={{ width: '100%', aspectRatio: 1 }} contentFit="cover" accessibilityLabel={b.title} />
        <View style={{ position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(14,29,40,0.75)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }}>
          <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>{tx('Próximamente')}</Text>
        </View>
      </View>
      <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{b.title}</Text>
      <Text style={{ fontSize: 13, color: colors.muted }}>{b.blurb}</Text>
    </View>
  );
}

export default function Chicos() {
  const books = useMemo(() => readyFirst(kidsBooks()), []);
  const ready = books.filter((b) => b.ready);
  const soon = books.filter((b) => !b.ready);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Para los chicos')} subtitle={tx('Libros y material gratis para la familia y la clase')} back />
      <Screen>
        <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>
          {tx('Todo es gratis. Tocá un archivo para abrirlo: desde ahí lo podés guardar, imprimir o mandar por WhatsApp.')}
        </Text>
        {ready.map((b) => <ReadyBook key={b.id} b={b} />)}
        {soon.length ? (
          <View style={{ gap: 10 }}>
            <SectionTitle>{tx('Más aventuras de Abi y Tito')}</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
              {soon.map((b) => <SoonBook key={b.id} b={b} />)}
            </View>
          </View>
        ) : null}
        <Card style={{ gap: 8 }}>
          <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{tx('¿Conocés a una familia o una iglesia que lo puede usar?')}</Text>
          <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Mandales la página con todo el material.')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => Share.share({ message: tx('Libros y material gratis para chicos: {url}', { url: KIDS_PAGE }) }).catch(() => undefined)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 }}
          >
            <Feather name="share-2" size={18} color={colors.green} />
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.green }}>{tx('Compartir la página')}</Text>
          </Pressable>
        </Card>
        <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>{tx('Una producción de Iglesia Bautista Victoria')}</Text>
      </Screen>
    </View>
  );
}
