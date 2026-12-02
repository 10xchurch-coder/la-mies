// Subir muchos devocionales de una vez desde un archivo (Excel, CSV, Word o texto; Numbers y Pages exportados).
// Se ve lo que se leyó antes de cargarlo, se elige desde qué fecha (si el archivo no trae fechas)
// y qué hacer con los días que ya tienen algo. También se puede guardar como programa para otro año.
import React, { useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Field, SectionTitle, Segmented, Toggle } from '@/components/ui';
import { devProgramSave, devPutDays } from '@/lib/api';
import { pickDevotionalFile, type DevFileResult } from '@/lib/devotionalFile';
import { devTemplateCsv, withDates } from '@/lib/devotionalImport';
import { downloadText } from '@/lib/download';
import { addDays, fmtDateShort, isoDate } from '@/lib/format';
import { parseDay, showDay } from '@/lib/personas';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

/** "15/03/2027" → "2027-03-15" (acá también valen fechas futuras). */
function futureDay(text: string): string | undefined {
  const m = text.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return undefined;
  const r = parseDay(`${m[1]}/${m[2]}/${m[3]}`, new Date(3000, 0, 1));
  return r ?? undefined;
}

export default function SubirDevocionales() {
  const router = useRouter();
  const [file, setFile] = useState<DevFileResult | null>(null);
  const [start, setStart] = useState(showDay(isoDate(addDays(new Date(), 1))));
  const [replace, setReplace] = useState<'keep' | 'replace'>('keep');
  const [asProgram, setAsProgram] = useState(false);
  const [progName, setProgName] = useState('');
  const [busy, setBusy] = useState(false);

  const choose = async () => {
    try {
      const r = await pickDevotionalFile();
      if (r) { setFile(r); setProgName(r.name.replace(/\.[^.]+$/, '')); }
    } catch (e) {
      Alert.alert(tx('No se pudo leer el archivo'), e instanceof Error ? e.message : '');
    }
  };

  const needsStart = !!file && file.days.some((d) => !d.on_date);
  const startIso = futureDay(start);
  const dated = file ? (needsStart && startIso ? withDates(file.days, startIso) : file.days) : [];
  const firstDate = dated.find((d) => d.on_date)?.on_date;
  const lastDate = [...dated].reverse().find((d) => d.on_date)?.on_date;

  const go = async () => {
    if (!file) return;
    if (needsStart && !startIso) return Alert.alert(tx('Revisá la fecha'), tx('Escribila así: 01/01/2027.'));
    if (asProgram && progName.trim().length < 2) return Alert.alert(tx('Falta el nombre'), tx('Poné un nombre para el programa.'));
    setBusy(true);
    try {
      if (asProgram) await devProgramSave(progName.trim(), tx('Subido desde {name}', { name: file.name }), file.days);
      const r = await devPutDays(dated, replace === 'replace');
      Alert.alert(tx('¡Listo!'), tx('Nuevos: {n}. Reemplazados: {r}. Quedaron como estaban: {k}.', { n: r.new, r: r.replaced, k: r.kept }));
      router.back();
    } catch (e) {
      Alert.alert(tx('No se pudo cargar'), e instanceof Error ? e.message : '');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Subir devocionales')} subtitle={tx('Muchos días de una vez')} back />
      <Screen>
        <Card style={{ gap: 8 }}>
          <Text style={{ fontSize: 14, color: colors.text, lineHeight: 20 }}>
            {tx('Sirve una planilla (Excel, Google Sheets o CSV) con una fila por día y estas columnas: Fecha, Cita, Versículo, Frase, Devocional, Estudio, Oración. Solo Cita y Versículo son obligatorias.')}
          </Text>
          <Text style={{ fontSize: 14, color: colors.text, lineHeight: 20 }}>
            {tx('También un Word o un texto: cada día con renglones "Fecha:", "Cita:", "Versículo:", "Frase:", "Devocional:", "Estudio:" y "Oración:".')}
          </Text>
          <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 18 }}>
            {tx('Numbers y Pages: abrilo y tocá Archivo → Exportar a → Excel (Numbers) o Word (Pages). Después subí ese archivo.')}
          </Text>
          <Button title={file ? tx('Elegir otro archivo') : tx('Elegir el archivo')} icon="upload" onPress={choose} />
          <Button title={tx('Bajar la planilla modelo')} icon="download" variant="ghost" small onPress={() => downloadText('devocionales-modelo.csv', devTemplateCsv())} />
        </Card>

        {file ? (
          <>
            <Card style={{ gap: 8 }}>
              <SectionTitle>{tx('Lo que se leyó')}</SectionTitle>
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{tx('{n} días en “{name}”', { n: file.days.length, name: file.name })}</Text>
              {file.skipped ? <Text style={{ fontSize: 13, color: colors.amber }}>{tx('{n} filas no se cargan porque les falta la cita o el versículo.', { n: file.skipped })}</Text> : null}
              {dated.slice(0, 4).map((d, i) => (
                <View key={i} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>{d.on_date ? fmtDateShort(d.on_date) : tx('Día {n}', { n: d.day ?? i + 1 })} · {d.reference}</Text>
                  <Text style={{ fontSize: 13, color: colors.muted }} numberOfLines={2}>{d.verse}</Text>
                  {d.devotional ? <Text style={{ fontSize: 12, color: colors.greenText }}>{tx('Con devocional')}{d.study ? tx(' · con estudio') : ''}{d.prayer ? tx(' · con oración') : ''}</Text> : null}
                </View>
              ))}
              {file.days.length > 4 ? <Text style={{ fontSize: 12, color: colors.muted }}>{tx('…y {n} más.', { n: file.days.length - 4 })}</Text> : null}
            </Card>

            <Card style={{ gap: 10 }}>
              {needsStart ? (
                <Field label={tx('¿Desde qué día?')} hint={tx('(el día 1 del archivo cae ese día)')} value={start} onChangeText={setStart} placeholder="dd/mm/aaaa" keyboardType="numbers-and-punctuation" maxLength={10} />
              ) : null}
              {firstDate && lastDate ? <Text style={{ fontSize: 14, color: colors.text }}>{tx('Va del {a} al {b}.', { a: fmtDateShort(firstDate), b: fmtDateShort(lastDate) })}</Text> : null}
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.label }}>{tx('Si un día ya tiene devocional:')}</Text>
              <Segmented options={[{ value: 'keep', label: tx('Dejar el que está') }, { value: 'replace', label: tx('Reemplazarlo') }]} value={replace} onChange={(v) => setReplace(v as 'keep' | 'replace')} />
              <Toggle label={tx('Guardarlo también como programa (para usarlo otro año)')} value={asProgram} onChange={setAsProgram} />
              {asProgram ? <Field label={tx('Nombre del programa')} value={progName} onChangeText={setProgName} maxLength={80} /> : null}
              <Button title={tx('Cargar {n} días', { n: file.days.length })} icon="check" onPress={go} loading={busy} />
              {Platform.OS === 'web' ? null : <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Puede tardar un poco si son muchos días.')}</Text>}
            </Card>
          </>
        ) : null}
      </Screen>
    </View>
  );
}
