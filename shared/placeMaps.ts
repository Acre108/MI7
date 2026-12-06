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

import { addressIndex, BACKDROP_GROUND_HALF, buildingSeed, buildingTint, floorOf, placeBackdrop, STOREY_HEIGHT, type Address } from './backdrops';
import type { GroundKind } from './ground';
import { SETTLEMENT } from './settlements';
import { VILLAGE_STREETS, WILLOW_GREEN_PATH, WILLOW_LANE_PAVEMENT, WILLOW_LANE_ROAD } from './village';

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
export interface MapRect { kind: GroundKind; use: 'pavement' | 'road' | 'lane' | 'green' | 'track' | 'footpath' | 'verge'; x0: number; x1: number; z0: number; z1: number }

/** An area on a map, along x and z. */
export interface MapBox { x0: number; x1: number; z0: number; z1: number }

// ---------------------------------------------------------------- trees

export type TreeKind = 'oak' | 'lime' | 'plane' | 'birch' | 'pine' | 'yew' | 'apple' | 'cherry' | 'willow';

/** Every kind of tree on a map: the shape of its crown, how tall it grows (picked by seed within
 *  the range), how wide its crown spreads, and whether it drops its leaves in winter (which turns
 *  it with the seasons, shared/seasons.ts). The birch and pine match the catalogue's
 *  silver-birch and scots-pine. */
export const MAP_TREES: Record<TreeKind, { name: string; crown: 'broad' | 'oval' | 'narrow' | 'cone' | 'small' | 'weeping'; height: [number, number]; spread: number; deciduous: boolean; leaf: string; trunk: string; fruit?: string }> = {
  oak: { name: 'oak', crown: 'broad', height: [5.2, 6.4], spread: 2.4, deciduous: true, leaf: '#5e8a4c', trunk: '#6b5442' },
  lime: { name: 'lime', crown: 'oval', height: [6, 7.2], spread: 1.9, deciduous: true, leaf: '#7da35d', trunk: '#7a5b44' },
  plane: { name: 'plane', crown: 'oval', height: [6.2, 7.4], spread: 2.1, deciduous: true, leaf: '#6f9a58', trunk: '#a39a7e' },
  birch: { name: 'silver birch', crown: 'narrow', height: [4.6, 5.6], spread: 1.1, deciduous: true, leaf: '#8db35f', trunk: '#e9e4d8' },
  pine: { name: 'Scots pine', crown: 'cone', height: [5, 6.2], spread: 1.5, deciduous: false, leaf: '#3f6b45', trunk: '#8a5a3c' },
  yew: { name: 'yew', crown: 'cone', height: [3.4, 4.4], spread: 1.7, deciduous: false, leaf: '#2f5238', trunk: '#6b4a3a' },
  apple: { name: 'apple', crown: 'small', height: [3, 3.6], spread: 1.4, deciduous: true, leaf: '#6f9a58', trunk: '#6b5442', fruit: '#c8463c' },
  cherry: { name: 'cherry', crown: 'small', height: [3.2, 4], spread: 1.5, deciduous: true, leaf: '#7a9a5a', trunk: '#7a4a40', fruit: '#e3a3b4' },
  willow: { name: 'willow', crown: 'weeping', height: [4.4, 5.4], spread: 2.1, deciduous: true, leaf: '#9bb86a', trunk: '#6b5a44' },
};

/** A tree on the map: its kind, where its trunk stands, and how tall within its kind (0 to 1). */
export interface MapTree { kind: TreeKind; x: number; z: number; size: number }

/** How tall a tree is. */
export const treeHeight = (t: MapTree) => { const [lo, hi] = MAP_TREES[t.kind].height; return lo + (hi - lo) * t.size; };

// ---------------------------------------------------------------- green spaces

export type GreenKind = 'village-green' | 'pocket-park' | 'allotments';

/** Things that stand on a green: the yard things (sheds, beds), and the green's own. A bench's
 *  `rot` is the way it faces, in quarter turns (0 faces +z). */
export type GreenThingKind = YardThingKind | 'bandstand' | 'memorial' | 'bench' | 'flower-bed' | 'bin' | 'water-butt'
  // and out in the country round the town (OUTSKIRTS)
  | 'field-shelter' | 'horse' | 'sheep' | 'cow' | 'trough' | 'pavilion' | 'cricket-square' | 'field-gate' | 'stile' | 'footbridge' | 'reeds';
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
  /** The town itself, from its outermost plots, give or take. The country round it reaches further. */
  bounds: { x0: number; x1: number; z0: number; z1: number };
  /** The country round the town (`OUTSKIRTS`), if the place has any. */
  country: MapCountry | null;
}

/** How far each front's ground floor steps forward, under its terrace. */
export const TERRACE_DEPTH = 4.6;
/** How high the map's lanes and tracks stand: just over the grass laid under the whole map, so
 *  they show, and below the gardens either side. */
export const MAP_LANE_Y = -0.012;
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

// ---------------------------------------------------------------- plans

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

/** A place's high street, at the heart of its map: its north-west corner is the map's origin. Its
 *  size is read from the street itself (shared/village.ts), and every high street shares Willow
 *  Lane's pavement and road, so a plan's main street carries on from its ends. */
interface HighStreet { id: string; width: number; depth: number; front: number; road: number; roadWidth: number }
const HIGH_STREET_ROAD_WIDTH = 3;
function highStreet(id: string): HighStreet {
  const { shape } = VILLAGE_STREETS.find((s) => s.id === id)!;
  return { id, width: shape.width, depth: shape.depth, front: WILLOW_LANE_PAVEMENT, road: WILLOW_LANE_ROAD, roadWidth: HIGH_STREET_ROAD_WIDTH };
}

/** A street of the plan, wall to wall. `road` is its carriageway when that isn't the usual ROAD
 *  down the middle. */
interface PlanStreet { z0: number; z1: number; x0: number; x1: number; main?: boolean; road?: [number, number] }

/** A town's plan, laid out round its high street: the faces its plots stand along, its streets,
 *  the side streets cut through its blocks, and its green spaces. `placeMap` fills it in. */
interface TownPlan {
  faces: Face[];
  streets: PlanStreet[];
  cuts: { x0: number; z0: number; z1: number }[];
  greens: (MapRect & { green: GreenKind; entrance?: { x: number; width: number } })[];
  landmarkTrees?: MapTree[];
}

/** How a mapped place's country is laid out: how far it reaches past the town (to about where
 *  the fog closes in on a clear day), and the stream across it, if any: which side of town, and
 *  how far along that side (0 at its west end, 1 at its east). */
interface Countryside { reach: number; stream?: { side: 'n' | 's'; at: number } }

/** A place with a map: its high street, its plan, and the country round it, if any. */
interface MappedPlace { highStreet: string; plan: (high: HighStreet) => TownPlan; country?: Countryside }

/** Dunbar, a market town (the drawing at the top of this file). */
function dunbar(HIGH_STREET: HighStreet): TownPlan {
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
    // The main street keeps Willow Lane’s own pavement and road, so they meet at its ends. It
    // stops at the edge of town, where the road out carries on (layoutCountry).
    { z0: mainNorth, z1: mainSouth, x0: rows.main.x0, x1: rows.main.x1, main: true,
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
  const greens: TownPlan['greens'] = [
    { kind: 'g', use: 'green', green: 'allotments', x0: 0, x1: W, z0: mainNorth - SHOP_DEPTH - SHOP_YARD, z1: 0 },
    { kind: 'g', use: 'green', green: 'village-green', entrance: WILLOW_GREEN_PATH, x0: 0, x1: W, z0: HIGH_STREET.depth, z1: mainSouth + SHOP_DEPTH + SHOP_YARD },
  ];
  const landmarkTrees: MapTree[] = [
    { kind: 'oak', x: rows.main.cuts[1] + 1, z: n1 - TERRACE_DEPTH + 3, size: 1 },
    { kind: 'willow', x: rows.second.cuts[0] + SIDE_STREET - 1, z: n2 + TERRACE_DEPTH - 3, size: 1 },
    { kind: 'pine', x: rows.second.cuts[2] + 1, z: s2 - TERRACE_DEPTH + 3, size: 1 },
  ];
  return { faces, streets, cuts, greens, landmarkTrees };
}

/** Every place with a map (docs/plan-place-maps.md §10). Map another place by writing its plan
 *  and adding its row here. */
const MAPPED: Record<string, MappedPlace> = {
  fernhollow: { highStreet: 'willow-lane', plan: dunbar, country: { reach: BACKDROP_GROUND_HALF, stream: { side: 's', at: 0.94 } } },
};
/** The places with a map, by settlement id. */
export const MAPPED_PLACES: readonly string[] = Object.keys(MAPPED);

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
function dressGreen(place: string, seed: number, g: { x0: number; x1: number; z0: number; z1: number; entrance?: { x: number; width: number } }, kind: GreenKind, noTrees?: [number, number]): MapGreen {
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
    const entrance = g.entrance ? g.entrance.x + 0.5 : cx;
    const halfWidth = (g.entrance?.width ?? P) / 2;
    path(g.x0, cz - P / 2, g.x1, cz + P / 2);
    path(entrance - halfWidth, g.z0, entrance + halfWidth, g.z1);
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
    for (const [x, z] of ring) {
      // Keep the view through the street entrance open when looking across the green.
      if (g.entrance && z === g.z0 + m && Math.abs(x - entrance) < def.treeStep + halfWidth) continue;
      plant(x, z);
    }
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

// ---------------------------------------------------------------- the country round the town
// docs/plan-place-maps.md §9.5. Past the last houses, a ring of countryside, laid out by rules:
// a lane right round the town (which the edge rows' gardens back onto), two farm tracks further
// out, the road out and the footpaths across them, and between them parcels of land, each a kind
// from OUTSKIRTS. Low kinds go next to the gardens, so their views stay open; copses only out by
// the edge. Every parcel is hedged, with a gate onto the track or lane on its town side.

/** What a parcel of the country round a town can be. */
export type OutskirtKind = 'paddock' | 'allotments' | 'rec-ground' | 'meadow' | 'pasture' | 'arable' | 'orchard' | 'copse';
/** How far out a parcel is: next to the town, in the middle, or out by the edge. */
export type CountryRing = 'near' | 'middle' | 'outer';
export const COUNTRY_RINGS: CountryRing[] = ['near', 'middle', 'outer'];

/** Every kind of parcel: how tall what stands in it is, the ground it's laid on, and how often it
 *  comes up in each ring (by weight). The recreation ground is placed by rule instead: one per
 *  town, in the near ring, beside the road out. */
export const OUTSKIRTS: Record<OutskirtKind, { name: string; height: 'low' | 'medium' | 'tall'; ground: GroundKind; weights: Partial<Record<CountryRing, number>> }> = {
  paddock: { name: 'paddock', height: 'low', ground: 'g', weights: { near: 3 } },
  allotments: { name: 'allotments', height: 'low', ground: 'g', weights: { near: 1 } },
  'rec-ground': { name: 'recreation ground', height: 'low', ground: 'g', weights: {} },
  meadow: { name: 'meadow', height: 'low', ground: 'f', weights: { near: 2, middle: 1, outer: 1 } },
  pasture: { name: 'pasture', height: 'low', ground: 'g', weights: { middle: 3, outer: 2 } },
  arable: { name: 'arable field', height: 'low', ground: 'g', weights: { middle: 3, outer: 2 } },
  orchard: { name: 'orchard', height: 'medium', ground: 'f', weights: { middle: 1 } },
  copse: { name: 'copse', height: 'tall', ground: 'g', weights: { outer: 2 } },
};

/** A parcel of the country: its kind and ring, which way its long side runs (crop rows follow
 *  it), and what's in it. */
export interface MapParcel extends MapBox {
  kind: OutskirtKind;
  ring: CountryRing;
  along: 'x' | 'z';
  paths: { kind: GroundKind; x0: number; x1: number; z0: number; z1: number }[];
  things: GreenThing[];
  trees: MapTree[];
  /** Where its animals wander: clear of its hedgerows, its gate, and its shelter and trough. */
  roam?: MapBox;
}

/** The things in a parcel that wander round its `roam`. */
export const GRAZERS: ReadonlySet<GreenThingKind> = new Set<GreenThingKind>(['horse', 'sheep', 'cow']);

export interface MapCountry {
  /** The town the ring goes round, and the ring's outer edge. */
  town: MapBox;
  edge: MapBox;
  parcels: MapParcel[];
  /** The hedgerows round every parcel, each a strip just inside it, with a gap at each gate. */
  hedgerows: MapBox[];
  /** Trees standing in the hedgerows, and the willows along the stream. */
  trees: MapTree[];
  /** The gates and stiles, the footbridges, and the reeds by the stream. */
  things: GreenThing[];
  /** The stream: its line down the middle of its strip of grass. */
  stream: { points: [number, number][]; width: number; strip: MapBox } | null;
}

/** How wide the lane round the town and the farm tracks are. */
export const COUNTRY_TRACK = 3;
const FOOTPATH = 2, STREAM_STRIP = 5, STREAM_WIDTH = 1.6;
/** How thick and tall a hedgerow is: taller than the gardens' hedges. */
export const HEDGEROW = 0.7, HEDGEROW_HEIGHT = 1.2;
/** How wide a field gate is, and roughly how long a parcel runs along its track. */
const GATE = 3, PARCEL_LENGTH = 30;
/** How far things in a parcel keep in from its hedgerows. */
export const PARCEL_INSET = HEDGEROW + 0.5;

const overlaps = (a: MapBox, b: MapBox) => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.z0 < b.z1 - 1e-6 && b.z0 < a.z1 - 1e-6;
/** What's left of `a` with `b` taken out of it. */
function minus(a: MapBox, b: MapBox): MapBox[] {
  if (!overlaps(a, b)) return [a];
  const out: MapBox[] = [];
  if (b.z0 > a.z0) out.push({ ...a, z1: b.z0 });
  if (b.z1 < a.z1) out.push({ ...a, z0: b.z1 });
  const z0 = Math.max(a.z0, b.z0), z1 = Math.min(a.z1, b.z1);
  if (b.x0 > a.x0) out.push({ x0: a.x0, x1: b.x0, z0, z1 });
  if (b.x1 < a.x1) out.push({ x0: b.x1, x1: a.x1, z0, z1 });
  return out;
}
const minusAll = (a: MapBox, cutters: MapBox[]) => cutters.reduce<MapBox[]>((parts, c) => parts.flatMap((p) => minus(p, c)), [a]);
const clip = (a: MapBox, b: MapBox): MapBox | null => {
  const r = { x0: Math.max(a.x0, b.x0), x1: Math.min(a.x1, b.x1), z0: Math.max(a.z0, b.z0), z1: Math.min(a.z1, b.z1) };
  return r.x1 - r.x0 > 1e-6 && r.z1 - r.z0 > 1e-6 ? r : null;
};
const plotBox = (p: MapPlot): MapBox => {
  const zs = [p.front + p.facing * p.step, p.plotEnd];
  return { x0: p.x0, x1: p.x1, z0: Math.min(...zs), z1: Math.max(...zs) };
};

type Side = 'n' | 's' | 'w' | 'e';
const OPPOSITE: Record<Side, Side> = { n: 's', s: 'n', w: 'e', e: 'w' };

/** The band of ground between `a` and `b` out from the town box `t`, as four strips: the north
 *  and south ones run the full width, corners and all; the west and east ones fit between. */
const annulus = (t: MapBox, a: number, b: number): { side: Side; box: MapBox }[] => [
  { side: 'n', box: { x0: t.x0 - b, x1: t.x1 + b, z0: t.z0 - b, z1: t.z0 - a } },
  { side: 's', box: { x0: t.x0 - b, x1: t.x1 + b, z0: t.z1 + a, z1: t.z1 + b } },
  { side: 'w', box: { x0: t.x0 - b, x1: t.x0 - a, z0: t.z0 - a, z1: t.z1 + a } },
  { side: 'e', box: { x0: t.x1 + a, x1: t.x1 + b, z0: t.z0 - a, z1: t.z1 + a } },
];

/** Lays out what's in a parcel by its kind, seeded. `inner` is its town side, where its gate is
 *  (in the middle): things keep clear of the gate, and paths start there. Positions are worked
 *  out along the parcel (u, its long way) and across it (v, out from its town side). */
function dressParcel(place: string, seed: number, p: MapBox & { kind: OutskirtKind; along: 'x' | 'z' }, inner: Side, gate: number): Pick<MapParcel, 'paths' | 'things' | 'trees' | 'roam'> {
  const r = (salt: number) => pick(place, seed, salt);
  const out: Pick<MapParcel, 'paths' | 'things' | 'trees' | 'roam'> = { paths: [], things: [], trees: [] };
  // u runs along the parcel's long way, v across it. The gate's side decides which way v runs.
  const vAlongZ = inner === 'n' || inner === 's';
  const uAlongX = vAlongZ;
  const Lu = uAlongX ? p.x1 - p.x0 : p.z1 - p.z0, Lv = vAlongZ ? p.z1 - p.z0 : p.x1 - p.x0;
  const flipV = inner === 's' || inner === 'e';
  const box = (u0: number, u1: number, v0: number, v1: number): MapBox => {
    const [a, b] = flipV ? [Lv - v1, Lv - v0] : [v0, v1];
    return uAlongX ? { x0: p.x0 + u0, x1: p.x0 + u1, z0: p.z0 + a, z1: p.z0 + b } : { x0: p.x0 + a, x1: p.x0 + b, z0: p.z0 + u0, z1: p.z0 + u1 };
  };
  const point = (u: number, v: number) => { const b = box(u, u, v, v); return { x: b.x0, z: b.z0 }; };
  const thing = (kind: GreenThingKind, u0: number, u1: number, v0: number, v1: number, rot?: number) =>
    out.things.push({ kind, ...box(u0, u1, v0, v1), ...(rot === undefined ? {} : { rot }) });
  // The quarter turns that face along +u and out along +v (0 faces +z, 1 faces +x).
  const faceU = uAlongX ? 1 : 0, faceV = vAlongZ ? (flipV ? 2 : 0) : (flipV ? 3 : 1);
  const I = PARCEL_INSET, gateU = gate - (uAlongX ? p.x0 : p.z0);
  const clearOfGate = (u0: number, u1: number, v0: number) => v0 > 4 || u1 < gateU - GATE / 2 - 1 || u0 > gateU + GATE / 2 + 1;
  /** Animals spread along the parcel, clear of each other and the gate, each facing its own way.
   *  They wander between its hedgerows, short of its shelter and trough at the far side. */
  const herd = (kind: 'horse' | 'sheep' | 'cow', count: number, len: number, wide: number, v0: number) => {
    out.roam = box(I, Lu - I, v0, Lv - I - 3);
    const slot = (Lu - 2 * I) / count;
    for (let i = 0; i < count; i++) {
      const along = r(60 + i) < 0.6;
      const [du, dv] = along ? [len, wide] : [wide, len];
      const u = I + slot * i + Math.max(0, slot - du) * r(40 + i), v = v0 + Math.max(0, Lv - I - v0 - dv - 3) * r(50 + i);
      if (!clearOfGate(u, u + du, v) || u + du > Lu - I) continue;
      thing(kind, u, u + du, v, v + dv, (along ? faceU : faceV) + (r(70 + i) < 0.5 ? 0 : 2));
    }
  };
  switch (p.kind) {
    case 'paddock': // a field shelter in a far corner, a trough, and a horse or two
      thing('field-shelter', Lu - I - 3.4, Lu - I, Lv - I - 2.4, Lv - I, faceV + 2);
      thing('trough', I, I + 1.6, Lv - I - 0.7, Lv - I);
      herd('horse', r(1) < 0.5 ? 1 : 2, 1.9, 0.6, I + 2);
      break;
    case 'pasture': // a trough, and sheep or cows
      thing('trough', I, I + 1.6, Lv - I - 0.7, Lv - I);
      if (r(1) < 0.6) herd('sheep', 4 + Math.floor(r(2) * 3), 1.0, 0.6, I + 2);
      else herd('cow', 3 + Math.floor(r(2) * 2), 1.9, 0.75, I + 2);
      break;
    case 'meadow': // long grass and wildflowers, a footpath across from the gate, and a bench
      if (Lu >= 14 && Lv >= 10) {
        out.paths.push({ kind: 'e', ...box(gateU - 0.6, gateU + 0.6, 0, Lv) });
        thing('bench', gateU + 1.1, gateU + 2.1, Lv / 2 - 1, Lv / 2 + 1, faceU + 2);
      }
      break;
    case 'orchard': { // fruit trees in rows, apple and cherry in turn, so no two alike side by side
      const step = 5;
      for (let i = 0, u = I + 2.4; u <= Lu - I - 2.4; u += step, i++) for (let j = 0, v = I + 4; v <= Lv - I - 2.4; v += step, j++) {
        out.trees.push({ kind: (i + j) % 2 ? 'cherry' : 'apple', ...point(u, v), size: r(100 + i * 17 + j) });
      }
      break;
    }
    case 'copse': { // oak, birch and pine, thick in the middle, with a path in from the gate
      out.paths.push({ kind: 'e', ...box(gateU - 0.5, gateU + 0.5, 0, Lv / 2) });
      const kinds: TreeKind[] = ['oak', 'birch', 'pine'];
      let n = 0;
      for (let u = I + 2; u <= Lu - I - 2; u += 3.6) for (let v = I + 2; v <= Lv - I - 2; v += 3.6) {
        n++;
        const ju = u + (r(200 + n) - 0.5) * 1.6, jv = v + (r(300 + n) - 0.5) * 1.6;
        const out_ = Math.max(Math.abs(ju - Lu / 2) / (Lu / 2), Math.abs(jv - Lv / 2) / (Lv / 2));
        if (r(400 + n) > 1 - 0.6 * out_) continue;
        if (Math.abs(ju - gateU) < 1.6 && jv < Lv / 2 + 1.6) continue;
        out.trees.push({ kind: kinds[(n + Math.floor(r(3) * 3)) % 3], ...point(ju, jv), size: r(500 + n) });
      }
      break;
    }
    case 'rec-ground': { // a pitch, a cricket square, a small pavilion, and benches along the edge
      thing('court-markings', I + 1, Lu * 0.55, I + 2.5, Lv - I - 5.5);
      thing('cricket-square', Lu * 0.76 - 1.3, Lu * 0.76 + 1.3, Lv / 2 - 5, Lv / 2 + 5);
      thing('pavilion', Lu * 0.62, Lu * 0.62 + 5, Lv - I - 4, Lv - I, faceV + 2);
      for (const u of [Lu * 0.62, Lu * 0.85 - 2]) if (clearOfGate(u, u + 2, I)) thing('bench', u, u + 2, I, I + 1, faceV);
      break;
    }
    case 'allotments': { // the town's allotments (GREENS), out at its edge
      const g = dressGreen(place, seed, box(I, Lu - I, I + 3, Lv - I), 'allotments');
      out.paths.push(...g.paths); out.things.push(...g.things); out.trees.push(...g.trees);
      break;
    }
    case 'arable': // nothing stands in it: its crop rows are drawn along it, by the season
      break;
  }
  return out;
}

/** The country round a town: the ring of land from its outermost plots out to its `reach`. Its
 *  lane, tracks, footpaths, road out and verges go into `bands`, with the town's own ground. */
function layoutCountry(place: string, plan: TownPlan, plots: MapPlot[], greens: MapGreen[], bands: MapRect[]): MapCountry | null {
  const conf = MAPPED[place].country;
  if (!conf) return null;
  const all: MapBox[] = [...plots.map(plotBox), ...greens];
  const town: MapBox = { x0: Math.min(...all.map((b) => b.x0)), x1: Math.max(...all.map((b) => b.x1)), z0: Math.min(...all.map((b) => b.z0)), z1: Math.max(...all.map((b) => b.z1)) };
  const T = COUNTRY_TRACK, D = (conf.reach - 3 * T) / 3;
  const edge: MapBox = { x0: town.x0 - conf.reach, x1: town.x1 + conf.reach, z0: town.z0 - conf.reach, z1: town.z1 + conf.reach };
  const country: MapCountry = { town, edge, parcels: [], hedgerows: [], trees: [], things: [], stream: null };
  const way = (kind: GroundKind, use: MapRect['use'], b: MapBox) => bands.push({ kind, use, x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 });

  // The road out: the main street carries on east and west to the edge, its road down the
  // middle and grass verges either side, hedged from the fields.
  const main = plan.streets.find((s) => s.main)!;
  const [r0, r1] = main.road ?? [main.z0, main.z1];
  const roads: MapBox[] = [
    { x0: edge.x0, x1: town.x0, z0: main.z0, z1: main.z1 },
    { x0: town.x1, x1: edge.x1, z0: main.z0, z1: main.z1 },
  ];
  for (const rd of roads) {
    way('c', 'road', { ...rd, z0: r0, z1: r1 });
    way('g', 'verge', { ...rd, z1: r0 });
    way('g', 'verge', { ...rd, z0: r1 });
  }
  // The footpaths: each side street through an edge row carries on out of town, across the
  // fields between the lane and the tracks, with a stile where it leaves the lane.
  const footpaths: MapBox[] = [];
  for (const c of plan.cuts) {
    const mid = c.x0 + SIDE_STREET / 2;
    if (Math.abs(c.z0 - town.z0) < 0.01) footpaths.push({ x0: mid - FOOTPATH / 2, x1: mid + FOOTPATH / 2, z0: edge.z0, z1: town.z0 });
    if (Math.abs(c.z1 - town.z1) < 0.01) footpaths.push({ x0: mid - FOOTPATH / 2, x1: mid + FOOTPATH / 2, z0: town.z1, z1: edge.z1 });
  }
  // The stream: from the lane round town out to the edge, winding down a strip of grass.
  const streams: MapBox[] = [];
  if (conf.stream) {
    const cx = town.x0 + (town.x1 - town.x0) * conf.stream.at;
    const south = conf.stream.side === 's';
    const strip = { x0: cx - STREAM_STRIP / 2, x1: cx + STREAM_STRIP / 2, z0: south ? town.z1 : edge.z0, z1: south ? edge.z1 : town.z0 };
    streams.push(strip);
    way('g', 'verge', strip);
    const points: [number, number][] = [];
    const ph = pick(place, 9000, 1) * 6;
    for (let z = strip.z0; z <= strip.z1 + 1e-6; z += 2) points.push([cx + Math.sin(z * 0.11 + ph) * 1.0 + Math.sin(z * 0.29 + ph * 2) * 0.5, z]);
    country.stream = { points, width: STREAM_WIDTH, strip };
  }

  // The rings: the lane round town, the near fields, a track, the middle fields, a track, and
  // the outer fields. The road out and the stream cut through the lot; the footpaths only
  // through the fields, meeting the lane and the tracks.
  const radii: { a: number; b: number; ring: CountryRing | 'lane' | 'track' }[] = [
    { a: 0, b: T, ring: 'lane' }, { a: T, b: T + D, ring: 'near' }, { a: T + D, b: 2 * T + D, ring: 'track' },
    { a: 2 * T + D, b: 2 * T + 2 * D, ring: 'middle' }, { a: 2 * T + 2 * D, b: 3 * T + 2 * D, ring: 'track' }, { a: 3 * T + 2 * D, b: conf.reach, ring: 'outer' },
  ];
  let seed = 7000;
  /** A field: its box, ring, its long way, its town side, and where along that side its gate
   *  stands (x along a north or south side, z along a west or east one). A parcel shares its far
   *  end along its strip with the next one (`shares`). */
  const fields: { box: MapBox; ring: CountryRing; along: 'x' | 'z'; inner: Side; gate: number; shares: Side | null }[] = [];
  for (const { a, b, ring } of radii) for (const { side, box } of annulus(town, a, b)) {
    if (ring === 'lane' || ring === 'track') {
      for (const part of minusAll(box, [...roads, ...streams])) way('e', ring, part);
      continue;
    }
    for (const f of footpaths) { const c = clip(box, f); if (c) way('e', 'footpath', c); }
    // A north or south strip runs on past the track inside it into the corners, where its town
    // side faces the west or east strip instead: its gates go where it meets the track.
    const along = side === 'n' || side === 's' ? 'x' : 'z';
    const [t0, t1] = along === 'x' ? [town.x0 - a, town.x1 + a] : [-Infinity, Infinity];
    for (const part of minusAll(box, [...roads, ...streams, ...footpaths])) {
      // A strip of fields, cut along its track into parcels about PARCEL_LENGTH long, the ones
      // at its ends reaching well past the corner.
      const [p0, p1] = along === 'x' ? [part.x0, part.x1] : [part.z0, part.z1];
      const L = p1 - p0;
      const n = Math.max(1, Math.round(L / PARCEL_LENGTH));
      const cuts = [0];
      for (let i = 1; i < n; i++) cuts.push(((i + (pick(place, seed++, 5) - 0.5) * 0.5) * L) / n);
      cuts.push(L);
      if (n > 1) {
        cuts[1] = Math.max(cuts[1], t0 - p0 + 2 * GATE);
        cuts[n - 1] = Math.min(cuts[n - 1], t1 - p0 - 2 * GATE);
      }
      for (let i = 0; i < n; i++) {
        const [u0, u1] = [p0 + cuts[i], p0 + cuts[i + 1]];
        const [g0, g1] = [Math.max(u0, t0), Math.min(u1, t1)];
        fields.push({
          box: along === 'x' ? { ...part, x0: u0, x1: u1 } : { ...part, z0: u0, z1: u1 },
          ring, along, inner: OPPOSITE[side], gate: (g0 + g1) / 2, shares: i < n - 1 ? (along === 'x' ? 'e' : 's') : null,
        });
      }
    }
  }
  for (const f of footpaths) {
    const z = f.z1 <= town.z0 + 1e-6 ? town.z0 - T - 0.45 : town.z1 + T + 0.45;
    country.things.push({ kind: 'stile', x0: f.x0, x1: f.x1, z0: z - 0.25, z1: z + 0.25 });
  }
  // A footbridge wherever the lane or a track crosses the stream.
  if (country.stream) {
    const s = country.stream.strip;
    for (const b of bands) if ((b.use === 'track' || b.use === 'lane') && Math.abs(b.x1 - s.x0) < 1e-6 && b.z0 >= s.z0 - 1e-6 && b.z1 <= s.z1 + 1e-6) {
      country.things.push({ kind: 'footbridge', x0: s.x0, x1: s.x1, z0: b.z0, z1: b.z1 });
    }
  }

  // The corners inside the town box that no row reaches, where the rows step in towards the
  // edges: paddocks and allotments, or meadow where they're thin. Their gate is on the lane.
  const inside = [...plots.map(plotBox), ...greens, ...bands.map((b) => clip(b, town)).filter((b): b is MapBox => !!b)];
  const zs = [...new Set(inside.flatMap((b) => [b.z0, b.z1]).filter((z) => z >= town.z0 - 1e-6 && z <= town.z1 + 1e-6))].sort((a, b) => a - b);
  const corners: MapBox[] = [];
  for (let i = 0; i < zs.length - 1; i++) {
    const [z0, z1] = [zs[i], zs[i + 1]];
    const here = inside.filter((b) => b.z0 < z1 - 1e-6 && b.z1 > z0 + 1e-6);
    if (!here.length) continue;
    const x0 = Math.min(...here.map((b) => b.x0)), x1 = Math.max(...here.map((b) => b.x1));
    for (const g of [{ x0: town.x0, x1: x0, z0, z1 }, { x0: x1, x1: town.x1, z0, z1 }]) {
      if (g.x1 - g.x0 < 0.5) continue;
      const above = corners.find((o) => Math.abs(o.z1 - z0) < 1e-6 && Math.abs(o.x0 - g.x0) < 1e-6 && Math.abs(o.x1 - g.x1) < 1e-6);
      if (above) above.z1 = z1; else corners.push(g);
    }
  }
  for (const g of corners) {
    const inner: Side = Math.abs(g.x0 - town.x0) < 1e-6 ? 'w' : 'e';
    fields.push({ box: g, ring: 'near', along: 'z', inner, gate: (g.z0 + g.z1) / 2, shares: null });
  }

  // What each parcel is: weighted by its ring, never the same as the one before it, and meadow
  // where it's too thin for a field. Then the recreation ground: the biggest near parcel beside
  // the road out.
  const pool = (ring: CountryRing) => (Object.keys(OUTSKIRTS) as OutskirtKind[]).flatMap((k) => Array<OutskirtKind>(OUTSKIRTS[k].weights[ring] ?? 0).fill(k));
  let prev: OutskirtKind | null = null;
  const kinds = fields.map((f, i): OutskirtKind => {
    const w = f.box.x1 - f.box.x0, d = f.box.z1 - f.box.z0;
    if (Math.min(w, d) < 10) return (prev = 'meadow');
    const options = pool(f.ring);
    const start = Math.floor(pick(place, 8000 + i, 3) * options.length);
    let k = options[start];
    for (let j = 1; k === prev && j < options.length; j++) k = options[(start + j) % options.length];
    return (prev = k);
  });
  const area = (b: MapBox) => (b.x1 - b.x0) * (b.z1 - b.z0);
  const rec = fields.map((f, i) => ({ f, i }))
    .filter(({ f }) => f.ring === 'near' && !overlaps(f.box, town) && Math.min(f.box.x1 - f.box.x0, f.box.z1 - f.box.z0) >= 20
      && roads.some((rd) => (Math.abs(f.box.z1 - rd.z0) < 1e-6 || Math.abs(f.box.z0 - rd.z1) < 1e-6) && f.box.x0 < rd.x1 && f.box.x1 > rd.x0))
    .sort((a, b) => area(b.f.box) - area(a.f.box))[0];
  if (rec) kinds[rec.i] = 'rec-ground';

  fields.forEach((f, i) => {
    const base = { kind: kinds[i], ring: f.ring, along: f.along, ...f.box };
    country.parcels.push({ ...base, ...dressParcel(place, 10000 + i * 31, base, f.inner, f.gate) });
    // Its hedgerows: every side but the one it shares with the next parcel along its strip,
    // with a gap and a field gate in the middle of its town side, and a gap and a stile where a
    // meadow's path goes out the far side.
    const b = f.box, H = HEDGEROW;
    const strips: Record<Side, MapBox> = { n: { ...b, z1: b.z0 + H }, s: { ...b, z0: b.z1 - H }, w: { ...b, x1: b.x0 + H }, e: { ...b, x0: b.x1 - H } };
    const path = country.parcels[i].paths.length > 0 && kinds[i] === 'meadow';
    for (const side of ['n', 's', 'w', 'e'] as Side[]) {
      if (side === f.shares) continue;
      const strip = strips[side];
      const opening = side === f.inner ? 'field-gate' : side === OPPOSITE[f.inner] && path ? 'stile' : null;
      if (!opening) { country.hedgerows.push(strip); continue; }
      const runsX = side === 'n' || side === 's';
      const mid = f.gate;
      const gap: MapBox = runsX ? { ...strip, x0: mid - GATE / 2, x1: mid + GATE / 2 } : { ...strip, z0: mid - GATE / 2, z1: mid + GATE / 2 };
      country.hedgerows.push(...minus(strip, gap).filter((s) => s.x1 - s.x0 > 0.3 && s.z1 - s.z0 > 0.3));
      country.things.push({ kind: opening, ...gap });
    }
  });

  // Now and then a hedgerow tree, oak or birch in turn, along the far side of the middle and
  // outer fields: none right by the gardens.
  let hedgeTree: TreeKind = 'oak';
  country.parcels.forEach((p, i) => {
    if (p.ring === 'near') return;
    const far = OPPOSITE[fields[i].inner];
    const runsX = far === 'n' || far === 's';
    const L = runsX ? p.x1 - p.x0 : p.z1 - p.z0;
    for (let u = 6, k = 0; u < L - 4; u += 16, k++) {
      if (pick(place, 12000 + i * 7 + k, 1) > 0.4) continue;
      const x = runsX ? p.x0 + u : far === 'w' ? p.x0 + HEDGEROW / 2 : p.x1 - HEDGEROW / 2;
      const z = runsX ? (far === 'n' ? p.z0 + HEDGEROW / 2 : p.z1 - HEDGEROW / 2) : p.z0 + u;
      country.trees.push({ kind: hedgeTree, x, z, size: pick(place, 13000 + i * 7 + k, 2) });
      hedgeTree = hedgeTree === 'oak' ? 'birch' : 'oak';
    }
  });
  // Willows and reeds along the stream, on alternate banks, clear of the footbridges.
  if (country.stream) {
    const { points, strip } = country.stream;
    const bridged = (z: number) => country.things.some((t) => t.kind === 'footbridge' && z > t.z0 - 2.5 && z < t.z1 + 2.5);
    points.forEach(([x, z], k) => {
      if (bridged(z) || z < strip.z0 + 2 || z > strip.z1 - 2) return;
      const s = k % 2 ? 1 : -1;
      if (k % 7 === 3) country.trees.push({ kind: 'willow', x: (strip.x0 + strip.x1) / 2 + s * (STREAM_STRIP / 2 - 0.3), z, size: pick(place, 14000 + k, 1) });
      else if (k % 3 === 0) {
        const rx = x + s * (STREAM_WIDTH / 2 + 0.35);
        country.things.push({ kind: 'reeds', x0: rx - 0.3, x1: rx + 0.3, z0: z - 0.3, z1: z + 0.3 });
      }
    });
  }
  return country;
}

function sizeFor(place: string, n: number): HouseSize {
  const r = pick(place, n, 7);
  const { cottage, terrace } = HOUSE_SIZES;
  return r < cottage.share ? 'cottage' : r < cottage.share + terrace.share ? 'terrace' : 'townhouse';
}

const cache = new Map<string, PlaceMap>();

/** The map of a place, or null if it doesn't have one yet. */
export function placeMap(place: string): PlaceMap | null {
  if (!Object.hasOwn(MAPPED, place) || !Object.hasOwn(SETTLEMENT, place)) return null;
  const hit = cache.get(place);
  if (hit) return hit;
  const row = placeBackdrop(place);
  const HIGH_STREET = highStreet(MAPPED[place].highStreet);
  const plan = MAPPED[place].plan(HIGH_STREET);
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
  const bands: MapRect[] = plan.greens.map(({ green: _, entrance: _entrance, ...rect }) => rect);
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
  const onHigh = ([x, z]: [number, number]) => x > -1 && x < HIGH_STREET.width + 1 && z > -1 && z < HIGH_STREET.depth + 1;
  lamps.splice(0, lamps.length, ...lamps.filter((l) => !onHigh(l)));
  // Street trees down the side streets' pavements, staggered across the road, planes and limes
  // in turn, clear of the junctions at either end. (The main street's pavements are too narrow,
  // and no balcony looks straight down a side street.)
  const trees: MapTree[] = [...(plan.landmarkTrees ?? [])];
  for (const c of plan.cuts) {
    const spots: [number, number][] = [];
    for (let z = c.z0 + 3, k = 0; z < c.z1 - 2.5; z += TREE_STEP / 2, k++) spots.push([k % 2 ? c.x0 + SIDE_STREET - PAVEMENT / 2 : c.x0 + PAVEMENT / 2, z]);
    for (const [x, z] of spots) {
      if (onHigh([x, z]) || plan.landmarkTrees?.some(t => Math.hypot(t.x - x, t.z - z) < 6)) continue;
      trees.push({ kind: trees.length % 2 ? 'lime' : 'plane', x, z, size: pick(place, trees.length, 41) });
    }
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
  // The country round the town (OUTSKIRTS): its lane and tracks go in with the rest of the ground.
  const country = layoutCountry(place, plan, plots, greens, bands);
  const xs = plots.flatMap((p) => [p.x0, p.x1]), zs = plots.flatMap((p) => [p.front + p.facing * p.step, p.plotEnd]);
  const map: PlaceMap = {
    place, plots, houses, bands, lamps, greens, trees, country,
    street: { id: HIGH_STREET.id, x: 0, z: 0 },
    bounds: { x0: Math.min(...xs) - 30, x1: Math.max(...xs) + 30, z0: Math.min(...zs) - 10, z1: Math.max(...zs) + 10 },
  };
  cache.set(place, map);
  return map;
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
