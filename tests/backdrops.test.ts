// Backdrops: the scenery round a balcony (shared/backdrops.ts) and the addresses that place
// each home on its street. The server side of addresses (moving house, old saves) is in
// settlements.test.ts and saves.test.ts.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LineSegments, Points, PointsMaterial, Texture } from 'three';
import { BackdropWeather } from '../client/src/render/backdropWeather';
import {
  addressAt, addressIndex, BACKDROP_GROUND_HALF, BACKDROP_LIST, BACKDROPS, backdropFor, backdropReach,
  buildingTint, COURT_WINGS, freeAddress, overlooksCourt, placeBackdrop, sameAddress, STARTER_PLACE, streetLife, sidesIn, floorsIn, floorOf, hasFlats, type Address } from '../shared/backdrops';
import { balconyShape } from '../shared/balcony';
import { BACKDROP_MIN_ZOOM, MIN_ZOOM } from '../shared/camera';
import { GROUND, isGroundKind } from '../shared/ground';
import { SETTLEMENTS } from '../shared/settlements';
import { HOUSES } from '../shared/houses';
import { SHAPES } from '../shared/rooms';
import { WEATHER_FX } from '../shared/weather';
import { VILLAGE_STREETS, WILLOW_LANE_PAVEMENT } from '../shared/village';
import { assertUniqueIds } from './helpers';

test('precipitation covers the scenery outside the room and follows weather detail', () => {
  const weather = new BackdropWeather();
  const [rain, snow] = weather.group.children;
  assert.ok(rain instanceof LineSegments && snow instanceof Points && snow.material instanceof PointsMaterial);
  // The renderer normally paints this texture onto a canvas. These checks need only the geometry.
  snow.material.map = new Texture();
  const { width, depth } = balconyShape;
  const update = (kind: 'rain' | 'snow' | 'clear', detail: 'full' | 'light' | 'off') =>
    weather.update(1, WEATHER_FX[kind], detail, width, depth, -6);
  assert.equal(update('rain', 'full'), true);
  const full = rain.geometry.drawRange.count;
  const vertices = rain.geometry.getAttribute('position');
  for (let i = 0; i < full; i += 2) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    assert.ok(y >= -6);
    assert.ok(y < 0 || x < 0 || x > width || z < 0 || z > depth);
  }
  assert.equal(update('rain', 'light'), true);
  assert.ok(rain.geometry.drawRange.count < full);
  assert.equal(update('snow', 'full'), true);
  assert.equal(rain.geometry.drawRange.count, 0);
  assert.ok(snow.geometry.drawRange.count > 0);
  assert.equal(update('snow', 'off'), false);
  assert.equal(weather.group.visible, false);
  assert.equal(update('clear', 'full'), false);
});

test('every place looks out on a backdrop, and every backdrop is somewhere', () => {
  assertUniqueIds('backdrop', BACKDROP_LIST);
  for (const s of SETTLEMENTS) assert.ok(BACKDROPS[s.backdrop], `${s.name} has a backdrop`);
  // A backdrop is used by a place, or as the back of one where flats have backs.
  const used = new Set([...SETTLEMENTS.map((s) => s.backdrop), placeBackdrop(STARTER_PLACE).id]);
  for (const id of [...used]) for (const extra of [BACKDROPS[id].back, BACKDROPS[id].garden]) if (extra) used.add(extra);
  // Or by a shared place that has its own (the Court, the Roof Terrace).
  for (const shape of Object.values(SHAPES)) if (shape.backdrop && shape.backdrop !== 'home' && shape.backdrop !== 'garden') used.add(shape.backdrop);
  for (const def of BACKDROP_LIST) assert.ok(used.has(def.id), `${def.name} is used by some place`);
  assert.equal(placeBackdrop('nowhere').id, placeBackdrop(STARTER_PLACE).id, 'an unknown place falls back to the starter block');
});

test('backdrop rows are well formed', () => {
  const hex = /^#[0-9a-f]{6}$/i;
  for (const def of BACKDROP_LIST) {
    // Every building has an upstairs: a garden is at the foot of a house of two or more, and a
    // balcony has its home's own storey behind it (checked per place below).
    if (def.level !== 'lane') assert.ok(def.storeys >= 2, `${def.name}: the building has an upstairs`);
    assert.ok(def.baysPerBuilding >= 1 && def.buildingsPerBlock >= 1);
    for (const c of [...def.facade.tints, def.facade.trim, ...def.facade.doors, ...def.opposite.tints, ...def.opposite.awnings]) assert.match(c, hex, `${def.name}: colour ${c}`);
    assert.ok(def.facade.tints.length && def.facade.doors.length, `${def.name}: facade colours to pick from`);
    if (def.opposite.kind === 'shops' || def.opposite.kind === 'terrace' || def.opposite.kind === 'cottages') assert.ok(def.opposite.tints.length, `${def.name}: colours for across the way`);
    if (def.opposite.kind === 'shops') assert.ok(def.opposite.awnings.length, `${def.name}: shops have awnings`);
    assert.ok(def.bands.length, `${def.name}: something below`);
    for (const b of def.bands) {
      assert.ok(isGroundKind(b.ground), `${def.name}: ground ${b.ground} is in the ground table`);
      assert.equal(b.use === 'sea', !!GROUND[b.ground].water, `${def.name}: only the sea is water`);
      assert.ok(b.depth > 0);
    }
    if (def.tram) assert.ok(def.bands.some((b) => b.use === 'road'), `${def.name}: trams need a road`);
    if (def.life.vehicle === 'boat') assert.ok(def.bands.some((b) => b.use === 'sea'), `${def.name}: boats need the sea`);
  }
});

test('shopping streets continue their paving and roads through both edges of the backdrop', () => {
  for (const { shape } of VILLAGE_STREETS) {
    const view = backdropFor(shape);
    assert.equal(view?.def.level, 'lane');
    let z = WILLOW_LANE_PAVEMENT;
    for (const band of view!.def.bands) {
      for (let row = z; row < z + band.depth; row++) {
        assert.equal(shape.ground![row][0], band.ground, shape.id);
        assert.equal(shape.ground![row][shape.width - 1], band.ground, shape.id);
      }
      z += band.depth;
    }
  }
});

test('a balcony takes its backdrop from its home address; other rooms have none', () => {
  assert.equal(balconyShape.backdrop, 'home');
  for (const s of SETTLEMENTS) {
    const view = backdropFor(balconyShape, { address: { place: s.id, building: 3, bay: 0 } });
    assert.equal(view?.def.id, s.backdrop, `${s.name}'s balconies look out on ${s.backdrop}`);
  }
  assert.ok(backdropFor(balconyShape), 'a balcony with no address yet previews the starter block');
  for (const shape of Object.values(SHAPES)) if (!shape.backdrop) assert.equal(backdropFor(shape), null, `${shape.name} has no backdrop`);
});

test("a house's balcony and its garden are the front and back of the same building", () => {
  for (const place of [STARTER_PLACE, ...SETTLEMENTS.map((s) => s.id)]) {
    const row = placeBackdrop(place);
    for (const floor of floorsIn(place)) assert.ok(floor < row.storeys, `${place}: a balcony on floor ${floor} has its home's storey behind it`);
    const s = SETTLEMENTS.find((p) => p.id === place);
    if (!s || s.house === 'flat') continue;
    const house = HOUSES[s.house];
    // A house's balcony comes off its upstairs, the first floor, and the house is two storeys.
    assert.deepEqual(floorsIn(place), [1], `${s.name}: the balcony is off the upstairs`);
    assert.equal(floorOf({ place, building: 0, bay: 0 }), 1, `${s.name}: a house's address is on its first floor`);
    assert.equal(row.storeys, 2, `${s.name}: a ground floor and an upstairs`);
    if (!house.garden) continue;
    const address = { place, building: 1, bay: 0 };
    const front = backdropFor(balconyShape, { address })!.def, back = backdropFor(house.garden, { address })!.def;
    for (const key of ['storeys', 'storeysVary', 'depth', 'baysPerBuilding', 'buildingsPerBlock', 'facade'] as const) {
      assert.deepEqual(back[key], front[key], `${s.name}: the garden's house has the balcony's ${key}`);
    }
    assert.equal(buildingTint(back, place, 1), buildingTint(front, place, 1), 'and the same colour');
  }
});

test("a back flat in the Court's wings looks down into the Court, from a balcony", () => {
  const back = (place: string, building: number, floor = 2): Address => ({ place, building, bay: 1, side: 'back', floor });
  for (let building = 0; building < COURT_WINGS; building++) for (const floor of floorsIn(STARTER_PLACE)) {
    const a = back(STARTER_PLACE, building, floor);
    assert.ok(overlooksCourt(a), `building ${building}, floor ${floor} is one of the Court's wings`);
    const view = backdropFor(balconyShape, { address: a })!;
    assert.ok(view.def.enclosed, 'so its balcony looks into the yard');
    assert.equal(view.def.level, undefined, "from a balcony's height, not the ground");
  }
  // The rest look where they always did.
  const generic = placeBackdrop(STARTER_PLACE).back!;
  assert.ok(!overlooksCourt(back(STARTER_PLACE, COURT_WINGS)), 'a building beyond the wings is on the street');
  assert.equal(backdropFor(balconyShape, { address: back(STARTER_PLACE, COURT_WINGS) })!.def.id, generic);
  assert.equal(backdropFor(balconyShape, { address: { ...back(STARTER_PLACE, 0), side: undefined } })!.def.id, placeBackdrop(STARTER_PLACE).id, 'a street flat looks onto the street');
  assert.equal(backdropFor(balconyShape, { address: back('marrowgate', 0) })!.def.id, placeBackdrop('marrowgate').back, "the city's other blocks have courtyards of their own");
});

test('addresses count along the street, and every resident of a full place gets their own', () => {
  for (const place of [STARTER_PLACE, ...SETTLEMENTS.map((s) => s.id)]) {
    const bays = placeBackdrop(place).baysPerBuilding;
    for (let i = 0; i < 3 * bays + 1; i++) {
      const a = addressAt(place, i);
      assert.ok(a.bay >= 0 && a.bay < bays, 'the bay is one of the building\'s');
      assert.equal(addressIndex(a), i, 'an address counts back to where it was');
    }
  }
  for (const s of SETTLEMENTS) {
    const taken: Address[] = [];
    for (let i = 0; i < s.max; i++) {
      const next = freeAddress(s.id, taken);
      assert.ok(!taken.some((t) => sameAddress(t, next)), `${s.name}: resident ${i + 1} gets an address nobody holds`);
      taken.push(next);
    }
    const buildings = new Set(taken.map((t) => t.building));
    // Flats with backs fill both sides of a building before the next.
    // Flats fill every floor and both sides of a building before the next.
    const perBuilding = placeBackdrop(s.id).baysPerBuilding * sidesIn(s.id) * floorsIn(s.id).length;
    assert.equal(buildings.size, Math.ceil(s.max / perBuilding), `${s.name}: buildings fill up before the street grows`);
    if (sidesIn(s.id) === 2) assert.ok(taken.some((t) => t.side === 'back') && taken.some((t) => !t.side), `${s.name}: flats on both sides of the block`);
    if (hasFlats(s.id)) {
      const floors = new Set(taken.map((t) => floorOf(t)));
      assert.deepEqual([...floors].sort(), floorsIn(s.id), `${s.name}: flats on every floor but the ground`);
      assert.ok(floorsIn(s.id).every((f) => f >= 1 && f < placeBackdrop(s.id).storeys), `${s.name}: every floor is in the building, under its roof`);
    } else assert.ok(taken.every((t) => t.floor === undefined), `${s.name}: houses have no floors to their address`);
  }
});

test('a freed address goes to the next newcomer, and other places\' addresses don\'t count', () => {
  const place = SETTLEMENTS[0].id;
  const taken = [0, 1, 2, 3, 4].map((i) => addressAt(place, i));
  const gone = taken.splice(2, 1)[0];
  assert.ok(sameAddress(freeAddress(place, taken), gone), 'the lowest free address is the one that was freed');
  const elsewhere = [0, 1, 2].map((i) => addressAt(SETTLEMENTS[1].id, i));
  assert.equal(addressIndex(freeAddress(place, elsewhere)), 0, 'homes in another place leave this street empty');
});

test('next-door buildings are never the same colour', () => {
  for (const s of [STARTER_PLACE, ...SETTLEMENTS.map((x) => x.id)]) {
    const def = placeBackdrop(s);
    for (let b = -40; b < 40; b++) {
      if (def.facade.tints.length < 2) continue;
      assert.notEqual(buildingTint(def, s, b), buildingTint(def, s, b + 1), `${s}: buildings ${b} and ${b + 1}`);
    }
  }
});

test('the backdrop reaches past the edge of every view', () => {
  const reach = backdropReach();
  assert.ok(reach <= BACKDROP_GROUND_HALF, `the ground (${BACKDROP_GROUND_HALF}) covers the furthest view (${reach.toFixed(1)})`);
  assert.ok(backdropReach(undefined, BACKDROP_MIN_ZOOM) > backdropReach(undefined, MIN_ZOOM), 'zooming out further needs more ground');
  assert.ok(backdropReach([0.45, 3]) > backdropReach([1, 1]), 'a tall or wide screen needs more than a square one');
});

test('the street is busiest by day in fine weather', () => {
  const clear = { rain: 0, snow: 0, storm: 0 };
  const day = streetLife(1, clear), night = streetLife(0, clear);
  const rain = streetLife(1, { ...clear, rain: 1 }), snow = streetLife(1, { ...clear, snow: 1 });
  for (const l of [day, night, rain, snow]) for (const v of [l.walkers, l.traffic]) assert.ok(v >= 0 && v <= 1);
  assert.ok(night.walkers < day.walkers / 2, 'night empties the pavements');
  assert.ok(rain.walkers < day.walkers && snow.walkers < day.walkers, 'rain and snow thin the crowd');
  assert.ok(night.walkers > 0, 'but someone is always about');
  assert.ok(rain.traffic > rain.walkers, 'traffic keeps going in the rain');
});
