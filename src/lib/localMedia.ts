// Videos grandes guardados en ESTA computadora (no se suben a internet). El depósito de la nube deja hasta 50 MB por archivo;
// un video más grande se guarda en el navegador o en La Mies para la computadora (IndexedDB) y se muestra desde acá.
// Lo pueden ver las ventanas de salida y de escenario abiertas en la misma computadora. En otro aparato no está.
const DB = 'lamies-local-media';
const STORE = 'files';
export const LOCAL_PREFIX = 'local:';
export const LOCAL_URL_PREFIX = 'lamies-local:';

function db(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    if (typeof indexedDB === 'undefined') { fail(new Error('Este aparato no puede guardar videos grandes.')); return; }
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error ?? new Error('IndexedDB'));
  });
}

/** Guarda el archivo y devuelve el "path" que va en la lista ("local:<id>"). */
export async function saveLocalMedia(file: Blob): Promise<string> {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  // Que el navegador no lo borre solo si se llena el disco.
  try { await (navigator as Navigator & { storage?: { persist?: () => Promise<boolean> } }).storage?.persist?.(); } catch { /* no importa */ }
  const d = await db();
  await new Promise<void>((ok, fail) => {
    const tr = d.transaction(STORE, 'readwrite');
    tr.objectStore(STORE).put(file, id);
    tr.oncomplete = () => ok();
    tr.onerror = () => fail(tr.error ?? new Error('No se pudo guardar el video en esta computadora.'));
  });
  return `${LOCAL_PREFIX}${id}`;
}

const urls = new Map<string, string>();
/** Un link para ver el archivo en esta ventana. Null si no está en esta computadora. */
export async function localMediaUrl(pathOrUrl: string): Promise<string | null> {
  // Ojo con el orden: "lamies-local:" también contiene "local:".
  const id = pathOrUrl.startsWith(LOCAL_URL_PREFIX) ? pathOrUrl.slice(LOCAL_URL_PREFIX.length)
    : pathOrUrl.startsWith(LOCAL_PREFIX) ? pathOrUrl.slice(LOCAL_PREFIX.length) : pathOrUrl;
  const hit = urls.get(id);
  if (hit) return hit;
  try {
    const d = await db();
    const blob = await new Promise<Blob | undefined>((ok, fail) => {
      const r = d.transaction(STORE, 'readonly').objectStore(STORE).get(id);
      r.onsuccess = () => ok(r.result as Blob | undefined);
      r.onerror = () => fail(r.error);
    });
    if (!blob) return null;
    const u = URL.createObjectURL(blob);
    urls.set(id, u);
    return u;
  } catch { return null; }
}

export async function removeLocalMedia(path: string): Promise<void> {
  try {
    const d = await db();
    d.transaction(STORE, 'readwrite').objectStore(STORE).delete(path.replace(LOCAL_PREFIX, ''));
  } catch { /* ya no está */ }
}

export const isLocalMedia = (path: string | null | undefined) => !!path && path.startsWith(LOCAL_PREFIX);
