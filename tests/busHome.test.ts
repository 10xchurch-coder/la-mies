import test from 'node:test';
import assert from 'node:assert/strict';
import { homeStep, metersBetween } from '../src/lib/busHome';

test('el colectivo se apaga solo al volver a la iglesia, no al salir', () => {
  let left = false;
  let r = homeStep(left, 30); assert.equal(r.home, false); left = r.left; // saliendo del terreno
  r = homeStep(left, 300); assert.equal(r.home, false); left = r.left;
  r = homeStep(left, 2500); assert.equal(r.home, false); left = r.left; // haciendo la ruta
  assert.equal(left, true);
  r = homeStep(left, 400); assert.equal(r.home, false); left = r.left; // llegando
  r = homeStep(left, 60); assert.equal(r.home, true); // en la iglesia
});

test('distancia en metros', () => {
  const d = metersBetween(-27.3671, -55.8961, -27.3671, -55.8861);
  assert.ok(d > 950 && d < 1050, String(d));
});
