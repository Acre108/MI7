// Room shapes and default layouts. Shapes are data, so a lobby, a café or an
// L-shaped flat is a new entry here (plus a RoomRecord with kind 'public').

import type { RoomLayout, RoomShape, Rot, WallSegment } from './types';
import { villageLayout, villageShape } from './village';
import { lanternHouseLayout, lanternHouseShape } from './lanternHouse';
import { HOUSES } from './houses';
import { rooftopLayout, rooftopShape } from './rooftop';
import { balconyShape } from './balcony';
import { groundMask } from './ground';

export const WALL_ROW_HEIGHT = 0.5;
export const DOOR_ROWS = 4; // door opening is 1 slot wide and 2.0 units tall

/** The Court's surfaces (letters from shared/ground.ts): g grass, c cobbles, s gravel, w pond,
 *  o stepping stones, b planting bed. */
const COURT_GROUND = [
  'cccccccccccccccc',
  'ccgggggggggggbbb',
  'ccgggggggggggbbb',
  'cccccccccccccggg',
  'ccggggggcggggggg',
  'ccggggggcggggggg',
  'ccggggggcggggggg',
  'ccssssssssssgggg',
  'ccsssssssssgwwwg',
  'ccsssssssssgooog', // stepping stones across the pond
  'ccggggggcgggwwgg',
  'bbggggggcggggggg',
  'bbbgggggcgggggbb',
  'bbbbggggcggggbbb',
];

export const COURT_ID = 'court';

export const SHAPES: Record<string, RoomShape> = {
  [villageShape.id]: villageShape,
  [lanternHouseShape.id]: lanternHouseShape,
  [rooftopShape.id]: rooftopShape,
  [balconyShape.id]: balconyShape,
  // Player homes, one design per kind of settlement (shared/houses.ts).
  ...Object.fromEntries(Object.values(HOUSES).map((h) => [h.shape.id, h.shape])),
  apartment: {
    id: 'apartment',
    name: 'Studio apartment',
    width: 10,
    depth: 10,
    walls: [
      { id: 'n', x: 0, z: 0, axis: 'x', length: 10 },
      { id: 'w', x: 0, z: 0, axis: 'z', length: 10 },
    ],
    wallRows: 6,
    door: { wall: 'n', u: 2, x: 2, z: 0 },
    capacity: 12,
  },
  // The Court: a garden courtyard in the middle of the block, open to the sky.
  // The north and west walls are the building's facade; the other edges are open.
  court: {
    id: 'court',
    name: 'The Court',
    width: 16,
    depth: 14,
    ground: COURT_GROUND,
    mask: groundMask(COURT_GROUND),
    walls: [
      { id: 'n', x: 0, z: 0, axis: 'x', length: 16 },
      { id: 'w', x: 0, z: 0, axis: 'z', length: 14 },
    ],
    wallRows: 7,
    door: { wall: 'w', u: 3, x: 0, z: 3 },
    capacity: 30,
    outdoor: true,
  },
  // Example of a future shared space; not used by the first version, but the
  // placement, pathfinding and renderer all accept it already.
  cafe: {
    id: 'cafe',
    name: 'Corner café',
    width: 14,
    depth: 12,
    mask: [
      '##############',
      '##############',
      '##############',
      '##############',
      '##############',
      '##############',
      '##############',
      '########......',
      '########......',
      '########......',
      '########......',
      '########......',
    ],
    walls: [
      { id: 'n', x: 0, z: 0, axis: 'x', length: 14 },
      { id: 'w', x: 0, z: 0, axis: 'z', length: 12 },
    ],
    wallRows: 7,
    door: { wall: 'w', u: 5, x: 0, z: 5 },
    capacity: 30,
  },
};

export function isFloorTile(shape: RoomShape, x: number, z: number): boolean {
  if (x < 0 || z < 0 || x >= shape.width || z >= shape.depth) return false;
  if (!shape.mask) return true;
  return shape.mask[z]?.[x] === '#';
}

// Interior walls block the tile edges they run along, except at their doorways.
const edgeCache = new WeakMap<RoomShape, Set<string>>();
function partitionEdges(shape: RoomShape): Set<string> {
  let edges = edgeCache.get(shape);
  if (edges) return edges;
  edges = new Set();
  for (const p of shape.partitions ?? []) {
    for (let i = 0; i < p.length; i++) {
      if (p.doors.includes(i)) continue;
      // An x-axis wall on line z separates tile (x, z - 1) from (x, z); a z-axis wall on
      // line x separates (x - 1, z) from (x, z).
      const [a, b] = p.axis === 'x' ? [`${p.x + i},${p.z - 1}`, `${p.x + i},${p.z}`] : [`${p.x - 1},${p.z + i}`, `${p.x},${p.z + i}`];
      edges.add(`${a}|${b}`); edges.add(`${b}|${a}`);
    }
  }
  edgeCache.set(shape, edges);
  return edges;
}

/** Is there an interior wall between two side-by-side tiles? */
export function wallBetween(shape: RoomShape, x: number, z: number, nx: number, nz: number): boolean {
  if (!shape.partitions?.length) return false;
  return partitionEdges(shape).has(`${x},${z}|${nx},${nz}`);
}

/** The named room (area) a tile is in, if the location has any. */
export function areaAt(shape: RoomShape, x: number, z: number) {
  return shape.areas?.find((a) => x >= a.x && x < a.x + a.w && z >= a.z && z < a.z + a.d) ?? null;
}

export function wallById(shape: RoomShape, id: string): WallSegment | undefined {
  return shape.walls.find((w) => w.id === id);
}

export function defaultApartmentLayout(): RoomLayout {
  return {
    floor: 'oak-planks',
    wall: 'buttermilk-plaster',
    items: [
      { uid: 'rug1', def: 'knit-rug', x: 4, z: 3, rot: 0 },
      { uid: 'sofa1', def: 'pill-sofa', x: 4, z: 2, rot: 0 },
      { uid: 'tbl1', def: 'stump-table', x: 6, z: 2, rot: 0 },
      { uid: 'lamp1', def: 'shell-lamp', x: 6, z: 2, rot: 0, parent: 'tbl1' },
      { uid: 'stool1', def: 'log-stool', x: 4, z: 5, rot: 2 },
      { uid: 'stool2', def: 'log-stool', x: 5, z: 5, rot: 2 },
      { uid: 'fern1', def: 'potted-fern', x: 9, z: 0, rot: 0 },
    ],
    wallItems: [{ uid: 'print1', def: 'botanical-print', wall: 'w', u: 4, v: 3 }],
  };
}

/** The Court's fixed layout, seeded the first time the server starts. */
export function courtLayout(): RoomLayout {
  const it = (uid: string, def: string, x: number, z: number, rot: Rot = 0) => ({ uid, def, x, z, rot });
  return {
    floor: 'oak-planks', // unused outdoors: the ground comes from the shape
    wall: 'buttermilk-plaster', // unused outdoors: the facade has its own texture
    items: [
      it('tree1', 'court-tree', 3, 1), it('tree2', 'court-tree', 11, 1),
      it('bench1', 'park-bench', 4, 1), it('bench2', 'park-bench', 8, 1),
      it('bench3', 'park-bench', 12, 12, 2), it('bench4', 'park-bench', 3, 11, 2),
      it('lamp1', 'lamp-post', 7, 4), it('lamp2', 'lamp-post', 9, 10), it('lamp3', 'lamp-post', 2, 6),
      it('gazebo', 'gazebo', 3, 7),
      it('ptable', 'parasol-table', 8, 8),
      it('chair1', 'cafe-chair', 7, 8, 1), it('chair2', 'cafe-chair', 9, 8, 3),
      it('chair3', 'cafe-chair', 8, 9, 2), it('chair4', 'cafe-chair', 8, 7, 0),
      it('planter1', 'planter-box', 13, 3), it('planter2', 'planter-box', 5, 12),
      it('birdbath', 'bird-bath', 13, 5),
      it('lemon', 'lemon-tree', 14, 6),
    ],
    wallItems: [1, 5, 9, 13].map((u) => ({ uid: `win-n${u}`, def: 'facade-window', wall: 'n', u, v: 4 }))
      .concat([6, 10].map((u) => ({ uid: `win-w${u}`, def: 'facade-window', wall: 'w', u, v: 4 }))),
  };
}

/** Every shared space the server seeds on first start, by shape id. Adding a location
 *  here is all it takes for the server to create it and the tests to check it. */
export const PUBLIC_LAYOUTS: Record<string, () => RoomLayout> = {
  [COURT_ID]: courtLayout,
  [villageShape.id]: villageLayout,
  [lanternHouseShape.id]: lanternHouseLayout,
  [rooftopShape.id]: rooftopLayout,
};

/** Items used by defaultApartmentLayout (removed from a new player's inventory). */
export function layoutItemCounts(layout: RoomLayout): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const it of layout.items) counts[it.def] = (counts[it.def] ?? 0) + 1;
  for (const it of layout.wallItems) counts[it.def] = (counts[it.def] ?? 0) + 1;
  return counts;
}
