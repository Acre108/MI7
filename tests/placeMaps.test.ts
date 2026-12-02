// Maps of places (shared/placeMaps.ts, docs/plan-place-maps.md): one map per place, with every
// home's balcony and garden a spot on it.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressAt, addressIndex, sameAddress } from '../shared/backdrops';
import { gardenTree, GREENS, highStreetScale, HOUSE_SIZES, houseAt, MAP_TREES, placeMap, plotDepth, spotFor, treeHeight, YARD_INSET, type GreenKind, type HouseSize, type MapPlot, type MapTree, type TreeKind } from '../shared/placeMaps';
import { STOREY_HEIGHT } from '../shared/backdrops';
import { HIGH_STREET_STOREY, villageFurniture } from '../shared/furniture/village';
import { SETTLEMENT } from '../shared/settlements';
import { balconyShape } from '../shared/balcony';
import { VILLAGE_STREETS } from '../shared/village';
import { PLOT_GARDENS } from '../shared/houses';

const DUNBAR = 'fernhollow';
type Rect = { x0: number; x1: number; z0: number; z1: number };
/** A plot's ground: its front step out to the pavement, back to the end of its garden or yard. */
const box = (p: MapPlot): Rect => {
  const zs = [p.front + p.facing * p.step, p.plotEnd];
  return { x0: p.x0, x1: p.x1, z0: Math.min(...zs), z1: Math.max(...zs) };
};
const apart = (a: Rect, b: Rect) => a.x1 <= b.x0 + 1e-9 || b.x1 <= a.x0 + 1e-9 || a.z1 <= b.z0 + 1e-9 || b.z1 <= a.z0 + 1e-9;

test('Dunbar has a house for every address, and nothing stands on anything else', () => {
  const map = placeMap(DUNBAR)!;
  assert.ok(map, 'Dunbar is mapped');
  assert.equal(placeMap('marrowgate'), null, 'Port Schelling waits for its own milestone');
  assert.ok(map.houses.length >= SETTLEMENT[DUNBAR].max, 'a house for every resident the town can hold');
  map.houses.forEach((h, i) => assert.equal(h.index, i, 'houses are in address order'));
  for (let i = 0; i < SETTLEMENT[DUNBAR].max; i++) {
    const a = addressAt(DUNBAR, i);
    assert.equal(houseAt(map, a)?.index, addressIndex(a), `address ${i} is a house on the map`);
  }
  // No two plots share ground, and none stands on a street, a lane, the green or the high street.
  const boxes = map.plots.map(box);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert.ok(apart(boxes[i], boxes[j]), `plots ${i} and ${j} overlap`);
  const high = VILLAGE_STREETS.find((s) => s.id === map.street!.id)!;
  const ground = [...map.bands, { use: 'the high street', x0: map.street!.x, x1: map.street!.x + high.shape.width, z0: map.street!.z, z1: map.street!.z + high.shape.depth }];
  for (const g of ground) for (const p of boxes) assert.ok(apart(p, g), `a plot stands on ${g.use}`);
  assert.deepEqual(placeMap(DUNBAR), map, 'the same map every time');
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

test("each home's balcony is on its own terrace, and its garden behind the same house", () => {
  const map = placeMap(DUNBAR)!;
  for (let i = 0; i < SETTLEMENT[DUNBAR].max; i++) {
    const a = addressAt(DUNBAR, i);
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
    assert.ok(sameAddress(addressAt(DUNBAR, h.index), a));
  }
});

test("neighbours' gardens and shops' yards have a few things in them, inside their hedges", () => {
  const map = placeMap(DUNBAR)!;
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
  assert.ok(kinds.size >= 7, `plenty of kinds of thing (${[...kinds]})`);
  assert.ok(sets.size >= 15, 'gardens differ from each other');
  assert.ok(bare < map.houses.length * 0.25, 'most gardens have something in them');
});

test("the high street's buildings grow to the town's storeys without crowding each other", () => {
  const map = placeMap(DUNBAR)!;
  const high = VILLAGE_STREETS.find((s) => s.id === map.street!.id)!;
  const k = highStreetScale(high.id);
  assert.ok(k > 1 && k <= STOREY_HEIGHT / HIGH_STREET_STOREY + 1e-9, 'bigger, up to the map storey');
  const roofs = high.frontages.map((f) => {
    const w = villageFurniture.find((d) => d.id === f.def)!.size[0] * k, mid = f.x + villageFurniture.find((d) => d.id === f.def)!.size[0] / 2;
    return [mid - w / 2, mid + w / 2];
  }).sort((a, b) => a[0] - b[0]);
  roofs.slice(1).forEach(([a], i) => assert.ok(a >= roofs[i][1] - 1e-9, 'roofs never overlap'));
  // The map's own lamps keep off it: it has its own.
  for (const [x, z] of map.lamps) assert.ok(!(x > 0 && x < high.shape.width && z > 0 && z < high.shape.depth), `a map lamp at ${x}, ${z} stands on the high street`);
});

test('every green space is dressed by its kind, with everything on it inside it and clear of its paths', () => {
  const map = placeMap(DUNBAR)!;
  const greenBands = map.bands.filter((b) => b.use === 'green');
  assert.equal(map.greens.length, greenBands.length, 'every green rect has a kind and its dressing');
  for (const kind of Object.keys(GREENS) as GreenKind[]) assert.ok(map.greens.some((g) => g.kind === kind), `there's a ${GREENS[kind].name}`);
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
  assert.ok(map.greens.filter((g) => g.kind === 'pocket-park').length >= 3, 'the odd pocket park round town');
});

test('the map has every kind of tree, neighbours differ, and some turn with the seasons', () => {
  const map = placeMap(DUNBAR)!;
  const all: MapTree[] = [...map.trees, ...map.greens.flatMap((g) => g.trees), ...map.plots.map(gardenTree).filter((t): t is MapTree => !!t)];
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
