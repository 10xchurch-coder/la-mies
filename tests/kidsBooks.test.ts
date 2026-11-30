// Para los chicos: la lista de libros y sus descargas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { downloadsFor, kidsBooks, readyFirst, wixImage } from '../src/lib/kidsBooks';
import { featureOfPath } from '../src/lib/features';

test('el primer libro está listo y trae sus cuatro descargas', () => {
  const books = readyFirst(kidsBooks());
  assert.equal(books[0].id, 'barrilete');
  assert.ok(books[0].ready);
  assert.deepEqual(books[0].downloads.map((d) => d.kind), ['libro', 'colorear', 'clase', 'presentacion']);
  for (const d of books[0].downloads) assert.match(d.url, /^https:\/\/.+\.pdf$/);
  assert.ok(books.slice(1).every((b) => !b.ready && b.downloads.length === 0));
});

test('la familia ve lo de la casa; el maestro ve todo', () => {
  const b = kidsBooks()[0];
  assert.deepEqual(downloadsFor(b, false).map((d) => d.kind), ['libro', 'colorear']);
  assert.equal(downloadsFor(b, true).length, 4);
});

test('las tapas se piden al tamaño justo', () => {
  assert.equal(wixImage('abc~mv2.png', 500, 500), 'https://static.wixstatic.com/media/abc~mv2.png/v1/fill/w_500,h_500,al_c,q_80,enc_auto/tapa.png');
});

test('la pantalla tiene su interruptor', () => {
  assert.equal(featureOfPath('/chicos'), 'chicos');
});
