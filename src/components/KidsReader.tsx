// Lector de un libro de Abi y Tito: pantalla completa, una página por vez, se pasa deslizando o con las flechas.
// Las páginas son imágenes (ver lib/kidsPages); quedan guardadas en el teléfono después de verlas.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { Feather } from '@expo/vector-icons';
import type { KidsBook } from '@/lib/kidsBooks';
import { kidsPagesIndex, lastPage, pageUrl, savePage } from '@/lib/kidsPages';
import { tx } from '@/lib/i18n';

export function KidsReader({ book, onClose, onMaterial, onDownload }: {
  book: KidsBook | null; onClose: () => void; /** Abre la hoja con las descargas y el material. */ onMaterial: () => void; /** Descarga el PDF del libro. */ onDownload: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const [pages, setPages] = useState<number | null | undefined>(undefined);   // undefined = cargando; null = no se pudo
  const [page, setPage] = useState(1);
  const [bars, setBars] = useState(true);
  const list = useRef<FlatList<number>>(null);
  const start = useRef(1);

  useEffect(() => {
    if (!book) return;
    let live = true;
    setPages(undefined); setPage(1); setBars(true);
    Promise.all([kidsPagesIndex(), lastPage(book.id)]).then(([idx, last]) => {
      if (!live) return;
      const n = idx[book.id]?.pages ?? 0;
      // Si ya lo había terminado, empieza de nuevo por la tapa.
      start.current = n && last < n ? Math.min(last, n) : 1;
      setPage(start.current);
      setPages(n > 0 ? n : null);
    });
    return () => { live = false; };
  }, [book?.id]);

  // Trae la página que sigue antes de que la pidan, así no se espera al pasar.
  useEffect(() => {
    if (!book || !pages) return;
    const next = [page + 1, page + 2].filter((n) => n <= pages).map((n) => pageUrl(book.id, n));
    if (next.length) Image.prefetch(next).catch(() => undefined);
    savePage(book.id, page);
  }, [book?.id, page, pages]);

  if (!book) return null;
  const go = (n: number) => {
    if (!pages) return;
    const to = Math.max(1, Math.min(pages, n));
    list.current?.scrollToIndex({ index: to - 1, animated: true });
    setPage(to);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const n = Math.round(e.nativeEvent.contentOffset.x / W) + 1;
    if (n !== page && n >= 1 && (!pages || n <= pages)) setPage(n);
  };
  const round = { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center' as const, justifyContent: 'center' as const };

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: '#0E1D28' }}>
        {pages === undefined ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <ActivityIndicator color="#FFF" />
            <Text style={{ color: '#C9D6DF', fontSize: 14 }}>{tx('Abriendo el libro…')}</Text>
          </View>
        ) : pages === null ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 }}>
            <Feather name="wifi-off" size={36} color="#FFF" />
            <Text style={{ color: '#FFF', fontSize: 18, fontWeight: '800', textAlign: 'center' }}>{tx('No se pudo abrir el libro')}</Text>
            <Text style={{ color: '#C9D6DF', fontSize: 14, textAlign: 'center', lineHeight: 20 }}>{tx('Revisá la conexión y probá de nuevo. Mientras tanto podés descargarlo.')}</Text>
            <Pressable onPress={onDownload} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingHorizontal: 20, borderRadius: 12, backgroundColor: '#FFFFFF' }}>
              <Feather name="download" size={18} color="#0E1D28" />
              <Text style={{ fontSize: 15, fontWeight: '800', color: '#0E1D28' }}>{tx('Descargar el libro')}</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            ref={list}
            data={Array.from({ length: pages }, (_, i) => i + 1)}
            keyExtractor={(n) => String(n)}
            horizontal pagingEnabled showsHorizontalScrollIndicator={false}
            initialScrollIndex={start.current - 1}
            getItemLayout={(_, i) => ({ length: W, offset: W * i, index: i })}
            onScroll={onScroll} scrollEventThrottle={32}
            windowSize={3} initialNumToRender={1} maxToRenderPerBatch={2}
            extraData={W}
            renderItem={({ item }) => (
              <Pressable onPress={() => setBars((v) => !v)} style={{ width: W, height: H, alignItems: 'center', justifyContent: 'center' }}
                accessibilityLabel={tx('Página {n} de {total}', { n: item, total: pages })}>
                <Image source={{ uri: pageUrl(book.id, item) }} style={{ width: W, height: H }} contentFit="contain" cachePolicy="disk" transition={150} />
              </Pressable>
            )}
          />
        )}

        {/* Arriba: cerrar, el título, el material y descargar. Se esconden tocando la página. */}
        {bars || !pages ? (
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top + 8, paddingHorizontal: 12, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(14,29,40,0.82)' }}>
            <Pressable onPress={onClose} style={round} accessibilityRole="button" accessibilityLabel={tx('Cerrar')}><Feather name="x" size={22} color="#FFF" /></Pressable>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '800' }} numberOfLines={1}>{book.title}</Text>
              <Text style={{ color: '#C9D6DF', fontSize: 12 }} numberOfLines={1}>{tx('Abi y Tito · {lesson}', { lesson: book.lesson })}</Text>
            </View>
            <Pressable onPress={onMaterial} style={round} accessibilityRole="button" accessibilityLabel={tx('Material del libro')}><Feather name="folder" size={20} color="#FFF" /></Pressable>
            <Pressable onPress={onDownload} style={round} accessibilityRole="button" accessibilityLabel={tx('Descargar el libro')}><Feather name="download" size={20} color="#FFF" /></Pressable>
          </View>
        ) : null}

        {/* Abajo: flechas y por qué página va. */}
        {pages && bars ? (
          <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, paddingBottom: insets.bottom + 10, paddingTop: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(14,29,40,0.82)' }}>
            <Pressable onPress={() => go(page - 1)} disabled={page <= 1} style={[round, page <= 1 && { opacity: 0.35 }]} accessibilityRole="button" accessibilityLabel={tx('Página anterior')}><Feather name="chevron-left" size={24} color="#FFF" /></Pressable>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={{ color: '#FFF', fontSize: 14, fontWeight: '800', textAlign: 'center' }}>{tx('Página {n} de {total}', { n: page, total: pages })}</Text>
              <View style={{ height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}>
                <View style={{ width: `${Math.round((page / pages) * 100)}%`, height: '100%', backgroundColor: '#FFD45C' }} />
              </View>
            </View>
            <Pressable onPress={() => go(page + 1)} disabled={page >= pages} style={[round, page >= pages && { opacity: 0.35 }]} accessibilityRole="button" accessibilityLabel={tx('Página siguiente')}><Feather name="chevron-right" size={24} color="#FFF" /></Pressable>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
