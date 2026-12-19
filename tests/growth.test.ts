import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faithfulness, growthLadder, missionLadder, readyToServe, weekStreaks } from '../src/lib/growth';
import { shortName } from '../src/lib/format';

const w = (week: string, n: number) => ({ week, n });

test('racha de semanas: la semana en curso sin asistencia no corta', () => {
  const weeks = [w('2026-11-23', 1), w('2026-11-30', 2), w('2026-12-07', 1), w('2026-12-14', 0)];
  assert.deepEqual(weekStreaks(weeks, '2026-12-17'), { current: 3, best: 3 });
  assert.deepEqual(weekStreaks(weeks, '2026-12-21'), { current: 0, best: 3 });
});

test('fidelidad: desde la primera vez que vino, solo semanas terminadas', () => {
  const weeks = [w('2026-11-16', 0), w('2026-11-23', 1), w('2026-11-30', 0), w('2026-12-07', 1), w('2026-12-14', 0)];
  assert.deepEqual(faithfulness(weeks, '2026-12-17'), { pct: 67, came: 2, of: 3 });
});

test('para servir: las dos partes completas', () => {
  assert.equal(readyToServe(4, 4, 13, 13), true);
  assert.equal(readyToServe(4, 4, 12, 13), false);
});

const base = { readBest: 10, attendBest: 5, planStarted: true, planDone: 1, planTotal: 365, oneDone: 0, oneTotal: 4, courseDone: 0, courseTotal: 13,
  courseName: 'Curso', baptized: true, member: true, serving: true, useReading: true, usePlan: true };

test('crecer: la etapa 1 completa abre la 2', () => {
  const l = growthLadder(base);
  assert.equal(l.stages[0].complete, true);
  assert.equal(l.current, 1);
  assert.equal(l.stages[1].goals.find((g) => g.id === 'member')?.earned, true);
});

test('crecer: sin devocional ni plan, esas metas no aparecen', () => {
  const l = growthLadder({ ...base, useReading: false, usePlan: false });
  assert.ok(!l.stages.some((s) => s.goals.some((g) => g.id.startsWith('read') || g.id.startsWith('plan'))));
});

test('gran comisión: discípulos y generaciones', () => {
  const l = missionLadder({ sessions: 1, streak: 0, presentations: 0, reached: 24, came: 12, baptized: 9, reachedDiscipled: 0, discDone: 0, multiplying: 0, gen3: 0, useDisc: true });
  assert.equal(l.current, 0);
  assert.equal(l.stages[0].goals.find((g) => g.id === 'reach10')?.earned, true);
  assert.equal(l.stages.length, 6);
  const all = missionLadder({ sessions: 999, streak: 99, presentations: 999, reached: 999, came: 999, baptized: 99, reachedDiscipled: 9, discDone: 99, multiplying: 99, gen3: 1, useDisc: true });
  assert.equal(all.current, all.stages.length);
});

test('nombre corto con título', () => {
  assert.equal(shortName('Pastor Pablo Gómez'), 'Pastor Pablo');
  assert.equal(shortName('Berenice George'), 'Berenice');
  assert.equal(shortName('  '), '');
});

import { readSeconds } from '../src/lib/readTime';
test('tiempo para leer el versículo', () => {
  assert.equal(readSeconds('Jesús lloró.'), 3);
  const juan316 = 'Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.';
  assert.equal(readSeconds(juan316), 5);
  assert.equal(readSeconds('palabra '.repeat(200)), 12);
});

import { strokePath, isEmptyPage } from '../src/lib/inkPath';
test('hoja de notas: trazos a mano y hoja vacía', () => {
  assert.equal(strokePath([]), '');
  assert.ok(strokePath([0, 0, 10, 10, 20, 0]).startsWith('M0 0 Q10 10'));
  assert.ok(strokePath([0, 0, 10, 10], 2).endsWith('L20 20'));
  assert.equal(isEmptyPage({ body: '  ', ink: { w: 400, strokes: [] } }), true);
  assert.equal(isEmptyPage({ body: '', ink: { w: 400, strokes: [{ c: '#000', s: 2, p: [1, 1] }] } }), false);
});
