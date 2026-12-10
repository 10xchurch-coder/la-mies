// Quién ve la Biblia de estudio por colores.
// Por ahora está en vista previa: solo la ve el dueño de la red (el pastor Benjamin), para revisarla antes de abrirla a todos.
// Para abrirla: poner STUDY_PREVIEW en false y sumar la función 'biblia_estudio' en lib/features.ts (así cada iglesia la prende o apaga).
import { useCentralRole } from './centralData';

export const STUDY_PREVIEW = true;

/** ¿Esta persona ve la Biblia de estudio? */
export function useStudyBible(): boolean {
  const role = useCentralRole();
  return STUDY_PREVIEW ? role === 'owner' : true;
}
