// Pebble Court's block on one map (shared/blockMap.ts, docs/plan-place-maps.md §11): every
// flat's balcony, the Court and the Roof Terrace are spots on it.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressAt, COURT_WINGS, floorsIn, overlooksCourt, STARTER_PLACE, STOREY_HEIGHT, type Address } from '../shared/backdrops';
import { balconyAt, block, BLOCK_BAYS, mapBuilding, onBlockMap, PORT_BLOCKS, PORT_PLACE, portIndex, BLOCK_STREETS, BLOCK_STOREYS, blocksBetween, courtBox, courtSpot, onMap, roomBox, rooftopSpot, sharedSpot, STEP, upperBox, wingOf, YARD, type BlockBox } from '../shared/blockMap';
import { balconyShape } from '../shared/balcony';
import { COURT_ID, PUBLIC_ADDRESS, SHAPES } from '../shared/rooms';
import { rooftopShape } from '../shared/rooftop';
import { SETTLEMENT } from '../shared/settlements';

const BLOCKS = 6;
const overlaps = (a: BlockBox, b: BlockBox) => a.x0 < b.x1 - 1e-9 && b.x0 < a.x1 - 1e-9 && a.z0 < b.z1 - 1e-9 && b.z0 < a.z1 - 1e-9;
const inside = (a: BlockBox, b: BlockBox) => a.x0 >= b.x0 - 1e-9 && a.x1 <= b.x1 + 1e-9 && a.z0 >= b.z0 - 1e-9 && a.z1 <= b.z1 + 1e-9;
const balconyBox = (a: Address) => roomBox(balconyAt(a)!, balconyShape.width, balconyShape.depth);
/** Every address in the first few blocks, in address order. */
const addresses = () => {
  const out: Address[] = [];
  for (let i = 0; ; i++) {
    const a = addressAt(STARTER_PLACE, i);
    if (a.building >= BLOCKS * 4) return out;
    out.push(a);
  }
};

test('the block map is laid out the same way every time, in two rows either side of the tram street', () => {
  assert.deepEqual(block(3), block(3));
  const all = Array.from({ length: BLOCKS + 12 }, (_, i) => block(i - 12));
  for (const b of all) {
    assert.equal(b.homes, b.index >= 0 || portIndex(b.index) < PORT_BLOCKS, 'west of the Court, Port Schelling’s blocks, then the rest of the city');
    assert.equal(b.row, b.index % 2 === 0 ? 'quay' : 'inland', 'blocks take turns between the rows');
    for (const w of b.wings) {
      assert.equal(wingOf(w.building).building, w.building);
      assert.ok(!overlaps(w, b.yard), 'no wing stands in its yard');
      for (const street of Object.values(BLOCK_STREETS)) assert.ok(!overlaps(w, { x0: -1e6, x1: 1e6, ...street }), `wing ${w.building} stands clear of the streets`);
      for (const o of all) for (const ow of o.wings) if (ow !== w) assert.ok(!overlaps(w, ow), `wing ${w.building} stands clear of wing ${ow.building}`);
    }
  }
  // Each row's blocks stand a side street apart; the rows a tram street apart, column for column.
  for (const b of all) {
    const east = all.find((o) => o.row === b.row && o.column === b.column + 1);
    if (east) assert.ok(east.wings[0].x0 - b.wings[0].x1 >= 10, 'a side street wide enough for a road between blocks');
    const across = all.find((o) => o.row !== b.row && o.column === b.column);
    if (across) assert.equal(across.yard.x0, b.yard.x0, 'the rows line up across the tram street');
  }
  assert.equal(block(1).column, block(0).column, 'block 1 is across the tram street from the Court');
  assert.equal(block(2).column, block(0).column + 1, 'block 2 is next to the Court along the quay');
  assert.deepEqual(blocksBetween(-10, 10).map((b) => b.index).sort(), [0, 1], 'blocksBetween finds the blocks round a spot, in both rows');
  assert.ok(blocksBetween(-300, 300).length >= 10);
});

test('what a street flat looks onto depends on its wing and row: the tram street, the quay, the inland street or a side street', () => {
  const T = BLOCK_STREETS.tram, Q = BLOCK_STREETS.quay, I = BLOCK_STREETS.inland;
  for (let k = 0; k < BLOCKS; k++) for (const w of block(k).wings) {
    const a: Address = { place: STARTER_PLACE, building: w.building, bay: 1, floor: 2 };
    const [x, z] = onMap(balconyAt(a)!, balconyShape.width / 2, balconyShape.depth);
    const quayRow = block(k).row === 'quay';
    // What the balcony's edge looks out over, a few tiles past the ground floor's step.
    const [, oz] = onMap(balconyAt(a)!, balconyShape.width / 2, balconyShape.depth + STEP + 1);
    if (w.wing === 'n') assert.ok(quayRow ? oz > T.z0 && oz < T.z1 : oz > I.z0 && oz < I.z1, `block ${k}'s north wing looks over ${quayRow ? 'the tram street' : 'the inland street'}`);
    if (w.wing === 's') assert.ok(quayRow ? oz >= Q.z0 : oz > T.z0 && oz < T.z1, `block ${k}'s south wing looks over ${quayRow ? 'the quay and the harbour' : 'the tram street'}`);
    if (w.wing === 'e' || w.wing === 'w') assert.ok(z > block(k).yard.z0 && z < block(k).yard.z1 && (x < block(k).yard.x0 || x > block(k).yard.x1), 'the east and west wings look down a side street');
  }
  assert.ok(T.z0 < BLOCK_STREETS.tramRoad.z0 && BLOCK_STREETS.tramRoad.z1 < T.z1, 'the tram road runs down the middle, between its pavements');
});

test('every flat in the block has a balcony on its own wing, and no two balconies meet', () => {
  const all = addresses();
  assert.ok(all.length >= BLOCKS * 4 * BLOCK_BAYS * 2 * floorsIn(STARTER_PLACE).length);
  const byFloor = new Map<number, BlockBox[]>();
  for (const a of all) {
    const spot = balconyAt(a);
    assert.ok(spot, `${JSON.stringify(a)} has a balcony`);
    const box = balconyBox(a), w = wingOf(a.building), b = block(Math.floor(a.building / 4));
    assert.equal(spot.y, a.floor! * STOREY_HEIGHT, 'on its own floor');
    assert.ok(a.floor! >= 1 && a.floor! < BLOCK_STOREYS);
    // It stands on its wing's step, outside the storeys above, and never past the ground floor.
    assert.ok(inside(box, w), 'on its wing');
    assert.ok(!overlaps(box, upperBox(w)), 'in front of the storeys above, its wall against them');
    const [cx, cz] = onMap(spot, balconyShape.width / 2, balconyShape.depth / 2);
    const inYard = cx > b.yard.x0 && cx < b.yard.x1 && cz > b.yard.z0 && cz < b.yard.z1;
    const toYard = Math.abs(cx - (b.yard.x0 + b.yard.x1) / 2) + Math.abs(cz - (b.yard.z0 + b.yard.z1) / 2);
    const [wx, wz] = onMap(spot, balconyShape.width / 2, -1);
    const wallToYard = Math.abs(wx - (b.yard.x0 + b.yard.x1) / 2) + Math.abs(wz - (b.yard.z0 + b.yard.z1) / 2);
    assert.ok(!inYard, 'on the wing, not out in the yard');
    assert.equal(toYard < wallToYard, a.side === 'back', 'a back flat looks into its yard, a street flat out to the street');
    const list = byFloor.get(spot.y) ?? [];
    for (const o of list) assert.ok(!overlaps(box, o), `${JSON.stringify(a)}'s balcony meets another`);
    list.push(box);
    byFloor.set(spot.y, list);
  }
});

test('Port Schelling’s flats fill the blocks west of the Court, nearest first, and meet nobody’s balcony', () => {
  const port = Array.from({ length: SETTLEMENT[PORT_PLACE].max }, (_, i) => addressAt(PORT_PLACE, i));
  const byFloor = new Map<number, { box: BlockBox; who: string }[]>();
  for (const a of [...addresses(), ...port]) {
    const box = balconyBox(a), list = byFloor.get(balconyAt(a)!.y) ?? [];
    for (const o of list) assert.ok(!overlaps(box, o.box), `${JSON.stringify(a)}'s balcony meets ${o.who}'s`);
    list.push({ box, who: JSON.stringify(a) });
    byFloor.set(balconyAt(a)!.y, list);
  }
  const blocks = new Set<number>();
  for (const a of port) {
    assert.ok(onBlockMap(a), `${JSON.stringify(a)} is on the city's map`);
    const m = mapBuilding(a)!, b = block(Math.floor(m / 4));
    assert.ok(inside(balconyBox(a), wingOf(m)), 'on its own wing');
    assert.ok(b.column < 0 && b.homes, 'in a block west of the Court, one with homes');
    blocks.add(b.index);
  }
  // Its first homes are in the pair of blocks right next to the Court's column, and the city
  // beyond its last block is scenery.
  assert.equal(block(Math.floor(mapBuilding(port[0])! / 4)).column, -1);
  const columns = [...blocks].map((k) => block(k).column);
  assert.ok(!block(2 * (Math.min(...columns) - 1)).homes && !block(2 * (Math.min(...columns) - 1) + 1).homes, 'west of its blocks, nobody lives');
  assert.equal(mapBuilding({ place: 'fernhollow', building: 0, bay: 0 }), null, 'a place with houses isn’t on the city map');
});

test('a street flat and the back flat across the corridor share a bay, straight across the wing', () => {
  for (const a of addresses().filter((x) => x.side !== 'back')) {
    const back = balconyAt({ ...a, side: 'back' })!, front = balconyAt(a)!;
    assert.equal((back.turn + 2) % 4, front.turn, 'they face opposite ways');
    const [bx, bz] = onMap(back, balconyShape.width / 2, 0), [fx, fz] = onMap(front, balconyShape.width / 2, 0);
    const alongX = front.turn % 2 === 0;
    assert.ok(Math.abs(alongX ? bx - fx : bz - fz) < 1e-9, 'straight across');
    assert.ok(Math.abs(alongX ? bz - fz : bx - fx) > 10, 'the width of the wing apart');
  }
});

test('the back flats that look into the Court are exactly those round block 0’s yard', () => {
  for (const a of addresses()) {
    if (a.side !== 'back') continue;
    assert.equal(block(Math.floor(a.building / 4)).index === 0, overlooksCourt(a), JSON.stringify(a));
  }
  assert.equal(COURT_WINGS, 4, 'block 0 is the Court’s four wings');
});

test('the Court stands in the corner of block 0’s yard, and the Roof Terrace on its south wing’s roof', () => {
  const court = courtBox(), yard = block(0).yard;
  assert.ok(inside(court, yard), 'the Court fits in its yard');
  assert.equal(court.x0, yard.x0, 'against the west wing');
  assert.equal(court.z0, yard.z0, 'against the north wing');
  assert.deepEqual(sharedSpot(COURT_ID), courtSpot());
  const roof = rooftopSpot(), roofBox = roomBox(roof, rooftopShape.width, rooftopShape.depth);
  const south = wingOf(PUBLIC_ADDRESS[rooftopShape.id].building);
  assert.equal(south.wing, 's', 'the Roof Terrace’s building is the south wing, over the quay');
  assert.ok(inside(roofBox, upperBox(south)), 'on the roof of the storeys');
  assert.equal(roof.y, BLOCK_STOREYS * STOREY_HEIGHT, 'up on the roof');
  assert.equal(roof.turn, 0, 'facing the quay, south');
  assert.ok(Math.abs(roofBox.z1 - upperBox(south).z1) < 1e-9, 'its railing along the quay edge');
  assert.equal(block(0).row, 'quay', 'the Court’s block is on the quay');
  assert.ok(Math.abs(south.z1 - BLOCK_STREETS.quay.z0) < 1e-9, 'the Roof Terrace’s wing stands on the quay, over the harbour');
  assert.deepEqual(sharedSpot(rooftopShape.id), roof);
  assert.ok(SHAPES[COURT_ID].width <= YARD && STEP > balconyShape.depth, 'the rooms fit their places');
});
