// El colectivo en vivo (pestaña de la pantalla Colectivo): el jefe de la ruta (o el chofer elegido) toca "Salimos" y los de la ruta ven el colectivo en el mapa.
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { MapView, Marker, Polyline } from '@/components/map';
import { Button, Card } from '@/components/ui';
import { PickerModal } from '@/components/Picker';
import { listProfiles } from '@/lib/api';
import { getBusRun, startBus, stopBus } from '@/lib/busTask';
import * as Location from 'expo-location';
import { errorMessage, supabase } from '@/lib/supabase';
import { fmtTime } from '@/lib/format';
import { useRefreshOnResume } from '@/lib/useRefreshOnResume';
import { useAuth } from '@/store/auth';
import { colors, themed } from '@/theme';
import { tx } from '@/lib/i18n';
import { useFocusedInterval } from '@/lib/useFocusedInterval';

type Route = {
  group_id: string; name: string; can_drive: boolean; run_id: string | null; driver_name: string | null; mine: boolean | null;
  lat: number | null; lng: number | null; heading: number | null; started_at: string | null; updated_at: string | null;
};

// El colectivo se desliza de un punto al siguiente (en vez de saltar) durante los 3 segundos entre puntos.
function useGlide(lat: number | null, lng: number | null) {
  const [pos, setPos] = useState<{ latitude: number; longitude: number } | null>(lat != null && lng != null ? { latitude: lat, longitude: lng } : null);
  const cur = React.useRef(pos);
  useEffect(() => {
    if (lat == null || lng == null) return;
    const from = cur.current;
    if (!from) { cur.current = { latitude: lat, longitude: lng }; setPos(cur.current); return; }
    // Un salto grande (más de ~1 km): directo, sin deslizarse.
    if (Math.abs(from.latitude - lat) > 0.01 || Math.abs(from.longitude - lng) > 0.01) { cur.current = { latitude: lat, longitude: lng }; setPos(cur.current); return; }
    const t0 = Date.now(); const ms = 2800;
    let raf = 0;
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / ms);
      cur.current = { latitude: from.latitude + (lat - from.latitude) * k, longitude: from.longitude + (lng - from.longitude) * k };
      setPos(cur.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [lat, lng]);
  return pos;
}

function BusMap({ trail, lat, lng, runId }: { trail: { latitude: number; longitude: number }[]; lat: number; lng: number; runId: string }) {
  const pos = useGlide(lat, lng);
  // El mapa se acomoda una vez (y cuando tocás "Centrar"): así no salta con cada punto y podés moverlo con el dedo.
  const [view, setView] = useState(() => ({ key: 0, region: regionFor(trail, lat, lng) }));
  useEffect(() => { setView({ key: 0, region: regionFor(trail, lat, lng) }); }, [runId]);
  return (
    <>
      <View style={styles.mapBox}>
        <MapView key={`${runId}-${view.key}`} style={{ flex: 1 }} initialRegion={view.region} showsUserLocation>
          {trail.length > 1 ? (
            <Polyline coordinates={pos ? [...trail.slice(0, -1), pos] : trail} strokeColor={colors.green} strokeWidth={5} lineCap="round" lineJoin="round" />
          ) : null}
          {pos ? (
            <Marker coordinate={pos} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
              <View style={styles.busPin}><Feather name="truck" size={18} color="#FFF" /></View>
            </Marker>
          ) : null}
        </MapView>
      </View>
      <Button title={tx('Centrar en el colectivo')} icon="crosshair" variant="ghost" small
        onPress={() => setView((v) => ({ key: v.key + 1, region: regionFor(trail, lat, lng) }))} />
    </>
  );
}

function ago(iso: string | null, now: number): string {
  if (!iso) return '';
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return tx('recién');
  const m = Math.round(s / 60);
  return m === 1 ? tx('hace 1 minuto') : tx('hace {m} minutos', { m });
}

// El mapa se acomoda para que se vea todo el recorrido (con un poco de margen), y nunca más cerca que ~2 km.
function regionFor(trail: { latitude: number; longitude: number }[], lat: number, lng: number) {
  const pts = [...trail, { latitude: lat, longitude: lng }];
  const lats = pts.map((p) => p.latitude), lngs = pts.map((p) => p.longitude);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  return {
    latitude: (minLat + maxLat) / 2, longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max(0.02, (maxLat - minLat) * 1.4), longitudeDelta: Math.max(0.02, (maxLng - minLng) * 1.4),
  };
}

export function BusLive() {
  const { isStaff } = useAuth();
  const router = useRouter();
  const [routes, setRoutes] = useState<Route[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [drivers, setDrivers] = useState<Record<string, { id: string; name: string }[]>>({});
  const [picking, setPicking] = useState<Route | null>(null);
  const [trails, setTrails] = useState<Record<string, { latitude: number; longitude: number }[]>>({});
  const [people, setPeople] = useState<{ id: string; title: string }[]>([]);
  // Dónde está la iglesia: el colectivo se apaga solo al volver ahí.
  const [home, setHome] = useState<{ lat: number; lng: number } | null | undefined>(undefined);
  const [savingHome, setSavingHome] = useState(false);
  const loadHome = useCallback(() => {
    supabase.rpc('church_location').then(({ data }) => {
      const c = Array.isArray(data) ? (data[0] as { lat: number | null; lng: number | null } | undefined) : undefined;
      setHome(c?.lat != null && c?.lng != null ? { lat: c.lat, lng: c.lng } : null);
    });
  }, []);
  useEffect(() => { loadHome(); }, [loadHome]);
  const saveHome = () => {
    Alert.alert(tx('¿Estás en la iglesia ahora?'), tx('Guardamos este lugar como la iglesia. Cuando el colectivo vuelva acá, se apaga solo.'), [
      { text: tx('Cancelar'), style: 'cancel' },
      {
        text: tx('Sí, guardar'),
        onPress: async () => {
          setSavingHome(true);
          try {
            const perm = await Location.requestForegroundPermissionsAsync();
            if (perm.status !== 'granted') throw new Error(tx('Necesitamos el permiso de ubicación.'));
            const here = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
            const { error } = await supabase.rpc('set_church_location', { p_lat: here.coords.latitude, p_lng: here.coords.longitude });
            if (error) throw error;
            loadHome();
            Alert.alert(tx('Listo'), tx('Guardamos el lugar de la iglesia.'));
          } catch (e) { Alert.alert(tx('No se pudo'), errorMessage(e)); } finally { setSavingHome(false); }
        },
      },
    ]);
  };
  const canDriveAny = !!routes?.some((r) => r.can_drive);

  const load = useCallback(() => {
    supabase.rpc('bus_live_routes').then(({ data }) => {
      const list = (data ?? []) as Route[];
      setRoutes(list);
      // La línea de todo el recorrido que ya hizo cada colectivo en camino.
      for (const r of list) {
        if (!r.run_id) continue;
        const runId = r.run_id;
        supabase.rpc('bus_run_trail', { p_run: runId }).then(({ data: pts }) => {
          const coords = ((pts ?? []) as { lat: number; lng: number }[]).map((p) => ({ latitude: p.lat, longitude: p.lng }));
          setTrails((t) => ({ ...t, [runId]: coords }));
        });
      }
    });
    supabase.from('bus_route_drivers').select('group_id, profile_id, profiles:profile_id(display_name)').then(({ data }) => {
      const map: Record<string, { id: string; name: string }[]> = {};
      for (const r of (data ?? []) as unknown as { group_id: string; profile_id: string; profiles: { display_name: string } | null }[]) {
        (map[r.group_id] ??= []).push({ id: r.profile_id, name: r.profiles?.display_name ?? tx('Alguien') });
      }
      setDrivers(map);
    });
  }, []);

  // Solo dónde está cada colectivo (rápido): cada 3 segundos. La línea del recorrido entero, cada 15.
  const loadLive = useCallback(() => {
    supabase.rpc('bus_live_routes').then(({ data }) => {
      const list = (data ?? []) as Route[];
      setRoutes(list);
      // El punto nuevo se suma a la línea acá, sin pedir todo el recorrido otra vez.
      setTrails((t) => {
        const next = { ...t };
        for (const r of list) {
          if (!r.run_id || r.lat == null || r.lng == null || !next[r.run_id]) continue;
          const tr = next[r.run_id];
          const last = tr[tr.length - 1];
          if (!last || Math.abs(last.latitude - r.lat) > 1e-5 || Math.abs(last.longitude - r.lng) > 1e-5) next[r.run_id] = [...tr, { latitude: r.lat, longitude: r.lng }];
        }
        return next;
      });
    });
  }, []);
  useEffect(() => { load(); }, [load]);
  const anyLive = !!routes?.some((r) => r.run_id);
  useFocusedInterval(() => { if (anyLive) loadLive(); }, 3000); // el colectivo se mueve: cada 3 segundos (con la pantalla a la vista)
  useFocusedInterval(load, 15000);
  useFocusedInterval(() => setNow(Date.now()), 15000);
  useRefreshOnResume(load);

  // Si este teléfono tenía el colectivo prendido pero la salida ya se cerró en otro lado, se apaga.
  useEffect(() => {
    if (!routes) return;
    getBusRun().then((run) => {
      if (run && !routes.some((r) => r.run_id === run.runId)) stopBus(run.runId).catch(() => undefined);
    });
  }, [routes]);

  const start = (r: Route) => {
    Alert.alert(tx('Salimos con el colectivo de {name}', { name: r.name }), tx('Les llega un aviso a los de la ruta y ven el colectivo en el mapa. Cuando vuelvas a la iglesia se apaga solo (o tocá "Llegamos"). Dejá el teléfono con batería.'), [
      { text: tx('Cancelar'), style: 'cancel' },
      {
        text: tx('Salimos'),
        onPress: async () => {
          setBusy(r.group_id);
          try { await startBus(r.group_id, r.name); load(); } catch (e) { Alert.alert(tx('No se pudo'), errorMessage(e)); } finally { setBusy(null); }
        },
      },
    ]);
  };

  const stop = (r: Route) => {
    Alert.alert(tx('¿Llegaron?'), tx('Se deja de mostrar el colectivo en el mapa.'), [
      { text: tx('Seguir'), style: 'cancel' },
      {
        text: tx('Llegamos'),
        onPress: async () => {
          setBusy(r.group_id);
          try { await stopBus(r.run_id); load(); } catch (e) { Alert.alert(tx('No se pudo'), errorMessage(e)); } finally { setBusy(null); }
        },
      },
    ]);
  };

  const openMaps = (r: Route) => {
    if (r.lat == null || r.lng == null) return;
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lng}`).catch(() => undefined);
  };

  const saveDrivers = async (r: Route, ids: string[]) => {
    const { error } = await supabase.rpc('set_bus_drivers', { p_group: r.group_id, p_profiles: ids });
    if (error) Alert.alert(tx('No se pudo'), errorMessage(error));
    load();
  };

  const openPicker = (r: Route) => {
    setPicking(r);
    if (!people.length) listProfiles().then((ps) => setPeople(ps.filter((p) => !p.disabled_at).map((p) => ({ id: p.id, title: p.display_name })))).catch(() => undefined);
  };

  return (
    <>
        {routes === null ? null : !routes.length ? (
          <Card style={{ gap: 6 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{tx('Todavía no estás en una ruta')}</Text>
            <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>{tx('Pedile al jefe de tu colectivo que te agregue a la ruta. Así vas a ver el colectivo cuando salga a buscarte.')}</Text>
          </Card>
        ) : routes.map((r) => {
          const live = !!r.run_id;
          const trail = (r.run_id && trails[r.run_id]) || [];
          const ownerCanEdit = isStaff;
          const list = drivers[r.group_id] ?? [];
          return (
            <Card key={r.group_id} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[styles.busIcon, live && { backgroundColor: colors.green }]}>
                  <Feather name="truck" size={20} color={live ? '#FFF' : colors.green} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{r.name}</Text>
                  <Text style={{ fontSize: 13, color: live ? colors.greenText : colors.muted, fontWeight: live ? '700' : '500' }}>
                    {live ? tx('En camino desde las {fmtTime} · {driver_name}', { fmtTime: fmtTime(r.started_at as string), driver_name: r.driver_name ?? '' }) : tx('El colectivo no salió todavía')}
                  </Text>
                </View>
              </View>
              {live && r.lat != null && r.lng != null ? (
                <>
                  <BusMap trail={trail.length ? trail : [{ latitude: r.lat, longitude: r.lng }]} lat={r.lat} lng={r.lng} runId={r.run_id as string} />
                  <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Ubicación {ago} · la línea verde es por donde ya pasó · se actualiza sola', { ago: ago(r.updated_at, now) })}</Text>
                  <Button title={tx('Ver en Google Maps')} icon="external-link" variant="ghost" small onPress={() => openMaps(r)} />
                </>
              ) : live ? (
                <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Esperando la ubicación del colectivo…')}</Text>
              ) : null}
              {r.can_drive ? (
                <Button title={tx('Paradas en orden y aviso de 10 minutos')} icon="map-pin" variant="ghost" small
                  onPress={() => router.push({ pathname: '/colectivo-paradas', params: { ruta: r.group_id } } as unknown as Href)} />
              ) : null}
              {r.can_drive && Platform.OS !== 'web' ? (
                live && r.mine ? (
                  <Button title={tx('Llegamos')} icon="square" variant="danger" onPress={() => stop(r)} loading={busy === r.group_id} />
                ) : live ? (
                  <Button title={tx('Terminar la salida del colectivo')} variant="ghost" small onPress={() => stop(r)} loading={busy === r.group_id} />
                ) : (
                  <Button title={tx('Salimos')} icon="play" onPress={() => start(r)} loading={busy === r.group_id} />
                )
              ) : null}
              {ownerCanEdit ? (
                <View style={{ gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 10 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted }}>{tx('QUIÉNES PUEDEN PRENDERLO (ADEMÁS DEL JEFE DE LA RUTA)')}</Text>
                  {list.length ? list.map((d) => (
                    <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={{ flex: 1, fontSize: 15, color: colors.text }}>{d.name}</Text>
                      <Text onPress={() => saveDrivers(r, list.filter((x) => x.id !== d.id).map((x) => x.id))} style={{ fontSize: 13, fontWeight: '700', color: colors.red }}>{tx('Quitar')}</Text>
                    </View>
                  )) : <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Nadie más por ahora.')}</Text>}
                  <Text onPress={() => openPicker(r)} style={{ fontSize: 14, fontWeight: '800', color: colors.green }}>{tx('+ Agregar a un obrero')}</Text>
                </View>
              ) : null}
            </Card>
          );
        })}
        {canDriveAny && Platform.OS !== 'web' && home !== undefined ? (
          <Card style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Feather name={home ? 'home' : 'alert-circle'} size={20} color={home ? colors.green : colors.amberText} />
              <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: colors.text, lineHeight: 19 }}>
                {home ? tx('El colectivo se apaga solo al volver a la iglesia.') : tx('Guardá dónde está la iglesia para que el colectivo se apague solo al volver. Mientras tanto se usa el lugar de donde sale.')}
              </Text>
            </View>
            <Button title={home ? tx('Cambiar el lugar de la iglesia') : tx('Estoy en la iglesia: guardar este lugar')} icon="map-pin" variant={home ? 'ghost' : 'primary'} small={!!home} onPress={saveHome} loading={savingHome} />
          </Card>
        ) : null}
        <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center', lineHeight: 17 }}>
          {tx('La ubicación del colectivo se comparte solo mientras está en camino. Se apaga al volver a la iglesia, al tocar "Llegamos" o sola si el teléfono deja de mandarla.')}
        </Text>
      <PickerModal visible={!!picking} title={tx('¿Quién puede prender el colectivo?')} items={people}
        onClose={() => setPicking(null)}
        onPick={(id) => {
          const r = picking;
          setPicking(null);
          if (r && id) saveDrivers(r, [...(drivers[r.group_id] ?? []).map((d) => d.id), id]);
        }} />
    </>
  );
}

const styles = themed(() => StyleSheet.create({
  busIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  mapBox: { height: 240, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  busPin: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.amber, borderWidth: 3, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center', elevation: 4 },
}));
