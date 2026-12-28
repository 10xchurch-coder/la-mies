// Cuenta regresiva del plan de lectura en la pantalla bloqueada.
// iPhone: tarjeta de "Actividad en vivo" (expo-live-activity, con cambios en patches/). Android: aviso con reloj
// que cuenta hacia atrás (módulo propio modules/plan-countdown). En teléfonos con la app vieja, los módulos no
// están y todo esto no hace nada: queda el aviso común.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

type IOSLive = {
  startActivity(state: Record<string, unknown>, config?: Record<string, unknown>): string;
  endAt(id: string, untilMs: number, imageName: string | null): void;
  endAll(): void;
  count(): number;
  enabled(): boolean;
  pushToStartToken(): string | null;
};
export type CountdownItem = { id: number; at: number; end: number; title: string; body: string; link: string };
type AndroidCountdown = {
  schedule(items: CountdownItem[]): void;
  cancel(id: number): void;
  clear(): void;
  showNow(item: CountdownItem): void;
};

const ios: IOSLive | null = Platform.OS === 'ios' ? requireOptionalNativeModule<IOSLive>('ExpoLiveActivity') : null;
const android: AndroidCountdown | null = Platform.OS === 'android' ? requireOptionalNativeModule<AndroidCountdown>('PlanCountdown') : null;

const safe = <T,>(f: () => T, fallback: T): T => { try { return f(); } catch { return fallback; } };

/** ¿Este teléfono puede mostrar la cuenta regresiva? (Necesita la versión nueva de la app.) */
export const liveSupported = () => (ios ? safe(() => typeof ios.endAt === 'function', false) : !!android);

// ---------- iPhone ----------
export const IOS_ATTRS = {
  backgroundColor: '1F6B45',
  titleColor: 'F2C14E',
  subtitleColor: 'FFFFFFD9',
  progressViewTint: 'F2C14E',
  progressViewLabelColor: 'FFFFFF',
  deepLinkUrl: '/plan-lectura',
  timerType: 'digital',
};

export function iosLiveToken(): string | null {
  return ios ? safe(() => ios.pushToStartToken(), null) : null;
}

export function iosLiveCount(): number {
  return ios ? safe(() => ios.count(), 0) : 0;
}

/** Prende la tarjeta ya y la deja hasta "endMs" (la medianoche), aunque la app no se vuelva a abrir. */
export function iosLiveStart(title: string, subtitle: string, endMs: number): boolean {
  if (!ios || !safe(() => ios.enabled(), false)) return false;
  return safe(() => {
    const id = ios.startActivity({ title, subtitle, progressBar: { date: endMs }, imageName: 'lamies_icono' }, IOS_ATTRS);
    if (!id) return false;
    // Se "termina" enseguida pero se queda visible hasta la medianoche: así se va sola a esa hora.
    ios.endAt(id, endMs, 'lamies_icono');
    return true;
  }, false);
}

export function iosLiveEndAll(): void {
  if (ios) safe(() => ios.endAll(), undefined);
}

// ---------- Android ----------
export function androidSchedule(items: CountdownItem[]): boolean {
  if (!android) return false;
  return safe(() => { android.schedule(items); return true; }, false);
}

export function androidClear(): void {
  if (android) safe(() => android.clear(), undefined);
}
