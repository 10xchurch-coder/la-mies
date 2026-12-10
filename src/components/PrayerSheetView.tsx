// La hoja de oración tal como se imprime: siempre en blanco y negro con un toque de verde (no sigue el modo oscuro).
import React from 'react';
import { Image, Text, View } from 'react-native';
import type { BuiltSheet } from '@/lib/prayerSheet';
import { tx } from '@/lib/i18n';

const INK = '#1C2420', SOFT = '#5B6660', GREEN = '#1F6B45', LINE = '#D9DED9';

function Title({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 18, marginBottom: 8, borderBottomWidth: 2, borderBottomColor: GREEN, paddingBottom: 4 }}>
      <Text style={{ fontSize: 17, fontWeight: '800', color: GREEN }}>{children}</Text>
    </View>
  );
}

/** Banderas en grilla: cada bandera con el nombre centrado abajo. */
function FlagGrid({ items }: { items: { name: string; flag: string | null }[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, marginTop: 4 }}>
      {items.map((x) => (
        <View key={x.name} style={{ width: '16.666%', alignItems: 'center', gap: 5, paddingHorizontal: 3 }}>
          {x.flag ? (
            <Image source={{ uri: encodeURI(x.flag) }} style={{ width: 54, height: 36, borderRadius: 3, borderWidth: 0.5, borderColor: LINE }} resizeMode="cover" accessibilityLabel={tx('Bandera de {name}', { name: x.name })} />
          ) : <View style={{ width: 54, height: 36, borderRadius: 3, borderWidth: 0.5, borderColor: LINE, backgroundColor: '#F2F4F2' }} />}
          <Text numberOfLines={2} style={{ fontSize: 11, lineHeight: 13, color: INK, textAlign: 'center', fontWeight: '600' }}>{x.name}</Text>
        </View>
      ))}
    </View>
  );
}

export function PrayerSheetView({ sheet }: { sheet: BuiltSheet }) {
  const any = sheet.sections.some((s) => s.items.length);
  return (
    <View style={{ backgroundColor: '#FFFFFF', padding: 28, gap: 2, width: '100%', maxWidth: 800, alignSelf: 'center' }}>
      <Text style={{ fontSize: 12, color: SOFT, textAlign: 'center' }}>{sheet.church}</Text>
      <Text style={{ fontSize: 26, fontWeight: '900', color: INK, textAlign: 'center', marginTop: 2 }}>{sheet.title}</Text>
      <Text style={{ fontSize: 12, color: SOFT, textAlign: 'center' }}>{sheet.date}</Text>
      {sheet.intro ? <Text style={{ fontSize: 13, color: INK, textAlign: 'center', marginTop: 8, lineHeight: 19 }}>{sheet.intro}</Text> : null}

      {!any ? <Text style={{ fontSize: 13, color: SOFT, textAlign: 'center', marginTop: 16 }}>{tx('No hay pedidos con más de una semana. Podés agregar los que quieras.')}</Text> : null}
      {sheet.sections.filter((s) => s.items.length).map((s) => (
        <View key={s.cat}>
          <Title>{s.title}</Title>
          {s.items.map((i) => (
            <View key={i.key} style={{ flexDirection: 'row', gap: 8, paddingVertical: 5, borderBottomWidth: 0.5, borderBottomColor: LINE }}>
              <Text style={{ fontSize: 13, color: GREEN, fontWeight: '900' }}>□</Text>
              <Text style={{ flex: 1, fontSize: 13, color: INK, lineHeight: 19 }}>
                {i.body}{i.author ? <Text style={{ color: SOFT }}>{` — ${i.author}`}</Text> : null}
              </Text>
            </View>
          ))}
        </View>
      ))}

      {sheet.ministries?.length ? (
        <View>
          <Title>{tx('Nuestros ministerios')}</Title>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
            {sheet.ministries.map((m) => (
              <View key={m} style={{ width: '33.3%', flexDirection: 'row', gap: 6, paddingRight: 6 }}>
                <Text style={{ fontSize: 13, color: GREEN, fontWeight: '900' }}>□</Text>
                <Text style={{ flex: 1, fontSize: 12.5, color: INK }}>{m}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {sheet.regions?.length ? (
        <View>
          <Title>{sheet.regionsTitle}</Title>
          <FlagGrid items={sheet.regions} />
        </View>
      ) : null}

      {sheet.countries?.length ? (
        <View>
          <Title>{tx('Los países de habla hispana')}</Title>
          <FlagGrid items={sheet.countries} />
        </View>
      ) : null}

      {sheet.closing ? <Text style={{ fontSize: 12.5, color: INK, textAlign: 'center', marginTop: 22, fontStyle: 'italic', lineHeight: 18 }}>{sheet.closing}</Text> : null}
    </View>
  );
}
