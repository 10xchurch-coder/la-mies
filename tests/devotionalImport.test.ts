import test from 'node:test';
import assert from 'node:assert/strict';
import { devFromTable, devFromText, docxText, parseAnyDate, withDates, devFromAny, devTemplateCsv } from '../src/lib/devotionalImport';

test('una planilla con títulos en castellano (y en otro orden) se lee bien', () => {
  const t = [
    ['Plan de devocionales'],
    ['Oración', 'Versículo', 'Cita', 'Fecha', 'Devocional'],
    ['Gracias Señor', 'Porque de tal manera…', 'Juan 3:16', '01/01/2027', 'Hoy pensamos…'],
    ['', 'Sin cita', '', '02/01/2027', ''],
    ['', 'En el principio…', 'Génesis 1:1', '2027-01-03', ''],
  ];
  const r = devFromTable(t);
  assert.equal(r.days.length, 2);
  assert.equal(r.skipped, 1);
  assert.deepEqual(r.days[0], { reference: 'Juan 3:16', verse: 'Porque de tal manera…', devotional: 'Hoy pensamos…', prayer: 'Gracias Señor', on_date: '2027-01-01' });
  assert.equal(r.days[1].on_date, '2027-01-03');
});

test('sin fechas, o con número de día, se ponen desde la fecha elegida', () => {
  const r = devFromTable([['Día', 'Cita', 'Texto'], ['1', 'Juan 1:1', 'En el principio era el Verbo'], ['3', 'Juan 1:3', 'Todas las cosas']]);
  const d = withDates(r.days, '2027-01-01');
  assert.deepEqual(d.map((x) => x.on_date), ['2027-01-01', '2027-01-03']);
  const plain = withDates([{ reference: 'A 1:1', verse: 'x' }, { reference: 'B 1:1', verse: 'y' }], '2026-12-31');
  assert.deepEqual(plain.map((x) => x.on_date), ['2026-12-31', '2027-01-01']);
});

test('un texto con un bloque por día (como en Word)', () => {
  const text = `Devocionales de enero

Fecha: 01/01/2027
Cita: Juan 3:16
Versículo: Porque de tal manera amó Dios al mundo,
que ha dado a su Hijo unigénito.
Frase: Dios te ama
Devocional: Primer párrafo.

Segundo párrafo.
Oración: Gracias, Señor.

Fecha: 02/01/2027
Cita: Romanos 5:8
Versículo: Mas Dios muestra su amor para con nosotros.
`;
  const r = devFromText(text);
  assert.equal(r.days.length, 2);
  assert.equal(r.days[0].verse, 'Porque de tal manera amó Dios al mundo,\nque ha dado a su Hijo unigénito.');
  assert.equal(r.days[0].devotional, 'Primer párrafo.\n\nSegundo párrafo.');
  assert.equal(r.days[0].prayer, 'Gracias, Señor.');
  assert.equal(r.days[1].on_date, '2027-01-02');
  assert.equal(r.days[1].reference, 'Romanos 5:8');
});

test('sin fechas en el texto, cada "Cita:" empieza un día nuevo', () => {
  const r = devFromText('Cita: Juan 1:1\nVersículo: uno\nCita: Juan 1:2\nVersículo: dos');
  assert.deepEqual(r.days.map((d) => d.reference), ['Juan 1:1', 'Juan 1:2']);
});

test('fechas: se aceptan las comunes y se rechazan las que no existen', () => {
  assert.equal(parseAnyDate('5/3/27'), '2027-03-05');
  assert.equal(parseAnyDate('2027-03-05'), '2027-03-05');
  assert.equal(parseAnyDate('31/02/2027'), undefined);
  assert.equal(parseAnyDate('hola'), undefined);
});

test('el texto de Word sale de sus párrafos', () => {
  const xml = '<w:document><w:body><w:p><w:r><w:t>Cita: Juan 3:16</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Versículo: Porque &amp; de tal manera</w:t></w:r></w:p></w:body></w:document>';
  assert.equal(docxText(xml), 'Cita: Juan 3:16\nVersículo: Porque & de tal manera\n');
  assert.equal(devFromText(docxText(xml)).days.length, 1);
});

test('la planilla modelo se vuelve a leer sin perder nada', () => {
  const r = devFromAny(devTemplateCsv());
  assert.equal(r.days.length, 1);
  assert.equal(r.days[0].reference, 'Juan 3:16');
  assert.equal(r.days[0].on_date, '2027-01-01');
});

import { regionShort } from '../src/lib/regionName';
test('los nombres de las provincias quedan cortos pero completos', () => {
  assert.equal(regionShort('Provincia de La Pampa'), 'La Pampa');
  assert.equal(regionShort('Provincia de Misiones'), 'Misiones');
  assert.equal(regionShort('Departamento de Itapúa'), 'Itapúa');
  assert.equal(regionShort('Región Metropolitana de Santiago'), 'Santiago');
  assert.equal(regionShort('Ciudad Autónoma de Buenos Aires'), 'Ciudad Autónoma de Buenos Aires');
});
