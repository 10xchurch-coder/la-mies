// Para los chicos: la lista de libros y sus descargas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { downloadsFor, kidsBooks, readyFirst, wixImage } from '../src/lib/kidsBooks';
import { featureOfPath } from '../src/lib/features';

test('los libros listos van primero y traen sus cuatro descargas', () => {
  const books = readyFirst(kidsBooks());
  assert.deepEqual(books.filter((b) => b.ready).map((b) => b.id), ['avion', 'verdad', 'tormenta', 'vecino']);
  for (const b of books.filter((x) => x.ready)) {
    assert.deepEqual(b.downloads.map((d) => d.kind), ['libro', 'colorear', 'clase', 'presentacion']);
    for (const d of b.downloads) assert.match(d.url, /^https:\/\/.+\.pdf$/);
    assert.match(b.page ?? '', /^https:\/\/www\.iglesiavictoria\.com\/.+\.html$/);
  }
  assert.ok(books.filter((b) => !b.ready).every((b) => b.downloads.length === 0));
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

test('los 52 libros: del 5 al 52 por trimestre, con su página y su donación', async () => {
  const { kidsQuarters, kidsUpcoming, upcomingPage, donatePage } = await import('../src/lib/kidsSeries');
  const up = kidsUpcoming();
  assert.deepEqual(up.map((u) => u.n), Array.from({ length: 48 }, (_, i) => i + 5));
  const qs = kidsQuarters();
  assert.equal(qs.length, 4);
  for (const u of up) {
    const q = qs[u.quarter - 1];
    assert.ok(u.n >= q.from && u.n <= q.to, `libro ${u.n}`);
  }
  assert.equal(upcomingPage(27), 'https://www.iglesiavictoria.com/libro.html?n=27');
  assert.equal(donatePage(5), 'https://www.iglesiavictoria.com/donar.html?libros=5');
});

test('cada libro que viene tiene su tapa', async () => {
  const { upcomingCover } = await import('../src/lib/kidsSeries');
  const fs = await import('node:fs');
  for (let n = 5; n <= 52; n++) {
    assert.ok(fs.existsSync(`public/abi-y-tito/tapas/${n}-s.jpg`), `tapa ${n}`);
    assert.ok(fs.existsSync(`public/abi-y-tito/tapas/${n}.jpg`), `tapa grande ${n}`);
  }
  assert.equal(upcomingCover(7, true), 'https://10xchurch-coder.github.io/la-mies/abi-y-tito/tapas/7-s.jpg');
});
