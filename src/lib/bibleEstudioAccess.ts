// Quién ve la Biblia de estudio La Mies (por colores).
// Desde el 19 de diciembre de 2026 está abierta a todas las iglesias; cada iglesia la prende o la apaga con la función 'biblia_estudio'.
import { useFeatures } from './useFeatures';

export const STUDY_PREVIEW = false;

/** ¿Esta persona ve la Biblia de estudio? */
export function useStudyBible(): boolean {
  const { on } = useFeatures();
  return on('biblia_estudio');
}
