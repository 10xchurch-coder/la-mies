// Avisa cuando un correo parece mal escrito ("gmail.comc", "gmial.com", "gmail.com.ar") y propone el correcto.
// Solo propone: la persona decide. Los dominios de Argentina que sí existen (hotmail.com.ar, yahoo.com.ar…) no se tocan.

const KNOWN = [
  'gmail.com', 'hotmail.com', 'hotmail.com.ar', 'outlook.com', 'outlook.com.ar', 'outlook.es', 'yahoo.com', 'yahoo.com.ar',
  'yahoo.es', 'live.com', 'live.com.ar', 'icloud.com', 'me.com', 'msn.com', 'protonmail.com', 'proton.me', 'fibertel.com.ar',
  'arnet.com.ar', 'speedy.com.ar',
];
// Errores que no salen por parecido (o que se parecen a otro dominio que sí existe).
const FIX: Record<string, string> = {
  'gmail.com.ar': 'gmail.com', 'gmail.ar': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.cm': 'gmail.com',
  'gmail.om': 'gmail.com', 'gmail.es': 'gmail.com', 'gamil.com': 'gmail.com', 'gmial.com': 'gmail.com', 'gnail.com': 'gmail.com',
  'hotmail.co': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmial.com': 'hotmail.com',
  'icloud.com.ar': 'icloud.com', 'outlok.com': 'outlook.com',
};

function lev(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

/** El correo corregido si el que escribió parece tener un error, o null si está bien (o no sabemos). */
export function suggestEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase().replace(/\s+/g, '');
  const at = email.lastIndexOf('@');
  if (at < 1 || at === email.length - 1) return null;
  const user = email.slice(0, at);
  let dom = email.slice(at + 1).replace(/\.+$/, '').replace(/,/g, '.');
  if (KNOWN.includes(dom)) return dom === email.slice(at + 1) ? null : `${user}@${dom}`;
  if (FIX[dom]) return `${user}@${FIX[dom]}`;
  // "gmail.comc", "gmail.com2": algo de más después de un dominio conocido.
  const head = KNOWN.find((k) => dom.startsWith(k) && dom.length - k.length <= 2 && !KNOWN.includes(dom));
  if (head) return `${user}@${head}`;
  // Una o dos letras cambiadas en un dominio conocido.
  let best: string | null = null; let bestD = 3;
  for (const k of KNOWN) {
    const d = lev(dom, k);
    if (d < bestD) { bestD = d; best = k; }
  }
  if (best && bestD <= (dom.length >= 8 ? 2 : 1)) { dom = best; return `${user}@${dom}`; }
  return null;
}
