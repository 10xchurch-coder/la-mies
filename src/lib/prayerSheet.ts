// Hoja de oración para imprimir. La base trae los pedidos que ya tienen una semana (y no fueron respondidos),
// los ministerios y las provincias del país de la iglesia. La iglesia cambia lo que quiera: eso queda en `config`.
import { supabase } from './supabase';
import { tx } from './i18n';

export type PrayerCat = 'salud' | 'salvacion' | 'otro';
export const PRAYER_CATS: PrayerCat[] = ['salud', 'salvacion', 'otro'];
export const CAT_LABEL: Record<PrayerCat, string> = {
  get salud() { return tx('Salud'); }, get salvacion() { return tx('Salvación'); }, get otro() { return tx('Otros pedidos'); },
};

export type SheetRequest = { id: string; body: string; category: PrayerCat; author: string | null; created_at: string };
export type SheetData = {
  church: string; country: string; city: string | null; token: string | null; updated_at: string;
  config: SheetConfig; requests: SheetRequest[]; ministries: { id: string; name: string }[]; regions: { name: string; flag: string | null }[];
};
export type SheetExtra = { id: string; category: PrayerCat; body: string; author?: string | null };
export type SheetConfig = {
  title?: string; intro?: string; closing?: string;
  showNames?: boolean;
  hidden?: string[];
  edits?: Record<string, { body?: string; category?: PrayerCat; author?: string | null }>;
  extra?: SheetExtra[];
  showMinistries?: boolean; hiddenMinistries?: string[]; extraMinistries?: string[];
  showCountries?: boolean; hiddenCountries?: string[];
  showRegions?: boolean; hiddenRegions?: string[];
};

/** Los países donde se habla español (bandera: flagcdn, por el código del país). */
export const SPANISH_COUNTRIES: { code: string; name: string }[] = [
  { code: 'ar', name: 'Argentina' }, { code: 'bo', name: 'Bolivia' }, { code: 'cl', name: 'Chile' }, { code: 'co', name: 'Colombia' },
  { code: 'cr', name: 'Costa Rica' }, { code: 'cu', name: 'Cuba' }, { code: 'ec', name: 'Ecuador' }, { code: 'sv', name: 'El Salvador' },
  { code: 'es', name: 'España' }, { code: 'gt', name: 'Guatemala' }, { code: 'gq', name: 'Guinea Ecuatorial' }, { code: 'hn', name: 'Honduras' },
  { code: 'mx', name: 'México' }, { code: 'ni', name: 'Nicaragua' }, { code: 'pa', name: 'Panamá' }, { code: 'py', name: 'Paraguay' },
  { code: 'pe', name: 'Perú' }, { code: 'pr', name: 'Puerto Rico' }, { code: 'do', name: 'República Dominicana' }, { code: 'uy', name: 'Uruguay' },
  { code: 've', name: 'Venezuela' },
];
export const countryFlag = (code: string) => `https://flagcdn.com/w80/${code.toLowerCase()}.png`;
export const countryName = (code: string) => SPANISH_COUNTRIES.find((c) => c.code === code.toLowerCase())?.name ?? (code.toUpperCase() === 'US' ? 'Estados Unidos' : code.toUpperCase());

/** "Provincia de Misiones" → "Misiones"; "Departamento de Itapúa" → "Itapúa". */
export function regionShort(name: string): string {
  return name.replace(/^(Provincia|Departamento|Región|Estado|Comunidad|Distrito|Municipio|Gobernación) (de la |de los |de las |del |de )?/i, '')
    .replace(/^Región Metropolitana de /i, '') || name;
}

/** Qué palabra usar para las divisiones del país. */
export function regionWord(country: string): string {
  const c = country.toUpperCase();
  if (['MX', 'VE', 'US'].includes(c)) return tx('Los estados');
  if (['PY', 'UY', 'CO', 'GT', 'HN', 'SV', 'NI', 'BO'].includes(c)) return tx('Los departamentos');
  if (c === 'CL') return tx('Las regiones');
  if (c === 'ES') return tx('Las comunidades');
  return tx('Las provincias');
}

export const DEFAULT_INTRO = () => tx('Estos pedidos llegaron a la iglesia hace una semana o más. Sigamos orando juntos.');
export const DEFAULT_CLOSING = () => tx('“Confesaos vuestras ofensas unos a otros, y orad unos por otros, para que seáis sanados. La oración eficaz del justo puede mucho.” Santiago 5:16 (RV1960)');

export type BuiltItem = { key: string; body: string; author: string | null; auto: boolean };
export type BuiltSheet = {
  title: string; intro: string; closing: string; church: string; date: string;
  sections: { cat: PrayerCat; title: string; items: BuiltItem[] }[];
  ministries: string[] | null; countries: { name: string; flag: string }[] | null;
  regionsTitle: string; regions: { name: string; flag: string | null }[] | null;
};

/** Junta lo que trae la base con los cambios de la iglesia: lo que se imprime. */
export function buildSheet(d: SheetData, now = new Date()): BuiltSheet {
  const c = d.config ?? {};
  const hidden = new Set(c.hidden ?? []);
  const showNames = c.showNames !== false;
  const items: (BuiltItem & { cat: PrayerCat })[] = [];
  for (const r of d.requests) {
    if (hidden.has(r.id)) continue;
    const e = c.edits?.[r.id] ?? {};
    items.push({ key: r.id, cat: e.category ?? r.category ?? 'otro', body: (e.body ?? r.body).trim(), author: showNames ? (e.author !== undefined ? e.author : r.author) : null, auto: true });
  }
  for (const x of c.extra ?? []) {
    if (x.body.trim()) items.push({ key: x.id, cat: x.category, body: x.body.trim(), author: showNames ? x.author ?? null : null, auto: false });
  }
  const hm = new Set(c.hiddenMinistries ?? []);
  const hc = new Set(c.hiddenCountries ?? []);
  const hr = new Set(c.hiddenRegions ?? []);
  return {
    title: c.title?.trim() || tx('Pedidos de oración'),
    intro: c.intro ?? DEFAULT_INTRO(),
    closing: c.closing ?? DEFAULT_CLOSING(),
    church: d.church,
    date: now.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }),
    sections: PRAYER_CATS.map((cat) => ({ cat, title: CAT_LABEL[cat], items: items.filter((i) => i.cat === cat) })),
    ministries: c.showMinistries === false ? null : [...d.ministries.filter((m) => !hm.has(m.id)).map((m) => m.name), ...(c.extraMinistries ?? []).filter((m) => m.trim())],
    countries: c.showCountries === false ? null : SPANISH_COUNTRIES.filter((x) => !hc.has(x.code)).map((x) => ({ name: x.name, flag: countryFlag(x.code) })),
    regionsTitle: tx('{word} de {country}', { word: regionWord(d.country), country: countryName(d.country) }),
    regions: c.showRegions === false || !d.regions.length ? null : d.regions.filter((r) => !hr.has(r.name)).map((r) => ({ name: regionShort(r.name), flag: r.flag })),
  };
}

export async function loadSheet(token?: string): Promise<SheetData | null> {
  const { data, error } = await supabase.rpc('prayer_sheet_data', token ? { p_token: token } : {});
  if (error) throw error;
  return (data as SheetData | null) ?? null;
}
export async function saveSheet(config: SheetConfig): Promise<void> {
  const { error } = await supabase.rpc('prayer_sheet_save', { p_config: config });
  if (error) throw error;
}
export async function newSheetLink(): Promise<string> {
  const { data, error } = await supabase.rpc('prayer_sheet_new_link');
  if (error) throw error;
  return data as string;
}
