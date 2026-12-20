// Lo que la Biblia recuerda en el teléfono: dónde quedó la persona y cómo le gusta leer (letra, tamaño, fondo, espacio).
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'lamies.biblia';

export type BiblePrefs = { version?: string; book: number; chapter: number; size: number; font?: string; theme?: string; spacing?: string;
  /** La segunda versión para leer dos a la vez (id de VERSIONS). Si falta, no se compara. */
  compare?: string;
  /** En el teléfono: true para ver las dos versiones en dos columnas en vez de una debajo de la otra. */
  compareCols?: boolean;
  /** true: cada versículo empieza en su renglón. Si falta, el texto corre seguido como en un libro. */
  byLine?: boolean;
  /** Tablets: la hoja de notas abierta al lado de la Biblia. */
  notesSide?: boolean;
  /** La hoja de notas a la izquierda (si falta, a la derecha). */
  notesLeft?: boolean;
  /** Tablets: dos páginas, este capítulo y el siguiente. */
  twoPages?: boolean;
  /** La Biblia y el comentario, uno al lado del otro (en el teléfono, el comentario abajo). */
  commentSide?: boolean;

  /** false: leer sin los colores de la Biblia de estudio. Si falta, se muestran (a quien la tiene). */
  study?: boolean };
export const DEFAULT_PREFS: BiblePrefs = { book: 42, chapter: 1, size: 19 };
export const SIZES = [14, 15, 17, 19, 22, 26, 30];

export async function loadBiblePrefs(): Promise<BiblePrefs> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<BiblePrefs>;
    return {
      version: typeof p.version === 'string' ? p.version : undefined,
      book: Number.isInteger(p.book) && p.book! >= 0 && p.book! < 66 ? p.book! : DEFAULT_PREFS.book,
      chapter: Number.isInteger(p.chapter) && p.chapter! >= 1 ? p.chapter! : 1,
      size: typeof p.size === 'number' && SIZES.includes(p.size) ? p.size : DEFAULT_PREFS.size,
      font: typeof p.font === 'string' ? p.font : undefined,
      theme: typeof p.theme === 'string' ? p.theme : undefined,
      spacing: typeof p.spacing === 'string' ? p.spacing : undefined,
      compare: typeof p.compare === 'string' && p.compare ? p.compare : undefined,
      compareCols: p.compareCols === true ? true : undefined,
      byLine: p.byLine === true ? true : undefined,
      notesSide: p.notesSide === true ? true : undefined,
      notesLeft: p.notesLeft === true ? true : undefined,
      twoPages: p.twoPages === true ? true : undefined,
      commentSide: p.commentSide === true ? true : undefined,
      study: p.study === false ? false : undefined,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function saveBiblePrefs(p: BiblePrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // Si no se puede guardar, la Biblia sigue andando; solo no recuerda dónde quedó.
  }
}
