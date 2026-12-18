// De dónde se llegó a una pantalla. Sirve para una sola cosa: al volver a una pestaña desde OTRA pestaña
// (saltar de pestaña en pestaña) no hace falta pedir todo de nuevo; al volver de una pantalla que se abrió
// encima (donde se pudo haber cambiado algo), sí se pide todo.
// Solo las pestañas donde no se cambia nada de lo que muestra Inicio. Quedan afuera a propósito Eventos, Oración
// y Personas: ahí se puede cargar un evento o un pedido urgente, y al volver a Inicio tiene que verse enseguida.
const TABS = new Set(['/', '/mapa', '/t-biblia', '/t-chat', '/yo', '/t-predicas', '/t-crecimiento', '/t-directorio']);
let cur = '';
let prev = '';

/** Anota la dirección en la que está la app (la llama la raíz en cada cambio). */
export function notePath(p: string): void {
  if (p && p !== cur) { prev = cur; cur = p; }
}

/** ¿Llegué a `here` desde otra pestaña? (false si vine de una pantalla abierta encima, o si no se sabe). */
export function cameFromTab(here: string): boolean {
  notePath(here);
  return prev !== here && TABS.has(prev);
}

/** Solo para las pruebas. */
export function resetNavTrail(): void { cur = ''; prev = ''; }
