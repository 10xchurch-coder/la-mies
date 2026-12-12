process.env.TZ = 'America/Argentina/Buenos_Aires';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventSpans, weekBars } from '../src/lib/calSpans';

const ev = (id: string, s: string, e: string | null, extra: object = {}) =>
  ({ id, church_id: 'c', title: id, starts_at: s, ends_at: e, all_day: true, place: null, description: null, weekly: false, source_id: null, ...extra }) as never;

test('un campamento de 3 días es una sola barra', () => {
  const spans = eventSpans([ev('camp', '2027-01-14T00:00:00-03:00', '2027-01-16T23:59:00-03:00')], '2027-01-11', '2027-01-17');
  assert.equal(spans.length, 1);
  assert.deepEqual([spans[0].start, spans[0].end], ['2027-01-14', '2027-01-16']);
  const bars = weekBars(spans, '2027-01-11');
  assert.equal(bars.length, 1);
  assert.equal(bars[0].col, 3);
  assert.equal(bars[0].len, 3);
});

test('si cruza el fin de semana se corta en dos barras con continuación', () => {
  const spans = eventSpans([ev('conf', '2027-01-16T00:00:00-03:00', '2027-01-19T23:59:00-03:00')], '2027-01-11', '2027-01-24');
  const a = weekBars(spans, '2027-01-11');
  const b = weekBars(spans, '2027-01-18');
  assert.deepEqual([a[0].col, a[0].len, a[0].contRight], [5, 2, true]);
  assert.deepEqual([b[0].col, b[0].len, b[0].contLeft], [0, 2, true]);
});

test('eventos que se pisan van en renglones distintos', () => {
  const spans = eventSpans([
    ev('a', '2027-01-12T00:00:00-03:00', '2027-01-14T23:59:00-03:00'),
    ev('b', '2027-01-13T00:00:00-03:00', null),
    ev('c', '2027-01-15T00:00:00-03:00', null),
  ], '2027-01-11', '2027-01-17');
  const bars = weekBars(spans, '2027-01-11');
  const lane = (id: string) => bars.find((x) => x.span.ev.id === id)!.lane;
  assert.equal(lane('a'), 0);
  assert.equal(lane('b'), 1);
  assert.equal(lane('c'), 0);
});

test('lo semanal no aparece como barra', () => {
  assert.equal(eventSpans([ev('w', '2027-01-12T19:00:00-03:00', null, { weekly: true })], '2027-01-01', '2027-01-31').length, 0);
});
