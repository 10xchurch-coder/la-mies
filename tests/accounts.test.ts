import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNewAccount, sortAccounts } from '../src/lib/accounts';

const now = new Date('2026-12-20T15:00:00Z').getTime();
const days = (n: number) => new Date(now - n * 86400000).toISOString();

test('cuenta nueva: entró hace menos de 14 días', () => {
  assert.equal(isNewAccount({ joined_at: days(1) }, now), true);
  assert.equal(isNewAccount({ joined_at: days(13.9) }, now), true);
  assert.equal(isNewAccount({ joined_at: days(14.1) }, now), false);
  assert.equal(isNewAccount({ joined_at: null }, now), false);
  assert.equal(isNewAccount({}, now), false);
});

test('orden de Cuentas: pidió eliminar, después las nuevas (la más nueva arriba), después el resto como venía', () => {
  const rows = [
    { id: 'vieja1', joined_at: days(300), deletion_requested_at: null },
    { id: 'nueva-3d', joined_at: days(3), deletion_requested_at: null },
    { id: 'vieja2', joined_at: days(90), deletion_requested_at: null },
    { id: 'pide-borrar', joined_at: days(200), deletion_requested_at: days(1) },
    { id: 'nueva-1d', joined_at: days(1), deletion_requested_at: null },
    { id: 'sin-fecha', deletion_requested_at: null },
  ];
  assert.deepEqual(sortAccounts(rows, now).map((r) => r.id), ['pide-borrar', 'nueva-1d', 'nueva-3d', 'vieja1', 'vieja2', 'sin-fecha']);
});
