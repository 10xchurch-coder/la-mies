process.env.TZ = 'America/Argentina/Buenos_Aires';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activityCards, announcementCards } from '../src/lib/homeDeck';
import type { ChurchEvent, ChurchService } from '../src/types';

const ev = (o: Partial<ChurchEvent>): ChurchEvent => ({ id: o.title ?? 'x', church_id: 'c', title: 'x', starts_at: '', ends_at: null, all_day: false, place: null, description: null, weekly: false, source_id: null, ...o } as ChurchEvent);
const svc = (o: Partial<ChurchService>): ChurchService => ({ id: o.name ?? 's', church_id: 'c', name: 's', dow: 0, time: '10:00', main: true, active: true, sort_order: 0, ...o });

const services = [svc({ name: 'Culto del sábado', dow: 6, time: '20:00' }), svc({ name: 'Culto del domingo', dow: 0, time: '10:00' })];
const events = [
  ev({ title: 'Evangelismo personal', weekly: true, starts_at: '2026-11-13T18:00:00-03:00', ends_at: '2026-11-13T19:00:00-03:00' }),
  ev({ id: 'f1', title: 'Feria Victoria', starts_at: '2026-12-17T09:00:00-03:00', ends_at: '2026-12-17T13:00:00-03:00' }),
  ev({ id: 'f2', title: 'Feria Victoria', starts_at: '2026-12-18T09:00:00-03:00', ends_at: '2026-12-18T13:00:00-03:00' }),
  ev({ id: 'f3', title: 'Feria Victoria', starts_at: '2026-12-19T09:00:00-03:00', ends_at: '2026-12-19T13:00:00-03:00' }),
  ev({ id: 'fin', title: 'Fin de año', yearly: true, all_day: true, starts_at: '2021-12-31T00:00:00-03:00' }),
  ev({ id: 'old', title: 'Algo viejo', starts_at: '2026-10-01T10:00:00-03:00' }),
];

test('tarjetas: el miércoles, primero el evangelismo del viernes y después el sábado', () => {
  const wed = new Date(2026, 11, 9, 12, 0); // miércoles 9/12
  const a = activityCards(services, events, [], wed);
  assert.deepEqual(a.map((c) => c.title), ['Evangelismo personal', 'Culto del sábado', 'Culto del domingo']);
});

test('tarjetas: terminado el evangelismo del viernes, sigue el sábado', () => {
  const fri = new Date(2026, 11, 11, 19, 30); // viernes 19:30, terminó a las 19
  assert.equal(activityCards(services, events, [], fri)[0].title, 'Culto del sábado');
  const during = new Date(2026, 11, 11, 18, 30);
  assert.equal(activityCards(services, events, [], during)[0].title, 'Evangelismo personal');
});

test('tarjetas: una fecha suspendida no aparece', () => {
  const wed = new Date(2026, 11, 9, 12, 0);
  const a = activityCards(services, events, [{ id: 'x', on_date: '2026-12-12', service_id: 'Culto del sábado', event_id: null, note: null }], wed);
  assert.ok(!a.some((c) => c.title === 'Culto del sábado' && c.date === '2026-12-12'));
});

test('anuncios: la feria de 3 días es una sola tarjeta; lo de todos los años y lo viejo', () => {
  const wed = new Date(2026, 11, 9, 12, 0);
  const a = announcementCards(events, [], wed);
  assert.deepEqual(a.map((c) => c.title), ['Feria Victoria']);
  assert.equal(a[0].lastDay, '2026-12-19');
  const later = announcementCards(events, [], new Date(2026, 11, 20, 12, 0));
  assert.deepEqual(later.map((c) => c.title), ['Fin de año']);
  assert.equal(later[0].date, '2026-12-31');
});

test('tarjetas: todo lo semanal va en una sola tarjeta, en orden', async () => {
  const { weekCard } = await import('../src/lib/homeDeck');
  const wed = new Date(2026, 11, 9, 12, 0);
  const w = weekCard(services, events, [], wed);
  assert.ok(w);
  assert.deepEqual(w!.items!.map((i) => i.title), ['Evangelismo personal', 'Culto del sábado', 'Culto del domingo']);
});

test('tarjetas propias: solo las prendidas y dentro de sus fechas', async () => {
  const { customCards } = await import('../src/lib/homeDeck');
  const now = new Date(2026, 11, 12, 10, 0);
  const row = (o: object) => ({ id: 'x', title: 't', body: null, image_key: null, photo_path: null, event_id: null, starts_on: null, ends_on: null, sort_order: 0, active: true, ...o });
  const c = customCards([row({ id: 'a' }), row({ id: 'b', active: false }), row({ id: 'c', ends_on: '2026-12-11' }), row({ id: 'd', starts_on: '2026-12-13' })], now);
  assert.deepEqual(c.map((x) => x.key), ['c-a']);
});
