import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faithfulness, growthLevel, growthPoints, readyToServe, recognitions, weekStreaks } from '../src/lib/growth';

const w = (week: string, n: number) => ({ week, n });

test('racha de semanas: la semana en curso sin asistencia no corta', () => {
  const weeks = [w('2026-11-23', 1), w('2026-11-30', 2), w('2026-12-07', 1), w('2026-12-14', 0)];
  assert.deepEqual(weekStreaks(weeks, '2026-12-17'), { current: 3, best: 3 });
  // Terminada la semana sin venir, la racha se corta.
  assert.deepEqual(weekStreaks(weeks, '2026-12-21'), { current: 0, best: 3 });
});

test('fidelidad: solo semanas terminadas', () => {
  const weeks = [w('2026-11-16', 0), w('2026-11-23', 1), w('2026-11-30', 0), w('2026-12-07', 1), w('2026-12-14', 0)];
  // La semana antes de venir por primera vez no cuenta; la semana en curso tampoco.
  assert.deepEqual(faithfulness(weeks, '2026-12-17'), { pct: 67, came: 2, of: 3 });
});

test('niveles de la semilla a la cosecha', () => {
  assert.equal(growthLevel(0).current.n, 1);
  assert.equal(growthLevel(130).current.n, 3);
  assert.equal(growthLevel(5000).next, null);
  const p = growthPoints({ readTotal: 10, planDone: 5, weeksAttended: 4, outings: 2, oneDone: 1, courseDone: 0, memberDone: 0, baptized: true, member: false });
  assert.equal(p, 10 + 5 + 12 + 10 + 10 + 30);
});

test('para servir: las dos partes completas', () => {
  assert.equal(readyToServe(4, 4, 13, 13), true);
  assert.equal(readyToServe(4, 4, 12, 13), false);
});

test('reconocimientos con progreso', () => {
  const r = recognitions({ readBest: 10, attendBest: 5, attendCurrent: 2, outingStreak: 1, outings: 3, oneDone: 4, oneTotal: 4, courseDone: 2, courseTotal: 13, planDone: 0, planTotal: 365, baptized: true, member: false });
  const by = Object.fromEntries(r.map((x) => [x.id, x]));
  assert.equal(by.read7.earned, true);
  assert.equal(by.read30.earned, false);
  assert.equal(by.sun4.earned, true);
  assert.equal(by.one.earned, true);
  assert.equal(by.course.progress, 2);
});

import { shortName } from '../src/lib/format';
test('nombre corto con título', () => {
  assert.equal(shortName('Pastor Pablo Gómez'), 'Pastor Pablo');
  assert.equal(shortName('Berenice George'), 'Berenice');
  assert.equal(shortName('  '), '');
});
