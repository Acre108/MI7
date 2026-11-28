// The shared corridor on each floor of a city building (docs/plan-homes.md §2). It runs
// the length of the building, with the street flats' front doors along its south side and the
// back flats' along its north, one per bay, and the lift at its west end. Nobody owns it and
// anyone may walk it; each flat's own door keeps to its home's access rules.
//
//   x: 0  3       11      19      27      35
//  z0 ┌──┬─d──────┬─d─────┬─d─────┬─d─────┐   d = a back flat's door
//     L  │        │       │       │       │   L = the lift
//   3 └──┴──────d─┴─────d─┴─────d─┴─────d─┘   d = a street flat's door

import { BALCONY_STOREY, BAY_WIDTH } from './backdrops';
import { HOUSES } from './houses';
import type { Doorway, PlacedItem, PlacedWallItem, RoomLayout, RoomShape } from './types';

export const CORRIDOR_SHAPE_ID = 'corridor';
const PREFIX = 'corridor:';
/** The lift's end of the corridor, before the first bay. */
const LOBBY = 3;
const DEPTH = 3;
/** City buildings are four bays wide (shared/backdrops.ts: city-street). */
const BAYS = 4;

/** A corridor door for each flat: in line with where that flat's own front door is. */
function flatDoors(bays: number): Doorway[] {
  const street = HOUSES.flat.shape.door, back = HOUSES.flat.back!.shape.door;
  const out: Doorway[] = [];
  for (let bay = 0; bay < bays; bay++) {
    const x0 = LOBBY + bay * BAY_WIDTH;
    out.push({ wall: 'n', u: x0 + back.u, x: x0 + back.u, z: 0, to: 'flat', flat: { side: 'back', bay } });
    out.push({ wall: 's', u: x0 + street.u, x: x0 + street.u, z: DEPTH - 1, to: 'flat', flat: { side: 'street', bay } });
  }
  return out;
}

export const corridorShape: RoomShape = {
  id: CORRIDOR_SHAPE_ID,
  name: 'Corridor',
  width: LOBBY + BAYS * BAY_WIDTH,
  depth: DEPTH,
  walls: [
    { id: 'n', x: 0, z: 0, axis: 'x', length: LOBBY + BAYS * BAY_WIDTH },
    { id: 'w', x: 0, z: 0, axis: 'z', length: DEPTH },
  ],
  wallRows: 6,
  // You arrive by the lift, unless you came out of one of the flats.
  door: { wall: 'w', u: 1, x: 0, z: 1, to: 'lift' },
  doors: flatDoors(BAYS),
  capacity: 24,
  // Inside the building: flats on both sides, the stairwell at the far end.
  outside: [],
  followPlayer: true,
};

/** The corridor on a floor of a building in a place. */
export const corridorIdFor = (a: { place: string; building: number; floor?: number }) => `${PREFIX}${a.place}:${a.building}:${a.floor ?? BALCONY_STOREY}`;

/** The place, building and floor of a corridor, or null if `id` isn't one. One saved before
 *  flats had floors has none in its id, and is on the second. */
export function corridorAddress(id: string): { place: string; building: number; floor: number } | null {
  if (!id.startsWith(PREFIX)) return null;
  const [place, building, floor] = id.slice(PREFIX.length).split(':');
  const n = Number(building), f = floor === undefined ? BALCONY_STOREY : Number(floor);
  return place && Number.isInteger(n) && n >= 0 && Number.isInteger(f) && f >= 1 ? { place, building: n, floor: f } : null;
}

/** A corridor as it's first made: a fern either side of the lift, and a lamp by each back
 *  flat's door. Nobody can change it. */
export function corridorLayout(): RoomLayout {
  const items: PlacedItem[] = [
    { uid: 'c-fern-n', def: 'potted-fern', x: LOBBY - 1, z: 0, rot: 0 },
    { uid: 'c-fern-s', def: 'potted-fern', x: LOBBY - 1, z: DEPTH - 1, rot: 0 },
  ];
  const wallItems: PlacedWallItem[] = [];
  for (let bay = 0; bay < BAYS; bay++) wallItems.push({ uid: `c-lamp-${bay}`, def: 'wall-sconce', wall: 'n', u: LOBBY + bay * BAY_WIDTH + 4, v: 3 });
  return { floor: 'oak-planks', wall: 'buttermilk-plaster', items, wallItems };
}
