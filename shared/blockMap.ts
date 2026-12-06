// Pebble Court's block on one map (docs/plan-place-maps.md §11, milestone 3).
//
// A town of houses is laid out by shared/placeMaps.ts. A city block isn't: each building is a
// wing of flats with balconies on both faces, and the wings turn round a yard. So the block has
// its own generator here, made by rules, the same for everyone, and open-ended: everyone starts
// in Pebble Court's block, so there's no cap on its addresses, and any building number has a
// place on the map.
//
// Blocks stand in two rows either side of the tram street: the quay row on the harbour side, the
// inland row across the street from it, and a side street between each pair of blocks along a
// row. Each block has four wings round its yard (north, east, south and west: buildings 4k to
// 4k + 3 of block k). Blocks take turns between the rows, column by column from the Court: block 0
// (whose yard is the Court) on the quay, block 1 across the tram street from it, block 2 on the
// quay east of block 0, and so on. So the first homes fill both sides of the street by the Court.
//
//                         the inland street
//      ┌────────────────────────┐ side ┌────────────────────────┐
//      │  block 1               │ str- │  block 3               │
//      │  (its south wing faces │ eet  │                        │
//      │   the tram street)     │      │                        │
//      └────────────────────────┘      └────────────────────────┘
//      ══════════════════════ tram street ══════════════════════
//      ┌────────────────────────┐      ┌────────────────────────┐
//      │  wing 0 (north)        │      │  wing 8                │
//      │ ┌──┬──────────────┬──┐ │      │ ┌──┬──────────────┬──┐ │
//      │ │w3│ the Court    │w1│ │      │ │  │  its yard    │  │ │
//      │ │  │ (block 0)    │  │ │      │ │  │  (block 2)   │  │ │
//      │ └──┴──────────────┴──┘ │      │ └──┴──────────────┴──┘ │
//      │  wing 2 (south)        │      │  wing 10               │
//      └────────────────────────┘      └────────────────────────┘
//      ─────────────────────────── the quay ──────────────────────
//                              the harbour
//
// Pebble Court is in Port Schelling, and the blocks west of the Court's column are the rest of the
// city: Port Schelling's flats fill the first of them, nearest the Court first (portBlock), and
// beyond those the city goes on with no homes in it. It's one map, so a flat on either side of a
// street sees its real neighbours, whichever place they live in.
//
// Coordinates: x runs east, z south, as in the rooms. Block 0's yard (the Court) is the square
// from (0, 0) to (YARD, YARD); each wing's yard face lies on its edge.

import { BAY_START, BAY_WIDTH, floorOf, STARTER_PLACE, STOREY_HEIGHT, type Address } from './backdrops';
import { SETTLEMENT } from './settlements';
import { COURT_ID, SHAPES } from './rooms';
import { rooftopShape } from './rooftop';

/** Bays along each wing's yard face, and how wide each is. Four bays of eight make the yard. */
export const BLOCK_BAYS = 4;
/** The yard inside a block, wall to wall, each way. */
export const YARD = BLOCK_BAYS * BAY_WIDTH;
/** How deep a wing's upper storeys are, front to back: a flat each side of the corridor. */
export const WING_DEPTH = 17;
/** How far the ground floor steps forward of the storeys above, on both faces: the balconies
 *  stand on its flat roof, as they do on every balcony now. */
export const STEP = 4.5;
/** How deep a wing is at the ground, step to step. */
export const WING_FOOTPRINT = WING_DEPTH + 2 * STEP;
/** Storeys, counting the ground floor. Flats are on floors 1 to 4; the roof is the fifth. */
export const BLOCK_STOREYS = 5;
/** The side street between two blocks, wall to wall: pavement, road, pavement. */
export const SIDE_STREET = 14;
/** From one block's west wall to the next block's. */
export const BLOCK_PITCH = YARD + 2 * WING_FOOTPRINT + SIDE_STREET;

/** The tram street between the rows, from the quay row's north wall to the inland row's south
 *  wall: a pavement, the road with its tram rails, and the far pavement. */
export const TRAM_STREET = { pavement: 4.4, road: 7, far: 3.2 } as const;
const TRAM_WIDTH = TRAM_STREET.pavement + TRAM_STREET.road + TRAM_STREET.far;
/** The quay south of the quay row, from its south wall to the harbour's edge. */
export const QUAY = 3.5;
/** The street north of the inland row, wall to wall. */
export const INLAND_STREET = SIDE_STREET;

/** The two rows of blocks, and how far south each one's yard starts. */
export type BlockRow = 'quay' | 'inland';
const ROW_Z: Record<BlockRow, number> = { quay: 0, inland: -(WING_FOOTPRINT + TRAM_WIDTH + WING_FOOTPRINT + YARD) };

/** The streets round the blocks, as bands across the map's whole width: the tram street between
 *  the rows (its road in the middle), the quay, and the inland street. */
export const BLOCK_STREETS = {
  tram: { z0: ROW_Z.quay - WING_FOOTPRINT - TRAM_WIDTH, z1: ROW_Z.quay - WING_FOOTPRINT },
  tramRoad: { z0: ROW_Z.quay - WING_FOOTPRINT - TRAM_STREET.pavement - TRAM_STREET.road, z1: ROW_Z.quay - WING_FOOTPRINT - TRAM_STREET.pavement },
  quay: { z0: ROW_Z.quay + YARD + WING_FOOTPRINT, z1: ROW_Z.quay + YARD + WING_FOOTPRINT + QUAY },
  inland: { z0: ROW_Z.inland - WING_FOOTPRINT - INLAND_STREET, z1: ROW_Z.inland - WING_FOOTPRINT },
} as const;

export type Wing = 'n' | 'e' | 's' | 'w';
export const WINGS: readonly Wing[] = ['n', 'e', 's', 'w'];

/** Port Schelling, whose flats fill the blocks west of Pebble Court's. */
export const PORT_PLACE = 'marrowgate';
/** The places on the block map: one city, Pebble Court's block and the blocks east of it, and Port
 *  Schelling's west of it. */
export const CITY_PLACES: readonly string[] = [STARTER_PLACE, PORT_PLACE];
export const onCityMap = (place: string) => CITY_PLACES.includes(place);
/** Flats in a block: every bay of every wing, on both faces, on every floor above the ground. */
export const FLATS_PER_BLOCK = WINGS.length * BLOCK_BAYS * (BLOCK_STOREYS - 1) * 2;
/** How many blocks Port Schelling's flats fill, up to its cap. */
export const PORT_BLOCKS = Math.ceil(SETTLEMENT[PORT_PLACE].max / FLATS_PER_BLOCK);

/** The block Port Schelling's `j`th block is (0 nearest the Court): the pair of blocks a column west
 *  of the Court first, the quay one then the inland one, then the pair west of those. */
export const portBlock = (j: number) => -2 * (Math.floor(j / 2) + 1) + (j % 2);
/** The inverse of portBlock: which of Port Schelling's blocks block `k` is, or -1 for one east of
 *  the Court's column. */
export const portIndex = (k: number) => (k >= 0 ? -1 : 2 * (-Math.floor(k / 2) - 1) + (((k % 2) + 2) % 2));

/** The building on the map an address's home is in: Pebble Court's building numbers are the map's;
 *  Port Schelling's building `n` is wing n % 4 of its block n / 4. Null for any other place. */
export function mapBuilding(a: Address): number | null {
  if (a.place === STARTER_PLACE) return a.building;
  if (a.place !== PORT_PLACE || a.building < 0 || a.building >= PORT_BLOCKS * 4) return null;
  return 4 * portBlock(Math.floor(a.building / 4)) + (a.building % 4);
}

/** A quarter turn, as the rooms' frames are turned onto the map. A room's +z (out from its wall)
 *  points along +z, -x, -z, +x for turns 0 to 3, and its +x along +x, +z, -x, -z. */
export type Turn = 0 | 1 | 2 | 3;
const OUT: Record<Turn, [number, number]> = { 0: [0, 1], 1: [-1, 0], 2: [0, -1], 3: [1, 0] };
const ALONG: Record<Turn, [number, number]> = { 0: [1, 0], 1: [0, 1], 2: [-1, 0], 3: [0, -1] };

/** A point in a room, put on the map: the room's (0, 0) is at the spot's corner. */
export function onMap(spot: BlockSpot, rx: number, rz: number): [number, number] {
  const [ax, az] = ALONG[spot.turn], [ox, oz] = OUT[spot.turn];
  return [spot.x + ax * rx + ox * rz, spot.z + az * rx + oz * rz];
}

/** A point on the map, in a room's frame: the inverse of onMap. */
export function fromMap(spot: BlockSpot, x: number, z: number): [number, number] {
  const [ax, az] = ALONG[spot.turn], [ox, oz] = OUT[spot.turn], dx = x - spot.x, dz = z - spot.z;
  return [dx * ax + dz * az, dx * ox + dz * oz];
}

/** A rectangle in a room's frame (from x0, z0 to x1, z1), as an area on the map. */
export function spotBox(spot: BlockSpot, x0: number, z0: number, x1: number, z1: number): BlockBox {
  const [ax, az] = onMap(spot, x0, z0), [bx, bz] = onMap(spot, x1, z1);
  return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
}

/** Where a room stands on the block map: its (0, 0) corner, which way it's turned, and its floor's
 *  height. A balcony's corner is on its wing's face, where its wall is. */
export interface BlockSpot { x: number; z: number; turn: Turn; y: number }

/** An area on the map. */
export interface BlockBox { x0: number; x1: number; z0: number; z1: number }

/** One wing of a block: its building number, where it stands, and its two faces. `yardTurn` is
 *  the turn of a room on its yard face (facing in); a room on its street face is turned the other
 *  way. */
export interface BlockWing extends BlockBox { building: number; wing: Wing; yardTurn: Turn }

/** A block: its number, its row and column, its four wings, its yard, and whether it holds homes
 *  (Pebble Court's, from the Court's on, and Port Schelling's, west of it; the rest of the city
 *  beyond is scenery). */
export interface Block { index: number; row: BlockRow; column: number; homes: boolean; yard: BlockBox; wings: BlockWing[] }

/** Block `k`: even blocks on the quay, odd ones across the tram street, each pair a column east of
 *  the last. Its yard's north-west corner is its column's pitches east of the Court's. Negative
 *  blocks are the scenery west of the Court. */
export function block(k: number): Block {
  const column = Math.floor(k / 2), row: BlockRow = ((k % 2) + 2) % 2 === 0 ? 'quay' : 'inland';
  const X = column * BLOCK_PITCH, Z = ROW_Z[row], D = WING_FOOTPRINT;
  const yard = { x0: X, x1: X + YARD, z0: Z, z1: Z + YARD };
  const b = 4 * k;
  // The north and south wings run the block's full width, round the corners; the east and west
  // wings fill the sides between them.
  const wings: BlockWing[] = [
    { building: b, wing: 'n', yardTurn: 0, x0: X - D, x1: X + YARD + D, z0: Z - D, z1: Z },
    { building: b + 1, wing: 'e', yardTurn: 1, x0: X + YARD, x1: X + YARD + D, z0: Z, z1: Z + YARD },
    { building: b + 2, wing: 's', yardTurn: 2, x0: X - D, x1: X + YARD + D, z0: Z + YARD, z1: Z + YARD + D },
    { building: b + 3, wing: 'w', yardTurn: 3, x0: X - D, x1: X, z0: Z, z1: Z + YARD },
  ];
  const port = portIndex(k);
  return { index: k, row, column, homes: k >= 0 || port < PORT_BLOCKS, yard, wings };
}

/** The wing that is building `n` on the map (mapBuilding). */
export function wingOf(building: number): BlockWing {
  return block(Math.floor(building / 4)).wings[((building % 4) + 4) % 4];
}

/** The blocks, in both rows, with any part between x0 and x1. */
export function blocksBetween(x0: number, x1: number): Block[] {
  const first = Math.floor((x0 + WING_FOOTPRINT) / BLOCK_PITCH) - 1, last = Math.ceil((x1 + WING_FOOTPRINT) / BLOCK_PITCH);
  const out: Block[] = [];
  for (let column = first; column <= last; column++) for (const k of [2 * column, 2 * column + 1]) {
    const b = block(k);
    if (b.wings[0].x1 > x0 && b.wings[0].x0 < x1) out.push(b);
  }
  return out;
}

/** Bay `bay`'s stretch of a face, as [start, end] along the face's own direction (ALONG). The
 *  yard face runs along its yard; the street face is the same stretch, straight across the wing,
 *  so a street flat and the back flat across the corridor from it share a bay. */
function bayStart(w: BlockWing, turn: Turn, bay: number): [number, number] {
  const [ax, az] = ALONG[turn];
  // Where the face's bays start, at their own end of the yard.
  const yard = block(Math.floor(w.building / 4)).yard;
  const x = ax > 0 ? yard.x0 : ax < 0 ? yard.x1 : 0, z = az > 0 ? yard.z0 : az < 0 ? yard.z1 : 0;
  const along = ax !== 0 ? x : z;
  const sign = ax + az;
  return [along + sign * bay * BAY_WIDTH, sign];
}

/** The face of a wing's upper storeys a home's balcony is on (a step in from the ground floor's):
 *  its line, and which way out it faces. */
function face(w: BlockWing, side: 'street' | 'back'): { turn: Turn; line: number } {
  const turn = (side === 'back' ? w.yardTurn : (w.yardTurn + 2) % 4) as Turn;
  const [ox, oz] = OUT[turn];
  const line = ox > 0 ? w.x1 - STEP : ox < 0 ? w.x0 + STEP : oz > 0 ? w.z1 - STEP : w.z0 + STEP;
  return { turn, line };
}

/** A wing's upper storeys: its footprint less the step on each long face. */
export function upperBox(w: BlockWing): BlockBox {
  const alongX = w.wing === 'n' || w.wing === 's';
  return alongX ? { x0: w.x0, x1: w.x1, z0: w.z0 + STEP, z1: w.z1 - STEP } : { x0: w.x0 + STEP, x1: w.x1 - STEP, z0: w.z0, z1: w.z1 };
}

/** Where a street flat's bays run on its face. The yard face's bays run one way round the yard;
 *  across the wing the street face looks the other way, so its bays run back the other way along
 *  the same stretch, and bay b ends where the yard's bay b starts. */
export function balconyOn(w: BlockWing, side: 'street' | 'back', bay: number, floor: number): BlockSpot {
  const { turn, line } = face(w, side);
  const [start, sign] = bayStart(w, w.yardTurn, bay);
  // The balcony starts a tile in from its bay's start (BAY_START): on the yard face from the yard
  // bay's start; on the street face from the same bay's other end, as the face runs the other way.
  const along = side === 'back' ? start - sign * BAY_START : start + sign * (BAY_WIDTH + BAY_START);
  const [ox] = OUT[turn];
  const [x, z] = ox !== 0 ? [line, along] : [along, line];
  return { x, z, turn, y: floor * STOREY_HEIGHT };
}

/** Is this address on the city's block map: a flat in Pebble Court's block or in Port Schelling? */
export const onBlockMap = (a: Address) => a.building >= 0 && a.bay >= 0 && a.bay < BLOCK_BAYS && mapBuilding(a) !== null;

/** The point of a room on the map that `BALCONY_DRESSING_REACH` (shared/backdrops.ts) is measured from: the middle of its
 *  wall's outside face. */
export const dressingCentre = (spot: BlockSpot, width: number): [number, number] => onMap(spot, width / 2, 0);

/** The middle of a balcony on the map, for measuring it against `BALCONY_DRESSING_REACH`. */
export const balconyCentre = (spot: BlockSpot, width: number, depth: number): [number, number] => onMap(spot, width / 2, depth / 2);

/** Where a flat's balcony is on the block map, or null for an address that isn't on it. */
export function balconyAt(a: Address): BlockSpot | null {
  if (!onBlockMap(a)) return null;
  const floor = floorOf(a);
  if (floor < 1 || floor >= BLOCK_STOREYS) return null;
  return balconyOn(wingOf(mapBuilding(a)!), a.side ?? 'street', a.bay, floor);
}

/** The Court: the north-west corner of block 0's yard, its walls on the north and west wings. */
export function courtSpot(): BlockSpot {
  const { yard } = block(0);
  return { x: yard.x0, z: yard.z0, turn: 0, y: 0 };
}

/** Every block has a roof terrace on its south wing's roof, halfway along it, its railing along
 *  the roof's south edge and its stair tower behind. Block 0's is the Roof Terrace; the others
 *  are scenery, seen from the balconies and the map. */
export function roofTerraceAt(k: number): BlockSpot {
  const b = block(k), roof = upperBox(b.wings[2]);
  return { x: (b.yard.x0 + b.yard.x1) / 2 - rooftopShape.width / 2, z: roof.z1 - rooftopShape.depth, turn: 0, y: BLOCK_STOREYS * STOREY_HEIGHT };
}

/** The Roof Terrace: block 0's roof terrace, on its south wing (building 2, over the quay),
 *  facing the harbour. */
export const rooftopSpot = (): BlockSpot => roofTerraceAt(0);

/** The spot of a shared room in the block, by its id. */
export function sharedSpot(id: string): BlockSpot | null {
  if (id === COURT_ID) return courtSpot();
  if (id === rooftopShape.id) return rooftopSpot();
  return null;
}

/** A room's tiles on the map, given its size. */
export const roomBox = (spot: BlockSpot, width: number, depth: number): BlockBox => spotBox(spot, 0, 0, width, depth);

/** The Court's room on the map. */
export const courtBox = () => roomBox(courtSpot(), SHAPES[COURT_ID].width, SHAPES[COURT_ID].depth);
