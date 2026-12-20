// El mapa en la web: Leaflet con mapas de OpenStreetMap (calles), CARTO (simple) y Esri (satélite).
// Acepta las mismas props que usamos de react-native-maps, así las pantallas no cambian.
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { tx } from '@/lib/i18n';

export const mapAvailable = true;
export type Region = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };
export type MapType = 'standard' | 'satellite' | 'hybrid' | 'terrain' | 'none' | 'mutedStandard' | 'satelliteFlyover' | 'hybridFlyover';
export type MapStyleElement = { featureType?: string; elementType?: string; stylers: object[] };
type LatLng = { latitude: number; longitude: number };

export type MapViewProps = {
  style?: StyleProp<ViewStyle>;
  initialRegion?: Region;
  region?: Region;
  mapType?: MapType;
  customMapStyle?: MapStyleElement[];
  showsPointsOfInterest?: boolean;
  showsUserLocation?: boolean;
  toolbarEnabled?: boolean;
  scrollEnabled?: boolean;
  zoomEnabled?: boolean;
  onRegionChangeComplete?: (r: Region) => void;
  /** Solo en la web: un fondo que el teléfono no tiene (ej. 'physical', el mapa físico para los mapas bíblicos). */
  webTiles?: 'physical';
  onPress?: (e: { nativeEvent: { coordinate: LatLng } }) => void;
  children?: React.ReactNode;
};

const MapCtx = createContext<L.Map | null>(null);

// Estilo del modo "Simple": calles en gris claro para que las veredas pintadas resalten.
if (typeof document !== 'undefined' && !document.getElementById('lamies-map-css')) {
  const st = document.createElement('style');
  st.id = 'lamies-map-css';
  st.textContent = '.lamies-simple { filter: grayscale(1) brightness(1.08) contrast(0.85); }';
  document.head.appendChild(st);
}

const TILES = {
  standard: { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '&copy; OpenStreetMap', maxZoom: 19 },
  // "Simple": el mismo mapa de calles, pero en gris suave (sin clave de API).
  simple: { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '&copy; OpenStreetMap', maxZoom: 19, className: 'lamies-simple' },
  satellite: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attribution: 'Esri, Maxar, Earthstar Geographics', maxZoom: 19, maxNativeZoom: 18 },
  // Relieve sin nombres modernos (para los mapas bíblicos). Fuera de EE. UU. Esri tiene fotos de este relieve solo hasta
  // el nivel 9; más cerca devuelve "Map data not yet available". Desde ahí se agranda la del nivel 9 (maxNativeZoom).
  terrain: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}', attribution: 'Esri, USGS, NOAA', maxZoom: 12, maxNativeZoom: 9 },
  // Mapa físico (desiertos, montes y mar en colores, sin nombres): Esri lo tiene hasta el nivel 8.
  physical: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}', attribution: 'Esri, U.S. National Park Service', maxZoom: 12, maxNativeZoom: 8 },
};

function tileKind(p: MapViewProps): keyof typeof TILES {
  if (p.webTiles) return p.webTiles;
  if (p.mapType === 'satellite' || p.mapType === 'hybrid') return 'satellite';
  if (p.mapType === 'terrain') return 'terrain';
  if (p.mapType === 'mutedStandard' || (p.customMapStyle && p.customMapStyle.length)) return 'simple';
  return 'standard';
}

function boundsOf(r: Region): L.LatLngBounds {
  return L.latLngBounds(
    [r.latitude - r.latitudeDelta / 2, r.longitude - r.longitudeDelta / 2],
    [r.latitude + r.latitudeDelta / 2, r.longitude + r.longitudeDelta / 2],
  );
}

function regionOf(map: L.Map): Region {
  const b = map.getBounds();
  const c = map.getCenter();
  return { latitude: c.lat, longitude: c.lng, latitudeDelta: b.getNorth() - b.getSouth(), longitudeDelta: b.getEast() - b.getWest() };
}

export function MapView(props: MapViewProps) {
  const { style, initialRegion, region, scrollEnabled = true, zoomEnabled = true, onRegionChangeComplete, onPress, children } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const tiles = useRef<L.TileLayer | null>(null);
  const lastEmitted = useRef<Region | null>(null);
  const kind = tileKind(props);

  useEffect(() => {
    if (!ref.current) return;
    const m = L.map(ref.current, {
      zoomControl: false,
      dragging: scrollEnabled,
      scrollWheelZoom: zoomEnabled,
      touchZoom: zoomEnabled,
      doubleClickZoom: zoomEnabled,
      boxZoom: false,
      attributionControl: true,
    });
    const r = initialRegion ?? region ?? { latitude: -27.3671, longitude: -55.896, latitudeDelta: 0.02, longitudeDelta: 0.02 };
    m.fitBounds(boundsOf(r), { animate: false });
    if (zoomEnabled) L.control.zoom({ position: 'bottomright' }).addTo(m);
    setMap(m);
    return () => {
      m.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Capa de mapa según el estilo elegido.
  useEffect(() => {
    if (!map) return;
    tiles.current?.remove();
    const t = TILES[kind];
    tiles.current = L.tileLayer(t.url, { attribution: t.attribution, maxZoom: t.maxZoom, maxNativeZoom: (t as { maxNativeZoom?: number }).maxNativeZoom, className: (t as { className?: string }).className }).addTo(map);
    // Que no se pueda acercar más de lo que el mapa tiene (si no, queda en blanco o con el cartel de Esri).
    map.setMaxZoom(t.maxZoom);
  }, [map, kind]);

  // Avisar cuando el usuario mueve el mapa.
  useEffect(() => {
    if (!map) return;
    const onMove = () => {
      const r = regionOf(map);
      lastEmitted.current = r;
      onRegionChangeComplete?.(r);
    };
    const onClick = (e: L.LeafletMouseEvent) => onPress?.({ nativeEvent: { coordinate: { latitude: e.latlng.lat, longitude: e.latlng.lng } } });
    map.on('moveend', onMove);
    map.on('click', onClick);
    return () => {
      map.off('moveend', onMove);
      map.off('click', onClick);
    };
  }, [map, onRegionChangeComplete, onPress]);

  // Si la pantalla cambia la región (por ejemplo, centrar en mi ubicación), seguirla.
  useEffect(() => {
    if (!map || !region) return;
    const last = lastEmitted.current;
    if (last && Math.abs(last.latitude - region.latitude) < 1e-6 && Math.abs(last.longitude - region.longitude) < 1e-6) return;
    map.fitBounds(boundsOf(region), { animate: false });
  }, [map, region]);

  // El contenedor puede cambiar de tamaño (ventana, pestaña): avisarle a Leaflet.
  useEffect(() => {
    if (!map || !ref.current) return;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [map]);

  return (
    <View style={[StyleSheet.absoluteFill, style]}>
      <div ref={ref} style={{ width: '100%', height: '100%', background: '#E3E7DF' }} />
      <MapCtx.Provider value={map}>{map ? children : null}</MapCtx.Provider>
    </View>
  );
}

export type MarkerProps = {
  coordinate: LatLng;
  pinColor?: string;
  title?: string;
  description?: string;
  anchor?: { x: number; y: number };
  tracksViewChanges?: boolean;
  zIndex?: number;
  onPress?: () => void;
  onCalloutPress?: () => void;
  /** Se puede agarrar con el mouse (o el dedo) y moverlo. Solo para marcadores con dibujo propio. */
  draggable?: boolean;
  onDrag?: (e: { nativeEvent: { coordinate: LatLng } }) => void;
  onDragEnd?: (e: { nativeEvent: { coordinate: LatLng } }) => void;
  children?: React.ReactNode;
};

export function Marker({ coordinate, pinColor = '#B3261E', title, description, zIndex, onPress, onCalloutPress, draggable, onDrag, onDragEnd, children }: MarkerProps) {
  const map = useContext(MapCtx);
  const [el, setEl] = useState<HTMLElement | null>(null);
  const layer = useRef<L.Layer | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const hasChildren = !!children;
  // Siempre la última versión de cada función, aunque el marcador no se vuelva a crear.
  const drag = useRef({ onDrag, onDragEnd });
  drag.current = { onDrag, onDragEnd };
  const callout = useRef(onCalloutPress);
  callout.current = onCalloutPress;

  useEffect(() => {
    if (!map) return;
    if (hasChildren) {
      const icon = L.divIcon({ className: 'lamies-marker', html: '<div></div>', iconSize: undefined });
      // Los que no se tocan (como el punto de "estás acá") dejan pasar los toques al mapa.
      const mk = L.marker([coordinate.latitude, coordinate.longitude], { icon, interactive: !!onPress || !!draggable, draggable: !!draggable, zIndexOffset: zIndex ?? 0 }).addTo(map);
      layer.current = mk;
      markerRef.current = mk;
      const root = mk.getElement()?.firstElementChild as HTMLElement | null;
      if (root) root.style.cssText = `transform:translate(-50%,-50%);display:inline-block${onPress || draggable ? '' : ';pointer-events:none'}${draggable ? ';cursor:grab' : ''}`;
      setEl(root);
      mk.on('click', () => onPress?.());
      if (draggable) {
        const at = () => { const p = mk.getLatLng(); return { nativeEvent: { coordinate: { latitude: p.lat, longitude: p.lng } } }; };
        mk.on('drag', () => drag.current.onDrag?.(at()));
        mk.on('dragend', () => drag.current.onDragEnd?.(at()));
      }
    } else {
      const c = L.circleMarker([coordinate.latitude, coordinate.longitude], { radius: 9, color: '#FFFFFF', weight: 2, fillColor: pinColor, fillOpacity: 1 }).addTo(map);
      layer.current = c;
      if (title) {
        // Se arma con nodos y texto (no con HTML): un nombre con "<" no puede meter código en la página.
        const box = document.createElement('div');
        const strong = document.createElement('b');
        strong.textContent = title;
        box.appendChild(strong);
        if (description) {
          box.appendChild(document.createElement('br'));
          box.appendChild(document.createTextNode(description));
        }
        if (onCalloutPress) {
          box.appendChild(document.createElement('br'));
          const more = document.createElement('span');
          more.textContent = tx('Ver ficha');
          more.style.cssText = 'color:#1F6B45;font-weight:700;cursor:pointer';
          more.addEventListener('click', () => callout.current?.());
          box.appendChild(more);
        }
        c.bindPopup(box);
      }
      c.on('click', () => onPress?.());
    }
    return () => {
      layer.current?.remove();
      layer.current = null;
      markerRef.current = null;
    };
    // Los marcadores con dibujo propio se mueven sin volver a crearse (más abajo); los demás se rehacen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, hasChildren ? 0 : coordinate.latitude, hasChildren ? 0 : coordinate.longitude, pinColor, title, description, hasChildren, draggable]);

  useEffect(() => {
    markerRef.current?.setLatLng([coordinate.latitude, coordinate.longitude]);
  }, [coordinate.latitude, coordinate.longitude]);

  return el && children ? createPortal(<>{children}</>, el) : null;
}

export type PolylineProps = {
  coordinates: LatLng[];
  strokeColor?: string;
  strokeWidth?: number;
  lineCap?: string;
  lineJoin?: string;
  tappable?: boolean;
  lineDashPattern?: number[];
  onPress?: () => void;
};

export function Polyline({ coordinates, strokeColor = '#1F6B45', strokeWidth = 4, lineDashPattern, onPress }: PolylineProps) {
  const map = useContext(MapCtx);
  const points = useMemo(() => coordinates.map((c) => [c.latitude, c.longitude] as [number, number]), [coordinates]);
  useEffect(() => {
    if (!map || points.length < 2) return;
    const line = L.polyline(points, { color: strokeColor, weight: strokeWidth, lineCap: 'round', interactive: !!onPress, dashArray: lineDashPattern?.join(' ') }).addTo(map);
    if (onPress) line.on('click', (e) => { L.DomEvent.stopPropagation(e); onPress(); });
    return () => {
      line.remove();
    };
  }, [map, points, strokeColor, strokeWidth, onPress, lineDashPattern?.join(' ')]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export type PolygonProps = {
  coordinates: LatLng[];
  strokeColor?: string;
  fillColor?: string;
  strokeWidth?: number;
  tappable?: boolean;
  onPress?: () => void;
};

export function Polygon({ coordinates, strokeColor = '#1F6B45', fillColor = 'rgba(47,143,91,0.15)', strokeWidth = 2, onPress }: PolygonProps) {
  const map = useContext(MapCtx);
  const points = useMemo(() => coordinates.map((c) => [c.latitude, c.longitude] as [number, number]), [coordinates]);
  useEffect(() => {
    if (!map || points.length < 3) return;
    const m = /rgba?\(([^)]+)\)/.exec(fillColor);
    const parts = m ? m[1].split(',').map((x) => x.trim()) : null;
    const fill = parts ? `rgb(${parts.slice(0, 3).join(',')})` : fillColor;
    const opacity = parts && parts[3] != null ? Number(parts[3]) : 0.2;
    const poly = L.polygon(points, { color: strokeColor, weight: strokeWidth, fillColor: fill, fillOpacity: opacity, interactive: !!onPress }).addTo(map);
    if (onPress) poly.on('click', (e) => { L.DomEvent.stopPropagation(e); onPress(); });
    return () => {
      poly.remove();
    };
  }, [map, points, strokeColor, fillColor, strokeWidth, onPress]);
  return null;
}

export type CircleProps = { center: LatLng; radius: number; strokeColor?: string; fillColor?: string; strokeWidth?: number };

export function Circle({ center, radius, strokeColor = '#FFFFFF', fillColor = '#6B7280', strokeWidth = 1 }: CircleProps) {
  const map = useContext(MapCtx);
  useEffect(() => {
    if (!map) return;
    const c = L.circle([center.latitude, center.longitude], { radius, color: strokeColor, weight: strokeWidth, fillColor, fillOpacity: 0.9, interactive: false }).addTo(map);
    return () => {
      c.remove();
    };
  }, [map, center.latitude, center.longitude, radius, strokeColor, fillColor, strokeWidth]);
  return null;
}
