import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameFromTab, notePath, resetNavTrail } from '../src/lib/navTrail';

test('de una pestaña a Inicio: no hace falta pedir todo de nuevo', () => {
  resetNavTrail();
  notePath('/iglesia');
  notePath('/yo');
  notePath('/iglesia');
  assert.equal(cameFromTab('/iglesia'), true);
});

test('de una pantalla abierta encima a Inicio: se pide todo (pudo cambiar algo)', () => {
  resetNavTrail();
  notePath('/iglesia');
  notePath('/tarjetas-inicio');
  notePath('/iglesia');
  assert.equal(cameFromTab('/iglesia'), false);
});

test('si la raíz todavía no anotó la vuelta, igual se sabe de dónde se viene', () => {
  resetNavTrail();
  notePath('/iglesia');
  notePath('/oracion'); // la raíz todavía no anotó "/iglesia"
  assert.equal(cameFromTab('/iglesia'), false);
  resetNavTrail();
  notePath('/iglesia');
  notePath('/t-biblia');
  assert.equal(cameFromTab('/iglesia'), true);
});

test('de Eventos, Oración o Personas (donde se cargan cosas que Inicio muestra): se pide todo', () => {
  for (const tab of ['/t-eventos', '/t-oracion', '/t-personas']) {
    resetNavTrail();
    notePath('/iglesia');
    notePath(tab);
    assert.equal(cameFromTab('/iglesia'), false, tab);
  }
});

test('al abrir la app (no se sabe de dónde se viene): se pide todo', () => {
  resetNavTrail();
  assert.equal(cameFromTab('/iglesia'), false);
  // y preguntar dos veces seguidas no cambia la respuesta
  notePath('/yo');
  assert.equal(cameFromTab('/iglesia'), true);
  assert.equal(cameFromTab('/iglesia'), true);
});
