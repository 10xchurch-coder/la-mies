// La hoja de oración para imprimir o guardar en PDF. Se abre con el enlace de la iglesia (?t=…), sin entrar a la app:
// así, desde el teléfono, se abre en el navegador y ahí se imprime o se guarda como PDF.
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { PrayerSheetView } from '@/components/PrayerSheetView';
import { Button, Loading } from '@/components/ui';
import { buildSheet, loadSheet, type SheetData } from '@/lib/prayerSheet';
import { tx } from '@/lib/i18n';

const PRINT_CSS = '@page { size: A4; margin: 10mm; } @media print { [data-noprint] { display: none !important; } html, body, #root { height: auto !important; overflow: visible !important; background: #fff !important; } [data-sheet], [data-sheet] * { overflow: visible !important; } [data-sheet] { height: auto !important; flex: none !important; } * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; } }';

export default function HojaOracion() {
  const { t } = useLocalSearchParams<{ t?: string }>();
  const [data, setData] = useState<SheetData | null | undefined>(undefined);
  const web = Platform.OS === 'web';
  const noprint = web ? ({ dataSet: { noprint: '1' } } as object) : {};
  const sheetAttr = web ? ({ dataSet: { sheet: '1' } } as object) : {};

  useEffect(() => { if (t) loadSheet(t).then(setData).catch(() => setData(null)); else setData(null); }, [t]);
  const sheet = useMemo(() => (data ? buildSheet(data) : null), [data]);
  useEffect(() => { if (web && sheet) document.title = `${sheet.title} · ${sheet.church}`; }, [web, sheet]);

  return (
    <ScrollView {...sheetAttr} style={{ flex: 1, backgroundColor: '#EEF1EE' }} contentContainerStyle={{ padding: 12, gap: 12 }}>
      {web ? React.createElement('style', null, PRINT_CSS) : null}
      {data === undefined ? <Loading /> : !sheet ? (
        <Text style={{ fontSize: 16, textAlign: 'center', marginTop: 40, color: '#333' }}>{tx('Este enlace ya no anda. Pedile a la iglesia el enlace nuevo de la hoja de oración.')}</Text>
      ) : (
        <>
          <View {...noprint} style={{ gap: 8, maxWidth: 800, width: '100%', alignSelf: 'center' }}>
            <Button title={tx('Imprimir o guardar como PDF')} icon="printer" onPress={() => (globalThis as { print?: () => void }).print?.()} />
            <Text style={{ fontSize: 12, color: '#555', textAlign: 'center' }}>{tx('En el teléfono: tocá el botón y elegí “Guardar como PDF” o la impresora. También podés usar Compartir → Imprimir.')}</Text>
          </View>
          <PrayerSheetView sheet={sheet} />
        </>
      )}
    </ScrollView>
  );
}
