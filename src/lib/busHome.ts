// Cuándo el colectivo "volvió a la iglesia": primero tiene que alejarse (salió a hacer la ruta) y después
// entrar en el terreno de la iglesia. Así no se apaga en el momento de salir.
export const LEFT_AT_M = 500; // más lejos que esto: ya salió a la ruta
export const HOME_AT_M = 120; // más cerca que esto (después de haber salido): llegó a la iglesia

export function metersBetween(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat), dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Con cada punto nuevo: `left` = ya salió a la ruta; `home` = llegó de vuelta a la iglesia (apagar). */
export function homeStep(left: boolean, dist: number): { left: boolean; home: boolean } {
  const nowLeft = left || dist > LEFT_AT_M;
  return { left: nowLeft, home: nowLeft && dist < HOME_AT_M };
}
