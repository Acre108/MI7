import { strict as assert } from 'node:assert';
import test from 'node:test';
import { advance, canEscort, deploy, dispatch, escort, handover, newShift, type Shift } from '../shared/duty/shift';
import { flatAt } from '../shared/duty/site';

function run(s: Shift, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) advance(s, .05);
}
test('recall before the doorway leaves the resident alone, pairing after arrival drains the flat', () => {
  const s = newShift();
  deploy(s); dispatch(s, 0, 0); run(s, .4); dispatch(s, 0, -1); run(s, 2);
  assert.equal(flatAt(s.crew[0].x, s.crew[0].z), -1);
  assert.ok(s.water[0] > .36);
  dispatch(s, 0, 0); run(s, 7);
  const paired = s.water[0];
  run(s, 2); assert.ok(s.water[0] < paired);
  dispatch(s, 0, -1); run(s, 5);
  const alone = s.water[0];
  run(s, 2); assert.ok(s.water[0] > alone);
});
test('both officers can escort residents along the floor plan, including across a saved journey', () => {
  const s = newShift(); deploy(s);
  dispatch(s, 0, 0); dispatch(s, 1, 1);
  assert.equal(canEscort(s, 0), false);
  run(s, 9); assert.ok(canEscort(s, 0)); assert.ok(canEscort(s, 1));
  escort(s, 0); escort(s, 1); run(s, .8);
  const restored = JSON.parse(JSON.stringify(s)) as Shift;
  run(restored, 55); run(s, 55);
  assert.deepEqual(restored, s); assert.equal(s.phase, 'contained');
  assert.ok(s.residents.every(r => r.safe && flatAt(r.x,r.z) < 0));
});
test('relief closes an unfinished shift on request or high water, and the report stays fixed', () => {
  for (const manual of [false,true]) {
    const s = newShift(); deploy(s);
    if (manual) handover(s); else run(s, 100);
    assert.equal(s.phase, 'relief');
    const saved = structuredClone(s);
    run(s, 2); dispatch(s, 0, 0); assert.deepEqual(s, saved);
  }
});
