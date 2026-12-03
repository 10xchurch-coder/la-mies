// Antes de mandar la foto de un recibo o del banco a leer con inteligencia artificial, se pide permiso una vez.
// Apple pide avisar y pedir permiso antes de compartir datos con un servicio de IA de otra empresa.
import { Alert, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { tx } from './i18n';

const KEY = 'lamies.ia_fotos_ok';

export async function aiPhotoConsent(): Promise<boolean> {
  try { if ((await AsyncStorage.getItem(KEY)) === 'si') return true; } catch { /* sigue y pregunta */ }
  const title = tx('¿Leer la foto automáticamente?');
  const text = tx('Para completar el monto, el comercio y la fecha, la foto se envía a Claude, un servicio de inteligencia artificial de la empresa Anthropic. Solo se usa para leer esta foto y no se usa para entrenar su inteligencia artificial. Si preferís, escribís los datos a mano.');
  let yes: boolean;
  if (Platform.OS === 'web') {
    yes = typeof window !== 'undefined' && window.confirm(`${title}\n\n${text}`);
  } else {
    yes = await new Promise<boolean>((resolve) => Alert.alert(title, text, [
      { text: tx('No, lo escribo yo'), style: 'cancel', onPress: () => resolve(false) },
      { text: tx('Sí, leerla'), onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }));
  }
  if (yes) { try { await AsyncStorage.setItem(KEY, 'si'); } catch { /* no pasa nada */ } }
  return yes;
}
