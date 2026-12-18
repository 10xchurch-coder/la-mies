// Cuentas de la iglesia: cuáles son nuevas y en qué orden se muestran (sin nada de la base, para poder probarlo).
type Row = { joined_at?: string | null; deletion_requested_at?: string | null };

/** Días que una cuenta se muestra como "nueva" en Cuentas. */
export const NEW_ACCOUNT_DAYS = 14;

export const isNewAccount = (r: Row, now = Date.now()): boolean =>
  !!r.joined_at && now - new Date(r.joined_at).getTime() < NEW_ACCOUNT_DAYS * 86400000;

/** Orden de Cuentas: primero los que pidieron eliminar su cuenta, después las cuentas nuevas (la más nueva arriba)
 *  y después el resto como venía. */
export function sortAccounts<T extends Row>(list: T[], now = Date.now()): T[] {
  const rank = (r: T) => (r.deletion_requested_at ? 0 : isNewAccount(r, now) ? 1 : 2);
  return list
    .map((r, i) => ({ r, i }))
    .sort((a, b) => rank(a.r) - rank(b.r)
      || (rank(a.r) === 1 ? new Date(b.r.joined_at as string).getTime() - new Date(a.r.joined_at as string).getTime() : 0)
      || a.i - b.i)
    .map((x) => x.r);
}
