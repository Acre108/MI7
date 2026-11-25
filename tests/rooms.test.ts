// Room shapes and every room the game seeds: flats, the Court, Willow Lane, the
// Lantern House. A new location added to PUBLIC_LAYOUTS is checked here for free.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MATERIALS } from '../shared/catalogue';
import { findPath } from '../shared/pathfinding';
import { blockedTiles, checkFloor, checkWall } from '../shared/placement';
import { lanternHouseShape } from '../shared/lanternHouse';
import { defaultApartmentLayout, isFloorTile, PUBLIC_LAYOUTS, SHAPES, wallBetween } from '../shared/rooms';
import type { RoomLayout } from '../shared/types';
import { HOUSES } from '../shared/houses';
import { SETTLEMENTS } from '../shared/settlements';
import { emptyLayout } from './helpers';

// Each house design, furnished, with the materials of a settlement that uses it.
const HOMES: [string, () => RoomLayout][] = Object.values(HOUSES).map((h) => {
  const place = SETTLEMENTS.find((s) => s.house === h.id)!;
  return [h.shape.id, () => ({ ...h.layout(), floor: place.floor, wall: place.wall })];
});
const SEEDED: [string, () => RoomLayout][] = [['apartment', defaultApartmentLayout], ...Object.entries(PUBLIC_LAYOUTS), ...HOMES];

for (const [id, makeLayout] of SEEDED) {
  test(`seeded room ${id}: everything fits and every open tile is reachable from the door`, () => {
    const shape = SHAPES[id];
    assert.ok(shape, `${id} has a shape`);
    const layout = makeLayout();
    // Place items in order, as the server would, so stacking parents exist first.
    const placed: RoomLayout = { ...layout, items: [], wallItems: [] };
    for (const it of layout.items) {
      const check = checkFloor(shape, placed, it);
      assert.ok(check.ok, `${id} ${it.uid}: ${!check.ok && check.reason}`);
      placed.items.push(it);
    }
    for (const it of layout.wallItems) {
      const check = checkWall(shape, placed, it);
      assert.ok(check.ok, `${id} ${it.uid}: ${!check.ok && check.reason}`);
      placed.wallItems.push(it);
    }
    for (const m of [layout.floor, layout.wall, ...(shape.areas ?? []).map((a) => a.floor).filter(Boolean)]) {
      assert.ok(MATERIALS[m!], `${id}: unknown material ${m}`);
    }
    const blocked = blockedTiles(shape, layout);
    const door: [number, number] = [shape.door.x, shape.door.z];
    assert.ok(isFloorTile(shape, ...door) && !blocked.has(door.join(',')), `${id}: the door tile is open floor`);
    for (let z = 0; z < shape.depth; z++) for (let x = 0; x < shape.width; x++) {
      if (!isFloorTile(shape, x, z) || blocked.has(`${x},${z}`) || (x === door[0] && z === door[1])) continue;
      assert.ok(findPath(shape, blocked, door, [x, z]), `${id}: tile ${x},${z} is reachable from the door`);
    }
  });
}

test('room shapes follow the rotation rules (see AGENTS.md)', () => {
  for (const shape of Object.values(SHAPES)) {
    // The renderer hides a wall facing the camera by its axis alone, assuming the room lies
    // on its +z (x-axis wall) or +x (z-axis wall) side. Anywhere else, a wall would block
    // the view in two of the four rotations instead of dropping to a stub.
    for (const w of shape.walls) {
      if (w.axis === 'x') assert.equal(w.z, 0, `${shape.id}: wall ${w.id} must sit on the north edge (z = 0)`);
      else assert.equal(w.x, 0, `${shape.id}: wall ${w.id} must sit on the west edge (x = 0)`);
      const end = w.axis === 'x' ? w.x + w.length : w.z + w.length;
      assert.ok(end <= (w.axis === 'x' ? shape.width : shape.depth), `${shape.id}: wall ${w.id} runs off the room`);
    }
    assert.ok(shape.walls.some((w) => w.id === shape.door.wall), `${shape.id}: the door is on a real wall`);
    if (shape.outdoor) {
      assert.equal(shape.ground?.length, shape.depth, `${shape.id}: one ground row per tile row`);
      shape.ground!.forEach((row, z) => {
        assert.equal(row.length, shape.width, `${shape.id}: ground rows span the width`);
        // Water and planting beds are drawn but never walked on.
        for (let x = 0; x < row.length; x++) if ('wb'.includes(row[x])) assert.ok(!isFloorTile(shape, x, z), `${shape.id}: ${x},${z} is water or a bed`);
      });
    }
    // Named rooms stay inside the location and don't overlap.
    const owner = new Map<string, string>();
    for (const a of shape.areas ?? []) {
      assert.ok(a.x >= 0 && a.z >= 0 && a.x + a.w <= shape.width && a.z + a.d <= shape.depth, `${shape.id}: area ${a.id} is inside`);
      for (let x = a.x; x < a.x + a.w; x++) for (let z = a.z; z < a.z + a.d; z++) {
        assert.ok(!owner.has(`${x},${z}`), `${shape.id}: ${a.id} overlaps ${owner.get(`${x},${z}`)}`);
        owner.set(`${x},${z}`, a.id);
      }
    }
  }
});

test('interior walls block walking and furniture, except at their doorways', () => {
  const house = lanternHouseShape;
  assert.ok(wallBetween(house, 7, 1, 8, 1), 'the middle wall separates hall from café');
  assert.ok(!wallBetween(house, 7, 3, 8, 3), 'except at its doorway');
  assert.ok(wallBetween(house, 1, 6, 1, 7) && !wallBetween(house, 4, 6, 4, 7), 'the cross wall, and its doorway');
  // A path from hall to café never steps through a wall, not even diagonally past its end.
  const path = findPath(house, new Set(), [1, 1], [10, 1])!;
  assert.ok(path, 'hall reaches café');
  let prev: [number, number] = [1, 1];
  for (const step of path) {
    const [x, z] = prev, [nx, nz] = step;
    assert.ok(!wallBetween(house, x, z, nx, z) && !wallBetween(house, nx, z, nx, nz) && !wallBetween(house, x, z, x, nz) && !wallBetween(house, x, nz, nx, nz), `step ${prev} → ${step} goes through a wall`);
    prev = step;
  }
  // Furniture can't straddle an interior wall, in either direction.
  assert.equal(checkFloor(house, emptyLayout(), { def: 'oval-table', x: 7, z: 1, rot: 0 }).ok, false);
  assert.equal(checkFloor(house, emptyLayout(), { def: 'oval-table', x: 1, z: 6, rot: 1 }).ok, false);
  assert.ok(checkFloor(house, emptyLayout(), { def: 'oval-table', x: 5, z: 1, rot: 0 }).ok, 'beside a wall is fine');
});
