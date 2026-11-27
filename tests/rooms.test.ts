// Room shapes and every room the game seeds: flats, the Court, Willow Lane, the
// Lantern House. A new location added to PUBLIC_LAYOUTS is checked here for free.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FURNITURE_LIST, MATERIALS } from '../shared/catalogue';
import { findPath } from '../shared/pathfinding';
import { blockedTiles, checkFloor, checkWall } from '../shared/placement';
import { lanternHouseShape } from '../shared/lanternHouse';
import { defaultApartmentLayout, isFloorTile, PUBLIC_LAYOUTS, SHAPES, wallBetween } from '../shared/rooms';
import type { RoomLayout } from '../shared/types';
import { HOUSES } from '../shared/houses';
import { SETTLEMENTS } from '../shared/settlements';
import { emptyLayout, signIn, testUser } from './helpers';
import { BALCONY_SHAPE_ID, balconyHome, balconyIdFor } from '../shared/balcony';
import { rooftopShape } from '../shared/rooftop';
import { GROUND, groundMask, isGroundKind, type GroundKind } from '../shared/ground';
import { Game } from '../server/game';
import { Store } from '../server/store';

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
        // Every letter is a known kind of ground, and ground that can't be walked on
        // (water, beds) is drawn but never walkable: the rules come from shared/ground.ts.
        for (let x = 0; x < row.length; x++) {
          assert.ok(isGroundKind(row[x]), `${shape.id}: unknown ground '${row[x]}' at ${x},${z}`);
          if (!GROUND[row[x] as GroundKind].walkable) assert.ok(!isFloorTile(shape, x, z), `${shape.id}: ${x},${z} is ${GROUND[row[x] as GroundKind].name}, which nobody walks on`);
        }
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

// ---------------------------------------------------------------- outdoor rooms up high

test('the Roof Terrace is open on three sides behind a railing, and windier than the Court', () => {
  assert.ok(rooftopShape.outdoor && rooftopShape.edge === 'railing');
  assert.ok(!rooftopShape.walls.some((w) => w.axis === 'z'), 'no west wall: the west edge is open too');
  assert.ok((rooftopShape.wind ?? 1) > (SHAPES.court.wind ?? 1), 'windier than the Court');
  assert.ok(PUBLIC_LAYOUTS[rooftopShape.id], 'the server seeds it');
});

test('a balcony only takes the shelves it allows, on the floor and on its wall', () => {
  const shape = SHAPES[BALCONY_SHAPE_ID];
  assert.ok(shape.outdoor && shape.decorThemes?.length, 'balconies are outdoor and pick their shelves');
  const layout = emptyLayout();
  const free = (x: number, z: number) => !(x === shape.door.x && z === shape.door.z);
  for (const def of FURNITURE_LIST.filter((d) => d.price !== null || d.theme === 'garden')) {
    const allowed = shape.decorThemes!.includes(def.theme);
    let check;
    if (def.kind === 'wall') {
      check = checkWall(shape, layout, { def: def.id, wall: 'n', u: 4, v: 1 });
    } else {
      // Try every spot, so a piece fails only because of its shelf (or because it's too big).
      check = { ok: false, reason: 'too big' } as ReturnType<typeof checkFloor>;
      for (let z = 1; z < shape.depth && !check.ok; z++) for (let x = 0; x < shape.width && !check.ok; x++) {
        if (free(x, z)) check = checkFloor(shape, layout, { def: def.id, x, z, rot: 0 });
      }
    }
    if (allowed) assert.ok(check.ok || /too big|Off|way/i.test((check as { reason: string }).reason), `${def.id} fits a balcony (${!check.ok && (check as { reason: string }).reason})`);
    else assert.match((check as { reason: string }).reason ?? '', /Only .* fit here/, `${def.id} is refused on a balcony`);
  }
});

test('every home has a balcony: made on first visit, owned with the home, visited on its terms', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  const connect = (id: string) => signIn(game, store, id, testUser(500, { apartmentId: `apt-${id}` })).client;
  try {
    const owner = connect('Ola'), guest = connect('Gus');
    store.saveRoom({ id: 'apt-Ola', name: "Ola's flat", ownerId: 'Ola', ownerName: 'Ola', access: 'open', kind: 'apartment', shape: 'apartment', layout: emptyLayout(), createdAt: 0 });
    const h = game.handlers;
    const balconyId = balconyIdFor('apt-Ola');
    assert.equal(balconyHome(balconyId), 'apt-Ola');
    assert.equal(store.room(balconyId), null, 'no balcony until someone steps out');
    const snap = await h['room.enter'](owner, { roomId: balconyId });
    assert.deepEqual([snap.room.kind, snap.room.ownerId, snap.room.shape], ['balcony', 'Ola', BALCONY_SHAPE_ID]);
    assert.ok(store.room(balconyId), 'and then it is saved');
    assert.throws(() => h['room.enter'](owner, { roomId: balconyIdFor('apt-nobody') }), /does not exist/, 'no home, no balcony');
    assert.ok(!(await h['room.directory'](owner, {})).some((e) => e.roomId === balconyId), 'balconies are not listed in Visit');

    // The owner decorates with garden pieces only, and keeps the ground as it is.
    owner.user.data.inventory = { 'potted-fern': 1, 'log-stool': 1 };
    const garden = FURNITURE_LIST.find((d) => d.id === 'potted-fern')!;
    assert.equal(garden.theme, 'garden');
    await h['edit.place'](owner, { def: 'potted-fern', x: 4, z: 2, rot: 0 });
    assert.throws(() => h['edit.place'](owner, { def: 'log-stool', x: 1, z: 2, rot: 0 }), /fit here/);
    assert.throws(() => h['edit.material'](owner, { surface: 'floor', material: 'oak-planks' }), /indoors/);
    assert.throws(() => h['room.settings'](owner, { access: 'locked' }), /follows your home/);

    // Visitors follow the home's access, not the balcony's own record.
    assert.ok(await h['room.enter'](guest, { roomId: balconyId }));
    assert.throws(() => h['edit.place'](guest, { def: 'potted-fern', x: 3, z: 2, rot: 0 }), /owner/);
    await h['room.enter'](owner, { roomId: 'apt-Ola' });
    await h['room.settings'](owner, { access: 'locked' });
    await h['room.enter'](guest, { roomId: 'court' });
    assert.throws(() => h['room.enter'](guest, { roomId: balconyId }), /locked/, 'a locked home locks its balcony');
    assert.ok(await h['room.enter'](owner, { roomId: balconyId }), 'but never for the owner');
  } finally { game.stop(); store.db.close(); }
});

test('the ground table: every kind is sensible, and groundMask walks exactly the walkable kinds', () => {
  for (const [k, def] of Object.entries(GROUND)) {
    if (def.water) {
      // Water is only walkable where there are stepping stones to walk on.
      assert.equal(def.walkable, !!def.water.stones, `${k}: walkable water needs stepping stones, and stones are for walking on`);
      assert.ok(GROUND[def.water.under] && !GROUND[def.water.under].water, `${k}: water shows real ground under its shore`);
      assert.equal(def.puddles, 0, `${k}: no puddles on water`);
    }
    assert.ok(def.puddles >= 0 && def.puddles <= 1, `${k}: puddles is a share of tiles`);
    if (!def.walkable) assert.equal(def.puddles, 0, `${k}: puddles only form where people walk`);
    if (def.raised) assert.ok(!def.walkable, `${k}: raised soil is planted, not walked on`);
  }
  // Every kind in the table is used somewhere, so none is dead weight.
  const used = new Set(Object.values(SHAPES).flatMap((s) => [...(s.ground ?? []).join('')]));
  for (const k of Object.keys(GROUND)) assert.ok(used.has(k), `${GROUND[k as GroundKind].name} (${k}) is laid out in some area`);
  const row = Object.keys(GROUND).join('');
  const [mask] = groundMask([row]);
  [...row].forEach((k, i) => assert.equal(mask[i] === '#', GROUND[k as GroundKind].walkable, `${k}: walkable in the mask`));
  // Shapes that bring their own mask agree with the table, so no area restates the rules.
  for (const shape of Object.values(SHAPES)) {
    if (shape.ground && shape.mask) assert.deepEqual(shape.mask, groundMask(shape.ground), `${shape.id}: mask comes from groundMask`);
  }
});
