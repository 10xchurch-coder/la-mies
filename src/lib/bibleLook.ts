// Cómo se ve la Biblia al leer: letras, colores de fondo, espacio entre líneas y colores para resaltar.
// Sin nada de la app, para poder probarse sola.
import { tx } from './i18n';
export type BibleFontId = 'sistema' | 'lora' | 'merriweather' | 'literata' | 'garamond' | 'noto' | 'opensans' | 'atkinson';
export type BibleFont = { id: BibleFontId; label: string; hint: string; regular?: string; bold?: string; scale: number };

/** Las letras para elegir. "scale" empareja el tamaño (algunas letras se ven más chicas que otras). */
export const BIBLE_FONTS: BibleFont[] = [
  { id: 'sistema', get label() { return tx('Del teléfono'); }, get hint() { return tx('La letra de siempre'); }, scale: 1 },
  { id: 'lora', get label() { return tx('Lora'); }, get hint() { return tx('De libro, cálida'); }, regular: 'Lora_400Regular', bold: 'Lora_700Bold', scale: 1 },
  { id: 'merriweather', get label() { return tx('Merriweather'); }, get hint() { return tx('De libro, firme'); }, regular: 'Merriweather_400Regular', bold: 'Merriweather_700Bold', scale: 0.94 },
  { id: 'literata', get label() { return tx('Literata'); }, get hint() { return tx('De libro, suave'); }, regular: 'Literata_400Regular', bold: 'Literata_700Bold', scale: 1 },
  { id: 'garamond', get label() { return tx('Garamond'); }, get hint() { return tx('Clásica, de Biblia antigua'); }, regular: 'EBGaramond_400Regular', bold: 'EBGaramond_700Bold', scale: 1.12 },
  { id: 'noto', get label() { return tx('Noto Serif'); }, get hint() { return tx('De libro, clara'); }, regular: 'NotoSerif_400Regular', bold: 'NotoSerif_700Bold', scale: 0.97 },
  { id: 'opensans', get label() { return tx('Open Sans'); }, get hint() { return tx('Simple y moderna'); }, regular: 'OpenSans_400Regular', bold: 'OpenSans_700Bold', scale: 0.98 },
  { id: 'atkinson', get label() { return tx('Atkinson'); }, get hint() { return tx('Fácil de leer con poca vista'); }, regular: 'AtkinsonHyperlegible_400Regular', bold: 'AtkinsonHyperlegible_700Bold', scale: 1.02 },
];
export const fontOf = (id: string | undefined): BibleFont => BIBLE_FONTS.find((f) => f.id === id) ?? BIBLE_FONTS[0];

export type BibleThemeId = 'auto' | 'blanco' | 'crema' | 'sepia' | 'grisclaro' | 'gris' | 'grisoscuro' | 'azul' | 'negro';
export type BibleTheme = { id: BibleThemeId; label: string; bg: string; text: string; muted: string; accent: string; line: string; dark: boolean };

/** Los fondos para elegir. "auto" usa los colores de la app (claro u oscuro según el teléfono). */
export const BIBLE_THEMES: BibleTheme[] = [
  { id: 'blanco', get label() { return tx('Blanco'); }, bg: '#FFFFFF', text: '#1B1F1C', muted: '#6B716C', accent: '#2F5FA8', line: '#E3E6E1', dark: false },
  { id: 'crema', get label() { return tx('Crema'); }, bg: '#FBF6EA', text: '#2A2620', muted: '#7A7264', accent: '#8A5A1C', line: '#E9DFC9', dark: false },
  { id: 'sepia', get label() { return tx('Amarillento'); }, bg: '#F1E4C6', text: '#3A2E1C', muted: '#7B6B4E', accent: '#8A4B14', line: '#DCCBA3', dark: false },
  { id: 'grisclaro', get label() { return tx('Gris claro'); }, bg: '#EEF0F1', text: '#1E2224', muted: '#646B70', accent: '#2F5FA8', line: '#D8DCDF', dark: false },
  { id: 'gris', get label() { return tx('Gris'); }, bg: '#5A6066', text: '#F4F5F6', muted: '#C9CED2', accent: '#BFD6FF', line: '#737A81', dark: true },
  { id: 'grisoscuro', get label() { return tx('Gris oscuro'); }, bg: '#2B2F33', text: '#ECEEF0', muted: '#A6ADB3', accent: '#A9C7FF', line: '#41474D', dark: true },
  { id: 'azul', get label() { return tx('Azul noche'); }, bg: '#14213A', text: '#E7ECF6', muted: '#9AA9C4', accent: '#A9C7FF', line: '#27375A', dark: true },
  { id: 'negro', get label() { return tx('Negro'); }, bg: '#000000', text: '#E6E6E6', muted: '#9A9A9A', accent: '#A9C7FF', line: '#262626', dark: true },
];
export const themeOf = (id: string | undefined): BibleTheme | null => BIBLE_THEMES.find((t) => t.id === id) ?? null;

/** Espacio entre líneas: apretado, normal o amplio. */
export const SPACINGS: { id: 'apretado' | 'normal' | 'amplio'; label: string; factor: number }[] = [
  { id: 'apretado', get label() { return tx('Apretado'); }, factor: 1.38 },
  { id: 'normal', get label() { return tx('Normal'); }, factor: 1.62 },
  { id: 'amplio', get label() { return tx('Amplio'); }, factor: 1.95 },
];
export const spacingOf = (id: string | undefined): number => (SPACINGS.find((s) => s.id === id) ?? SPACINGS[1]).factor;

/** Colores para resaltar. Cada uno con su tono para fondo claro y para fondo oscuro. */
export const MARK_COLORS: { id: string; label: string; light: string; dark: string; dot: string }[] = [
  { id: 'amarillo', get label() { return tx('Amarillo'); }, light: '#FFF2A8', dark: '#6B5A00', dot: '#F5D400' },
  { id: 'verde', get label() { return tx('Verde'); }, light: '#CDEFCB', dark: '#1F5B2A', dot: '#4CAF50' },
  { id: 'celeste', get label() { return tx('Celeste'); }, light: '#CDE6FF', dark: '#1B4A7A', dot: '#3F9BF0' },
  { id: 'rosa', get label() { return tx('Rosa'); }, light: '#FFD3E2', dark: '#7A2447', dot: '#EC5E93' },
  { id: 'naranja', get label() { return tx('Naranja'); }, light: '#FFDDB8', dark: '#7A4410', dot: '#F28C28' },
  { id: 'violeta', get label() { return tx('Violeta'); }, light: '#E3D4FF', dark: '#4A2E86', dot: '#8E63E6' },
];
/** Un color elegido libremente se guarda como "#rrggbb". */
export const isCustomColor = (color: string | null | undefined): boolean => !!color && /^#[0-9a-f]{6}$/.test(color);
/** Mezcla un color con blanco (claro) o negro (oscuro) para que el texto se siga leyendo encima. */
export function blend(hex: string, toward: number, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (toward - v) * amount));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
}
export const markBg = (color: string | null | undefined, dark: boolean): string | undefined => {
  if (color && isCustomColor(color)) return dark ? blend(color, 0, 0.55) : blend(color, 255, 0.6);
  const c = MARK_COLORS.find((m) => m.id === color);
  return c ? (dark ? c.dark : c.light) : undefined;
};
/** Cómo se ve un versículo marcado: con fondo de color (resaltado) o con línea y letra de color (subrayado). */
export const markStyle = (m: { color: string | null; underline?: boolean } | null | undefined, dark: boolean): { backgroundColor?: string; color?: string; textDecorationLine?: 'underline'; textDecorationColor?: string } | null => {
  if (!m?.color) return null;
  if (m.underline) {
    const dot = markDot(m.color);
    if (!dot) return null;
    // La letra va del mismo color (más oscura en fondo claro) para que se note también en Android, donde la línea sale del color de la letra.
    const ink = dark ? blend(dot, 255, 0.25) : blend(dot, 0, 0.35);
    return { color: ink, textDecorationLine: 'underline', textDecorationColor: dot };
  }
  const bg = markBg(m.color, dark);
  return bg ? { backgroundColor: bg } : null;
};
/** El punto de color que se muestra en listas (marcas guardadas, selector). */
export const markDot = (color: string | null | undefined): string | undefined =>
  color && isCustomColor(color) ? color : MARK_COLORS.find((m) => m.id === color)?.dot;

/** Paleta para "Elegir otro color": 6 filas de tonos, de claro a fuerte. */
export const PICKER_COLORS: string[] = [
  '#ffcdd2', '#f8bbd0', '#e1bee7', '#d1c4e9', '#c5cae9', '#bbdefb', '#b2ebf2', '#b2dfdb', '#c8e6c9', '#f0f4c3', '#ffecb3', '#ffe0b2',
  '#ef9a9a', '#f48fb1', '#ce93d8', '#b39ddb', '#9fa8da', '#90caf9', '#80deea', '#80cbc4', '#a5d6a7', '#e6ee9c', '#ffe082', '#ffcc80',
  '#e57373', '#f06292', '#ba68c8', '#9575cd', '#7986cb', '#64b5f6', '#4dd0e1', '#4db6ac', '#81c784', '#dce775', '#ffd54f', '#ffb74d',
  '#ef5350', '#ec407a', '#ab47bc', '#7e57c2', '#5c6bc0', '#42a5f5', '#26c6da', '#26a69a', '#66bb6a', '#d4e157', '#ffca28', '#ffa726',
  '#e53935', '#d81b60', '#8e24aa', '#5e35b1', '#3949ab', '#1e88e5', '#00acc1', '#00897b', '#43a047', '#c0ca33', '#ffb300', '#fb8c00',
  '#bcaaa4', '#a1887f', '#8d6e63', '#b0bec5', '#90a4ae', '#78909c', '#bdbdbd', '#9e9e9e', '#c5e1a5', '#fff59d', '#ffab91', '#ff8a65',
];
