// Cuánto tiempo tiene que quedar abierto el versículo del día para que cuente como leído.
// Unas 6 palabras por segundo, nunca menos de 3 ni más de 12 segundos (Dic 2026: la mitad de antes, el pastor lo pidió).
export function readSeconds(text: string | null | undefined): number {
  const words = (text ?? '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(3, Math.min(12, Math.round(words / 6)));
}
