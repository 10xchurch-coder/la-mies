import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planDuties } from '../src/lib/servirPlan';

test('planDuties: reparte por igual y nadie hace dos tareas el mismo día', () => {
  const dates = ['2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24'];
  const out = planDuties({ dates, tasks: ['puerta', 'pasillo'], people: ['a', 'b', 'c', 'd'] });
  assert.equal(out.length, 8);
  const per = new Map<string, number>();
  out.forEach((x) => per.set(x.person, (per.get(x.person) ?? 0) + 1));
  assert.deepEqual([...per.values()].sort(), [2, 2, 2, 2]);
  for (const d of dates) {
    const ps = out.filter((x) => x.on_date === d).map((x) => x.person);
    assert.equal(new Set(ps).size, ps.length);
  }
});

test('planDuties: primero los que menos sirvieron', () => {
  const out = planDuties({ dates: ['2027-01-03'], tasks: ['puerta'], people: ['a', 'b'], already: { a: 5, b: 0 } });
  assert.equal(out[0].person, 'b');
});

test('planDuties: si hay menos gente que tareas, no repite a nadie ese día', () => {
  const out = planDuties({ dates: ['2027-01-03'], tasks: ['x', 'y', 'z'], people: ['a', 'b'] });
  assert.equal(out.length, 2);
});
