// Maps of places (shared/placeMaps.ts, docs/plan-place-maps.md): one map per place, with every
// home's balcony and garden a spot on it.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressAt, addressIndex, sameAddress } from '../shared/backdrops';
import { COUNTRY_RINGS, gardenTree, GRAZERS, GREENS, HOUSE_SIZES, houseAt, MAP_TREES, MAPPED_PLACES, OUTSKIRTS, placeMap, plotDepth, spotFor, treeHeight, YARD_INSET, type GreenKind, type HouseSize, type MapPlot, type MapTree, type OutskirtKind, type TreeKind } from '../shared/placeMaps';
import { STOREY_HEIGHT } from '../shared/backdrops';
import { HIGH_STREET_DEPTH, HIGH_STREET_STOREY, highStreetBuilding, highStreetGrowth, villageFurniture } from '../shared/furniture/village';
import { SETTLEMENT, SETTLEMENTS } from '../shared/settlements';
import { balconyShape } from '../shared/balcony';
import { VILLAGE_STREETS } from '../shared/village';
import { PLOT_GARDENS } from '../shared/houses';
import { doorFrame, doorways } from '../shared/rooms';

const DUNBAR = 'fernhollow';
/** Every mapped place: the rules hold for each of them, and what's only true of one town is
 *  tested on that town. */
const MAPS = MAPPED_PLACES.map((id) => ({ place: id, name: SETTLEMENT[id].name }));
const COUNTRY_MAPS = MAPS.filter((m) => placeMap(m.place)!.country);

test('Willow Lane’s south exit lines up with the path across the green', () => {
  const map = placeMap(DUNBAR)!;
  const { shape } = VILLAGE_STREETS.find(street => street.id === map.street!.id)!;
  const exit = doorways(shape).find(door => door.threshold?.side === 's');
  assert.ok(exit?.threshold);
  const { x, z } = doorFrame(shape, exit);
  const streetX = map.street!.x + x;
  const streetZ = map.street!.z + z;
  const halfWidth = exit.threshold.width / 2;
  const green = map.greens.find(g => g.kind === 'village-green')!;
  const path = green.paths.find(path => path.z0 === streetZ);
  assert.ok(path);
  assert.equal(path.x0, streetX - halfWidth);
  assert.equal(path.x1, streetX + halfWidth);
  assert.equal(shape.ground![exit.z].slice(x - halfWidth, x + halfWidth), path.kind.repeat(exit.threshold.width));
});

type Rect = { x0: number; x1: number; z0: number; z1: number };
/** A plot's ground: its front step out to the pavement, back to the end of its garden or yard. */
const box = (p: MapPlot): Rect => {
  const zs = [p.front + p.facing * p.step, p.plotEnd];
  return { x0: p.x0, x1: p.x1, z0: Math.min(...zs), z1: Math.max(...zs) };
};
const apart = (a: Rect, b: Rect) => a.x1 <= b.x0 + 1e-9 || b.x1 <= a.x0 + 1e-9 || a.z1 <= b.z0 + 1e-9 || b.z1 <= a.z0 + 1e-9;

test('the mapped places are settlements, each drawn round its own high street, and no other place has a map', () => {
  assert.ok(MAPPED_PLACES.includes(DUNBAR), 'Dunbar is mapped');
  for (const place of MAPPED_PLACES) {
    assert.ok(Object.hasOwn(SETTLEMENT, place), `${place} is a settlement`);
    const street = VILLAGE_STREETS.find((s) => s.id === placeMap(place)?.street?.id);
    assert.equal(street?.place, place, `${SETTLEMENT[place].name}'s map is drawn round its own high street`);
  }
  for (const s of SETTLEMENTS) if (!MAPPED_PLACES.includes(s.id)) assert.equal(placeMap(s.id), null, `${s.name} waits for its own milestone`);
});

for (const { place, name } of MAPS) test(`${name} has a house for every address, and nothing stands on anything else`, () => {
  const map = placeMap(place)!;
  assert.ok(map.houses.length >= SETTLEMENT[place].max, 'a house for every resident the place can hold');
  map.houses.forEach((h, i) => assert.equal(h.index, i, 'houses are in address order'));
  for (let i = 0; i < SETTLEMENT[place].max; i++) {
    const a = addressAt(place, i);
    assert.equal(houseAt(map, a)?.index, addressIndex(a), `address ${i} is a house on the map`);
  }
  // No two plots share ground, and none stands on a street, a lane, the green or the high street.
  const boxes = map.plots.map(box);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert.ok(apart(boxes[i], boxes[j]), `plots ${i} and ${j} overlap`);
  const high = VILLAGE_STREETS.find((s) => s.id === map.street!.id)!;
  const ground = [...map.bands, { use: 'the high street', x0: map.street!.x, x1: map.street!.x + high.shape.width, z0: map.street!.z, z1: map.street!.z + high.shape.depth }];
  for (const g of ground) for (const p of boxes) assert.ok(apart(p, g), `a plot stands on ${g.use}`);
  assert.deepEqual(placeMap(place), map, 'the same map every time');
});

test('Dunbar is town-shaped: the high street at its heart, shops off it, and its bigger buildings', () => {
  const map = placeMap(DUNBAR)!;
  const high = VILLAGE_STREETS.find((s) => s.id === map.street?.id);
  assert.ok(high && high.place === DUNBAR, 'Willow Lane stands on the map');
  const mid = { x: (map.bounds.x0 + map.bounds.x1) / 2, z: (map.bounds.z0 + map.bounds.z1) / 2 };
  const span = { x: map.bounds.x1 - map.bounds.x0, z: map.bounds.z1 - map.bounds.z0 };
  assert.ok(Math.abs(map.street!.x + high!.shape.width / 2 - mid.x) < span.x * 0.15, 'in the middle of town, east to west');
  assert.ok(Math.abs(map.street!.z + high!.shape.depth / 2 - mid.z) < span.z * 0.15, 'and north to south');
  const shops = map.plots.filter((p) => p.kind === 'shop');
  const onMain = (p: MapPlot) => Math.abs(p.front - map.street!.z) < high!.shape.depth;
  assert.ok(shops.filter(onMain).length >= 10, 'shops line the main street');
  assert.ok(shops.some((p) => !onMain(p)), 'and the odd one stands on a corner in the other streets');
  for (const kind of ['church', 'town-hall', 'school'] as const) assert.equal(map.plots.filter((p) => p.kind === kind).length, 1, `a ${kind}`);
  // Shorter rows towards the edges: the outermost street of houses is shorter than the middle's.
  const rows = new Map<number, MapPlot[]>();
  for (const h of map.houses) rows.set(h.front, [...(rows.get(h.front) ?? []), h]);
  const len = (row: MapPlot[]) => Math.max(...row.map((h) => h.x1)) - Math.min(...row.map((h) => h.x0));
  const byDistance = [...rows.entries()].sort(([a], [b]) => Math.abs(a - map.street!.z) - Math.abs(b - map.street!.z));
  assert.ok(len(byDistance.at(-1)![1]) < len(byDistance[0][1]), 'the edge of town is narrower than its middle');
});

test('Dunbar has all three sizes of house, and next-door houses differ in colour', () => {
  const map = placeMap(DUNBAR)!;
  for (const size of Object.keys(HOUSE_SIZES) as HouseSize[]) {
    const share = map.houses.filter((h) => h.size === size).length / map.houses.length;
    assert.ok(Math.abs(share - HOUSE_SIZES[size].share) < 0.12, `${size}s are about ${HOUSE_SIZES[size].share} of the town (${share.toFixed(2)})`);
  }
  for (const h of map.houses) {
    const s = HOUSE_SIZES[h.size];
    assert.deepEqual([h.x1 - h.x0, h.depth, h.storeys], [s.width, s.depth, s.storeys], `house ${h.index} is a ${h.size}`);
    const next = map.houses.find((o) => o.front === h.front && o.x0 === h.x1);
    if (next) assert.notEqual(next.tint, h.tint, `houses ${h.index} and ${next.index} differ`);
  }
});

for (const { place, name } of MAPS) test(`each home's balcony in ${name} is on its own terrace, and its garden behind the same house`, () => {
  const map = placeMap(place)!;
  for (let i = 0; i < SETTLEMENT[place].max; i++) {
    const a = addressAt(place, i);
    const front = spotFor(map, a, 'balcony')!, back = spotFor(map, a, 'garden')!;
    assert.equal(front.house, back.house, 'the same house');
    assert.equal(front.facing, -back.facing as 1 | -1, 'looking out opposite ways');
    const h = front.house;
    const garden = PLOT_GARDENS[h.size];
    // Along the house: the room runs from x0 the way it faces turns, and has to fit its frontage.
    const span = (x0: number, facing: number, width: number) => [Math.min(x0, x0 + facing * width), Math.max(x0, x0 + facing * width)];
    const [b0, b1] = span(front.x0, front.facing, balconyShape.width);
    assert.ok(b0 >= h.x0 && b1 <= h.x1, `the balcony at ${i} fits on its house`);
    assert.equal(front.wall, h.front, 'on the front wall');
    assert.ok(front.y > 0, 'up on the first floor');
    const [g0, g1] = span(back.x0, back.facing, garden.width);
    assert.deepEqual([g0, g1], [h.x0 + 0.5, h.x1 - 0.5], `the garden at ${i} fills its plot, half a tile in so its hedge stays inside`);
    assert.equal(back.wall, h.front - h.facing * h.depth, 'against the back wall');
    assert.equal(Math.abs(h.plotEnd - back.wall), plotDepth(h.size), 'the plot runs to the back lane');
    assert.equal(garden.depth, plotDepth(h.size) - 1, 'and the garden down to half a tile short of it');
    assert.equal(back.y, 0, 'at ground level');
    assert.ok(sameAddress(addressAt(place, h.index), a));
  }
});

for (const { place, name } of MAPS) test(`neighbours' gardens and shops' yards in ${name} have a few things in them, inside their hedges`, () => {
  const map = placeMap(place)!;
  const kinds = new Set<string>(), sets = new Set<string>();
  let bare = 0;
  for (const p of map.plots) {
    const back = p.front - p.facing * p.depth;
    const plot = { x0: p.x0 + YARD_INSET, x1: p.x1 - YARD_INSET, z0: Math.min(back, p.plotEnd), z1: Math.max(back, p.plotEnd) };
    for (const t of p.things) {
      kinds.add(t.kind);
      assert.ok(t.x0 >= plot.x0 - 1e-9 && t.x1 <= plot.x1 + 1e-9 && t.z0 >= plot.z0 - 1e-9 && t.z1 <= plot.z1 + 1e-9, `a ${t.kind} stays inside its plot's hedges`);
      assert.ok(t.x1 > t.x0 && t.z1 > t.z0, `a ${t.kind} has room`);
    }
    p.things.forEach((a, i) => p.things.slice(i + 1).forEach((b) => assert.ok(apart(a, b), `a ${a.kind} and a ${b.kind} share ground`)));
    const tree = gardenTree(p);
    if (tree) for (const t of p.things.filter((t) => t.kind === 'shed' || t.kind === 'washing-line')) assert.fail(`a ${t.kind} under a tree`);
    if (p.kind === 'house') {
      sets.add(p.things.map((t) => t.kind).join());
      if (!p.things.length) bare++;
    }
  }
  assert.ok(bare < map.houses.length * 0.25, 'most gardens have something in them');
  if (place !== DUNBAR) return; // how much variety there is depends on the town's size
  assert.ok(kinds.size >= 7, `plenty of kinds of thing (${[...kinds]})`);
  assert.ok(sets.size >= 15, 'gardens differ from each other');
});

test('a high street’s buildings grow to its town’s scale exactly when its place is mapped', () => {
  for (const street of VILLAGE_STREETS) {
    const mapped = MAPPED_PLACES.includes(street.place);
    const grow = highStreetGrowth(street.frontages.map((f) => f.x));
    for (const f of street.frontages) {
      assert.equal(highStreetBuilding(f.def)!.grow, mapped ? grow : 1, `${f.name} on ${street.name}`);
    }
  }
});

for (const { place, name } of MAPS) test(`${name}'s high street's buildings stand level with its houses, front walls in place, without crowding each other`, () => {
  const map = placeMap(place)!;
  const high = VILLAGE_STREETS.find((s) => s.id === map.street!.id)!;
  const roofs = high.frontages.map((f) => {
    const fd = villageFurniture.find((d) => d.id === f.def)!, b = highStreetBuilding(f.def)!;
    assert.ok(b.grow > 1, `${f.name} grows`);
    assert.ok(b.storey > HIGH_STREET_STOREY && b.storey <= STOREY_HEIGHT + 1e-9, `${f.name}'s storeys grow, up to the map's`);
    assert.ok(Math.abs(b.centre + b.depth / 2 - HIGH_STREET_DEPTH / 2) < 1e-9, `${f.name}'s front wall stays where it was`);
    assert.ok(b.centre + fd.size[1] / 2 - b.depth / 2 > -0.05, `${f.name}'s back wall stays on the street`);
    assert.ok(b.width <= fd.size[0], `${f.name}'s walls stay inside its footprint, so nobody walks into them`);
    // The roof reaches 0.14 past the walls each side.
    const mid = f.x + fd.size[0] / 2;
    return [mid - b.width / 2 - 0.14, mid + b.width / 2 + 0.14];
  }).sort((a, b) => a[0] - b[0]);
  roofs.slice(1).forEach(([a], i) => assert.ok(a >= roofs[i][1] - 1e-9, 'roofs never overlap'));
  // The map's own lamps keep off it: it has its own.
  for (const [x, z] of map.lamps) assert.ok(!(x > 0 && x < high.shape.width && z > 0 && z < high.shape.depth), `a map lamp at ${x}, ${z} stands on the high street`);
});

for (const { place, name } of MAPS) test(`every green space in ${name} is dressed by its kind, with everything on it inside it and clear of its paths`, () => {
  const map = placeMap(place)!;
  const greenBands = map.bands.filter((b) => b.use === 'green');
  assert.equal(map.greens.length, greenBands.length, 'every green rect has a kind and its dressing');
  const within = (a: Rect, g: Rect) => a.x0 >= g.x0 - 1e-9 && a.x1 <= g.x1 + 1e-9 && a.z0 >= g.z0 - 1e-9 && a.z1 <= g.z1 + 1e-9;
  const at = (x: number, z: number, b: Rect, m = 0) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
  for (const g of map.greens) {
    const name = GREENS[g.kind].name;
    for (const p of g.paths) assert.ok(within(p, g), `a path stays on its ${name}`);
    for (const t of g.things) {
      assert.ok(within(t, g), `a ${t.kind} stays on its ${name}`);
      for (const p of g.paths) assert.ok(apart(t, p) || t.kind === 'bandstand' || t.kind === 'memorial', `a ${t.kind} stands on a path through the ${name}`);
    }
    g.things.forEach((a, i) => g.things.slice(i + 1).forEach((b) => assert.ok(apart(a, b), `a ${a.kind} and a ${b.kind} share ground on the ${name}`)));
    for (const t of g.trees) {
      assert.ok(at(t.x, t.z, g), `a tree stands on its ${name}`);
      assert.ok(GREENS[g.kind].trees.includes(t.kind), `the ${name} takes ${t.kind} trees`);
      for (const b of [...g.paths, ...g.things]) assert.ok(!at(t.x, t.z, b), `a tree stands on a path or a thing in the ${name}`);
    }
    // Never two of a kind side by side.
    const step = GREENS[g.kind].treeStep;
    g.trees.forEach((a, i) => g.trees.slice(i + 1).forEach((b) => {
      if (Math.hypot(a.x - b.x, a.z - b.z) < step * 1.2) assert.notEqual(a.kind, b.kind, `two ${a.kind} trees side by side on the ${name}`);
    }));
  }
  // Pocket parks fill grass left over between plots, and never stand on one.
  for (const g of map.greens.filter((g) => g.kind === 'pocket-park')) for (const p of map.plots) assert.ok(apart(g, box(p)), 'a pocket park stands on a plot');
});

test('Dunbar has every kind of green space, and the odd pocket park round town', () => {
  const map = placeMap(DUNBAR)!;
  for (const kind of Object.keys(GREENS) as GreenKind[]) assert.ok(map.greens.some((g) => g.kind === kind), `there's a ${GREENS[kind].name}`);
  assert.ok(map.greens.filter((g) => g.kind === 'pocket-park').length >= 3, 'the odd pocket park round town');
});

test('the map has every kind of tree, neighbours differ, and some turn with the seasons', () => {
  const map = placeMap(DUNBAR)!;
  const all: MapTree[] = [...map.trees, ...map.greens.flatMap((g) => g.trees), ...map.plots.map(gardenTree).filter((t): t is MapTree => !!t),
    ...(map.country ? [...map.country.trees, ...map.country.parcels.flatMap((p) => p.trees)] : [])];
  const kinds = new Set([...all.map((t) => t.kind), ...map.plots.filter((p) => p.kind === 'church').map((p) => p.tree)]);
  for (const kind of Object.keys(MAP_TREES) as TreeKind[]) assert.ok(kinds.has(kind), `a ${MAP_TREES[kind].name} somewhere`);
  assert.ok(Object.values(MAP_TREES).some((t) => t.deciduous) && Object.values(MAP_TREES).some((t) => !t.deciduous), 'some drop their leaves, some keep them');
  for (const t of all) {
    const h = treeHeight(t), [lo, hi] = MAP_TREES[t.kind].height;
    assert.ok(h >= lo && h <= hi, `a ${t.kind} grows within its range`);
  }
  // Gardens next door never have the same tree, and street trees alternate.
  for (const h of map.houses) {
    const next = map.houses.find((o) => o.front === h.front && o.x0 === h.x1);
    if (next && h.tree && next.tree) assert.notEqual(h.tree, next.tree, `houses ${h.index} and ${next.index} have the same tree`);
  }
  const share = map.houses.filter((h) => h.tree).length / map.houses.length;
  assert.ok(share > 0.25 && share < 0.45, `about a third of gardens have a tree (${share.toFixed(2)})`);
  assert.ok(map.trees.length >= 6, 'street trees down the side streets');
  for (const t of map.trees) assert.ok(map.bands.some((b) => b.use === 'pavement' && t.x > b.x0 && t.x < b.x1 && t.z > b.z0 && t.z < b.z1), 'a street tree stands on a pavement');
  const high = VILLAGE_STREETS.find((s) => s.id === map.street!.id)!;
  for (const t of map.trees) assert.ok(!(t.x > 0 && t.x < high.shape.width && t.z > 0 && t.z < high.shape.depth), 'no street tree on the high street');
});

// ---------------------------------------------------------------- the country round the town

const area = (b: Rect) => (b.x1 - b.x0) * (b.z1 - b.z0);
const inter = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0));
const within = (a: Rect, b: Rect) => a.x0 >= b.x0 - 1e-6 && a.x1 <= b.x1 + 1e-6 && a.z0 >= b.z0 - 1e-6 && a.z1 <= b.z1 + 1e-6;
/** How long a stretch of edge two areas share, side by side. */
const shared = (a: Rect, b: Rect) => {
  const alongZ = Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0)), alongX = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
  return (Math.abs(a.x1 - b.x0) < 1e-6 || Math.abs(b.x1 - a.x0) < 1e-6 ? alongZ : 0) + (Math.abs(a.z1 - b.z0) < 1e-6 || Math.abs(b.z1 - a.z0) < 1e-6 ? alongX : 0);
};

test('Dunbar has country round it', () => assert.ok(placeMap(DUNBAR)!.country));

for (const { place, name } of COUNTRY_MAPS) test(`the country round ${name} fills the ring out to its edge, with nothing on anything else`, () => {
  const map = placeMap(place)!;
  const c = map.country!;
  // The parcels, lanes, tracks, footpaths, road out and verges cover the ring exactly once.
  const inRing = [...c.parcels, ...map.bands].filter((b) => area(b) - inter(b, c.town) > 1e-6);
  for (const b of inRing) assert.ok(inter(b, c.town) < 1e-6 && within(b, c.edge), 'everything in the ring stays between the town and the edge');
  const covered = inRing.reduce((n, b) => n + area(b), 0);
  assert.ok(Math.abs(covered - (area(c.edge) - area(c.town))) < 1e-3, `the ring is covered with no gaps (${covered.toFixed(1)} of ${(area(c.edge) - area(c.town)).toFixed(1)})`);
  inRing.forEach((a, i) => inRing.slice(i + 1).forEach((b) => assert.ok(apart(a, b), 'two pieces of the ring overlap')));
  // The corners the rows don't reach, inside the town box, stand on nothing of the town's.
  const town = [...map.plots.map(box), ...map.greens, ...map.bands];
  for (const p of c.parcels.filter((p) => inter(p, c.town) > 0)) for (const t of town) assert.ok(apart(p, t), `a ${p.kind} in a corner of town stands on the town`);
  assert.deepEqual(placeMap(place)!.country, c, 'the same country every time');
});

test('low parcels by the gardens, farms further out, copses only by the edge', () => {
  const c = placeMap(DUNBAR)!.country!;
  for (const kind of Object.keys(OUTSKIRTS) as OutskirtKind[]) assert.ok(c.parcels.some((p) => p.kind === kind), `there's a ${OUTSKIRTS[kind].name}`);
  for (const ring of COUNTRY_RINGS) assert.ok(c.parcels.some((p) => p.ring === ring), `parcels in the ${ring} ring`);
  for (const p of c.parcels.filter((p) => p.ring === 'near')) assert.equal(OUTSKIRTS[p.kind].height, 'low', `a ${OUTSKIRTS[p.kind].name} by the gardens is low`);
  for (const p of c.parcels.filter((p) => p.kind === 'copse')) assert.equal(p.ring, 'outer', 'copses stand only by the edge');
  for (const p of c.parcels) {
    const weight = OUTSKIRTS[p.kind].weights[p.ring] ?? 0;
    assert.ok(weight > 0 || p.kind === 'meadow' || p.kind === 'rec-ground', `a ${OUTSKIRTS[p.kind].name} in the ${p.ring} ring, which doesn't take them`);
  }
  assert.equal(c.parcels.filter((p) => p.kind === 'rec-ground').length, 1, 'one recreation ground');
});

test("Dunbar's edge gardens back onto a lane, then a low field, and the roads out join its streets", () => {
  const map = placeMap(DUNBAR)!;
  const c = map.country!;
  const lanes = map.bands.filter((b) => b.use === 'lane');
  const edgeHouses = map.houses.filter((h) => Math.abs(h.plotEnd - c.town.z0) < 1e-6 || Math.abs(h.plotEnd - c.town.z1) < 1e-6);
  assert.ok(edgeHouses.length > 20, 'the edge rows have houses');
  for (const h of edgeHouses) {
    const garden = box(h);
    const lane = lanes.find((l) => shared(l, garden) >= h.x1 - h.x0 - 1e-6);
    assert.ok(lane, `house ${h.index}'s garden backs onto a lane`);
    const beyond = c.parcels.filter((p) => shared(p, lane!) > 0 && p.x0 < h.x1 && p.x1 > h.x0);
    assert.ok(beyond.length && beyond.every((p) => p.ring === 'near' && OUTSKIRTS[p.kind].height === 'low'), `and past the lane behind house ${h.index}, a low field`);
  }
  // The road out carries on from the main street to the edge, both ways.
  const high = VILLAGE_STREETS.find((s) => s.id === map.street!.id)!;
  const main = map.bands.find((b) => b.use === 'road' && b.x0 <= c.town.x0 + 1e-6 && b.x1 >= c.town.x1 - 1e-6 && b.z0 >= map.street!.z && b.z1 <= map.street!.z + high.shape.depth);
  assert.ok(main, 'the main street runs the width of the town, through the high street');
  for (const [from, to] of [[c.edge.x0, c.town.x0], [c.town.x1, c.edge.x1]]) {
    assert.ok(map.bands.some((b) => b.use === 'road' && Math.abs(b.x0 - from) < 1e-6 && Math.abs(b.x1 - to) < 1e-6 && b.z0 === main.z0 && b.z1 === main.z1),
      'the road out carries on the main street’s road to the edge');
  }
  // A footpath carries on from every side street that reaches the edge of town, with a stile.
  const paths = map.bands.filter((b) => b.use === 'footpath');
  const ends = map.bands.filter((b) => b.use === 'road' && (Math.abs(b.z0 - c.town.z0) < 1e-6 || Math.abs(b.z1 - c.town.z1) < 1e-6));
  assert.ok(ends.length >= 2, 'side streets reach the edge of town');
  for (const st of ends) {
    const mid = (st.x0 + st.x1) / 2;
    assert.ok(paths.some((p) => p.x0 < mid && p.x1 > mid), 'a footpath carries on from a side street');
    assert.ok(c.things.some((t) => t.kind === 'stile' && t.x0 < mid && t.x1 > mid), 'with a stile where it leaves town');
  }
});

for (const { place, name } of COUNTRY_MAPS) test(`every parcel round ${name} is hedged, with a gate onto a lane, track or road, and everything in it inside`, () => {
  const map = placeMap(place)!;
  const c = map.country!;
  const ways = map.bands.filter((b) => b.use === 'lane' || b.use === 'track' || b.use === 'road' || b.use === 'footpath');
  const gates = c.things.filter((t) => t.kind === 'field-gate');
  for (const p of c.parcels) {
    const name = OUTSKIRTS[p.kind].name;
    const mine = gates.filter((g) => within(g, p));
    assert.equal(mine.length, 1, `a ${name} has one field gate`);
    assert.ok(ways.some((w) => shared(w, mine[0]) >= 2.9), `the gate of a ${name} opens onto a lane, track or road`);
    for (const h of c.hedgerows.filter((h) => within(h, p))) assert.ok(apart(h, mine[0]), 'no hedgerow across a gate');
    for (const t of p.things) assert.ok(within(t, p), `a ${t.kind} stays in its ${name}`);
    for (const pth of p.paths) assert.ok(within(pth, p), `a path stays in its ${name}`);
    for (const t of p.trees) assert.ok(t.x > p.x0 && t.x < p.x1 && t.z > p.z0 && t.z < p.z1, `a tree stands in its ${name}`);
    // Animals wander a patch clear of the gate, the hedgerows and everything else in the field.
    const animals = p.things.filter((t) => GRAZERS.has(t.kind));
    if (animals.length) {
      assert.ok(p.roam && within(p.roam, p), `the animals in a ${name} have somewhere to wander, inside it`);
      for (const t of animals) assert.ok(within(t, p.roam!), `a ${t.kind} starts in its patch of the ${name}`);
      for (const t of p.things.filter((t) => !GRAZERS.has(t.kind))) assert.ok(apart(t, p.roam!), `a ${t.kind} stands where the animals wander in a ${name}`);
      for (const pth of p.paths) assert.ok(apart(pth, p.roam!), `a path runs where the animals wander in a ${name}`);
      assert.ok(apart(mine[0], p.roam!), `the animals in a ${name} wander through its gate`);
      for (const h of c.hedgerows) assert.ok(apart(h, p.roam!), `the animals in a ${name} wander into a hedgerow`);
    }
    if (p.kind !== 'allotments') {
      p.things.forEach((a, i) => p.things.slice(i + 1).forEach((b) => assert.ok(apart(a, b), `a ${a.kind} and a ${b.kind} share ground in a ${name}`)));
      for (const t of p.things) for (const pth of p.paths) assert.ok(apart(t, pth), `a ${t.kind} stands on a path in a ${name}`);
    }
  }
  for (const h of c.hedgerows) assert.ok(c.parcels.some((p) => within(h, p)), 'a hedgerow stands inside a parcel');
  // The orchard's trees alternate, so no two alike side by side.
  for (const p of c.parcels.filter((p) => p.kind === 'orchard')) p.trees.forEach((a, i) => p.trees.slice(i + 1).forEach((b) => {
    if (Math.hypot(a.x - b.x, a.z - b.z) < 5.1) assert.notEqual(a.kind, b.kind, 'two of a kind side by side in an orchard');
  }));
});

test('a stream crosses the ring once, with a footbridge wherever the lane or a track crosses it', () => {
  const map = placeMap(DUNBAR)!;
  const c = map.country!;
  const s = c.stream!;
  assert.ok(s, 'Dunbar has a stream');
  assert.ok(Math.abs(s.strip.z0 - c.town.z1) < 1e-6 && Math.abs(s.strip.z1 - c.edge.z1) < 1e-6, 'from the lane round town out to the edge');
  for (const [x] of s.points) assert.ok(x - s.width / 2 > s.strip.x0 && x + s.width / 2 < s.strip.x1, 'the water stays in its strip');
  for (const p of c.parcels) assert.ok(apart(p, s.strip), 'no field stands in the stream');
  const crossings = map.bands.filter((b) => (b.use === 'lane' || b.use === 'track') && Math.abs(b.x1 - s.strip.x0) < 1e-6 && b.z0 >= s.strip.z0 - 1e-6);
  assert.ok(crossings.length >= 3, 'the lane and both tracks reach the stream');
  for (const b of crossings) assert.ok(c.things.some((t) => t.kind === 'footbridge' && Math.abs(t.z0 - b.z0) < 1e-6), 'and cross it by a footbridge');
  assert.ok(c.trees.some((t) => t.kind === 'willow'), 'willows along it');
});
