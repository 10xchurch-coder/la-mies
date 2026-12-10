import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BOOKS } from '../src/lib/biblePlan';
import { chainNeighbor, chapterStudy, gospelStep, passageEnd, studyBg, studyOfVerses, studyTopics, studyTotals, topicKeys, topicPassages, topicQuestions } from '../src/lib/bibleEstudio';

const rvg = (b: number) => JSON.parse(readFileSync(join(__dirname, '..', 'src', 'data', 'bible', 'rvg', `${String(b).padStart(2, '0')}.json`), 'utf8')) as string[][];

test('la Biblia de estudio: 6 temas del evangelio en orden y 10 para crecer, cada uno con color, ícono y resumen', () => {
  const t = studyTopics();
  assert.deepEqual(t.filter((x) => x.grupo === 'evangelio').map((x) => x.id), ['pecado', 'infierno', 'cruz', 'salvacion', 'seguridad', 'cielo']);
  assert.equal(t.filter((x) => x.grupo === 'crecer').length, 10);
  assert.equal(new Set(t.map((x) => x.color)).size, t.length, 'ningún color repetido');
  assert.equal(new Set(t.map((x) => x.icono)).size, t.length, 'ningún ícono repetido');
  for (const x of t) {
    assert.match(x.color, /^#[0-9A-F]{6}$/i, x.id);
    assert.ok(x.nombre && x.corto && x.en && x.icono && x.resumen.length > 40, x.id);
    assert.ok(topicKeys(x.id).length >= 5, `${x.id} tiene lo esencial`);
    assert.match(studyBg(x.color, false), /^#[0-9a-f]{6}$/i);
  }
  assert.equal(gospelStep('pecado'), 1);
  assert.equal(gospelStep('cielo'), 6);
  assert.equal(gospelStep('bautismo'), 0);
});

test('cada pasaje existe en la Reina Valera Gómez, tiene nota y no se pisa con otro del mismo tema', () => {
  const totals = studyTotals();
  assert.ok(totals.passages > 800 && totals.verses > 1400);
  for (const t of studyTopics()) {
    const list = topicPassages(t.id);
    let last = '';
    for (const p of list) {
      assert.ok(p.b >= 0 && p.b < BOOKS.length, 'libro');
      const ch = rvg(p.b)[p.c - 1];
      assert.ok(ch, `${t.id} ${p.b} ${p.c}`);
      assert.ok(p.v >= 1 && passageEnd(p) >= p.v && passageEnd(p) <= ch.length, `${t.id} ${p.b} ${p.c}:${p.v}`);
      assert.ok(p.n.trim().length >= 8, 'nota');
      assert.ok(!/\s$|^\s/.test(p.n));
      const key = `${p.b}:${p.c}`;
      if (key === last.split('|')[0]) assert.ok(p.v > Number(last.split('|')[1]), `se pisan: ${t.id} ${p.b} ${p.c}:${p.v}`);
      last = `${key}|${passageEnd(p)}`;
    }
  }
});

test('lo marcado en un capítulo: Juan 3 y Romanos 6', () => {
  const j3 = chapterStudy(42, 3);
  assert.deepEqual(j3[16].map((h) => h.topic.id).sort(), ['cruz', 'salvacion']);
  assert.ok(j3[16].every((h) => h.first));
  assert.equal(j3[18][0].topic.id, 'infierno');
  assert.equal(j3[2], undefined);
  // Un pasaje de varios versículos: el ícono va solo en el primero.
  const r6 = chapterStudy(44, 6);
  assert.equal(r6[3][0].topic.id, 'bautismo');
  assert.equal(r6[3][0].first, true);
  assert.equal(r6[4][0].first, false);
  assert.deepEqual(r6[23].map((h) => h.topic.id).sort(), ['infierno', 'salvacion']);
  assert.equal(studyOfVerses(44, 6, [3, 4, 5]).length, 1);
  assert.deepEqual(chapterStudy(0, 5), {});
});

test('la cadena de un tema recorre la Biblia en orden y termina en las puntas', () => {
  const list = topicPassages('seguridad');
  assert.equal(chainNeighbor(list[0], -1), null);
  assert.equal(chainNeighbor(list[list.length - 1], 1), null);
  assert.equal(chainNeighbor(list[0], 1), list[1]);
  for (let i = 1; i < list.length; i++) assert.ok(list[i].b > list[i - 1].b || (list[i].b === list[i - 1].b && (list[i].c > list[i - 1].c || (list[i].c === list[i - 1].c && list[i].v > list[i - 1].v))));
  assert.ok(topicQuestions('seguridad').length >= 8);
  assert.ok(topicQuestions('bautismo').length >= 4);
  // Lo esencial empieza por el pasaje más claro.
  const k = topicKeys('seguridad')[0];
  assert.deepEqual([k.b, k.c, k.v, k.e], [42, 10, 27, 29]);
});
