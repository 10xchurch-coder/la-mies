// Textos de permisos para Apple, en español y exactos (Apple rechaza los textos genéricos en inglés).
// Va último en la lista de plugins para pisar lo que ponen otros módulos.
const { withInfoPlist } = require('expo/config-plugins');

const CAMERA = 'La Mies usa la cámara para sacar la foto de una persona, mandar fotos en el chat y leer el código QR de las entradas en la puerta de un evento.';
const MIC = 'La Mies usa el micrófono solo para grabar los mensajes de voz que mandás en el chat, cuando tocás el botón del micrófono.';
const ALWAYS = 'La Mies usa la ubicación también con la app cerrada o el teléfono bloqueado solo en dos casos: mientras está activa una salida de evangelismo o un viaje del colectivo que vos iniciaste, y si vos prendés "Compartir mi ubicación", para que tu familia y las personas que elijas vean dónde estás. Lo podés pausar o apagar cuando quieras.';
const PHOTOS = 'La Mies usa tus fotos solo cuando elegís una: para la foto de una persona, para mandar fotos en el chat y para guardar fotos de recibos en Finanzas.';
const MOTION = 'La Mies puede usar el movimiento del teléfono para darse cuenta de que vas en un vehículo y cortar sola una salida de evangelismo que quedó prendida.';
const PRECISE = 'La Mies necesita la ubicación exacta para marcar bien de qué lado de la calle pasaste durante una salida de evangelismo.';

module.exports = function withStoreTexts(config) {
  return withInfoPlist(config, (c) => {
    const p = c.modResults;
    p.NSCameraUsageDescription = CAMERA;
    p.NSMicrophoneUsageDescription = MIC;
    p.NSPhotoLibraryUsageDescription = PHOTOS;
    p.NSLocationAlwaysUsageDescription = ALWAYS;
    p.NSMotionUsageDescription = MOTION;
    p.NSLocationTemporaryUsageDescriptionDictionary = { ExpoLocationFullAccuracy: PRECISE };
    // Modos en segundo plano que la app usa de verdad: ubicación (salidas, colectivo, familia) y audio (Biblia, prédicas, radio).
    // 'fetch' lo agrega expo-task-manager pero no se usa, y Apple pide que no se declare lo que no se usa.
    p.UIBackgroundModes = (p.UIBackgroundModes ?? []).filter((m) => m !== 'fetch');
    // Solo para compilaciones de desarrollo: la versión de las tiendas no busca servidores en la red local.
    if (process.env.EAS_BUILD_PROFILE !== 'development') {
      delete p.NSLocalNetworkUsageDescription;
      delete p.NSBonjourServices;
    }
    return c;
  });
};
