import { test } from 'node:test';
import assert from 'node:assert/strict';
import { medidasEn, parseNumber, cuantoEs } from '../src/lib/medidas';

test('números con letras', () => {
  assert.equal(parseNumber('trescientos'), 300);
  assert.equal(parseNumber('ciento veinte'), 120);
  assert.equal(parseNumber('dos mil'), 2000);
  assert.equal(parseNumber('veinticinco'), 25);
});

test('el arca: trescientos codos', () => {
  const t = 'La longitud del arca será de trescientos codos, de cincuenta codos su anchura, y de treinta codos su altura.';
  const m = medidasEn(t).filter((x) => x.medida);
  assert.equal(m.length, 3);
  assert.equal(m[0].medida!.n, 300);
  assert.equal(cuantoEs(m[0].medida!.def, 300), '≈ 135 metros');
  assert.equal(medidasEn(t).map((x) => x.text).join(''), t);
});

test('palabras que significan otra cosa necesitan número', () => {
  assert.equal(medidasEn('vestiduras blancas').filter((x) => x.medida).length, 0);
  assert.equal(medidasEn('echó dos blancas').filter((x) => x.medida).length, 1);
  assert.equal(medidasEn('desde la hora sexta hubo tinieblas').filter((x) => x.medida)[0].medida!.def.id, 'sexta');
});
