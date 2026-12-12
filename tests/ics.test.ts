import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseIcs } from '../src/lib/ics';

const cal = (body: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-TIMEZONE:America/Argentina/Buenos_Aires\r\n${body}END:VCALENDAR\r\n`;
const ev = (lines: string) => `BEGIN:VEVENT\r\n${lines.trim().split('\n').map((l) => l.trim()).join('\r\n')}\r\nEND:VEVENT\r\n`;
const opts = { from: '2027-01-01', to: '2027-12-31', skip: ['potencial', 'potential'] };

test('evento de todo el día de varios días', () => {
  const r = parseIcs(cal(ev(`UID:a\nSUMMARY:Campamento de jóvenes\nDTSTART;VALUE=DATE:20270114\nDTEND;VALUE=DATE:20270117\nLOCATION:Sierra\\, Misiones`)), opts);
  assert.equal(r.length, 1);
  assert.equal(r[0].starts_at, '2027-01-14T00:00:00-03:00');
  assert.equal(r[0].ends_at, '2027-01-16T23:59:00-03:00');
  assert.equal(r[0].all_day, true);
  assert.equal(r[0].place, 'Sierra, Misiones');
});

test('un solo día no tiene fin', () => {
  const r = parseIcs(cal(ev(`UID:b\nSUMMARY:Navidad\nDTSTART;VALUE=DATE:20271225\nDTEND;VALUE=DATE:20271226`)), opts);
  assert.equal(r[0].ends_at, null);
});

test('con hora y zona', () => {
  const r = parseIcs(cal(ev(`UID:c\nSUMMARY:Cantata\nDTSTART;TZID=America/Argentina/Buenos_Aires:20271219T193000\nDTEND;TZID=America/Argentina/Buenos_Aires:20271219T210000`)), opts);
  assert.equal(r[0].starts_at, '2027-12-19T22:30:00.000Z');
  assert.equal(r[0].all_day, false);
});

test('se salta lo potencial (con o sin acento, mayúsculas)', () => {
  const r = parseIcs(cal(ev(`UID:d\nSUMMARY:Retiro (POTENCIAL)\nDTSTART;VALUE=DATE:20270301`) + ev(`UID:e\nSUMMARY:Retiro de damas\nDESCRIPTION:Fecha potential\nDTSTART;VALUE=DATE:20270302`) + ev(`UID:f\nSUMMARY:Bautismos\nDTSTART;VALUE=DATE:20270303`)), opts);
  assert.deepEqual(r.map((x) => x.title), ['Bautismos']);
});

test('fuera del año no entra', () => {
  assert.equal(parseIcs(cal(ev(`UID:g\nSUMMARY:Viejo\nDTSTART;VALUE=DATE:20251201`)), opts).length, 0);
});

test('anual sin fin queda como "todos los años"', () => {
  const r = parseIcs(cal(ev(`UID:h\nSUMMARY:Aniversario\nDTSTART;VALUE=DATE:20200510\nRRULE:FREQ=YEARLY`)), opts);
  assert.equal(r.length, 1);
  assert.equal(r[0].yearly, true);
});

test('repetido con cantidad se separa en fechas, sin las borradas', () => {
  const r = parseIcs(cal(ev(`UID:i\nSUMMARY:Escuela bíblica\nDTSTART;VALUE=DATE:20270111\nRRULE:FREQ=DAILY;COUNT=5\nEXDATE;VALUE=DATE:20270113`)), opts);
  assert.deepEqual(r.map((x) => x.starts_at.slice(0, 10)), ['2027-01-11', '2027-01-12', '2027-01-14', '2027-01-15']);
});

test('fecha cambiada de una serie reemplaza esa fecha', () => {
  const r = parseIcs(cal(
    ev(`UID:j\nSUMMARY:Ensayo\nDTSTART;TZID=America/Argentina/Buenos_Aires:20270105T200000\nRRULE:FREQ=WEEKLY;COUNT=3`) +
    ev(`UID:j\nRECURRENCE-ID;TZID=America/Argentina/Buenos_Aires:20270112T200000\nSUMMARY:Ensayo especial\nDTSTART;TZID=America/Argentina/Buenos_Aires:20270113T200000`)), opts);
  assert.deepEqual(r.map((x) => `${x.title} ${x.starts_at.slice(0, 10)}`), ['Ensayo 2027-01-05', 'Ensayo especial 2027-01-13', 'Ensayo 2027-01-19']);
  assert.equal(new Set(r.map((x) => x.key)).size, 3);
});

test('cancelado no entra; líneas dobladas se juntan', () => {
  const r = parseIcs(cal(ev(`UID:k\nSTATUS:CANCELLED\nSUMMARY:X\nDTSTART;VALUE=DATE:20270401`) + 'BEGIN:VEVENT\r\nUID:l\r\nSUMMARY:Congreso de\r\n  misiones\r\nDTSTART;VALUE=DATE:20270402\r\nEND:VEVENT\r\n'), opts);
  assert.deepEqual(r.map((x) => x.title), ['Congreso de misiones']);
});

test('la función del servidor usa la misma copia del lector', () => {
  assert.equal(readFileSync('supabase/functions/sincronizar-calendario/ics.ts', 'utf8'), readFileSync('src/lib/ics.ts', 'utf8'));
});
