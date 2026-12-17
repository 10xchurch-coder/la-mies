// Versículo al abrir: la primera vez que alguien abre la app cada día, lo primero que ve es el versículo
// del día a pantalla completa. Se guarda en el teléfono el día en que ya se mostró.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isoDate } from './format';

const KEY = 'lamies.versiculoAlAbrir';

/** ¿Hoy ya se mostró en este teléfono? (No pregunta nada a la base.) */
export async function morningVerseShown(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEY)) === isoDate(new Date());
  } catch {
    return true; // sin dónde guardarlo, mejor no abrirlo en cada vuelta a la app
  }
}

/** Anota que hoy ya se mostró. */
export async function markMorningVerseShown(): Promise<void> {
  try { await AsyncStorage.setItem(KEY, isoDate(new Date())); } catch { /* sin almacenamiento */ }
}
