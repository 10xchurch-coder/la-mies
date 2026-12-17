// Anotar a alguien: todo en una pantalla.
// En una salida: "en su casa" deja un punto en el mapa; "en la calle" lo anota sin punto (no es su casa).
// Fuera de una salida (el día a día) cualquier hermano lo puede anotar, sin punto en el mapa.
// Arriba lo rápido (nombre, ¿evangelio?, ¿invitado?, ¿prometió venir?, nota). Abajo, si hay tiempo, el resto.
import { PhoneField, phoneInputValue } from '@/components/PhoneField';
import { formatPhone, phoneProblem } from '@/lib/phone';
import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Button, Choice, Field, Segmented, Toggle } from '@/components/ui';
import { listProfiles } from '@/lib/api';
import { supabase, errorMessage } from '@/lib/supabase';
import { isNetworkError, newId, queueContact, uploadContact, type OfflineContact } from '@/lib/offline';
import { useAuth } from '@/store/auth';
import { useOuting } from '@/store/outing';
import { colors, themed } from '@/theme';
import type { Profile } from '@/types';
import { tx } from '@/lib/i18n';

type Marital = 'single' | 'married' | 'partner' | 'widowed' | null;

/** Casilla grande para marcar con el pulgar. */
function BigCheck({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon: React.ComponentProps<typeof Feather>['name'] }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onPress} style={[styles.check, on && styles.checkOn]}>
      <View style={[styles.box, on && styles.boxOn]}>{on ? <Feather name="check" size={18} color="#FFFFFF" /> : null}</View>
      <Feather name={icon} size={16} color={on ? colors.greenText : colors.muted} />
      <Text style={[styles.checkText, on && { color: colors.greenText }]} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

export default function NuevoContacto() {
  const router = useRouter();
  const p = useLocalSearchParams<{ lat: string; lng: string; road: string; roadName: string; side: string; sideName: string; lugar: string }>();
  const { profile, group, church } = useAuth();
  const outing = useOuting();

  const hasSpot = !!p.lat && !!p.lng && Number.isFinite(Number(p.lat));
  const [where, setWhere] = useState<'casa' | 'calle'>(p.lugar === 'calle' || !hasSpot ? 'calle' : 'casa');
  const atHome = hasSpot && where === 'casa';
  const [address, setAddress] = useState('');
  const [name, setName] = useState('');
  const [gospel, setGospel] = useState(false);
  const [invited, setInvited] = useState(false);
  const [promised, setPromised] = useState(false);
  const [promiseDay, setPromiseDay] = useState<'sat' | 'sun'>('sun');
  const [pickup, setPickup] = useState(false);
  const [pickupTime, setPickupTime] = useState('');
  const [notes, setNotes] = useState('');

  const [age, setAge] = useState('');
  const [sex, setSex] = useState<'m' | 'f' | null>(null);
  const [marital, setMarital] = useState<Marital>(null);
  const [hasChildren, setHasChildren] = useState<'no' | 'yes'>('no');
  const [children, setChildren] = useState<{ name: string; age: string }[]>([{ name: '', age: '' }]);
  const [phone, setPhone] = useState('');
  const [interest, setInterest] = useState<'very' | 'some' | 'little' | 'none'>('some');
  const [share, setShare] = useState<'group' | 'me' | 'custom'>(profile?.share_default === 'me' ? 'me' : 'group');
  const [people, setPeople] = useState<Profile[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (share === 'custom' && !people.length) listProfiles().then(setPeople).catch(() => undefined);
  }, [share, people.length]);

  const save = async () => {
    if (!name.trim()) return;
    const bad = phoneProblem(phone);
    if (bad) { Alert.alert(tx('Revisá el teléfono'), bad); return; }
    setBusy(true);
    try {
      const day = promised ? promiseDay : null;
      const item: OfflineContact = {
        contact: {
          id: newId(),
          name: name.trim(),
          age: age ? Number(age) : null,
          sex,
          marital,
          phone: formatPhone(phone) || null,
          // Solo "en su casa" deja un punto en el mapa.
          lat: atHome ? Number(p.lat) : null,
          lng: atHome ? Number(p.lng) : null,
          address_hint: atHome && p.roadName ? `${p.roadName}${p.sideName ? tx(' · vereda {sideName}', { sideName: p.sideName }) : ''}` : !atHome && hasSpot && p.roadName ? tx('En la calle ({road})', { road: p.roadName }) : null,
          address: address.trim() || null,
          road_id: atHome && p.road ? Number(p.road) : null,
          side: atHome ? (p.side === '1' ? 1 : p.side === '-1' ? -1 : null) : null,
          interest,
          promise_day: day,
          pickup: !!day && pickup,
          pickup_time: day && pickup ? pickupTime || null : null,
          gospel_presented: gospel,
          invited: invited || !!day,
          share_mode: share,
          session_id: outing.active?.id ?? null,
        },
        kids: hasChildren === 'yes' ? children.filter((k) => k.name.trim()).map((k) => ({ name: k.name.trim(), age: k.age ? Number(k.age) : null })) : [],
        visit: { session_id: outing.active?.id ?? null, note: notes.trim() || null, gospel_presented: gospel, promise_day: day, invited: invited || !!day },
        shares: share === 'custom' ? chosen : [],
        savedAt: Date.now(),
      };
      try {
        await uploadContact(item);
      } catch (e) {
        if (!isNetworkError(e)) throw e;
        await queueContact(item);
        Alert.alert(tx('Guardado en el teléfono'), tx('No hay señal. El contacto quedó guardado y se sube solo cuando vuelva la señal.'));
      }
      if (outing.active) { router.dismissAll(); router.replace('/salida'); }
      else if (router.canGoBack()) router.back();
      else router.replace('/seguimiento');
    } catch (e) {
      Alert.alert(tx('No se pudo guardar'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const gw = church?.grouping === 'bus_routes' ? 'ruta' : 'grupo';
  const art = church?.grouping === 'bus_routes' ? 'la' : 'el';
  const todo = church?.grouping === 'bus_routes' ? tx('Toda') : tx('Todo');

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header
        title={atHome ? tx('Nuevo contacto') : tx('Anotar a alguien')}
        subtitle={atHome ? (p.roadName ? `${p.roadName}${p.sideName ? tx(' · vereda {sideName}', { sideName: p.sideName }) : ''}` : tx('Marcado donde estás parado')) : tx('Sin punto en el mapa')}
        back
      />
      <Screen style={{ gap: 14 }}>
        {hasSpot ? (
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>{tx('¿Dónde le hablaste?')}</Text>
            <Segmented options={[{ value: 'casa', label: tx('En su casa') }, { value: 'calle', label: tx('En la calle') }]} value={where} onChange={setWhere} />
            <Text style={{ fontSize: 12, color: colors.muted }}>{where === 'casa' ? tx('Queda un punto en el mapa, en esta casa.') : tx('No queda ningún punto en el mapa. Cuenta igual como contacto de la salida.')}</Text>
          </View>
        ) : (
          <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 18 }}>{tx('¿Le predicaste el evangelio a alguien o lo invitaste a la iglesia? Anotalo acá: en el trabajo, en la calle, en el colectivo. Cuenta como contacto de la iglesia.')}</Text>
        )}
        <Field label={tx('Nombre')} value={name} onChangeText={setName} autoCapitalize="words" autoFocus />

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <BigCheck label={tx('Le presenté el evangelio')} icon="book-open" on={gospel} onPress={() => setGospel(!gospel)} />
          <BigCheck label={tx('Lo invité a la iglesia')} icon="home" on={invited || promised} onPress={() => { if (promised) return; setInvited(!invited); }} />
        </View>
        <BigCheck label={tx('Prometió venir')} icon="calendar" on={promised} onPress={() => { setPromised(!promised); if (!promised) setInvited(true); }} />
        {promised ? (
          <View style={styles.promise}>
            <Segmented options={[{ value: 'sat', label: tx('Sábado') }, { value: 'sun', label: tx('Domingo') }]} value={promiseDay} onChange={setPromiseDay} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Toggle label={tx('Pasarlo a buscar con {art} {gw}', { art, gw })} value={pickup} onChange={setPickup} />
              </View>
              {pickup ? <Field label={tx('Hora')} value={pickupTime} onChangeText={setPickupTime} placeholder="14:30" style={{ width: 90 }} /> : null}
            </View>
          </View>
        ) : null}

        <Field label={tx('Nota rápida')} value={notes} onChangeText={setNotes} multiline placeholder={tx('Vive con la mamá. Escuchó todo el plan de salvación…')} />

        <Button title={tx('Guardar contacto')} onPress={save} loading={busy} disabled={!name.trim()} />

        <Text style={styles.more}>{tx('Más datos (opcional)')}</Text>
        <PhoneField label={tx('Teléfono')} hint={tx('(si te lo dio)')} value={phone} onChangeText={setPhone} />
        {!atHome ? <Field label={tx('Dirección o barrio')} hint={tx('(si lo sabés)')} value={address} onChangeText={setAddress} placeholder={tx('Barrio Itaembé Miní, calle 12')} /> : null}
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-end' }}>
          <Field label={tx('Edad')} value={age} onChangeText={(v) => setAge(v.replace(/\D/g, ''))} keyboardType="number-pad" style={{ width: 104 }} />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={styles.label}>{tx('Sexo')}</Text>
            <Segmented options={[{ value: 'm', label: tx('Hombre') }, { value: 'f', label: tx('Mujer') }]} value={sex ?? ('' as 'm')} onChange={setSex} />
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>{tx('¿Cómo respondió?')}</Text>
          <Choice
            columns={2}
            options={[{ value: 'very', label: tx('Muy interesado') }, { value: 'some', label: tx('Interesado') }, { value: 'little', label: tx('Poco interés') }, { value: 'none', label: tx('No volver') }]}
            value={interest}
            onChange={setInterest}
          />
        </View>
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>{tx('Estado civil')}</Text>
          <Choice
            columns={2}
            options={[{ value: 'single', label: tx('Soltero/a') }, { value: 'married', label: tx('Casado/a') }, { value: 'partner', label: tx('En pareja') }, { value: 'widowed', label: tx('Viudo/a') }]}
            value={(marital ?? '') as 'single'}
            onChange={(v) => setMarital(v)}
          />
        </View>
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>{tx('¿Tiene hijos?')}</Text>
          <Segmented options={[{ value: 'no', label: tx('No') }, { value: 'yes', label: tx('Sí') }]} value={hasChildren} onChange={setHasChildren} />
          {hasChildren === 'yes' ? (
            <View style={styles.kids}>
              {children.map((c, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
                  <Field label={tx('Hijo {v1}', { v1: i + 1 })} value={c.name} onChangeText={(v) => setChildren(children.map((x, j) => (j === i ? { ...x, name: v } : x)))} placeholder={tx('Nombre')} style={{ flex: 1 }} autoCapitalize="words" />
                  <Field label={tx('Edad')} value={c.age} onChangeText={(v) => setChildren(children.map((x, j) => (j === i ? { ...x, age: v.replace(/\D/g, '') } : x)))} keyboardType="number-pad" style={{ width: 84 }} />
                </View>
              ))}
              <Pressable onPress={() => setChildren([...children, { name: '', age: '' }])} style={styles.addKid} accessibilityRole="button">
                <Feather name="plus" size={16} color={colors.muted} />
                <Text style={{ fontSize: 14, fontWeight: '600', color: colors.muted }}>{tx('Agregar otro')}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>{tx('Compartir este contacto con')}</Text>
          <Choice
            options={[
              { value: 'group', label: group ? tx('{todo} mi {gw} ({name})', { todo: tx(todo), gw, name: group.name }) : tx('Toda la iglesia') },
              { value: 'me', label: tx('Solo yo, por ahora') },
              { value: 'custom', label: tx('Elegir personas') },
            ]}
            value={share}
            onChange={setShare}
          />
          {share === 'custom' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {people.filter((x) => x.id !== profile?.id).map((x) => {
                const on = chosen.includes(x.id);
                return (
                  <Pressable key={x.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setChosen((cur) => (on ? cur.filter((id) => id !== x.id) : [...cur, x.id]))} style={[styles.person, on && styles.personOn]}>
                    <Text style={{ fontSize: 14, fontWeight: on ? '700' : '600', color: on ? colors.greenText : colors.text }}>{x.display_name}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>{tx('Los administradores de la iglesia ven todos los contactos, sin importar esta opción.')}</Text>
        </View>
        <Button title={tx('Guardar contacto')} onPress={save} loading={busy} disabled={!name.trim()} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() => StyleSheet.create({
  check: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 60, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1.5, borderColor: colors.input, backgroundColor: colors.bg },
  checkOn: { borderColor: colors.green, backgroundColor: colors.greenSoft },
  box: { width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: colors.input, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.green, borderColor: colors.green },
  checkText: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.text },
  promise: { gap: 6, padding: 12, borderRadius: 14, backgroundColor: colors.bgPage },
  more: { marginTop: 8, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', color: colors.muted },
  label: { fontSize: 13, fontWeight: '600', color: colors.label },
  kids: { gap: 8, padding: 12, borderRadius: 14, backgroundColor: colors.bgPage },
  addKid: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 44, borderRadius: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#9AA19B' },
  person: { height: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, borderColor: colors.input, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  personOn: { borderColor: colors.green, backgroundColor: colors.greenSoft },
}));
