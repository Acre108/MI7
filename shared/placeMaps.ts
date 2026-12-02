// A map of each place (docs/plan-place-maps.md): every house, shop, street, garden and lane in
// it, laid out by rules so it's the same for everyone. It's scenery. Each outdoor room is a spot
// on it, so a house's balcony and its garden look out from the front and back of the same house.
//
// The map is built round the addresses, which are saved and never move: house `i` is the home
// whose addressIndex is `i`. The place's row of BACKDROPS says what things look like (brick,
// colours, doors); the map says where they are.
//
// Dunbar is a market town (x runs east, z south):
//
//          ┌─────────── short rows at the edges ───────────┐
//     ┌────┴── houses ──┬─ side street ─┬── houses ────────┴────┐
//     │   gardens back to back, a lane between              │
//     ├── houses ─── school ──┬───────────┬── houses ──────────┤
//  ═══╪══ shops ═══ WILLOW LANE (the high street itself) ═══ shops ═══╪═══  the main street
//     ├── shops ─ the green ── town hall ── shops ──────────────┤
//     │   gardens, a lane                                    │
//     ├── church and churchyard ─── houses ──┬── houses ─────────┤
//     └────┬── houses ── corner shop ──────────┴── houses ───┬───┘
//          └─────────────────────────────────────────────┘
//
// Every street of houses has terraced houses facing it from both sides, each with a front step
// (a terrace on its roof, which is the balcony) and a garden behind, down to a back lane.

import { addressIndex, buildingSeed, buildingTint, floorOf, placeBackdrop, STOREY_HEIGHT, type Address } from './backdrops';
import type { GroundKind } from './ground';
import { SETTLEMENT } from './settlements';
import { VILLAGE_STREETS, WILLOW_LANE_PAVEMENT, WILLOW_LANE_ROAD } from './village';
import { HIGH_STREET_STOREY, villageFurniture } from './furniture/village';

export type HouseSize = 'cottage' | 'terrace' | 'townhouse';

/** The three sizes of house, and roughly how often each comes up. */
export const HOUSE_SIZES: Record<HouseSize, { width: number; depth: number; storeys: number; share: number }> = {
  cottage: { width: 7, depth: 7, storeys: 2, share: 0.34 },
  terrace: { width: 8, depth: 8, storeys: 2, share: 0.46 },
  townhouse: { width: 11, depth: 9, storeys: 3, share: 0.2 },
};

/** What stands on a plot: a home, a shop, or one of the town's bigger buildings. */
export type PlotKind = 'house' | 'shop' | 'church' | 'town-hall' | 'school';

export interface MapPlot {
  kind: PlotKind;
  /** A house's address index (shared/backdrops.ts: addressIndex); -1 for anything else. */
  index: number;
  /** Its frontage along the street. */
  x0: number;
  x1: number;
  /** Where its front wall stands, and which way the front faces along z (+1 or -1). */
  front: number;
  facing: 1 | -1;
  depth: number;
  storeys: number;
  /** How far its ground floor steps forward to the pavement: a house's terrace, a shop's window. */
  step: number;
  /** Its garden or yard runs from the back wall to here (a back lane, or the edge of town). */
  plotEnd: number;
  tint: string;
  door: string;
  /** The kind of tree in its garden or churchyard, if any (gardenTree says where). */
  tree: TreeKind | null;
  /** A few things in its garden or yard, picked by its seed (yardThings). */
  things: YardThing[];
}

/** What can stand in a neighbour's garden or a shop's yard. Your own garden is the room, which
 *  you fill yourself, so the renderer leaves its things out. */
export type YardThingKind = 'shed' | 'washing-line' | 'veg-beds' | 'table' | 'flower-border' | 'compost' | 'bins' | 'crates'
  | 'climbing-frame' | 'court-markings' | 'bike-shelter';
export interface YardThing { kind: YardThingKind; x0: number; x1: number; z0: number; z1: number }

export interface MapHouse extends MapPlot { kind: 'house'; size: HouseSize }

/** A patch of ground: a road, a pavement, a back lane, or open grass. */
export interface MapRect { kind: GroundKind; use: 'pavement' | 'road' | 'lane' | 'green'; x0: number; x1: number; z0: number; z1: number }

// ---------------------------------------------------------------- trees

export type TreeKind = 'oak' | 'lime' | 'plane' | 'birch' | 'pine' | 'yew' | 'apple' | 'cherry';

/** Every kind of tree on a map: the shape of its crown, how tall it grows (picked by seed within
 *  the range), how wide its crown spreads, and whether it drops its leaves in winter (which turns
 *  it with the seasons, shared/seasons.ts). The birch and pine match the catalogue's
 *  silver-birch and scots-pine. */
export const MAP_TREES: Record<TreeKind, { name: string; crown: 'broad' | 'oval' | 'narrow' | 'cone' | 'small'; height: [number, number]; spread: number; deciduous: boolean; leaf: string; trunk: string; fruit?: string }> = {
  oak: { name: 'oak', crown: 'broad', height: [5.2, 6.4], spread: 2.4, deciduous: true, leaf: '#5e8a4c', trunk: '#6b5442' },
  lime: { name: 'lime', crown: 'oval', height: [6, 7.2], spread: 1.9, deciduous: true, leaf: '#7da35d', trunk: '#7a5b44' },
  plane: { name: 'plane', crown: 'oval', height: [6.2, 7.4], spread: 2.1, deciduous: true, leaf: '#6f9a58', trunk: '#a39a7e' },
  birch: { name: 'silver birch', crown: 'narrow', height: [4.6, 5.6], spread: 1.1, deciduous: true, leaf: '#8db35f', trunk: '#e9e4d8' },
  pine: { name: 'Scots pine', crown: 'cone', height: [5, 6.2], spread: 1.5, deciduous: false, leaf: '#3f6b45', trunk: '#8a5a3c' },
  yew: { name: 'yew', crown: 'cone', height: [3.4, 4.4], spread: 1.7, deciduous: false, leaf: '#2f5238', trunk: '#6b4a3a' },
  apple: { name: 'apple', crown: 'small', height: [3, 3.6], spread: 1.4, deciduous: true, leaf: '#6f9a58', trunk: '#6b5442', fruit: '#c8463c' },
  cherry: { name: 'cherry', crown: 'small', height: [3.2, 4], spread: 1.5, deciduous: true, leaf: '#7a9a5a', trunk: '#7a4a40', fruit: '#e3a3b4' },
};

/** A tree on the map: its kind, where its trunk stands, and how tall within its kind (0 to 1). */
export interface MapTree { kind: TreeKind; x: number; z: number; size: number }

/** How tall a tree is. */
export const treeHeight = (t: MapTree) => { const [lo, hi] = MAP_TREES[t.kind].height; return lo + (hi - lo) * t.size; };

// ---------------------------------------------------------------- green spaces

export type GreenKind = 'village-green' | 'pocket-park' | 'allotments';

/** Things that stand on a green: the yard things (sheds, beds), and the green's own. A bench's
 *  `rot` is the way it faces, in quarter turns (0 faces +z). */
export type GreenThingKind = YardThingKind | 'bandstand' | 'memorial' | 'bench' | 'flower-bed' | 'bin' | 'water-butt';
export interface GreenThing { kind: GreenThingKind; x0: number; x1: number; z0: number; z1: number; rot?: number }

/** Every kind of green space on a map, and how it's dressed (dressGreen), seeded by place and
 *  green so it's the same for everyone:
 *  - `paths`: two paths crossing in the middle, one path across the short way, or a spine down
 *    the long way;
 *  - `trees`: which kinds it takes, never two the same side by side, every `treeStep` round its
 *    edge (or along its spare side);
 *  - `ground`: its paths' ground letter (shared/ground.ts). */
export const GREENS: Record<GreenKind, { name: string; paths: 'cross' | 'across' | 'spine'; ground: GroundKind; trees: TreeKind[]; treeStep: number }> = {
  'village-green': { name: 'village green', paths: 'cross', ground: 's', trees: ['oak', 'lime', 'birch', 'oak', 'lime'], treeStep: 6.5 },
  'pocket-park': { name: 'pocket park', paths: 'across', ground: 'p', trees: ['cherry', 'birch', 'apple'], treeStep: 6 },
  allotments: { name: 'allotments', paths: 'spine', ground: 'e', trees: ['apple', 'cherry'], treeStep: 6 },
};

export interface MapGreen {
  kind: GreenKind;
  x0: number; x1: number; z0: number; z1: number;
  paths: { kind: GroundKind; x0: number; x1: number; z0: number; z1: number }[];
  things: GreenThing[];
  trees: MapTree[];
}

export interface PlaceMap {
  place: string;
  /** Every plot, houses included. */
  plots: MapPlot[];
  /** The houses, in address order. */
  houses: MapHouse[];
  bands: MapRect[];
  /** Lamp posts along the pavements, [x, z]. */
  lamps: [number, number][];
  /** The green spaces, dressed. */
  greens: MapGreen[];
  /** Street trees down the side streets. */
  trees: MapTree[];
  /** A shared street that stands on the map as it is (shared/village.ts), its north-west corner here. */
  street: { id: string; x: number; z: number } | null;
  bounds: { x0: number; x1: number; z0: number; z1: number };
}

/** How far each front's ground floor steps forward, under its terrace. */
export const TERRACE_DEPTH = 4.6;
const PAVEMENT = 2, ROAD = 6, LANE = 3, GARDEN = 12;
const DEEPEST = Math.max(...Object.values(HOUSE_SIZES).map((s) => s.depth));
/** How deep a house's garden is, from its back wall to the back lane: the back lane runs straight,
 *  so a shallower house has a longer garden. */
export const plotDepth = (size: HouseSize) => GARDEN + DEEPEST - HOUSE_SIZES[size].depth;
/** How far short of the back lane a playable garden's tiles stop (PLOT_GARDENS in
 *  shared/houses.ts). Its hedge stands just past its tiles, so the neighbours' bottom hedges on
 *  the map stand the same distance in from the lane. */
export const PLOT_GARDEN_SHORT = 1;
/** A street of houses, front wall to front wall. */
const STREET = 2 * TERRACE_DEPTH + 2 * PAVEMENT + ROAD;
/** A block of houses, front wall to front wall, through their gardens and the lane. */
const BLOCK = 2 * (DEEPEST + GARDEN) + LANE;
/** Shops on the main street: their depth, and the yard behind. */
const SHOP_DEPTH = 8, SHOP_YARD = 10;
/** A side street cutting through a row of blocks. */
const SIDE_STREET = 10;
/** The narrowest grass left at the end of a run that's made a pocket park. */
const POCKET_MIN = 2.5;
/** How far apart street trees stand along each pavement. */
const TREE_STEP = 14;

/** Which places have a map so far (milestone 1: Dunbar). */
const MAPPED = new Set(['fernhollow']);

// ---------------------------------------------------------------- Dunbar's plan

/** One side of a block: the plots along a street, all facing it. */
interface Face {
  wall: number;
  facing: 1 | -1;
  plotEnd: number;
  step: number;
  /** Houses, or the main street's shops. */
  fill: 'houses' | 'shops';
  /** Stretches along x with nothing cut through them. */
  runs: [number, number][];
  /** Bigger buildings, set at these places along the face. */
  civic?: { kind: PlotKind; x0: number; width: number; depth: number; storeys: number }[];
}

/** Where a row of blocks is cut by side streets: the runs between the cuts. */
const between = (x0: number, x1: number, cuts: number[]): [number, number][] => {
  const out: [number, number][] = [];
  let at = x0;
  for (const c of cuts) { out.push([at, c]); at = c + SIDE_STREET; }
  out.push([at, x1]);
  return out;
};

/** Willow Lane, Dunbar's high street, at the heart of the town: its north-west corner is the
 *  map's origin. Its shops stand along its north side; its size, pavement and road are read from
 *  the street itself (shared/village.ts), so the main street carries on from its ends. */
const HIGH_STREET_ID = 'willow-lane', HIGH_STREET_ROAD_WIDTH = 3;
function highStreet() {
  const { shape } = VILLAGE_STREETS.find((s) => s.id === HIGH_STREET_ID)!;
  return { width: shape.width, depth: shape.depth, front: WILLOW_LANE_PAVEMENT, road: WILLOW_LANE_ROAD, roadWidth: HIGH_STREET_ROAD_WIDTH };
}

/** A street of the plan, wall to wall. `road` is its carriageway when that isn't the usual ROAD
 *  down the middle. */
interface PlanStreet { z0: number; z1: number; x0: number; x1: number; main?: boolean; road?: [number, number] }

function dunbar(): { faces: Face[]; streets: PlanStreet[]; cuts: { x0: number; z0: number; z1: number }[]; greens: (MapRect & { green: GreenKind })[] } {
  const HIGH_STREET = highStreet();
  const W = HIGH_STREET.width;
  // The rows of blocks, widest by the main street, shorter towards the edges, so the town is round.
  const rows = {
    main: { x0: -90, x1: 140, cuts: [-10, W] },
    second: { x0: -84, x1: 134, cuts: [-30, 36, 90] },
    edge: { x0: -66, x1: 116, cuts: [22] },
  };
  const mainNorth = HIGH_STREET.front, mainSouth = HIGH_STREET.road + HIGH_STREET.roadWidth + PAVEMENT;
  // North of the main street, then south: each block's front walls, worked out from its depth.
  const n1 = mainNorth - SHOP_DEPTH - SHOP_YARD - LANE - GARDEN - DEEPEST; // the first row's houses, facing north
  const n2 = n1 - STREET, n3 = n2 - BLOCK, n4 = n3 - STREET;
  const s1 = mainSouth + SHOP_DEPTH + SHOP_YARD + LANE + GARDEN + DEEPEST;
  const s2 = s1 + STREET, s3 = s2 + BLOCK, s4 = s3 + STREET;
  const mainRuns = between(rows.main.x0, rows.main.x1, rows.main.cuts);
  const secondRuns = between(rows.second.x0, rows.second.x1, rows.second.cuts);
  const edgeRuns = between(rows.edge.x0, rows.edge.x1, rows.edge.cuts);
  const faces: Face[] = [
    // The first rows of houses come first, so the earliest residents live nearest the middle.
    { wall: n1, facing: -1, plotEnd: n1 + DEEPEST + GARDEN, step: TERRACE_DEPTH, fill: 'houses', runs: mainRuns },
    { wall: s1, facing: 1, plotEnd: s1 - DEEPEST - GARDEN, step: TERRACE_DEPTH, fill: 'houses', runs: mainRuns },
    { wall: n2, facing: 1, plotEnd: n2 - DEEPEST - GARDEN, step: TERRACE_DEPTH, fill: 'houses', runs: secondRuns,
      civic: [{ kind: 'school', x0: 46, width: 16, depth: 14, storeys: 2 }] },
    { wall: s2, facing: -1, plotEnd: s2 + DEEPEST + GARDEN, step: TERRACE_DEPTH, fill: 'houses', runs: secondRuns,
      civic: [{ kind: 'church', x0: -20, width: 14, depth: DEEPEST + GARDEN, storeys: 2 }] },
    { wall: n3, facing: -1, plotEnd: n3 + DEEPEST + GARDEN, step: TERRACE_DEPTH, fill: 'houses', runs: secondRuns },
    { wall: s3, facing: 1, plotEnd: s3 - DEEPEST - GARDEN, step: TERRACE_DEPTH, fill: 'houses', runs: secondRuns },
    { wall: n4, facing: 1, plotEnd: n4 - DEEPEST - GARDEN, step: TERRACE_DEPTH, fill: 'houses', runs: edgeRuns },
    { wall: s4, facing: -1, plotEnd: s4 + DEEPEST + GARDEN, step: TERRACE_DEPTH, fill: 'houses', runs: edgeRuns },
    // The main street's shops: Willow Lane's own on its north side, and across the green from
    // it, the town hall.
    { wall: mainNorth, facing: 1, plotEnd: mainNorth - SHOP_DEPTH - SHOP_YARD, step: 0, fill: 'shops', runs: mainRuns.filter(([a]) => a !== 0) },
    { wall: mainSouth, facing: -1, plotEnd: mainSouth + SHOP_DEPTH + SHOP_YARD, step: 0, fill: 'shops', runs: mainRuns.filter(([a]) => a !== 0),
      civic: [{ kind: 'town-hall', x0: W + SIDE_STREET, width: 16, depth: 14, storeys: 3 }] },
  ];
  const streets: PlanStreet[] = [
    // The main street keeps Willow Lane's own pavement and road, so they meet at its ends.
    { z0: mainNorth, z1: mainSouth, x0: rows.main.x0 - 30, x1: rows.main.x1 + 30, main: true,
      road: [HIGH_STREET.road, HIGH_STREET.road + HIGH_STREET.roadWidth] },
    { z0: n2 + TERRACE_DEPTH, z1: n1 - TERRACE_DEPTH, x0: rows.main.x0, x1: rows.main.x1 },
    { z0: s1 + TERRACE_DEPTH, z1: s2 - TERRACE_DEPTH, x0: rows.main.x0, x1: rows.main.x1 },
    { z0: n4 + TERRACE_DEPTH, z1: n3 - TERRACE_DEPTH, x0: rows.second.x0, x1: rows.second.x1 },
    { z0: s3 + TERRACE_DEPTH, z1: s4 - TERRACE_DEPTH, x0: rows.second.x0, x1: rows.second.x1 },
  ];
  // Side streets through each row of blocks, joining the streets either side.
  const cuts = [
    ...rows.main.cuts.flatMap((x0) => [{ x0, z0: n1 - TERRACE_DEPTH, z1: mainNorth }, { x0, z0: mainSouth, z1: s1 + TERRACE_DEPTH }]),
    ...rows.second.cuts.flatMap((x0) => [{ x0, z0: n3 - TERRACE_DEPTH, z1: n2 + TERRACE_DEPTH }, { x0, z0: s2 - TERRACE_DEPTH, z1: s3 + TERRACE_DEPTH }]),
    ...rows.edge.cuts.flatMap((x0) => [{ x0, z0: n4 - DEEPEST - GARDEN, z1: n4 + TERRACE_DEPTH }, { x0, z0: s4 - TERRACE_DEPTH, z1: s4 + DEEPEST + GARDEN }]),
  ];
  // Behind Willow Lane's shops, the allotments; across the main street from it, the green.
  const greens: (MapRect & { green: GreenKind })[] = [
    { kind: 'g', use: 'green', green: 'allotments', x0: 0, x1: W, z0: mainNorth - SHOP_DEPTH - SHOP_YARD, z1: 0 },
    { kind: 'g', use: 'green', green: 'village-green', x0: 0, x1: W, z0: HIGH_STREET.depth, z1: mainSouth + SHOP_DEPTH + SHOP_YARD },
  ];
  return { faces, streets, cuts, greens };
}

// ---------------------------------------------------------------- building the map

const pick = (place: string, n: number, salt: number) => (buildingSeed(place, n * 13 + salt) % 1000) / 1000;

/** How far the things in a garden keep in from its hedges and fences. */
export const YARD_INSET = 0.5;

/** Where a garden's tree stands, if it has one: across the middle, most of the way down. Its
 *  size comes from where the house is, so it's the same for everyone. */
export function gardenTree(p: MapPlot): MapTree | null {
  if (!p.tree || p.kind !== 'house') return null;
  const back = p.front - p.facing * p.depth;
  return { kind: p.tree, x: (p.x0 + p.x1) / 2, z: back + (p.plotEnd - back) * 0.7, size: (Math.abs(p.x0 * 7 + p.front * 3) % 10) / 10 };
}

/** The trees gardens take, roughly as often as they're listed: fruit trees, birches, the odd pine. */
const GARDEN_TREES: TreeKind[] = ['apple', 'cherry', 'birch', 'apple', 'cherry', 'birch', 'pine'];
/** How many gardens have a tree. */
const GARDEN_TREE_SHARE = 0.34;

/** Lays out a green space by its kind's rules (GREENS), by seed. Nothing tall stands in
 *  `noTrees`, a band of z (a pocket park's stretch beside the houses, where a crown would hang
 *  over their walls). */
function dressGreen(place: string, seed: number, g: { x0: number; x1: number; z0: number; z1: number }, kind: GreenKind, noTrees?: [number, number]): MapGreen {
  const def = GREENS[kind];
  const r = (salt: number) => pick(place, seed, salt);
  const w = g.x1 - g.x0, d = g.z1 - g.z0, cx = (g.x0 + g.x1) / 2, cz = (g.z0 + g.z1) / 2;
  const out: MapGreen = { kind, x0: g.x0, x1: g.x1, z0: g.z0, z1: g.z1, paths: [], things: [], trees: [] };
  const thing = (k: GreenThingKind, x0: number, z0: number, x1: number, z1: number, rot?: number) =>
    out.things.push({ kind: k, x0, x1, z0, z1, ...(rot === undefined ? {} : { rot }) });
  const path = (x0: number, z0: number, x1: number, z1: number) => out.paths.push({ kind: def.ground, x0, x1, z0, z1 });
  /** A tree here, of a kind none of its near neighbours is; nothing on a path or under a thing. */
  const plant = (x: number, z: number) => {
    const inside = (b: { x0: number; x1: number; z0: number; z1: number }, m: number) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
    if (out.paths.some((b) => inside(b, 0.6)) || out.things.some((b) => inside(b, 0.8))) return;
    if (noTrees && z > noTrees[0] - 1.6 && z < noTrees[1] + 1.6) return;
    const near = out.trees.filter((t) => Math.hypot(t.x - x, t.z - z) < def.treeStep * 1.3).map((t) => t.kind);
    const n = out.trees.length, start = Math.floor(r(100 + n) * def.trees.length);
    for (let k = 0; k < def.trees.length; k++) {
      const kind = def.trees[(start + k) % def.trees.length];
      if (!near.includes(kind)) { out.trees.push({ kind, x, z, size: r(200 + n) }); return; }
    }
  };
  if (def.paths === 'cross') {
    // Two paths crossing in the middle, a bandstand or a memorial where they meet, benches
    // facing the long path, four flower beds round the middle, and trees round the edge.
    const P = 1.6;
    path(g.x0, cz - P / 2, g.x1, cz + P / 2);
    path(cx - P / 2, g.z0, cx + P / 2, g.z1);
    if (r(1) < 0.55) thing('bandstand', cx - 2.5, cz - 2.5, cx + 2.5, cz + 2.5);
    else thing('memorial', cx - 1.2, cz - 1.2, cx + 1.2, cz + 1.2);
    for (const bx of [g.x0 + w * 0.25, g.x0 + w * 0.75]) {
      thing('bench', bx - 1, cz - P / 2 - 1.2, bx + 1, cz - P / 2 - 0.2, 0);
      thing('bench', bx - 1, cz + P / 2 + 0.2, bx + 1, cz + P / 2 + 1.2, 2);
      thing('bin', bx + 1.3, cz - P / 2 - 0.8, bx + 1.8, cz - P / 2 - 0.3);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const fx = cx + sx * 5, fz = cz + sz * 2;
      thing('flower-bed', fx - 1.5, fz - 0.8, fx + 1.5, fz + 0.8);
    }
    // Round the edge, in order, so neighbours are neighbours.
    const m = 1.2, ring: [number, number][] = [];
    for (let x = g.x0 + m; x <= g.x1 - m; x += def.treeStep) ring.push([x, g.z0 + m]);
    for (let z = g.z0 + m + def.treeStep; z <= g.z1 - m; z += def.treeStep) ring.push([g.x1 - m, z]);
    for (let x = g.x1 - m - def.treeStep; x >= g.x0 + m; x -= def.treeStep) ring.push([x, g.z1 - m]);
    for (let z = g.z1 - m - def.treeStep; z > g.z0 + m; z -= def.treeStep) ring.push([g.x0 + m, z]);
    for (const [x, z] of ring) plant(x, z);
  } else if (def.paths === 'across') {
    // A path through from the street to the lane, a bench beside it, a flower bed and a bin,
    // and small trees on alternate sides.
    const withPath = w >= 3.2, P = Math.min(1.2, w - 2);
    if (withPath) path(cx - P / 2, g.z0, cx + P / 2, g.z1);
    const bedZ = d > 10 ? g.z0 + 1.5 : cz;
    thing('flower-bed', withPath ? g.x0 + 0.3 : cx - 0.8, bedZ - 0.7, withPath ? cx - P / 2 - 0.2 : cx + 0.8, bedZ + 0.7);
    if (withPath && w >= 3.6) {
      thing('bench', g.x1 - 1.15, cz - 1, g.x1 - 0.15, cz + 1, 3);
      thing('bin', g.x1 - 0.75, cz + 1.3, g.x1 - 0.25, cz + 1.8);
    }
    let left = r(3) < 0.5;
    for (let z = g.z0 + 3; z < g.z1 - 1.5; z += def.treeStep) {
      plant(withPath ? (left ? (g.x0 + cx - P / 2) / 2 : (g.x1 + cx + P / 2) / 2) : cx, z);
      left = !left;
    }
  } else {
    // A spine path down the long way; plots along one side, each a pair of beds with a shed, a
    // water butt or a compost bin at its far end; along the other, a row of fruit trees.
    const P = 1.4;
    path(g.x0, cz - P / 2, g.x1, cz + P / 2);
    const plotW = 4, gap = 0.8, far = g.z0 + 0.6, near = cz - P / 2 - 0.4;
    for (let x = g.x0 + 0.6, i = 0; x + plotW <= g.x1 - 0.6; x += plotW + gap, i++) {
      const pick2 = r(10 + i);
      if (pick2 < 0.3) thing('shed', x, far, x + 2.2, far + 1.8);
      else if (pick2 < 0.55) thing('water-butt', x + plotW - 0.8, far, x + plotW, far + 0.8);
      else if (pick2 < 0.7) thing('compost', x, far, x + 1.1, far + 1.1);
      thing('veg-beds', x, far + 2.1, x + plotW, near);
    }
    const row = (cz + P / 2 + g.z1) / 2;
    thing('compost', g.x0 + 0.6, row - 0.55, g.x0 + 1.7, row + 0.55);
    thing('shed', g.x1 - 2.8, row - 0.9, g.x1 - 0.6, row + 0.9);
    for (let x = g.x0 + 4; x < g.x1 - 4; x += def.treeStep) plant(x, row);
  }
  return out;
}

/** A few things in a plot's garden or yard, by its seed `n`. A garden gets some of: a table on the
 *  patio, a washing line down the middle, a flower border along one hedge, and at the far end a
 *  shed, vegetable beds or a compost bin. A shop's yard gets bins by the back door and now and
 *  then a stack of crates. Nothing tall stands under a garden's tree. */
function yardThings(place: string, n: number, p: Omit<MapPlot, 'things'>): YardThing[] {
  const back = p.front - p.facing * p.depth;
  const dir = Math.sign(p.plotEnd - back), L = Math.abs(p.plotEnd - back), w = p.x1 - p.x0, I = YARD_INSET;
  if (L < 6 || w < 5) return [];
  // u runs across the plot from x0, v out from the back wall.
  const at = (kind: YardThingKind, [u0, u1]: number[], v0: number, v1: number): YardThing =>
    ({ kind, x0: p.x0 + u0, x1: p.x0 + u1, z0: Math.min(back + dir * v0, back + dir * v1), z1: Math.max(back + dir * v0, back + dir * v1) });
  const r = (salt: number) => pick(place, n, salt);
  // Which hedge the shed and the border keep to.
  const side = (u0: number, u1: number) => (r(29) < 0.5 ? [u0, u1] : [w - u1, w - u0]);
  const other = (u0: number, u1: number) => (r(29) < 0.5 ? [w - u1, w - u0] : [u0, u1]);
  if (p.kind === 'shop') {
    const out = [at('bins', other(I, I + 1.7), 0.4, 1.2)];
    if (r(23) < 0.5) out.push(at('crates', side(I, I + 1.4), L - I - 1.4, L - I));
    return out;
  }
  if (p.kind === 'school') {
    // The playground: a painted court, a climbing frame, and a bike shelter by the back door.
    return [
      at('court-markings', [I, w * 0.55], 0.8, L - I),
      at('climbing-frame', [w * 0.62, w * 0.62 + 2.4], L - I - 2.4, L - I),
      at('bike-shelter', [w - I - 3, w - I], 0.4, 1.9),
    ];
  }
  if (p.kind !== 'house') return [];
  const out: YardThing[] = [];
  if (r(17) < 0.3) out.push(at('table', [w / 2 - 0.9, w / 2 + 0.9], 0.6, 2.2));
  if (!p.tree && r(19) < 0.4) out.push(at('washing-line', [w / 2 - 0.35, w / 2 + 0.35], 3, L - 4));
  if (r(31) < 0.45) out.push(at('flower-border', side(I, I + 0.8), 2.6, L - 3.4));
  const far = r(37);
  if (!p.tree && far < 0.35) out.push(at('shed', side(I, I + 2.2), L - I - 1.8, L - I));
  else if (far < 0.7) out.push(at('veg-beds', [I, w - I], L - I - 2, L - I));
  else if (far < 0.85) out.push(at('compost', other(I, I + 1.1), L - I - 1.1, L - I));
  return out;
}

function sizeFor(place: string, n: number): HouseSize {
  const r = pick(place, n, 7);
  const { cottage, terrace } = HOUSE_SIZES;
  return r < cottage.share ? 'cottage' : r < cottage.share + terrace.share ? 'terrace' : 'townhouse';
}

const cache = new Map<string, PlaceMap>();

/** The map of a place, or null if it doesn't have one yet. */
export function placeMap(place: string): PlaceMap | null {
  if (!MAPPED.has(place) || !Object.hasOwn(SETTLEMENT, place)) return null;
  const hit = cache.get(place);
  if (hit) return hit;
  const row = placeBackdrop(place);
  const plan = dunbar();
  const plots: MapPlot[] = [], houses: MapHouse[] = [];
  let n = 0; // every plot's own number, for its size, colour and the odd corner shop
  const colour = (i: number) => ({ tint: buildingTint(row, place, i), door: row.facade.doors[buildingSeed(place, i * 5 + 1) % row.facade.doors.length] });
  const furnish = <P extends Omit<MapPlot, 'things'>>(seed: number, p: P): P & { things: YardThing[] } => ({ ...p, things: yardThings(place, seed, p) });
  // Grass left over at the ends of runs, and before a bigger building: each a pocket park.
  const gaps: { x0: number; x1: number; face: Face }[] = [];
  for (const face of plan.faces) {
    const base = { front: face.wall, facing: face.facing, plotEnd: face.plotEnd };
    for (const [a, b] of face.runs) {
      let x = a;
      let prevTree: TreeKind | null = null; // the house next door's, so neighbours differ
      while (x < b) {
        const civic = face.civic?.find((c) => c.x0 >= x && c.x0 < x + HOUSE_SIZES.townhouse.width && c.x0 + c.width <= b);
        if (civic) {
          if (civic.x0 > x) gaps.push({ x0: x, x1: civic.x0, face });
          x = civic.x0;
          prevTree = null;
          plots.push(furnish(n, { ...base, kind: civic.kind, index: -1, x0: x, x1: x + civic.width, depth: civic.depth, storeys: civic.storeys, step: 0,
            ...colour(1000 + n++), tree: civic.kind === 'church' ? 'yew' : null }));
          x += civic.width;
          continue;
        }
        if (face.fill === 'shops') {
          const width = pick(place, n, 3) < 0.5 ? 7 : 8;
          if (x + width > b) break;
          plots.push(furnish(n, { ...base, kind: 'shop', index: -1, x0: x, x1: x + width, depth: SHOP_DEPTH, storeys: pick(place, n, 5) < 0.3 ? 3 : 2, step: 0, ...colour(n++), tree: null }));
          x += width;
          prevTree = null;
          continue;
        }
        // A house of its size if it fits, else a cottage; the end of a run too short for either
        // is left as garden.
        const wanted = sizeFor(place, n);
        const size: HouseSize = x + HOUSE_SIZES[wanted].width <= b ? wanted : 'cottage';
        const s = HOUSE_SIZES[size];
        if (x + s.width > b) break;
        // Now and then the house on a corner is a shop, its window stepping out to the pavement.
        const corner = x === a || x + s.width + HOUSE_SIZES.cottage.width > b;
        if (corner && pick(place, n, 11) < 0.3) {
          plots.push(furnish(n, { ...base, kind: 'shop', index: -1, x0: x, x1: x + s.width, depth: s.depth, storeys: 2, step: face.step, ...colour(n++), tree: null }));
          x += s.width;
          prevTree = null;
          continue;
        }
        // A tree in about a third of gardens, never the same kind as next door's.
        let tree: TreeKind | null = null;
        if (pick(place, n, 2) < GARDEN_TREE_SHARE) {
          const start = Math.floor(pick(place, n, 4) * GARDEN_TREES.length);
          for (let k = 0; k < GARDEN_TREES.length && !tree; k++) {
            const kind = GARDEN_TREES[(start + k) % GARDEN_TREES.length];
            if (kind !== prevTree) tree = kind;
          }
        }
        prevTree = tree;
        const house: MapHouse = furnish(n, { ...base, kind: 'house' as const, size, index: houses.length, x0: x, x1: x + s.width, depth: s.depth, storeys: s.storeys,
          step: face.step, ...colour(houses.length), tree });
        n++;
        houses.push(house);
        plots.push(house);
        x += s.width;
      }
      if (b - x > 0.01) gaps.push({ x0: x, x1: b, face });
    }
  }
  // The ground: the streets with their pavements, the side streets, each block's back lane, and
  // the yards behind the high street and the green across from it.
  const bands: MapRect[] = plan.greens.map(({ green: _, ...rect }) => rect);
  const greens = plan.greens.map((g, i) => dressGreen(place, 5000 + i * 97, g, g.green));
  // Pocket parks: from the pavement to the lane, with no tree beside the houses' walls.
  for (const gap of gaps) {
    if (gap.x1 - gap.x0 < POCKET_MIN) continue;
    const f = gap.face, edge = f.wall + f.facing * f.step, wallBack = f.wall - f.facing * DEEPEST;
    const rect = { x0: gap.x0, x1: gap.x1, z0: Math.min(edge, f.plotEnd), z1: Math.max(edge, f.plotEnd) };
    bands.push({ kind: 'g', use: 'green', ...rect });
    greens.push(dressGreen(place, 6000 + greens.length * 89, rect, 'pocket-park', [Math.min(edge, wallBack), Math.max(edge, wallBack)]));
  }
  const lamps: [number, number][] = [];
  for (const st of plan.streets) {
    const mid = (st.z0 + st.z1) / 2;
    const [r0, r1] = st.road ?? [mid - ROAD / 2, mid + ROAD / 2];
    bands.push({ kind: 'p', use: 'pavement', x0: st.x0, x1: st.x1, z0: st.z0, z1: r0 });
    bands.push({ kind: 'c', use: 'road', x0: st.x0, x1: st.x1, z0: r0, z1: r1 });
    bands.push({ kind: 'p', use: 'pavement', x0: st.x0, x1: st.x1, z0: r1, z1: st.z1 });
    for (let x = st.x0 + 6; x < st.x1; x += 16) lamps.push([x, st.z0 + 0.4], [x + 8, st.z1 - 0.4]);
  }
  // The high street has its own lamps.
  const HIGH_STREET = highStreet();
  const onHigh = ([x, z]: [number, number]) => x > -1 && x < HIGH_STREET.width + 1 && z > -1 && z < HIGH_STREET.depth + 1;
  lamps.splice(0, lamps.length, ...lamps.filter((l) => !onHigh(l)));
  // Street trees down the side streets' pavements, staggered across the road, planes and limes
  // in turn, clear of the junctions at either end. (The main street's pavements are too narrow,
  // and no balcony looks straight down a side street.)
  const trees: MapTree[] = [];
  for (const c of plan.cuts) {
    const spots: [number, number][] = [];
    for (let z = c.z0 + 3, k = 0; z < c.z1 - 2.5; z += TREE_STEP / 2, k++) spots.push([k % 2 ? c.x0 + SIDE_STREET - PAVEMENT / 2 : c.x0 + PAVEMENT / 2, z]);
    for (const [x, z] of spots) if (!onHigh([x, z])) trees.push({ kind: trees.length % 2 ? 'lime' : 'plane', x, z, size: pick(place, trees.length, 41) });
  }
  for (const c of plan.cuts) {
    bands.push({ kind: 'p', use: 'pavement', x0: c.x0, x1: c.x0 + PAVEMENT, z0: c.z0, z1: c.z1 });
    bands.push({ kind: 'c', use: 'road', x0: c.x0 + PAVEMENT, x1: c.x0 + SIDE_STREET - PAVEMENT, z0: c.z0, z1: c.z1 });
    bands.push({ kind: 'p', use: 'pavement', x0: c.x0 + SIDE_STREET - PAVEMENT, x1: c.x0 + SIDE_STREET, z0: c.z0, z1: c.z1 });
  }
  // A back lane down the middle of each block, where its two faces' gardens meet.
  for (const face of plan.faces) {
    if (face.facing !== -1) continue;
    const other = plan.faces.find((g) => g.facing === 1 && Math.abs(g.plotEnd - LANE - face.plotEnd) < 0.01);
    if (!other) continue;
    const xs = [...face.runs.flat(), ...other.runs.flat()];
    bands.push({ kind: 'e', use: 'lane', x0: Math.min(...xs), x1: Math.max(...xs), z0: face.plotEnd, z1: other.plotEnd });
  }
  const xs = plots.flatMap((p) => [p.x0, p.x1]), zs = plots.flatMap((p) => [p.front + p.facing * p.step, p.plotEnd]);
  const map: PlaceMap = {
    place, plots, houses, bands, lamps, greens, trees,
    street: { id: HIGH_STREET_ID, x: 0, z: 0 },
    bounds: { x0: Math.min(...xs) - 30, x1: Math.max(...xs) + 30, z0: Math.min(...zs) - 10, z1: Math.max(...zs) + 10 },
  };
  cache.set(place, map);
  return map;
}

/** How much a high street's buildings grow to stand on its map: up to the map's storey height,
 *  as far as their roofs can grow without meeting their neighbours'. Its ground, stalls, benches
 *  and lamps stay as they are. Each building keeps its front wall where it was. */
export function highStreetScale(id: string): number {
  const street = VILLAGE_STREETS.find((s) => s.id === id);
  if (!street || street.frontages.length < 2) return 1;
  const xs = street.frontages.map((f) => f.x).sort((a, b) => a - b);
  const widest = Math.max(...street.frontages.map((f) => villageFurniture.find((d) => d.id === f.def)!.size[0]));
  const gap = Math.min(...xs.slice(1).map((x, i) => x - xs[i]));
  return Math.min(STOREY_HEIGHT / HIGH_STREET_STOREY, gap / widest);
}

/** The house on a map that is the home at this address. */
export function houseAt(map: PlaceMap, address: Address): MapHouse | null {
  return map.houses[addressIndex(address)] ?? null;
}

/** Where an outdoor room of a home stands on its map. The room's +z (outwards, away from the
 *  house) is `facing` along the map's z; its x = 0 is at `x0` and runs the same way as its +z
 *  turns (along +x when facing +z, along -x when facing -z). `wall` is where the house wall
 *  behind it stands, and `y` the room's floor. */
export interface MapSpot { house: MapHouse; facing: 1 | -1; x0: number; wall: number; y: number }

/** How far in from its house's side walls a balcony or garden starts. */
export const SPOT_INSET = 0.5;

/** How far the room's own slab reaches past its tiles at the sides on a map: a balcony's just
 *  holds its railings, a garden's earth fills its plot to the fences. World builds the slab with
 *  these and the backdrop builds the terraces under it to match. */
export const SLAB_MARGIN: Record<'balcony' | 'garden', number> = { balcony: 0.35, garden: SPOT_INSET };

/** A balcony is the terrace on its house's front, on its floor (the first, in a town of
 *  houses). A garden is behind the house, at ground level, filling its plot half a tile in from
 *  the fences (PLOT_GARDENS). */
export function spotFor(map: PlaceMap, address: Address, room: 'balcony' | 'garden'): MapSpot | null {
  const house = houseAt(map, address);
  if (!house) return null;
  if (room === 'balcony') {
    return { house, facing: house.facing, x0: house.facing > 0 ? house.x0 + SPOT_INSET : house.x1 - SPOT_INSET, wall: house.front, y: floorOf(address) * STOREY_HEIGHT };
  }
  const facing = (-house.facing) as 1 | -1;
  return { house, facing, x0: facing > 0 ? house.x0 + SPOT_INSET : house.x1 - SPOT_INSET, wall: house.front - house.facing * house.depth, y: 0 };
}
