import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestEmail } from '../src/lib/emailTypo';

test('correos mal escritos: propone el bueno', () => {
  assert.equal(suggestEmail('ana@gmail.comc'), 'ana@gmail.com');
  assert.equal(suggestEmail('ana@gmail.com.ar'), 'ana@gmail.com');
  assert.equal(suggestEmail('ana@gmial.com'), 'ana@gmail.com');
  assert.equal(suggestEmail('ana@hotmial.com'), 'ana@hotmail.com');
  assert.equal(suggestEmail('ana@gmail.con'), 'ana@gmail.com');
  assert.equal(suggestEmail('Ana@Gmail.com.'), 'ana@gmail.com');
  assert.equal(suggestEmail('ana@yahooo.com.ar'), 'ana@yahoo.com.ar');
});

test('correos bien escritos o desconocidos: no dice nada', () => {
  assert.equal(suggestEmail('ana@gmail.com'), null);
  assert.equal(suggestEmail('ana@hotmail.com.ar'), null);
  assert.equal(suggestEmail('ana@yahoo.com.ar'), null);
  assert.equal(suggestEmail('pastor@iglesiavictoria.com'), null);
  assert.equal(suggestEmail('ana@'), null);
  assert.equal(suggestEmail('ana'), null);
});
