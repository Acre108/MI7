// Room shapes and every room the game seeds: flats, the Court, Willow Lane, the
// Lantern House. A new location added to PUBLIC_LAYOUTS is checked here for free.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FURNITURE_LIST, MATERIALS } from '../shared/catalogue';
import { findPath, reachableFloor } from '../shared/pathfinding';
import { blockedTiles, checkFloor, checkWall, onFixture, wallFixtures } from '../shared/placement';
import { windowDef } from '../shared/windows';
import { lanternHouseShape } from '../shared/lanternHouse';
import { areaAt, defaultApartmentLayout, doorFor, doorFrame, doorTile, doorways, stairLanding, isFloorTile, PUBLIC_LAYOUTS, SHAPES, wallBetween, PUBLIC_ADDRESS, COURT_ID, DOOR_ROWS, WALL_ROW_HEIGHT, courtLayout } from '../shared/rooms';
import { packLayout, unpackLayout } from '../shared/layoutLink';
import type { RoomLayout, Side } from '../shared/types';
import { HOME_SHAPES, HOUSES, PLOT_GARDENS, shapeForSide } from '../shared/houses';
import { houseAt, placeMap } from '../shared/placeMaps';
import { SETTLEMENTS } from '../shared/settlements';
import { addPlayer, emptyLayout, requests, signIn, testUser } from './helpers';
import { annexIdFor, BALCONY_SHAPE_ID, balconyHome, balconyIdFor, balconyLayout, balconyShape, windowsSeenFrom } from '../shared/balcony';
import { FURNITURE } from '../shared/catalogue';
import { rooftopShape } from '../shared/rooftop';
import { GROUND, groundMask, isGroundKind, type GroundKind } from '../shared/ground';
import { Game } from '../server/game';
import { mapBuilding } from '../shared/blockMap';
import { Store } from '../server/store';
import { CORRIDOR_SHAPE_ID, corridorAddress, corridorIdFor, corridorLayout, corridorShape } from '../shared/corridor';
import { BALCONY_STOREY, BAY_WIDTH, COURT_WINGS, floorOf, floorsIn, STARTER_PLACE, STOREY_HEIGHT, type NeighbourBalcony } from '../shared/backdrops';
import { PANEL } from '../shared/links';
import { COMMON_ROOM_SHAPE_ID, commonRoomIdFor, commonRoomLayout } from '../shared/commonRoom';
import { VILLAGE_STREETS, villageLayout } from '../shared/village';
import { VILLAGE_INTERIOR_IDS } from '../shared/villageInteriors';
import { HIGH_STREET_DOOR_HEIGHT } from '../shared/furniture/village';
import { Box3 } from 'three';
import { buildPart } from '../client/src/render/models';

// Each house design, furnished, with the materials of a settlement that uses it: both sides
// of the block, for flats.
const HOMES: [string, () => RoomLayout][] = Object.values(HOUSES).flatMap((h) => {
  const place = SETTLEMENTS.find((s) => s.house === h.id)!;
  return [h, ...(h.back ? [h.back] : []), ...(h.upstairs ? [h.upstairs] : [])].map((d): [string, () => RoomLayout] => [d.shape.id, () => ({ ...d.layout(), floor: place.floor, wall: place.wall })])
    .concat(h.garden ? [[h.garden.id, () => ({ ...emptyLayout(), floor: place.floor, wall: place.wall })]] : []);
});
const SEEDED: [string, () => RoomLayout][] = [['apartment', defaultApartmentLayout], ...Object.entries(PUBLIC_LAYOUTS), ...HOMES, [CORRIDOR_SHAPE_ID, corridorLayout], [COMMON_ROOM_SHAPE_ID, commonRoomLayout],
  // Each place's Common Room has its own touches (shared/commonRoom.ts: LOCAL).
  ...SETTLEMENTS.map((place): [string, () => RoomLayout] => [COMMON_ROOM_SHAPE_ID, () => commonRoomLayout(place)])];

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
    const reachable = reachableFloor(shape, blocked, door);
    for (let z = 0; z < shape.depth; z++) for (let x = 0; x < shape.width; x++) {
      if (!isFloorTile(shape, x, z) || blocked.has(`${x},${z}`) || (x === door[0] && z === door[1])) continue;
      assert.ok(reachable.has(`${x},${z}`), `${id}: tile ${x},${z} is reachable from the door`);
    }
    if (doorFor(shape, 'balcony')) {
      const out: [number, number] = [doorFor(shape, 'balcony')!.x, doorFor(shape, 'balcony')!.z];
      assert.ok(!blocked.has(out.join(',')) && findPath(shape, blocked, door, out), `${id}: the balcony door is open and reachable from the front door`);
    }
  });
}

test('every home has a furnished bathroom, bedroom and kitchen', () => {
  for (const house of Object.values(HOUSES)) {
    for (const design of [house, ...(house.back ? [house.back] : [])]) {
      const floors = [design, ...(house.upstairs ? [house.upstairs] : [])];
      const expected = {
        bathroom: ['bath-tub', 'bath-basin', 'bath-toilet'],
        bedroom: ['quilted-bed'],
        kitchen: ['kitchen-unit'],
      };
      for (const [room, essentials] of Object.entries(expected)) {
        const floor = floors.find(({ shape }) => shape.areas?.some((area) => area.name.toLowerCase().endsWith(room)));
        assert.ok(floor, `${design.shape.id} has a ${room}`);
        const items = floor.layout().items.filter((item) => areaAt(floor.shape, item.x, item.z)?.name.toLowerCase().endsWith(room));
        for (const def of essentials) assert.ok(items.some((item) => item.def === def), `${design.shape.id} has ${def} in the ${room}`);
      }
    }
  }
});

test('flats lead out to a balcony and a corridor; houses to a garden, with stairs up', () => {
  // The starter studio has no balcony door: players have filled its walls, and a new door
  // would push their things out (see the pre-expansion save in saves.test.ts).
  for (const h of Object.values(HOUSES)) {
    for (const d of [h, ...(h.back ? [h.back] : [])]) {
      if (h.garden) {
        assert.ok(doorFor(d.shape, 'garden') && doorFor(d.shape, 'out'), `${d.shape.id}: a back door to the garden and a front door out`);
        assert.ok(h.garden.outdoor && doorFor(h.garden, 'home'), `${d.shape.id}: its garden leads back in`);
        assert.ok(d.shape.stairs && !d.shape.stairs.down && doorFor(d.shape, 'upstairs'), `${d.shape.id}: stairs up`);
        const up = h.upstairs!.shape;
        assert.deepEqual([up.stairs!.x, up.stairs!.z, up.stairs!.dir, !!up.stairs!.down], [d.shape.stairs!.x, d.shape.stairs!.z, d.shape.stairs!.dir, true], `${up.id}: the stairwell is over the stairs`);
        assert.deepEqual([up.width, up.depth], [d.shape.width, d.shape.depth], `${up.id}: the same footprint as downstairs`);
        assert.equal(up.door.to, 'downstairs', `${up.id}: you arrive at the top of the stairs`);
        assert.deepEqual([up.door.x, up.door.z], stairLanding(up), `${up.id}: on the landing beyond the top step`);
      } else {
        assert.ok(doorFor(d.shape, 'balcony') && doorFor(d.shape, 'corridor'), `${d.shape.id}: a balcony door and a front door onto the corridor`);
      }
    }
  }
  assert.ok(!doorFor(SHAPES[BALCONY_SHAPE_ID], 'balcony'), 'a balcony leads back in by its own door');
});

test('indoor rooms say which sides face outdoors, and their balcony doors are on one', () => {
  for (const shape of [...Object.values(SHAPES), ...Object.values(HOUSES).map((h) => h.shape)]) {
    if (shape.outdoor) continue;
    assert.ok(shape.outside, `${shape.id} lists its outside sides`);
    assert.equal(new Set(shape.outside).size, shape.outside!.length, `${shape.id}: no side listed twice`);
    if (doorFor(shape, 'balcony')) assert.ok(shape.outside!.includes(doorFor(shape, 'balcony')!.wall as 'n' | 'w'), `${shape.id}: the balcony door opens onto the outside`);
    if (shape.outsideWindow) assert.ok(FURNITURE[shape.outsideWindow]?.window && FURNITURE[shape.outsideWindow].kind === 'wall', `${shape.id}: its outside walls are glazed with a window`);
    // Built-in windows sit on an outside side, on the wall, clear of the doors and each other.
    const fixtures = wallFixtures(shape);
    for (const w of shape.windows ?? []) {
      // In a real wall, or in the scenery wall along the south or east edge.
      const def = FURNITURE[windowDef(shape, w)], wall = shape.walls.find((x) => x.id === w.wall);
      const length = wall?.length ?? (w.wall === 's' ? shape.width : w.wall === 'e' ? shape.depth : 0);
      assert.ok(def?.window, `${shape.id}: the window at ${w.wall} ${w.u} is a window piece`);
      assert.ok(length && shape.outside!.includes(w.wall as Side), `${shape.id}: the window at ${w.wall} ${w.u} is in an outside wall`);
      assert.ok(w.u >= 0 && w.v >= 0 && w.u + def.size[0] <= length && w.v + def.size[1] <= shape.wallRows, `${shape.id}: the window at ${w.wall} ${w.u} fits its wall`);
      const others = fixtures.filter((f) => !(f.what === 'window' && f.wall === w.wall && f.u === w.u && f.v === w.v));
      assert.ok(!onFixture(others, w.wall, def, w.u, w.v), `${shape.id}: the window at ${w.wall} ${w.u} is clear of the doors and other windows`);
    }
  }
  for (const d of FURNITURE_LIST.filter((f) => f.window)) assert.equal(d.price, null, `${d.id}: windows aren't sold`);
});

test("a home's windows on its balcony side show from the balcony, on the same side of the door", () => {
  const bd = balconyShape.door;
  const wallLength = balconyShape.walls.find((w) => w.id === bd.wall)!.length;
  // The floor with the balcony door: a flat's, or a terraced house's upstairs.
  for (const shape of HOME_SHAPES.filter((x) => doorFor(x, 'balcony'))) {
    const door = doorFor(shape, 'balcony')!;
    const seen = windowsSeenFrom(shape);
    assert.ok(seen.length, `${shape.id}: a new home has a window you can see from its balcony`);
    for (const s of seen) {
      const w = FURNITURE[s.def].size[0];
      assert.ok(s.u >= 0 && s.u + w <= wallLength, `${shape.id}: ${s.def} fits the balcony wall`);
      assert.ok(s.u + w <= bd.u || s.u > bd.u, `${shape.id}: ${s.def} is clear of the balcony door`);
    }
    // A window just past the door inside sits just past it outside: on the far side from
    // outside a north wall, whose left and right swap, and on the same side on a west wall.
    const def = 'cabin-window', w = FURNITURE[def].size[0];
    const [only] = windowsSeenFrom({ ...shape, windows: [{ wall: door.wall, u: door.u - w, v: 2, def }] });
    assert.equal(only.u, door.wall === 'n' ? bd.u + 1 : bd.u - w, `${shape.id}: the window beside the door stays beside it`);
    assert.equal(only.mirror, door.wall === 'n');
  }
});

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
    for (const d of doorways(shape)) {
      // A door is in a real wall, or in the scenery wall along the south or east edge.
      const wall = shape.walls.find((w) => w.id === d.wall);
      assert.ok(d.threshold || d.facade || wall || d.wall === 's' || d.wall === 'e' || (d.wall === 'stairs' && shape.stairs), `${shape.id}: the door on ${d.wall} belongs to a wall, building, threshold, edge or stairs`);
      assert.ok(!(wall && d.wall === 's') && !(wall && d.wall === 'e'), `${shape.id}: wall ids s and e are kept for the edges`);
      if (d.threshold) {
        assert.ok(shape.outdoor && !wall && d.to, `${shape.id}: a threshold is an outdoor exit without a wall`);
        const { x, z, nx, nz } = doorFrame(shape, d);
        assert.deepEqual([x + nx * .5, z + nz * .5], [d.x + .5, d.z + .5]);
        assert.equal(Math.abs(nx) + Math.abs(nz), 1);
      } else if (d.facade) {
        assert.ok(shape.outdoor && !wall && VILLAGE_INTERIOR_IDS.has(d.target!), `${shape.id}: the building doorway leads inside`);
      } else if (!wall) assert.ok(!shape.outdoor, `${shape.id}: only indoor rooms have edge walls to put a door in`);
      // The tile in front of a door is the one at its slot, just inside the wall.
      assert.deepEqual([d.x, d.z], doorTile(shape, d.wall, d.u), `${shape.id}: the door on ${d.wall} at ${d.u} opens onto the tile in front of it`);
      assert.ok(isFloorTile(shape, d.x, d.z), `${shape.id}: the door on ${d.wall} opens onto floor`);
    }
    if (doorFor(shape, 'balcony')) assert.ok(doorFor(shape, 'balcony')!.wall !== shape.door.wall || Math.abs(doorFor(shape, 'balcony')!.u - shape.door.u) > 1, `${shape.id}: the balcony door isn't jammed up against the front door`);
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

test('the village high streets use distinct full-size buildings and open travel thresholds', async t => {
  const store = new Store(':memory:');
  const game = new Game(store);
  t.after(() => { game.stop(); store.db.close(); });
  const player = requests(signIn(game, store, 'lane-walker', testUser()));
  const buildings = new Set<string>();
  assert.equal(HIGH_STREET_DOOR_HEIGHT, DOOR_ROWS * WALL_ROW_HEIGHT);
  for (const place of SETTLEMENTS.filter(place => place.house === 'cottage')) {
    assert.ok(VILLAGE_STREETS.some(street => street.place === place.id), `${place.name} has a high street`);
  }
  const bounds = new Box3();
  for (const street of VILLAGE_STREETS) {
    const { shape } = street;
    assert.equal(shape.walls.length, 0);
    const snap = await player('room.enter', { roomId: shape.id });
    assert.equal(snap.room.address?.place, street.place);
    const exits = shape.id === 'willow-lane' ? ['w', 'e', 's'] : ['w', 'e'];
    assert.deepEqual(snap.links?.filter(link => link.kind === 'out').map(link => [link.door?.threshold?.side, link.to]), exits.map(side => [side, PANEL]));
    assert.deepEqual(snap.room.layout.items, villageLayout(street).items);
    for (const id of new Set(street.buildings)) {
      assert.ok(!buildings.has(id), `${id} belongs to one high street`);
      buildings.add(id);
      const def = FURNITURE[id];
      assert.ok(def.parts.some(part => part.size[1] === HIGH_STREET_DOOR_HEIGHT && part.at[2] > 1 && part.at[1] < .2),
        `${id} has a full-size entrance`);
      const top = Math.max(...def.parts.map(part => bounds.setFromObject(buildPart(part)).max.y));
      assert.ok(Math.abs(top - def.height) < .02, `${id} has the real roof or chimney height (${top})`);
    }
  }
});

test('each high-street frontage opens its own interior and returns to the same storefront', async t => {
  const store = new Store(':memory:');
  const game = new Game(store);
  t.after(() => { game.stop(); store.db.close(); });
  const player = requests(signIn(game, store, 'shop-visitor', testUser()));
  for (const street of VILLAGE_STREETS) {
    let outside = await player('room.enter', { roomId: street.id });
    for (const building of street.frontages) {
      const link = outside.links?.find(link => link.door?.facade?.item === building.door.facade?.item);
      assert.equal(link?.kind, 'building');
      assert.equal(link?.to, building.id);
      assert.equal(link?.label, building.name);
      const door = link!.door!;
      assert.equal(door.facade?.x, doorFrame(street.shape, door).x);
      assert.ok(!blockedTiles(street.shape, outside.room.layout).has(`${door.x},${door.z}`));
      const inside = await player('room.enter', { roomId: building.id, via: { from: street.id, wall: door.wall, u: door.u } });
      assert.equal(inside.room.name, building.name);
      assert.ok(inside.room.layout.items.length > 0);
      const exit = inside.links?.find(link => link.kind === 'street');
      assert.equal(exit?.to, street.id);
      assert.equal(exit?.door?.wall, 's');
      outside = await player('room.enter', { roomId: street.id, via: { from: inside.room.id, wall: exit!.door!.wall, u: exit!.door!.u } });
      const me = outside.occupants.find(occupant => occupant.userId === outside.you)!;
      assert.deepEqual([me.x, me.z], [door.x, door.z]);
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

test('shared spaces have a settlement and the map lists the street rather than each building', async () => {
  const { SETTLEMENT } = await import('../shared/settlements');
  const { PUBLIC_BLURB, PUBLIC_PLACE } = await import('../shared/rooms');
  for (const id of Object.keys(PUBLIC_LAYOUTS)) {
    assert.ok(SETTLEMENT[PUBLIC_PLACE[id]], `${id} is in a real settlement on the map`);
    if (!VILLAGE_INTERIOR_IDS.has(id)) assert.ok(PUBLIC_BLURB[id], `${id} has a line for the map`);
  }
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const settled = signIn(game, store, 'Hal', testUser(0, { apartmentId: 'apt-Hal', settlement: 'saltmere' })).client;
    signIn(game, store, 'Ida', testUser(0, { apartmentId: 'apt-Ida' }));
    for (const [id, owner] of [['apt-Hal', 'Hal'], ['apt-Ida', 'Ida']]) {
      store.saveRoom({ id, name: `${owner}'s home`, ownerId: owner, ownerName: owner, access: 'open', kind: 'apartment', shape: 'apartment', layout: emptyLayout(), createdAt: 0 });
    }
    const dir = await game.handlers['room.directory'](settled, {});
    const where = Object.fromEntries(dir.map((e) => [e.roomId, e.settlement]));
    assert.equal(where['apt-Hal'], 'saltmere', 'a home is where its owner lives');
    assert.equal(where['apt-Ida'], null, 'a home whose owner has not settled is nowhere yet');
    for (const id of Object.keys(PUBLIC_LAYOUTS)) assert.equal(where[id], VILLAGE_INTERIOR_IDS.has(id) ? undefined : PUBLIC_PLACE[id], `${id} has the expected map listing`);
  } finally { game.stop(); store.db.close(); }
});

test('back in from the balcony you arrive at the balcony door, and an old home\'s things are moved out of its way', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const house = HOUSES.flat.shape, out = doorFor(house, 'balcony')!;
    // A home saved before the balcony door, with a pot standing where it now opens.
    store.saveRoom({ id: 'apt-Hal', kind: 'apartment', ownerId: 'Hal', ownerName: 'Hal', name: "Hal's flat", shape: house.id, access: 'open',
      layout: { ...emptyLayout(), items: [{ uid: 'pot', def: 'potted-fern', x: out.x, z: out.z, rot: 0 }, { uid: 'lamp', def: 'globe-lamp', x: house.door.x, z: house.door.z, rot: 0 }] }, createdAt: 0 });
    const { client } = signIn(game, store, 'Hal', testUser(0, { apartmentId: 'apt-Hal' }));
    const h = game.handlers;
    const arrival = async (roomId: string) => {
      const snap = await h['room.enter'](client, { roomId });
      const me = snap.occupants.find((o) => o.userId === 'Hal')!;
      return [me.x, me.z];
    };
    assert.deepEqual(await arrival('court'), [SHAPES.court.door.x, SHAPES.court.door.z]);
    assert.deepEqual(await arrival('apt-Hal'), [house.door.x, house.door.z], 'from anywhere else, in by the front door');
    assert.ok(!store.room('apt-Hal')!.layout.items.some((i) => i.uid === 'pot'), 'the pot is out of the doorway');
    assert.equal(store.userById('Hal')!.data.inventory['potted-fern'], 1, 'and back in the inventory');
    assert.equal(store.userById('Hal')!.data.inventory['globe-lamp'], 1, 'so is anything where a front door has moved to');
    const outside = await h['room.enter'](client, { roomId: balconyIdFor('apt-Hal') });
    assert.ok(outside.windows?.length, "the balcony sees the home's windows behind it");
    assert.deepEqual(outside.windows, windowsSeenFrom(house));
    assert.deepEqual(await arrival('apt-Hal'), [out.x, out.z], 'back from the balcony, in by the balcony door');
  } finally { game.stop(); store.db.close(); }
});

test('windows are part of the building: owned ones are bought back, and nothing hangs over one, inside or on the balcony', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    // A back flat: its windows are in a real wall, where a print could once have hung.
    const house = HOUSES.flat.back!.shape, fixed = house.windows![0];
    const [seen] = windowsSeenFrom(house);
    const refund = (id: string) => FURNITURE[id].boughtBack!;
    // A home from when windows were furniture: one placed, and a print where a window is now built in.
    store.saveRoom({ id: 'apt-Jo', kind: 'apartment', ownerId: 'Jo', ownerName: 'Jo', name: "Jo's flat", shape: house.id, access: 'open',
      address: { place: 'marrowgate', building: 0, bay: 0, side: 'back' },
      layout: { ...emptyLayout(), wallItems: [{ uid: 'win', def: 'cabin-window', wall: 'w', u: 0, v: 2 }, { uid: 'print', def: 'botanical-print', wall: fixed.wall, u: fixed.u, v: fixed.v + 1 }] }, createdAt: 0 });
    // And a balcony with a print where the home's window shows.
    store.saveRoom({ id: balconyIdFor('apt-Jo'), kind: 'balcony', ownerId: 'Jo', ownerName: 'Jo', name: "Jo's balcony", shape: BALCONY_SHAPE_ID, access: 'open',
      layout: { ...balconyLayout(), wallItems: [{ uid: 'bp', def: 'botanical-print', wall: 'n', u: seen.u, v: seen.v + 1 }] }, createdAt: 0 });
    const { client } = signIn(game, store, 'Jo', testUser(0, { apartmentId: 'apt-Jo', inventory: { porthole: 2 } }));
    const jo = () => store.userById('Jo')!.data;
    assert.equal(jo().tokens, 2 * refund('porthole'), 'windows in the inventory are bought back at sign-in');
    assert.ok(!jo().inventory.porthole);
    const h = game.handlers;
    await h['room.enter'](client, { roomId: 'apt-Jo' });
    assert.deepEqual(store.room('apt-Jo')!.layout.wallItems, [], 'the placed window and the print over the built-in one are gone');
    assert.equal(jo().tokens, 2 * refund('porthole') + refund('cabin-window'), 'the placed window is bought back');
    assert.equal(jo().inventory['botanical-print'], 1, 'the print is back in the inventory');
    await h['room.enter'](client, { roomId: balconyIdFor('apt-Jo') });
    assert.deepEqual(store.room(balconyIdFor('apt-Jo'))!.layout.wallItems, [], "the balcony print over the home's window is gone");
    assert.equal(jo().inventory['botanical-print'], 2);
    await assert.rejects(async () => h['edit.wallPlace'](client, { def: 'botanical-print', wall: 'n', u: seen.u, v: seen.v + 1 }), /window/, "nothing hangs over the home's window");
    const fixtures = wallFixtures(balconyShape, windowsSeenFrom(house));
    const clear = [...Array(balconyShape.walls[0].length).keys()].find((u) => !onFixture(fixtures, 'n', FURNITURE['botanical-print'], u, 3))!;
    await h['edit.wallPlace'](client, { def: 'botanical-print', wall: 'n', u: clear, v: 3 });
  } finally { game.stop(); store.db.close(); }
});

test("a corridor's doors line up with its flats' front doors, one for every bay on both sides", () => {
  const street = HOUSES.flat.shape.door, back = HOUSES.flat.back!.shape.door;
  assert.equal(street.wall, 'n', 'a street flat opens onto the corridor north of it');
  assert.equal(back.wall, 's', 'a back flat opens onto the corridor south of it');
  const flats = doorways(corridorShape).filter((d) => d.to === 'flat');
  const starts: number[] = [];
  for (const side of ['street', 'back'] as const) {
    const own = side === 'back' ? back : street;
    const doors = flats.filter((d) => d.flat!.side === side);
    assert.ok(doors.length >= 2, `${side} flats have doors`);
    assert.deepEqual(doors.map((d) => d.flat!.bay), [...doors.keys()], `a door for each ${side} bay, in order`);
    assert.ok(doors.every((d, i) => d.u === doors[0].u + i * BAY_WIDTH), `${side} doors are a bay apart`);
    assert.ok(doors.every((d) => d.wall === (side === 'back' ? 'n' : 's')), `${side} doors are on the side their flats are`);
    // Each door is as far into its bay as the flat's own front door is into the flat.
    starts.push(doors[0].u - own.u);
  }
  assert.equal(starts[0], starts[1], "both sides' bays start at the same place along the corridor");
  assert.equal(corridorShape.door.to, 'lift', 'you arrive in a corridor by its lift');
});

test('flats open onto their building\'s shared corridor, whose doors lead into each home on its terms', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const at = { place: 'marrowgate', building: 0 };
    const home = (id: string, bay: number, side: 'street' | 'back', access: 'open' | 'locked') => {
      const design = side === 'back' ? HOUSES.flat.back! : HOUSES.flat;
      store.saveRoom({ id, kind: 'apartment', ownerId: id.slice(4), ownerName: id.slice(4), name: `${id.slice(4)}'s flat`, shape: design.shape.id, access,
        layout: { ...emptyLayout(), ...design.layout() }, createdAt: 0, address: { ...at, bay, ...(side === 'back' ? { side } : {}) } });
    };
    home('apt-Kit', 0, 'street', 'open');
    home('apt-Lou', 2, 'back', 'locked');
    addPlayer(store, 'Lou', testUser(0, { apartmentId: 'apt-Lou', settlement: 'marrowgate' }));
    const { client } = signIn(game, store, 'Kit', testUser(0, { apartmentId: 'apt-Kit', settlement: 'marrowgate' }));
    const h = game.handlers;
    const inFlat = await h['room.enter'](client, { roomId: 'apt-Kit' });
    const out = inFlat.links!.find((l) => l.kind === 'corridor');
    assert.equal(out?.to, corridorIdFor(at), 'the front door opens onto the building\'s corridor');
    const corridor = await h['room.enter'](client, { roomId: out!.to });
    const me = () => corridor.occupants.find((o) => o.userId === 'Kit')!;
    const kitDoor = corridor.links!.find((l) => l.to === 'apt-Kit')!;
    assert.deepEqual([me().x, me().z], [kitDoor.door!.x, kitDoor.door!.z], 'out of a flat, you come into the corridor at its door');
    assert.equal(kitDoor.door!.flat!.bay, 0);
    assert.equal(kitDoor.label, "Kit's flat", 'its door carries the home\'s name');
    const louDoor = corridor.links!.find((l) => l.to === 'apt-Lou')!;
    assert.deepEqual([louDoor.door!.flat, louDoor.locked], [{ side: 'back', bay: 2 }, true], "a locked flat's door stays shut");
    assert.equal(corridor.links!.filter((l) => l.kind === 'flat').length, 2, 'empty flats have no way in');
    assert.equal(corridor.links!.find((l) => l.kind === 'lift')?.to, PANEL, 'the lift opens the "where to?" panel');
    const fromCourt = await h['room.enter'](client, { roomId: 'court' });
    assert.ok(fromCourt);
    const again = await h['room.enter'](client, { roomId: corridorIdFor(at) });
    const arrived = again.occupants.find((o) => o.userId === 'Kit')!;
    assert.deepEqual([arrived.x, arrived.z], [corridorShape.door.x, corridorShape.door.z], 'from anywhere else, you come up in the lift');
    const listed = await h['room.directory'](client, {});
    assert.ok(!listed.some((e) => e.roomId.startsWith('corridor:')), 'corridors are not in the directory');
    await assert.rejects(async () => h['room.enter'](client, { roomId: 'corridor:fernhollow:0' }), /does not exist/, 'only places of flats have corridors');
  } finally { game.stop(); store.db.close(); }
});

test('a home saved before its redesign keeps what still fits, and the rest goes back to the inventory', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const shape = HOUSES.flat.shape;
    // An old, bigger flat: a sofa past the new east wall, a vase standing on it, and a lamp
    // in what is now the middle of the floor. The stool is in a new partition doorway.
    const bedroomWall = shape.partitions!.find((p) => p.doors.length > 1)!;
    store.saveRoom({ id: 'apt-Mo', kind: 'apartment', ownerId: 'Mo', ownerName: 'Mo', name: "Mo's flat", shape: shape.id, access: 'open', createdAt: 0,
      address: { place: 'marrowgate', building: 0, bay: 0 },
      layout: { ...emptyLayout(), items: [
        { uid: 'sofa', def: 'oval-table', x: shape.width - 1, z: 2, rot: 0 },
        { uid: 'vase', def: 'tulip-vase', x: shape.width - 1, z: 2, rot: 0, parent: 'sofa' },
        { uid: 'lamp', def: 'globe-lamp', x: 3, z: 3, rot: 0 },
        { uid: 'stool', def: 'log-stool', x: bedroomWall.x, z: bedroomWall.z + bedroomWall.doors[1], rot: 0 },
      ], wallItems: [{ uid: 'print', def: 'abstract-print', wall: 'n', u: shape.width - 1, v: 2 }] } });
    const { client } = signIn(game, store, 'Mo', testUser(0, { apartmentId: 'apt-Mo', settlement: 'marrowgate' }));
    const snap = await game.handlers['room.enter'](client, { roomId: 'apt-Mo' });
    assert.deepEqual(snap.room.layout.items.map((i) => i.uid), ['lamp'], 'what still fits stays where it was');
    assert.deepEqual(snap.room.layout.wallItems, [], 'a print hanging off the end of the wall comes down');
    const inv = store.userById('Mo')!.data.inventory;
    assert.deepEqual([inv['oval-table'], inv['tulip-vase'], inv['abstract-print'], inv['log-stool']], [1, 1, 1, 1], 'and back in the inventory, with what stood on it');
  } finally { game.stop(); store.db.close(); }
});

test('a garden saved before its place was mapped becomes its plot, keeping what still fits', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const terrace = HOUSES.terrace, old = terrace.garden!;
    const address = { place: 'fernhollow', building: 0, bay: 0 };
    const plot = PLOT_GARDENS[houseAt(placeMap('fernhollow')!, address)!.size];
    assert.notEqual(plot.id, old.id);
    assert.ok(plot.width < old.width, 'the plot is narrower than the old garden, so something falls off its edge');
    store.saveRoom({ id: 'apt-Rue', kind: 'apartment', ownerId: 'Rue', ownerName: 'Rue', name: "Rue's house", shape: terrace.shape.id, access: 'open',
      layout: { ...emptyLayout(), ...terrace.layout() }, createdAt: 0, address });
    // Its old garden, with a fern on the patio by the house and another past the plot's edge.
    const gardenId = annexIdFor('apt-Rue', 'garden');
    store.saveRoom({ id: gardenId, kind: 'garden', ownerId: 'Rue', ownerName: 'Rue', name: "Rue's back garden", shape: old.id, access: 'open', createdAt: 0, address,
      layout: { ...balconyLayout(), items: [
        { uid: 'near', def: 'potted-fern', x: 1, z: 0, rot: 0 },
        { uid: 'far', def: 'potted-fern', x: old.width - 1, z: 0, rot: 0 },
      ] } });
    const { client } = signIn(game, store, 'Rue', testUser(0, { apartmentId: 'apt-Rue', settlement: 'fernhollow' }));
    const snap = await game.handlers['room.enter'](client, { roomId: gardenId });
    assert.equal(snap.room.shape, plot.id, 'the garden takes its plot\'s shape');
    assert.equal(store.room(gardenId)!.shape, plot.id, 'and is saved that way');
    assert.deepEqual(snap.room.layout.items.map((i) => i.uid), ['near'], 'what still fits stays where it was');
    assert.equal(store.userById('Rue')!.data.inventory['potted-fern'], 1, 'and the rest goes back to the inventory');
  } finally { game.stop(); store.db.close(); }
});

test('a house leads out to its garden and up its stairs, each way arriving at the right door', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const terrace = HOUSES.terrace, cottage = HOUSES.cottage;
    const save = (id: string, owner: string, house: typeof terrace, place: string) => store.saveRoom({
      id, kind: 'apartment', ownerId: owner, ownerName: owner, name: `${owner}'s house`, shape: house.shape.id, access: 'open',
      layout: { ...emptyLayout(), ...house.layout() }, createdAt: 0, address: { place, building: 0, bay: 0 } });
    save('apt-Ned', 'Ned', terrace, 'fernhollow');
    // A cottage from before gardens, with things still out on its balcony.
    save('apt-Oz', 'Oz', cottage, 'thistle-end');
    store.saveRoom({ id: balconyIdFor('apt-Oz'), kind: 'balcony', ownerId: 'Oz', ownerName: 'Oz', name: "Oz's balcony", shape: BALCONY_SHAPE_ID, access: 'open', createdAt: 0,
      layout: { ...balconyLayout(), items: [{ uid: 'pot', def: 'potted-fern', x: 1, z: 2, rot: 0 }] } });
    addPlayer(store, 'Oz', testUser(0, { apartmentId: 'apt-Oz', settlement: 'thistle-end' }));
    const { client } = signIn(game, store, 'Ned', testUser(0, { apartmentId: 'apt-Ned', settlement: 'fernhollow' }));
    const h = game.handlers;
    const at = async (roomId: string) => {
      const snap = await h['room.enter'](client, { roomId });
      const me = snap.occupants.find((o) => o.userId === 'Ned')!;
      return { snap, tile: [me.x, me.z] };
    };
    const home = await at('apt-Ned');
    const kinds = home.snap.links!.map((l) => l.kind).sort();
    assert.deepEqual(kinds, ['garden', 'out', 'upstairs'], 'a house: its front door out, the back door to the garden, the stairs up');
    assert.equal(home.snap.links!.find((l) => l.kind === 'out')!.to, PANEL, 'the front door opens the "where to?" panel');
    const garden = await at(annexIdFor('apt-Ned', 'garden'));
    assert.equal(garden.snap.room.shape, PLOT_GARDENS[houseAt(placeMap('fernhollow')!, home.snap.room.address!)!.size].id, 'its garden is made the first time anyone goes out, filling its plot on the map');
    assert.deepEqual(garden.snap.room.address, home.snap.room.address, 'at the home\'s address');
    assert.deepEqual(garden.snap.room.layout.items, [], 'and it starts bare');
    const back = await at('apt-Ned');
    assert.deepEqual(back.tile, [doorFor(terrace.shape, 'garden')!.x, doorFor(terrace.shape, 'garden')!.z], 'back in from the garden, through the back door');
    const up = await at(annexIdFor('apt-Ned', 'upstairs'));
    assert.deepEqual(up.tile, stairLanding(terrace.upstairs!.shape), 'up the stairs, onto the landing');
    const balconyLink = up.snap.links!.find((l) => l.kind === 'balcony');
    assert.equal(balconyLink?.to, balconyIdFor('apt-Ned'), 'a terraced house\'s balcony is off its upstairs');
    const balcony = await at(balconyIdFor('apt-Ned'));
    assert.equal(balcony.snap.links!.find((l) => l.kind === 'home')!.to, annexIdFor('apt-Ned', 'upstairs'), 'and leads back in upstairs');
    assert.ok(balcony.snap.windows!.length, 'showing the upstairs windows behind it');
    const upAgain = await at(annexIdFor('apt-Ned', 'upstairs'));
    assert.deepEqual(upAgain.tile, [doorFor(terrace.upstairs!.shape, 'balcony')!.x, doorFor(terrace.upstairs!.shape, 'balcony')!.z], 'back in from the balcony, through its door');
    const down = await at('apt-Ned');
    assert.deepEqual(down.tile, [terrace.shape.stairs!.x, terrace.shape.stairs!.z], 'down the stairs, at their foot');
    const listed = await h['room.directory'](client, {});
    assert.ok(!listed.some((e) => e.roomId.includes('~')), 'a home\'s other rooms are not in the directory');
    // A cottage gave up its balcony for a garden.
    const cottageHome = await at('apt-Oz');
    assert.ok(!cottageHome.snap.links!.some((l) => l.kind === 'balcony'), 'a cottage has no balcony now');
    assert.deepEqual(store.room(balconyIdFor('apt-Oz'))!.layout.items, [], 'what was on it is cleared away');
    assert.equal(store.userById('Oz')!.data.inventory['potted-fern'], 1, 'and back in its owner\'s inventory');
    await assert.rejects(async () => h['room.enter'](client, { roomId: annexIdFor('apt-Ned', 'garden').replace('Ned', 'Nobody') }), /does not exist/);
  } finally { game.stop(); store.db.close(); }
});

test('every place has a Common Room, on the map, whose door leads out again', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const { client } = signIn(game, store, 'Pip', testUser(0, { settlement: 'fernhollow' }));
    const listed = await game.handlers['room.directory'](client, {});
    for (const place of SETTLEMENTS) {
      const room = store.room(commonRoomIdFor(place.id));
      assert.ok(room && room.kind === 'public' && room.shape === COMMON_ROOM_SHAPE_ID, `${place.name} has a Common Room`);
      assert.equal(listed.find((e) => e.roomId === room.id)?.settlement, place.id, `${place.name}'s is on the map in ${place.name}`);
    }
    const snap = await game.handlers['room.enter'](client, { roomId: commonRoomIdFor('fernhollow') });
    assert.deepEqual(snap.links!.map((l) => [l.kind, l.to]), [['out', PANEL]], 'its front door opens the "where to?" panel');
  } finally { game.stop(); store.db.close(); }
});

test("flats are on every floor, each with its own corridor; the starter studio is a flat in Pebble Court's block", async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    assert.deepEqual(corridorAddress('corridor:marrowgate:0'), { place: 'marrowgate', building: 0, floor: BALCONY_STOREY }, 'a corridor saved before floors is on the second');
    const top = Math.max(...floorsIn('marrowgate'));
    const flat = (id: string, floor: number) => store.saveRoom({ id, kind: 'apartment', ownerId: id.slice(4), ownerName: id.slice(4), name: `${id.slice(4)}'s flat`, shape: HOUSES.flat.shape.id, access: 'open',
      layout: emptyLayout(), createdAt: 0, address: { place: 'marrowgate', building: 0, bay: 1, floor } });
    flat('apt-Quin', 1);
    flat('apt-Rae', top);
    // A starter studio from before, with no address yet.
    store.saveRoom({ id: 'apt-Sol', kind: 'apartment', ownerId: 'Sol', ownerName: 'Sol', name: "Sol's flat", shape: 'apartment', access: 'open', layout: defaultApartmentLayout(), createdAt: 0 });
    addPlayer(store, 'Rae', testUser(0, { apartmentId: 'apt-Rae', settlement: 'marrowgate' }));
    const { client } = signIn(game, store, 'Quin', testUser(0, { apartmentId: 'apt-Quin', settlement: 'marrowgate' }));
    const h = game.handlers;
    const enter = (roomId: string) => h['room.enter'](client, { roomId });
    const low = await enter('apt-Quin');
    const lowCorridor = low.links!.find((l) => l.kind === 'corridor')!.to;
    assert.equal(lowCorridor, corridorIdFor({ place: 'marrowgate', building: 0, floor: 1 }), 'a first-floor flat opens onto the first-floor corridor');
    const c1 = await enter(lowCorridor);
    assert.ok(c1.room.name.endsWith('Floor 1'), 'which says which floor it is');
    assert.deepEqual(c1.links!.filter((l) => l.kind === 'flat').map((l) => l.to), ['apt-Quin'], "with only that floor's flats along it");
    const cTop = await enter(corridorIdFor({ place: 'marrowgate', building: 0, floor: top }));
    assert.deepEqual(cTop.links!.filter((l) => l.kind === 'flat').map((l) => l.to), ['apt-Rae'], 'the top floor has its own');
    await assert.rejects(async () => enter(corridorIdFor({ place: 'marrowgate', building: 0, floor: top + 1 })), /does not exist/, 'no corridor above the top floor');
    await assert.rejects(async () => enter(corridorIdFor({ place: 'marrowgate', building: 0, floor: 0 })), /does not exist/, 'or on the ground floor');
    // The studio loads as a city flat in the starter block, with a corridor of its own.
    const sol = await enter('apt-Sol');
    assert.equal(sol.room.shape, shapeForSide(HOUSES.flat.shape.id, sol.room.address!.side), 'the studio is a city flat now');
    assert.equal(sol.room.address!.place, STARTER_PLACE, "in Pebble Court's own block");
    assert.ok(floorsIn(STARTER_PLACE).includes(floorOf(sol.room.address!)), 'on one of its floors');
    const solCorridor = sol.links!.find((l) => l.kind === 'corridor')!.to;
    assert.ok((await enter(solCorridor)).links!.some((l) => l.to === 'apt-Sol'), 'whose door is along its corridor');
  } finally { game.stop(); store.db.close(); }
});

test("the Court sits in its block, with the neighbours' balconies round it as they've set them out", async () => {
  const store = new Store(':memory:');
  // A Court saved with an old layout: the server refreshes a shared place from the code.
  store.saveRoom({ id: COURT_ID, kind: 'public', ownerId: null, ownerName: 'Everyone', name: 'The Court', shape: COURT_ID, access: 'open', createdAt: 0, layout: emptyLayout() });
  const game = new Game(store);
  try {
    assert.deepEqual(store.room(COURT_ID)!.layout.items.map((i) => i.uid), PUBLIC_LAYOUTS[COURT_ID]().items.map((i) => i.uid), 'its layout comes from the code');
    assert.deepEqual(store.room(COURT_ID)!.address, PUBLIC_ADDRESS[COURT_ID], 'and it stands in Pebble Court’s block');
    const flat = (id: string, side: 'street' | 'back', building: number, floor: number) => store.saveRoom({ id, kind: 'apartment', ownerId: id.slice(4), ownerName: id.slice(4), name: 'Flat', shape: HOUSES.flat.shape.id, access: 'open',
      layout: emptyLayout(), createdAt: 0, address: { place: STARTER_PLACE, building, bay: 1, floor, ...(side === 'back' ? { side } : {}) } });
    const balcony = (home: string, items: { uid: string; def: string; x: number; z: number; rot: 0 }[]) => store.saveRoom({ id: balconyIdFor(home), kind: 'balcony', ownerId: home.slice(4), ownerName: home.slice(4), name: 'Balcony', shape: BALCONY_SHAPE_ID, access: 'open', createdAt: 0, layout: { ...balconyLayout(), items } });
    const chair = [{ uid: 'c', def: 'wicker-chair', x: 2, z: 2, rot: 0 as const }];
    flat('apt-Tam', 'back', 1, 3); balcony('apt-Tam', chair);
    flat('apt-Uma', 'back', 2, 1); balcony('apt-Uma', []);
    flat('apt-Vic', 'street', 1, 2); balcony('apt-Vic', chair);
    const { client } = signIn(game, store, 'Wes', testUser(0));
    const court = await game.handlers['room.enter'](client, { roomId: COURT_ID });
    const bySpot = (list: NeighbourBalcony[] = []) => [...list].sort((a, b) => a.building - b.building || a.floor - b.floor);
    assert.deepEqual(bySpot(court.neighbours), [{ building: 1, side: 'back', bay: 1, floor: 3, items: chair }, { building: 2, side: 'back', bay: 1, floor: 1, items: [] }],
      "every lived-in balcony round it, bare where they've put nothing out yet, but not a street balcony out of reach");
    assert.deepEqual(court.links!.map((l) => [l.kind, l.to]), [['out', PANEL]], 'its door leads into the block');
    const roof = await game.handlers['room.enter'](client, { roomId: rooftopShape.id });
    assert.deepEqual(bySpot(roof.neighbours), bySpot(court.neighbours), 'the roof looks down into the Court, at the same balconies round it');
    assert.deepEqual(roof.court!.items.map((i) => i.uid), store.room(COURT_ID)!.layout.items.map((i) => i.uid), "and the Court's pieces, as they're set out");
    assert.deepEqual(roof.court!.people.map((p) => p.id), [], 'and nobody in it now that Wes is up here');
    assert.deepEqual(roof.room.address, PUBLIC_ADDRESS[rooftopShape.id], 'the Roof Terrace is on top of the same block');
    assert.deepEqual(roof.links!.map((l) => [l.kind, l.to]), [['out', PANEL]], 'and its door leads down');
    assert.equal(SHAPES[COURT_ID].wallRows * WALL_ROW_HEIGHT, STOREY_HEIGHT, "the Court's walls are a storey high: the wings' ground floor");
  } finally { game.stop(); store.db.close(); }
});

test('a back flat in the Court’s block looks down into the Court: its pieces, its people as they move, and the balconies round it', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const flat = (id: string, side: 'street' | 'back', building: number, floor: number) => store.saveRoom({ id, kind: 'apartment', ownerId: id.slice(4), ownerName: id.slice(4), name: 'Flat', shape: shapeForSide(HOUSES.flat.shape.id, side), access: 'open',
      layout: emptyLayout(), createdAt: 0, address: { place: STARTER_PLACE, building, bay: 1, floor, ...(side === 'back' ? { side } : {}) } });
    const balcony = (home: string, items: { uid: string; def: string; x: number; z: number; rot: 0 }[]) => store.saveRoom({ id: balconyIdFor(home), kind: 'balcony', ownerId: home.slice(4), ownerName: home.slice(4), name: 'Balcony', shape: BALCONY_SHAPE_ID, access: 'open', createdAt: 0, address: store.room(home)!.address, layout: { ...balconyLayout(), items } });
    const chair = [{ uid: 'c', def: 'wicker-chair', x: 2, z: 2, rot: 0 as const }];
    flat('apt-Xan', 'back', 2, 2); balcony('apt-Xan', chair);
    flat('apt-Yu', 'back', 0, 3); balcony('apt-Yu', chair);
    flat('apt-Zed', 'street', 2, 2);
    flat('apt-Bo', 'street', 2, 2); store.saveRoom({ ...store.room('apt-Bo')!, address: { place: STARTER_PLACE, building: 2, bay: 0, floor: 2 } });
    flat('apt-Abe', 'back', COURT_WINGS, 2);
    const xan = signIn(game, store, 'Xan', testUser(0));
    const wes = signIn(game, store, 'Wes', testUser(0));
    const tick = () => { for (const fn of game.onTick) fn(Date.now(), game.rooms); };
    const arrive = () => { game.rooms.get(COURT_ID)!.occupants.get('Wes')!.start -= 60_000; };
    await game.handlers['room.enter'](wes.client, { roomId: COURT_ID });
    arrive();
    const view = await game.handlers['room.enter'](xan.client, { roomId: balconyIdFor('apt-Xan') });
    assert.deepEqual(view.court!.items.map((i) => i.uid), store.room(COURT_ID)!.layout.items.map((i) => i.uid), "the Court's pieces, as they're set out");
    assert.deepEqual(view.court!.people.map((p) => [p.id, p.x, p.z]), [['Wes', 1, 3]], 'and who is in it, where they stand');
    const bySpot = (list: NeighbourBalcony[] = []) => [...list].sort((a, b) => a.building - b.building || a.bay - b.bay || a.floor - b.floor);
    assert.deepEqual(bySpot(view.neighbours), [{ building: 0, side: 'back', bay: 1, floor: 3, items: chair }, { building: 2, side: 'street', bay: 0, floor: 2, items: [] }, { building: 2, side: 'street', bay: 1, floor: 2, items: [] }],
      'the balconies round the Court, and the lived-in ones near enough to see, but not your own');
    // Someone walks across the Court: the balcony hears where they are at the next tick, once.
    await requests(wes)('move', { x: 8, z: 5 });
    arrive();
    xan.sent.length = 0;
    tick(); tick();
    const moves = xan.sent.filter((m) => m.t === 'court.people');
    assert.equal(moves.length, 1, 'one update per change');
    assert.deepEqual(moves[0].t === 'court.people' && moves[0].people.map((p) => [p.id, p.x, p.z]), [['Wes', 8, 5]], 'with their new place');
    // Leaving takes them out of the view, and blocking keeps them out of it.
    await game.handlers['room.enter'](wes.client, { roomId: balconyIdFor('apt-Yu') });
    tick();
    assert.deepEqual(xan.sent.filter((m) => m.t === 'court.people').at(-1), { t: 'court.people', roomId: balconyIdFor('apt-Xan'), people: [] }, 'they go when they leave');
    await game.handlers['room.enter'](wes.client, { roomId: COURT_ID });
    await requests(xan)('safety.block', { userId: 'Wes' });
    const blocked = await game.handlers['room.enter'](xan.client, { roomId: balconyIdFor('apt-Xan') });
    assert.deepEqual(blocked.court!.people, [], "someone you've blocked isn't shown");
    // Only back flats in the Court's four wings look into it.
    const street = await game.handlers['room.enter'](wes.client, { roomId: balconyIdFor('apt-Zed') });
    assert.equal(street.court, undefined, 'a street flat looks onto the street');
    assert.deepEqual(street.neighbours, [{ building: 2, side: 'street', bay: 0, floor: 2, items: [] }],
      "its lived-in neighbours close by, but not someone who's blocked you, nor balconies out of reach");
    const beyond = await game.handlers['room.enter'](wes.client, { roomId: balconyIdFor('apt-Abe') });
    assert.equal(beyond.court, undefined, 'a back flat beyond the wings looks into a courtyard of its own');
  } finally { game.stop(); store.db.close(); }
});

test('Port Schelling is the rest of Pebble Court’s city: flats across a street see each other’s balconies, whichever place they’re in', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const flat = (id: string, place: string, building: number, bay: number) => store.saveRoom({ id, kind: 'apartment', ownerId: id.slice(4), ownerName: id.slice(4), name: 'Flat', shape: HOUSES.flat.shape.id, access: 'open',
      layout: emptyLayout(), createdAt: 0, address: { place, building, bay, floor: 2 } });
    const chair = [{ uid: 'c', def: 'wicker-chair', x: 2, z: 2, rot: 0 as const }];
    // The Court's west wing and Port Schelling's first east wing face each other across a side street.
    flat('apt-Kit', STARTER_PLACE, 3, 3);
    flat('apt-Lou', 'marrowgate', 1, 0);
    store.saveRoom({ id: balconyIdFor('apt-Lou'), kind: 'balcony', ownerId: 'Lou', ownerName: 'Lou', name: 'Balcony', shape: BALCONY_SHAPE_ID, access: 'open', createdAt: 0,
      address: store.room('apt-Lou')!.address, layout: { ...balconyLayout(), items: chair } });
    const kit = signIn(game, store, 'Kit', testUser(0)), lou = signIn(game, store, 'Lou', testUser(0));
    const fromCourt = await game.handlers['room.enter'](kit.client, { roomId: balconyIdFor('apt-Kit') });
    const across = mapBuilding(store.room('apt-Lou')!.address!)!;
    assert.ok(across < 0, 'Port Schelling’s buildings are west of the Court on the map');
    assert.deepEqual(fromCourt.neighbours, [{ building: across, side: 'street', bay: 0, floor: 2, items: chair }], 'Lou’s balcony, by its building on the map');
    const fromPort = await game.handlers['room.enter'](lou.client, { roomId: balconyIdFor('apt-Lou') });
    assert.deepEqual(fromPort.neighbours, [{ building: 3, side: 'street', bay: 3, floor: 2, items: [] }], 'and Kit’s, lived in but bare');
  } finally { game.stop(); store.db.close(); }
});

test("along a row, a balcony or garden shows its lived-in neighbours as they've set them out", async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    type Item = { uid: string; def: string; x: number; z: number; rot: 0 };
    const home = (id: string, place: string, house: keyof typeof HOUSES, building: number, bay: number, extra: { floor?: number; side?: 'back' } = {}) =>
      store.saveRoom({ id, kind: 'apartment', ownerId: id.slice(4), ownerName: id.slice(4), name: 'Home', shape: shapeForSide(HOUSES[house].shape.id, extra.side ?? 'street'), access: 'open',
        layout: emptyLayout(), createdAt: 0, address: { place, building, bay, ...extra } });
    const annex = (homeId: string, kind: 'balcony' | 'garden', items: Item[]) => {
      const h = store.room(homeId)!;
      store.saveRoom({ id: annexIdFor(homeId, kind), kind, ownerId: h.ownerId, ownerName: h.ownerName, name: kind, shape: kind === 'balcony' ? BALCONY_SHAPE_ID : HOUSES.terrace.garden!.id,
        access: 'open', createdAt: 0, address: h.address, layout: { ...balconyLayout(), items } });
    };
    const pot = [{ uid: 'p', def: 'watering-can', x: 1, z: 1, rot: 0 as const }];
    assert.ok(!placeMap('saltmere'), 'Stoa is drawn from a row');
    // A terrace of houses by the sea, a house to a building: yours, and the neighbours close by.
    home('apt-Ana', 'saltmere', 'terrace', 1, 0);
    home('apt-Ben', 'saltmere', 'terrace', 2, 0); annex('apt-Ben', 'balcony', pot);
    home('apt-Cal', 'saltmere', 'terrace', 0, 0);
    home('apt-Fay', 'saltmere', 'terrace', 30, 0); annex('apt-Fay', 'balcony', pot);
    home('apt-Gil', 'saltmere', 'terrace', 3, 0); annex('apt-Gil', 'balcony', pot);
    const ana = signIn(game, store, 'Ana', testUser(0));
    store.block('Gil', 'Ana');
    const terrace = await game.handlers['room.enter'](ana.client, { roomId: balconyIdFor('apt-Ana') });
    const bySpot = (list: NeighbourBalcony[] = []) => [...list].sort((a, b) => a.building - b.building || a.bay - b.bay);
    const floor = floorOf(store.room('apt-Ana')!.address!);
    assert.deepEqual(bySpot(terrace.neighbours), [{ building: 0, side: 'street', bay: 0, floor, items: [] }, { building: 2, side: 'street', bay: 0, floor, items: pot }],
      "next door either side, bare where they've put nothing out, but not out of reach, or someone who's blocked you");
    // Houses by the sea: a garden sees its neighbours' gardens, not their balconies.
    home('apt-Hal', 'saltmere', 'terrace', 20, 0);
    home('apt-Ivy', 'saltmere', 'terrace', 21, 0); annex('apt-Ivy', 'garden', pot); annex('apt-Ivy', 'balcony', [{ ...pot[0], def: 'succulent' }]);
    const hal = signIn(game, store, 'Hal', testUser(0));
    const garden = await game.handlers['room.enter'](hal.client, { roomId: annexIdFor('apt-Hal', 'garden') });
    assert.deepEqual(garden.neighbours, [{ building: 21, side: 'street', bay: 0, floor, items: pot }], 'their garden as they set it out');
    const balcony = await game.handlers['room.enter'](hal.client, { roomId: balconyIdFor('apt-Hal') });
    assert.deepEqual(balcony.neighbours?.map((n) => n.items.map((i) => i.def)), [['succulent']], 'and from the balcony, their balcony');
  } finally { game.stop(); store.db.close(); }
});

test("a Common Room saved before places had their own touches takes its place's pieces, floor and walls", () => {
  const store = new Store(':memory:');
  const village = SETTLEMENTS.find((s) => s.tier === 'rural' && s.kind !== 'Farm')!;
  const id = commonRoomIdFor(village.id);
  store.saveRoom({
    id, kind: 'public', ownerId: null, ownerName: 'Everyone', name: `${village.name} Common Room`,
    shape: COMMON_ROOM_SHAPE_ID, access: 'open', layout: commonRoomLayout(), createdAt: 1,
    address: { place: village.id, building: 0, bay: 0 },
  });
  const game = new Game(store);
  try {
    const layout = store.room(id)!.layout;
    const local = commonRoomLayout(village);
    assert.equal(layout.floor, village.floor);
    assert.equal(layout.wall, village.wall);
    const uids = new Set([...layout.items, ...layout.wallItems].map((it) => it.uid));
    for (const it of [...local.items, ...local.wallItems]) assert.ok(uids.has(it.uid), `${it.uid} is in the room`);
    assert.equal(layout.items.length, local.items.length, 'nothing shared is left beside the local pieces');
  } finally { game.stop(); store.db.close(); }
});

test('a layout packed into a view link unpacks the same, and junk unpacks to nothing', () => {
  // A name with every character up to ÿ, so the packing has to use its two address-safe letters.
  const uid = Array.from({ length: 256 }, (_, i) => String.fromCharCode(i)).join('');
  const layout = { ...courtLayout(), items: [...courtLayout().items, { uid, def: 'wicker-chair', x: 1, z: 2, rot: 1 as const }] };
  const packed = packLayout(layout);
  assert.match(packed, /^[A-Za-z0-9_-]+$/, 'safe in an address without escaping');
  assert.ok(packed.includes('-') && packed.includes('_'));
  assert.deepEqual(unpackLayout(packed), layout);
  assert.equal(unpackLayout('not a layout'), null);
  assert.equal(unpackLayout(packLayout({ floor: 'x' } as never)), null);
});
