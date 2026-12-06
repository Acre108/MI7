import { strict as assert } from 'node:assert';
import test from 'node:test';
import { advance, canEscort, deploy, dispatch, escort, handover, leadResident, nearbyResident, newShift, walkPlayerTo, type Shift } from '../shared/duty/shift';
import { flatAt } from '../shared/duty/site';
import { agreeLeave, fileReport, findings, newCampaign, nextWatch } from '../shared/duty/campaign';
import { interview, openSideAccess, requestAmbulance, sampleWater, startCase } from '../shared/duty/shift';

function run(s: Shift, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) advance(s, .05);
}
test('case evidence, ambulance handover and the next rota survive reload', () => {
  const campaign = newCampaign(), s = campaign.shift;
  startCase(s); deploy(s); dispatch(s, 1, 1);
  assert.ok(walkPlayerTo(s, [6, 7]));
  run(s, 4);
  interview(s); sampleWater(s, true); requestAmbulance(s);
  assert.equal(s.caseRecord?.statements?.length, 1);
  assert.ok(s.caseRecord?.ambulance);
  leadResident(s); run(s, 4); escort(s, 1);
  assert.ok(walkPlayerTo(s, [2, 1]));
  run(s, 12);
  assert.equal(s.caseRecord?.ambulance?.assessed, false);
  assert.ok(s.log.some(line => line.includes('held at the entrance')));
  const restored = JSON.parse(JSON.stringify(campaign)) as typeof campaign;
  openSideAccess(restored.shift); run(restored.shift, 20);
  assert.equal(restored.shift.phase, 'contained');
  fileReport(restored, findings[0]); fileReport(restored, findings[0]);
  assert.equal(restored.reports.length, 1);
  assert.equal(restored.reports[0].transported, 1);
  assert.ok(restored.reports[0].observations.length > 1);
  agreeLeave(restored, 0); nextWatch(restored, false);
  deploy(restored.shift); dispatch(restored.shift, 0, 0);
  assert.equal(restored.shift.crew[0].target, -1);
  dispatch(restored.shift, 1, 0);
  assert.equal(restored.shift.crew[1].target, 0);
});

test('an early withdrawal leaves a follow-up with the original high water and probe record', () => {
  const campaign = newCampaign(), s = campaign.shift;
  startCase(s); deploy(s);
  walkPlayerTo(s, [6, 7]); run(s, 5); sampleWater(s, true);
  handover(s); fileReport(campaign, findings[0]);
  nextWatch(campaign, true);
  assert.equal(campaign.watch, 2);
  assert.deepEqual(campaign.shift.caseRecord?.highWater, s.caseRecord?.highWater);
  assert.equal(campaign.shift.caseRecord?.probe?.flat, 0);
  assert.ok(campaign.shift.water[0] < s.water[0]);
});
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

test('direct movement stops at furniture and partitions while a radio order moves an independent officer', () => {
  const s = newShift(); deploy(s);
  const start = structuredClone(s.player);
  dispatch(s, 0, 1);
  run(s, .5);
  assert.deepEqual(s.player, start);
  for (let i = 0; i < 50; i++) advance(s, .05, [0, -1]);
  assert.equal(Math.round(s.player.z), 1); // Desk occupies the tile to the north.
  for (let i = 0; i < 50; i++) advance(s, .05, [0, 1]);
  assert.equal(flatAt(s.player.x, s.player.z), -1); // Solid landing wall.
  assert.equal(walkPlayerTo(s, [1, 0]), false);
  assert.ok(walkPlayerTo(s, [6, 7]));
  run(s, .1); advance(s, .05, [1, 0]);
  assert.equal(s.player.path.length, 0); // A held key takes over from tap-to-walk.
  assert.equal(s.crew[0].target, 1);
});

test('the player can steady one flat and escort its resident while a colleague clears the other', () => {
  const s = newShift(); deploy(s);
  assert.equal(nearbyResident(s), -1);
  dispatch(s, 1, 1);
  assert.ok(walkPlayerTo(s, [6, 7]));
  run(s, 8);
  const wet = s.water[0]; run(s, 1);
  assert.ok(s.water[0] < wet);
  assert.equal(nearbyResident(s), 0);
  leadResident(s); escort(s, 1);
  assert.ok(walkPlayerTo(s, [2, 1]));
  run(s, 1);
  const saved: Shift = structuredClone(s);
  run(saved, 50); run(s, 50);
  assert.deepEqual(s, saved);
  assert.equal(s.phase, 'contained');
  assert.ok(s.log.some(line => line.includes('You brought June')));
});
