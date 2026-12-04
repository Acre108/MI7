// Room shapes and default layouts. Shapes are data, so a lobby, a café or an
// L-shaped flat is a new entry here (plus a RoomRecord with kind 'public').

import type { Doorway, DoorTo, RoomLayout, RoomShape, Rot, Side, WallSegment } from './types';
import { VILLAGE_STREETS, villageLayout } from './village';
import { VILLAGE_INTERIORS } from './villageInteriors';
import { lanternHouseLayout, lanternHouseShape } from './lanternHouse';
import { HOME_SHAPES, HOUSES } from './houses';
import { rooftopLayout, rooftopShape } from './rooftop';
import { balconyShape } from './balcony';
import { corridorShape } from './corridor';
import { commonRoomShape } from './commonRoom';
import { groundMask } from './ground';
import { STARTER_PLACE, type Address } from './backdrops';

export const WALL_ROW_HEIGHT = 0.5;
export const DOOR_ROWS = 4; // door opening is 1 slot wide and 2.0 units tall

/** The Court's surfaces (letters from shared/ground.ts): g grass, c cobbles, s gravel, w pond,
 *  o stepping stones, b planting bed, f wildflower meadow, e dirt path, t vegetable patch. It
 *  fills the block's yard, wall to wall: the old garden in the north-west corner, a lawn and a
 *  gravel sitting area to the east, a big pond to the south-west, and a meadow and a vegetable
 *  patch to the south-east. */
const COURT_GROUND = [
  'ccccccccccccccccccccccccccccccc',
  'ccgggggggggggbbbgggggggggggbbbb',
  'ccgggggggggggbbbgggggggggggbbbb',
  'ccccccccccccccccccccccccccccccc',
  'ccggggggcgggggggggggggcgggggggg',
  'ccggggggcgggggggggggggcgggggggg',
  'ccggggggcgggggggggggggcgssssssg',
  'ccssssssssssggggggggggcgssssssg',
  'ccsssssssssgwwwgggggggcgssssssg',
  'ccsssssssssgooogggggggcgssssssg',
  'ccggggggcgggwwggggggggcgssssssg',
  'bbggggggcgggggggggggggcgssssssg',
  'bbbgggggcgggggbbggggggcgggggggg',
  'bbbbggggcggggbbbggggggcffffffff',
  'bbggggggcgggggggggggggcffffffff',
  'bbggggggcgggggggggggggcffffffff',
  'bbggggggcgggggggggggggcffffffff',
  'bbggggggcgggggggggggggcffffffff',
  'bbggggggcgggggggggggggcffffffff',
  'bbggggggcgggggggggggggcffffffff',
  'bbggggggcgggggggggggggcgggggggg',
  'bbccccccccccccccccccccccccccccc',
  'bbggggggcgggggggggggggcgggggggb',
  'bbggggggcgsssssssssgggcgggggggb',
  'bbggggggcgswwwowwwsgggcgeeeeeeb',
  'bbggggggcgswwwowwwsgggcgetttteb',
  'bbggggggcgswwwowwwsgggcgetttteb',
  'bbggggggcgswwwowwwsgggcgetttteb',
  'bbggggggcgsssssssssgggcgeeeeeeb',
  'bbbbbbbbcgggggggbbbbbgcgggggggb',
  'bbbbbbbbcgggggggbbbbbgcgggggggb',
];

export const COURT_ID = 'court';

export const SHAPES: Record<string, RoomShape> = {
  ...Object.fromEntries(VILLAGE_STREETS.map(street => [street.shape.id, street.shape])),
  ...Object.fromEntries(VILLAGE_INTERIORS.map(room => [room.id, room.shape])),
  [lanternHouseShape.id]: lanternHouseShape,
  [rooftopShape.id]: rooftopShape,
  [balconyShape.id]: balconyShape,
  [corridorShape.id]: corridorShape,
  [commonRoomShape.id]: commonRoomShape,
  // Player homes, one design per kind of settlement (shared/houses.ts).
  ...Object.fromEntries(HOME_SHAPES.map((s) => [s.id, s])),
  apartment: {
    id: 'apartment',
    name: 'Studio flat',
    width: 10,
    depth: 10,
    walls: [
      { id: 'n', x: 0, z: 0, axis: 'x', length: 10 },
      { id: 'w', x: 0, z: 0, axis: 'z', length: 10 },
    ],
    wallRows: 6,
    door: { wall: 'n', u: 2, x: 2, z: 0 },
    capacity: 12,
    // One outside wall, the back: the front is the corridor, and neighbours either side.
    outside: ['s'],
  },
  // The Court: the garden in the middle of Pebble Court's block, open to the sky, filling the
  // yard. The north and west walls are the ground floor of the block's wings, a storey high,
  // with the rest of each wing rising behind in the backdrop; along the other two edges a hedge
  // stands in front of the east and south wings.
  court: {
    id: 'court',
    name: 'The Court',
    width: 31,
    depth: 31,
    ground: COURT_GROUND,
    mask: groundMask(COURT_GROUND),
    walls: [
      { id: 'n', x: 0, z: 0, axis: 'x', length: 31 },
      { id: 'w', x: 0, z: 0, axis: 'z', length: 31 },
    ],
    wallRows: 6,
    door: { wall: 'w', u: 3, x: 0, z: 3, to: 'out' },
    capacity: 30,
    outdoor: true,
    // Too big to see at once: the camera follows the player round it.
    followPlayer: true,
    backdrop: 'court',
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
    outside: ['n', 'w', 's', 'e'],
  },
};

export function isFloorTile(shape: RoomShape, x: number, z: number): boolean {
  if (x < 0 || z < 0 || x >= shape.width || z >= shape.depth) return false;
  // Upstairs, the stairwell is open to the floor below.
  if (shape.stairs?.down && stairTiles(shape).some(([sx, sz]) => sx === x && sz === z)) return false;
  if (!shape.mask) return true;
  return shape.mask[z]?.[x] === '#';
}

/** A flight of stairs climbs a storey over this many tiles. */
export const STAIR_STEPS = 3;
const STEP: Record<Side, [number, number]> = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };

/** The tiles a house's stairs stand on, bottom step first; upstairs, the stairwell over them. */
export function stairTiles(shape: RoomShape): [number, number][] {
  const s = shape.stairs;
  if (!s) return [];
  const [dx, dz] = STEP[s.dir];
  return Array.from({ length: STAIR_STEPS }, (_, i): [number, number] => [s.x + dx * (i + 1), s.z + dz * (i + 1)]);
}

/** Upstairs: the landing just beyond the top step, where you go down from. */
export function stairLanding(shape: RoomShape): [number, number] | null {
  const s = shape.stairs;
  if (!s) return null;
  const [dx, dz] = STEP[s.dir];
  return [s.x + dx * (STAIR_STEPS + 1), s.z + dz * (STAIR_STEPS + 1)];
}

/** The way the stairs climb, as a step on the grid. */
export const stairStep = (dir: Side) => STEP[dir];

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

/** Every door in a room: its front door first, then the rest. */
export function doorways(shape: RoomShape): Doorway[] {
  return [shape.door, ...(shape.doors ?? [])];
}

/** The room's door that leads to `to`, if it has one. */
export function doorFor(shape: RoomShape, to: DoorTo): Doorway | undefined {
  return doorways(shape).find((d) => d.to === to);
}

/** Is this door in the scenery wall along the south or east edge, not a real wall? */
export const inEdgeWall = (door: Doorway) => door.wall === 's' || door.wall === 'e';

/** Where a door is: the middle of its opening on the edge of the floor (x, z), and the way
 *  into the room from it (nx, nz). Works for doors in real walls and in the edge walls. */
export function doorFrame(shape: RoomShape, door: Doorway): { x: number; z: number; nx: number; nz: number } {
  if (door.facade) return { x: door.facade.x, z: door.facade.z, nx: 0, nz: 1 };
  const side = door.threshold?.side;
  if (side === 'w' || side === 'e') return { x: side === 'w' ? 0 : shape.width, z: door.z + .5, nx: side === 'w' ? 1 : -1, nz: 0 };
  if (side === 'n' || side === 's') return { x: door.x + .5, z: side === 'n' ? 0 : shape.depth, nx: 0, nz: side === 'n' ? 1 : -1 };
  // Stairs: the edge between the tile you stand on and the steps (or, upstairs, the well),
  // facing away from them.
  if (door.wall === 'stairs' && shape.stairs) {
    const [dx, dz] = STEP[shape.stairs.dir];
    const [nx, nz] = shape.stairs.down ? [dx, dz] : [-dx, -dz];
    return { x: door.x + 0.5 - nx * 0.5, z: door.z + 0.5 - nz * 0.5, nx, nz };
  }
  const along = door.u + 0.5;
  if (door.wall === 's') return { x: along, z: shape.depth, nx: 0, nz: -1 };
  if (door.wall === 'e') return { x: shape.width, z: along, nx: -1, nz: 0 };
  const wall = wallById(shape, door.wall);
  if (wall?.axis === 'z') return { x: wall.x, z: wall.z + along, nx: 1, nz: 0 };
  return { x: (wall?.x ?? 0) + along, z: wall?.z ?? 0, nx: 0, nz: 1 };
}

/** The floor tile just in front of a door: the one at its slot, inside its side. */
export function doorTile(shape: RoomShape, wall: string, u: number): [number, number] {
  const opening = doorways(shape).find(door => (door.threshold || door.facade) && door.wall === wall && door.u === u);
  if (opening) return [opening.x, opening.z];
  if (wall === 'stairs' && shape.stairs) return shape.stairs.down ? stairLanding(shape)! : [shape.stairs.x, shape.stairs.z];
  if (wall === 's') return [u, shape.depth - 1];
  if (wall === 'e') return [shape.width - 1, u];
  const w = wallById(shape, wall);
  return w?.axis === 'z' ? [w.x, w.z + u] : [(w?.x ?? 0) + u, w?.z ?? 0];
}

/** How a new player's first home, a city flat in Pebble Court's block, is set out: their
 *  starter things (STARTER_INVENTORY), the rest in their inventory. */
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
      { uid: 'fern1', def: 'potted-fern', x: 7, z: 0, rot: 0 },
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
      it('planter1', 'planter-box', 13, 4), it('planter2', 'planter-box', 5, 12),
      it('birdbath', 'bird-bath', 13, 5),
      it('lemon', 'lemon-tree', 14, 6),
      // A pine by the pond and clipped box either side of the lobby door.
      it('pine', 'scots-pine', 15, 9), it('box1', 'box-bush', 1, 2), it('box2', 'box-bush', 1, 4),
      // East of the old garden: trees and a bench along the north wall, and a second café table
      // in the gravel.
      it('tree3', 'court-tree', 18, 1), it('tree4', 'court-tree', 25, 1), it('bench5', 'park-bench', 20, 1),
      it('lamp4', 'lamp-post', 21, 4), it('ptable2', 'parasol-table', 26, 8),
      it('chair5', 'cafe-chair', 25, 8, 1), it('chair6', 'cafe-chair', 27, 8, 3),
      it('chair7', 'cafe-chair', 26, 9, 2), it('chair8', 'cafe-chair', 26, 7, 0),
      it('planter3', 'planter-box', 24, 12),
      // Birches in the meadow.
      it('birch1', 'silver-birch', 26, 15), it('birch2', 'silver-birch', 29, 18), it('box3', 'box-bush', 24, 17),
      // Along the path across the south half, and round the big pond.
      it('tree5', 'court-tree', 4, 16), it('tree6', 'court-tree', 4, 25),
      it('bench6', 'park-bench', 10, 20), it('bench7', 'park-bench', 23, 20),
      it('bench8', 'park-bench', 15, 22), it('bench9', 'park-bench', 11, 29, 2),
      it('lamp5', 'lamp-post', 7, 20), it('lamp6', 'lamp-post', 21, 20), it('lamp7', 'lamp-post', 19, 25),
      it('lemon2', 'lemon-tree', 20, 23), it('planter4', 'planter-box', 24, 22), it('pine2', 'scots-pine', 20, 28),
    ],
    // The ground floor flats' windows, either side of the lobby door.
    wallItems: [5, 9, 13, 17, 21, 25, 29].map((u) => ({ uid: `win-n${u}`, def: 'facade-window', wall: 'n', u, v: 1 }))
      .concat([6, 10, 14, 18, 22, 26].map((u) => ({ uid: `win-w${u}`, def: 'facade-window', wall: 'w', u, v: 1 }))),
  };
}

/** Every shared space the server seeds on first start, by shape id. Adding a location
 *  here is all it takes for the server to create it and the tests to check it. */
export const PUBLIC_LAYOUTS: Record<string, () => RoomLayout> = {
  [COURT_ID]: courtLayout,
  ...Object.fromEntries(VILLAGE_STREETS.map(street => [street.shape.id, () => villageLayout(street)])),
  ...Object.fromEntries(VILLAGE_INTERIORS.map(room => [room.id, room.layout])),
  [lanternHouseShape.id]: lanternHouseLayout,
  [rooftopShape.id]: rooftopLayout,
};

/** Which settlement on the region map each shared space is in (shared/settlements.ts ids).
 *  The map is how players get about, so every shared space needs a place on it; the rooms
 *  test checks that. */
/** Where the shared places stand that are part of a block of flats: the Court is the yard of
 *  Pebble Court's block (its ground, floor 0) and the Roof Terrace is on the roof of its south
 *  wing, building 2, on the quay (above the top floor). Their backdrops are built round these,
 *  and their doors list the building's floors. */
export const PUBLIC_ADDRESS: Record<string, Address> = {
  [COURT_ID]: { place: STARTER_PLACE, building: 0, bay: 0, floor: 0 },
  [rooftopShape.id]: { place: STARTER_PLACE, building: 2, bay: 0, floor: 5 },
  ...Object.fromEntries(VILLAGE_STREETS.map(({ shape, place }) => [shape.id, { place, building: 0, bay: 0 }])),
  ...Object.fromEntries(VILLAGE_INTERIORS.map(({ id, place }) => [id, { place, building: 0, bay: 0 }])),
};

export const PUBLIC_PLACE: Record<string, string> = {
  // Pebble Court is the city block: its courtyard and its roof.
  [COURT_ID]: 'marrowgate',
  [rooftopShape.id]: 'marrowgate',
  ...Object.fromEntries(VILLAGE_STREETS.map(({ shape, place }) => [shape.id, place])),
  ...Object.fromEntries(VILLAGE_INTERIORS.map(({ id, place }) => [id, place])),
  [lanternHouseShape.id]: 'saltmere',
};

/** A line about each shared space, for the map's list of places to go. */
export const PUBLIC_BLURB: Record<string, string> = {
  [COURT_ID]: 'The shared garden · everyone welcome',
  [rooftopShape.id]: 'Deckchairs, a telescope and the whole sky',
  ...Object.fromEntries(VILLAGE_STREETS.map(({ shape, blurb }) => [shape.id, blurb])),
  [lanternHouseShape.id]: 'Hall, café, library and music room',
};

/** Items used by defaultApartmentLayout (removed from a new player's inventory). */
export function layoutItemCounts(layout: RoomLayout): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const it of layout.items) counts[it.def] = (counts[it.def] ?? 0) + 1;
  for (const it of layout.wallItems) counts[it.def] = (counts[it.def] ?? 0) + 1;
  return counts;
}
