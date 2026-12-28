import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upcomingDays } from '../src/lib/planUpcoming';

test('próximos días del plan: hora del aviso, medianoche y días ya leídos', () => {
  const now = new Date(2027, 0, 10, 15, 0, 0);
  const days = upcomingDays({ plan: 'new30', started_on: '2027-01-08', done: [2], remind_hour: 21 }, now, 21);
  // Día 2 (10 de enero) ya está leído: no aparece. Empieza el 11.
  assert.equal(days[0].date, '2027-01-11');
  assert.equal(days[0].day, 3);
  assert.equal(days[0].at.getHours(), 21);
  assert.equal(days[0].end.getTime(), new Date(2027, 0, 12, 0, 0, 0).getTime());
  assert.ok(days.length <= 7 && days.length >= 5);
  assert.ok(days.every((d) => d.reading.length > 0));
});

test('antes de empezar el plan no hay avisos; después de terminarlo tampoco', () => {
  const early = upcomingDays({ plan: 'new30', started_on: '2027-02-01', done: [] }, new Date(2027, 0, 29, 9), 22);
  assert.equal(early[0].date, '2027-02-01');
  const late = upcomingDays({ plan: 'new30', started_on: '2026-01-01', done: [] }, new Date(2027, 0, 29, 9), 22);
  assert.equal(late.length, 0);
});
