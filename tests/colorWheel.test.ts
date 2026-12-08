import test from 'node:test';
import assert from 'node:assert/strict';
import { hexToHsv, hsvToHex } from '../src/lib/colorMath';

test('rueda de colores: de tono/intensidad a color y de vuelta', () => {
  assert.equal(hsvToHex(0, 1, 1), '#ff0000');
  assert.equal(hsvToHex(120, 1, 1), '#00ff00');
  assert.equal(hsvToHex(240, 1, 0.5), '#000080');
  assert.equal(hsvToHex(0, 0, 1), '#ffffff');
  const back = hexToHsv('#3366cc');
  assert.equal(hsvToHex(back.h, back.s, back.v), '#3366cc');
});
