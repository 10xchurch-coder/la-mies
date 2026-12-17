// Cuánto tiempo tiene que quedar abierto el versículo del día para que cuente como leído.
// Unas 3 palabras por segundo (lectura tranquila), nunca menos de 6 ni más de 25 segundos.
export function readSeconds(text: string | null | undefined): number {
  const words = (text ?? '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(6, Math.min(25, Math.round(words / 3)));
}
