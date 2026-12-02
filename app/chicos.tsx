// Para los chicos: los libros de Abi y Tito, el libro para colorear, el material de la clase y la presentación.
// Se muestran solo las tapas, chiquitas, de a tres por fila. Al tocar una tapa se abre el libro con sus descargas.
// Todo gratis. Se abre el PDF en el navegador del teléfono, donde se puede guardar, imprimir o compartir.
import React, { useMemo, useState } from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Card, SectionTitle } from '@/components/ui';
import { KIDS_PAGE, KIDS_TRAILER, KIND_ICON, kidsBooks, readyFirst, wixImage, type KidsBook, type KidsDownload } from '@/lib/kidsBooks';
import { donatePage, kidsQuarters, kidsUpcoming, upcomingPage, type KidsQuarter, type KidsUpcoming } from '@/lib/kidsSeries';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

function open(url: string) {
  Linking.openURL(url).catch(() => undefined);
}

/** Comparte el link de la web de la iglesia. En la web, si el navegador no sabe compartir, abre la página. */
async function shareLink(url: string, message: string) {
  if (Platform.OS === 'web') {
    const nav = (globalThis as { navigator?: { share?: (d: { text: string; url: string }) => Promise<void> } }).navigator;
    if (nav?.share) {
      try { await nav.share({ text: message, url }); return; } catch { /* lo canceló o no se pudo: abrimos la página */ }
    }
    open(url);
    return;
  }
  Share.share({ message: `${message} ${url}` }).catch(() => undefined);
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

/** Una tapa chiquita. Las que todavía no salieron llevan el cartel «Próximamente». */
function Cover({ b, onPress }: { b: KidsBook; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={b.ready ? tx('Abrir el libro {title}', { title: b.title }) : tx('{title}, próximamente', { title: b.title })}
      onPress={onPress}
      style={({ pressed }) => ({ width: '31%', gap: 4, opacity: pressed ? 0.75 : 1 })}
    >
      <View style={{ borderRadius: 12, overflow: 'hidden', backgroundColor: colors.bgSoft }}>
        <Image source={{ uri: wixImage(b.cover, 360, 360) }} style={{ width: '100%', aspectRatio: 1, opacity: b.ready ? 1 : 0.6 }} contentFit="cover" />
        {!b.ready ? (
          <View style={{ position: 'absolute', top: 6, left: 6, backgroundColor: 'rgba(14,29,40,0.75)', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }}>
            <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '800' }}>{tx('Próximamente')}</Text>
          </View>
        ) : null}
      </View>
      <Text numberOfLines={2} style={{ fontSize: 12, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{b.title}</Text>
    </Pressable>
  );
}

/** El libro abierto: tapa, de qué se trata y cada parte para descargar. */
function BookSheet({ b, onClose }: { b: KidsBook | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const family = b?.downloads.filter((d) => d.forWho === 'familia') ?? [];
  const teacher = b?.downloads.filter((d) => d.forWho === 'maestro') ?? [];
  return (
    <Modal visible={!!b} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} accessibilityLabel={tx('Cerrar')} />
      {b ? (
        <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '88%', paddingBottom: insets.bottom + 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 }}>
            <Text style={{ flex: 1, fontSize: 12, fontWeight: '800', color: colors.blue, letterSpacing: 0.6 }}>{tx('ABI Y TITO · {lesson}', { lesson: b.lesson.toUpperCase() })}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={tx('Cerrar')}><Feather name="x" size={22} color={colors.text} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12, gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
              <Image source={{ uri: wixImage(b.cover, 400, 400) }} style={{ width: 110, height: 110, borderRadius: 12 }} contentFit="cover" accessibilityLabel={tx('Tapa del libro {title}', { title: b.title })} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontSize: 20, fontWeight: '900', color: colors.text }}>{b.title}</Text>
                <Text style={{ fontSize: 14, color: colors.label, lineHeight: 20 }}>{b.blurb}</Text>
                <Text style={{ fontSize: 12, color: colors.muted }}>{b.ages}</Text>
              </View>
            </View>
            {b.ready ? (
              <>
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
                {b.page ? (
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => shareLink(b.page!, tx('Libro gratis para chicos: {title}. Todo el material acá:', { title: b.title }))}
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, borderRadius: 12, backgroundColor: colors.green }}
                    >
                      <Feather name="share-2" size={18} color="#FFF" />
                      <Text style={{ fontSize: 15, fontWeight: '800', color: '#FFF' }}>{tx('Compartir')}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="link"
                      onPress={() => open(b.page!)}
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, borderRadius: 12, backgroundColor: colors.greenSoft }}
                    >
                      <Feather name="globe" size={18} color={colors.greenText} />
                      <Text style={{ fontSize: 15, fontWeight: '800', color: colors.greenText }}>{tx('Ver en la web')}</Text>
                    </Pressable>
                  </View>
                ) : null}
              </>
            ) : (
              <Text style={{ fontSize: 14, color: colors.muted }}>{tx('Este libro todavía no salió. ¡Muy pronto!')}</Text>
            )}
          </ScrollView>
        </View>
      ) : null}
    </Modal>
  );
}

/** La tapa de un libro que todavía no salió: el color de su trimestre y el título. */
function UpcomingCover({ b, q, onPress }: { b: KidsUpcoming; q: KidsQuarter; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tx('{title}, próximamente', { title: b.title })}
      onPress={onPress}
      style={({ pressed }) => ({ width: '31%', gap: 4, opacity: pressed ? 0.75 : 1 })}
    >
      <View style={{ borderRadius: 12, overflow: 'hidden', backgroundColor: q.color, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', padding: 8 }}>
        <View style={{ position: 'absolute', top: -14, right: -14, width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.16)' }} />
        <View style={{ position: 'absolute', bottom: -18, left: -10, width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(255,255,255,0.12)' }} />
        <Text style={{ color: '#FFF', fontSize: 8, fontWeight: '800', letterSpacing: 1 }}>ABI Y TITO</Text>
        <Text numberOfLines={3} style={{ color: '#FFF', fontSize: 13, fontWeight: '900', textAlign: 'center', marginVertical: 3 }}>{b.title}</Text>
        <Text style={{ color: '#FFF', fontSize: 9, opacity: 0.9 }}>{tx('Libro {n}', { n: b.n })}</Text>
        <View style={{ position: 'absolute', top: 5, left: 5, backgroundColor: '#FFD45C', borderRadius: 8, paddingHorizontal: 5, paddingVertical: 1 }}>
          <Text style={{ color: '#0E1D28', fontSize: 8, fontWeight: '800' }}>{tx('Próximamente')}</Text>
        </View>
      </View>
      <Text numberOfLines={2} style={{ fontSize: 11, color: colors.muted, textAlign: 'center' }}>{b.lesson}</Text>
    </Pressable>
  );
}

function ActionButton({ icon, label, onPress, solid }: { icon: 'book-open' | 'heart' | 'share-2'; label: string; onPress: () => void; solid?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, borderRadius: 12, backgroundColor: solid ? colors.green : colors.greenSoft }}
    >
      <Feather name={icon} size={18} color={solid ? '#FFF' : colors.greenText} />
      <Text style={{ fontSize: 15, fontWeight: '800', color: solid ? '#FFF' : colors.greenText }}>{label}</Text>
    </Pressable>
  );
}

/** Un libro que viene: de qué se trata, la clase en la web y el botón para ayudar a producirlo. */
function UpcomingSheet({ b, onClose }: { b: KidsUpcoming | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const q = b ? kidsQuarters()[b.quarter - 1] : null;
  return (
    <Modal visible={!!b} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} accessibilityLabel={tx('Cerrar')} />
      {b && q ? (
        <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: insets.bottom + 12, paddingHorizontal: 16, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 14 }}>
            <Text style={{ flex: 1, fontSize: 12, fontWeight: '800', color: colors.blue, letterSpacing: 0.6 }}>{tx('ABI Y TITO · {lesson}', { lesson: b.lesson.toUpperCase() })}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={tx('Cerrar')}><Feather name="x" size={22} color={colors.text} /></Pressable>
          </View>
          <View>
            <Text style={{ fontSize: 22, fontWeight: '900', color: colors.text }}>{b.title}</Text>
            <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Libro {n}', { n: b.n })} · {q.name}</Text>
          </View>
          <Text style={{ fontSize: 14, color: colors.label, lineHeight: 20 }}>{tx('El libro, el libro para colorear y las diapositivas salen próximamente. La clase para los maestros ya está lista.')}</Text>
          <ActionButton solid icon="book-open" label={tx('Ver la clase')} onPress={() => open(upcomingPage(b.n))} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><ActionButton icon="heart" label={tx('Ayudar a producirlo')} onPress={() => open(donatePage(b.n))} /></View>
            <View style={{ flex: 1 }}><ActionButton icon="share-2" label={tx('Compartir')} onPress={() => shareLink(upcomingPage(b.n), tx('Clase gratis para chicos: {title} (Abi y Tito).', { title: b.title }))} /></View>
          </View>
        </View>
      ) : null}
    </Modal>
  );
}

function Trailer() {
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle>{tx('Próximamente: el video')}</SectionTitle>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tx('Ver el adelanto del video')}
        onPress={() => open(KIDS_TRAILER.video)}
        style={{ borderRadius: 16, overflow: 'hidden', backgroundColor: '#0E1D28' }}
      >
        <Image source={{ uri: wixImage(KIDS_TRAILER.poster, 1280, 720) }} style={{ width: '100%', aspectRatio: 16 / 9 }} contentFit="cover" />
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(14,29,40,0.7)', alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="play" size={30} color="#FFF" style={{ marginLeft: 4 }} />
          </View>
        </View>
        <View style={{ position: 'absolute', top: 10, left: 10, backgroundColor: '#FFD45C', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }}>
          <Text style={{ color: '#0E1D28', fontSize: 11, fontWeight: '800' }}>{tx('Próximamente')}</Text>
        </View>
        <View style={{ padding: 14, gap: 4 }}>
          <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '800' }}>{tx('El avión de Tito: el video animado')}</Text>
          <Text style={{ color: '#C9D6DF', fontSize: 13 }}>{tx('Un video de unos 6 minutos. Mirá el adelanto ({s} segundos).', { s: KIDS_TRAILER.seconds })}</Text>
        </View>
      </Pressable>
    </View>
  );
}

export default function Chicos() {
  const books = useMemo(() => readyFirst(kidsBooks()), []);
  const [openBook, setOpenBook] = useState<KidsBook | null>(null);
  const [openUpcoming, setOpenUpcoming] = useState<KidsUpcoming | null>(null);
  const quarters = useMemo(() => kidsQuarters(), []);
  const upcoming = useMemo(() => kidsUpcoming(), []);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Para los chicos')} subtitle={tx('Libros y material gratis para la familia y la clase')} back />
      <Screen>
        <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>
          {tx('Todo es gratis. Tocá una tapa para ver el libro y bajar cada parte.')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 }}>
          {books.map((b) => <Cover key={b.id} b={b} onPress={() => setOpenBook(b)} />)}
          {/* Relleno para que la última fila no quede separada a los costados. */}
          {Array.from({ length: (3 - (books.length % 3)) % 3 }).map((_, i) => <View key={`r${i}`} style={{ width: '31%' }} />)}
        </View>
        <Trailer />
        <SectionTitle>{tx('Los 52 libros')}</SectionTitle>
        <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>
          {tx('Un libro por semana: un año de escuela dominical. Los que dicen «Próximamente» ya tienen la clase lista en la web.')}
        </Text>
        {quarters.map((q) => {
          const list = upcoming.filter((u) => u.quarter === q.id);
          return (
            <View key={q.id} style={{ gap: 10 }}>
              <View style={{ borderLeftWidth: 5, borderLeftColor: q.color, paddingLeft: 10 }}>
                <Text style={{ fontSize: 16, fontWeight: '900', color: colors.text }}>{q.name}</Text>
                <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Trimestre {n} · libros {a} al {b}', { n: q.id, a: q.from, b: q.to })}</Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 }}>
                {list.map((u) => <UpcomingCover key={u.n} b={u} q={q} onPress={() => setOpenUpcoming(u)} />)}
                {Array.from({ length: (3 - (list.length % 3)) % 3 }).map((_, i) => <View key={`u${i}`} style={{ width: '31%' }} />)}
              </View>
            </View>
          );
        })}
        <Card style={{ gap: 8 }}>
          <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{tx('Ayudá a producir los libros y los videos')}</Text>
          <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Cada libro y cada video se regalan gratis. Podés elegir cuál querés ayudar a producir.')}</Text>
          <Pressable accessibilityRole="link" onPress={() => open(donatePage())} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 }}>
            <Feather name="heart" size={18} color={colors.green} />
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.green }}>{tx('Quiero ayudar')}</Text>
          </Pressable>
        </Card>
        <Card style={{ gap: 8 }}>
          <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{tx('¿Conocés a una familia o una iglesia que lo puede usar?')}</Text>
          <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Mandales la página con todo el material.')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => shareLink(KIDS_PAGE, tx('Libros y material gratis para chicos:'))}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 }}
          >
            <Feather name="share-2" size={18} color={colors.green} />
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.green }}>{tx('Compartir la página')}</Text>
          </Pressable>
        </Card>
        <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>{tx('Una producción de Iglesia Bautista Victoria')}</Text>
      </Screen>
      <BookSheet b={openBook} onClose={() => setOpenBook(null)} />
      <UpcomingSheet b={openUpcoming} onClose={() => setOpenUpcoming(null)} />
    </View>
  );
}
