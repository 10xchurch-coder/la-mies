// Versículo al abrir: la primera vez que alguien abre la app cada día, lo primero que ve es el versículo
// del día a pantalla completa. Se guarda en el teléfono el día en que ya se mostró.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isoDate } from './format';

const KEY = 'lamies.versiculoAlAbrir';

/** true si hoy todavía no se mostró (y lo marca como mostrado). */
export async function claimMorningVerse(): Promise<boolean> {
  const today = isoDate(new Date());
  try {
    if ((await AsyncStorage.getItem(KEY)) === today) return false;
    await AsyncStorage.setItem(KEY, today);
    return true;
  } catch {
    return false;
  }
}
