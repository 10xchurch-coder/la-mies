import test from 'node:test';
import assert from 'node:assert/strict';
import { autoOf, cleanItems, itemSlides } from '../src/lib/present';

test('grupo de anuncios: diapositivas, tiempo y da vueltas', () => {
  const [g] = cleanItems([{ id: 'a1', type: 'group', title: 'Enero', groupId: 'g1', secs: 6,
    slides: [{ id: 's1', kind: 'text', title: 'Campamento', body: 'Sábado' }, { id: 's2', kind: 'image', media: { path: 'x/y.png', name: 'y.png' } }, { id: 's3', kind: 'text', title: '', body: '' }] }]);
  assert.equal(g.type, 'group');
  const slides = itemSlides(g, 'rv1909' as never);
  assert.equal(slides.length, 2); // la vacía no cuenta
  assert.equal(slides[0].kind, 'notice');
  assert.equal(slides[1].kind, 'image');
  const a = autoOf(g);
  assert.ok(a && a.loop);
});
