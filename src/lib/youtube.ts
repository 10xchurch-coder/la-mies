// Videos de YouTube en el modo presentación: se pega el link y la pantalla de salida lo muestra (necesita internet).
// En la lista se guarda como un video con path "youtube:<id>:<segundo de inicio>".
export const YT_PREFIX = 'youtube:';

/** Entiende los links de YouTube: youtu.be/ID, watch?v=ID, shorts/ID, embed/ID, live/ID, y el ?t=1m30s o &t=90. */
export function parseYouTube(link: string): { id: string; start: number } | null {
  const t = (link ?? '').trim();
  if (!t) return null;
  let id: string | null = null;
  const m = t.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/))([\w-]{11})/i);
  if (m) id = m[1];
  else if (/^[\w-]{11}$/.test(t)) id = t;
  if (!id) return null;
  let start = 0;
  const tt = t.match(/[?&#](?:t|start)=([\dhms]+)/i);
  if (tt) {
    const v = tt[1];
    if (/^\d+$/.test(v)) start = Number(v);
    else {
      const h = Number(v.match(/(\d+)h/)?.[1] ?? 0); const mi = Number(v.match(/(\d+)m/)?.[1] ?? 0); const s = Number(v.match(/(\d+)s/)?.[1] ?? 0);
      start = h * 3600 + mi * 60 + s;
    }
  }
  return { id, start };
}

export const ytPath = (id: string, start = 0) => `${YT_PREFIX}${id}:${Math.max(0, Math.round(start))}`;
export const isYouTube = (path: string | null | undefined) => !!path && path.startsWith(YT_PREFIX);

function fromPath(path: string): { id: string; start: number } | null {
  const m = path.match(/^youtube:([\w-]{11}):(\d+)$/);
  return m ? { id: m[1], start: Number(m[2]) } : null;
}

/** El link que va a la pantalla de salida (reproductor de YouTube sin cookies, sin controles, arranca solo). */
export function ytEmbedUrl(path: string): string | null {
  const p = fromPath(path);
  if (!p) return null;
  return `https://www.youtube-nocookie.com/embed/${p.id}?autoplay=1&controls=0&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&iv_load_policy=3&start=${p.start}`;
}

/** Del link de la pantalla saca el id (para la foto de muestra y los controles). */
export function ytFromUrl(url: string): { id: string; start: number } | null {
  const m = url.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})(?:\?.*start=(\d+))?/);
  return m ? { id: m[1], start: Number(m[2] ?? 0) } : null;
}

export const ytThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
