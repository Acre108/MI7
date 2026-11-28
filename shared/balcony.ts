// Balconies: every home has one, a small private outdoor room off the home's wall.
// It belongs to the home's owner, who decorates it with garden pieces (and weather
// pieces such as the balcony parasol), and visitors come and go on the home's terms:
// whoever may visit the home may step out onto its balcony.
//
//   x: 0   2     6
//  z0 ═══door════   the home's outside wall, with the french door back in
//     │  decking ┊  ┊ = railing on the three open edges
//   4 ┄┄┄┄┄┄┄┄┄┄┄┄

import { FURNITURE } from './catalogue';
import { windowDef } from './windows';
import type { RoomLayout, RoomShape } from './types';

export const BALCONY_SHAPE_ID = 'balcony';

/** The rooms that belong to a home and go with it: its balcony, a house's garden or yard, and
 *  its upstairs. Each is owned with the home, visited on its terms, made the first time
 *  anyone goes in, and packed up when its owner moves. Its id is the home's with a suffix. */
export type AnnexKind = 'balcony' | 'garden' | 'upstairs';
export const ANNEX_KINDS: readonly AnnexKind[] = ['balcony', 'garden', 'upstairs'];
const SUFFIX: Record<AnnexKind, string> = { balcony: '~balcony', garden: '~garden', upstairs: '~upstairs' };

/** The id of a home's balcony, garden or upstairs. */
export const annexIdFor = (homeId: string, kind: AnnexKind) => `${homeId}${SUFFIX[kind]}`;

/** The home a room belongs to and what it is, or null if `roomId` isn't one of a home's rooms. */
export function annexOf(roomId: string): { home: string; kind: AnnexKind } | null {
  for (const kind of ANNEX_KINDS) if (roomId.endsWith(SUFFIX[kind])) return { home: roomId.slice(0, -SUFFIX[kind].length), kind };
  return null;
}

export const balconyShape: RoomShape = {
  id: BALCONY_SHAPE_ID,
  name: 'Balcony',
  width: 6,
  depth: 4,
  ground: ['dddddd', 'dddddd', 'dddddd', 'dddddd'],
  walls: [{ id: 'n', x: 0, z: 0, axis: 'x', length: 6 }],
  wallRows: 6,
  door: { wall: 'n', u: 2, x: 2, z: 0, to: 'home' },
  capacity: 8,
  outdoor: true,
  edge: 'railing',
  // A little breezier than the Court, a storey or two up.
  wind: 1.25,
  decorThemes: ['garden', 'weather'],
  // The rest of the building and the street below, from the home's address.
  backdrop: 'home',
};

/** The balcony room id for a home. */
export const balconyIdFor = (homeId: string) => annexIdFor(homeId, 'balcony');

/** The home a balcony belongs to, or null if `roomId` isn't a balcony. */
export function balconyHome(roomId: string): string | null {
  const a = annexOf(roomId);
  return a?.kind === 'balcony' ? a.home : null;
}

/** A new balcony is bare decking: everything on it comes from the owner's inventory. */
export function balconyLayout(): RoomLayout {
  return { floor: 'oak-planks', wall: 'buttermilk-plaster', items: [], wallItems: [] };
}

/** A window of the home, seen from outside on the balcony's wall: `u` and `v` are its slot on
 *  that wall, like a wall item's. `mirror` is set when the window reads the other way round
 *  from outside (a north wall, whose left and right swap when you face it from beyond). */
export interface SeenWindow { def: string; u: number; v: number; mirror: boolean }

/** The home's built-in windows on the wall its balcony hangs off, placed on the balcony's own wall.
 *  The two doors are the same door, so a window two slots east of it inside is two slots
 *  from it outside too: on the right of it from inside a north wall, on the left from
 *  outside. Windows that would fall past the balcony's ends are not seen. */
export function windowsSeenFrom(home: RoomShape, balcony: RoomShape = balconyShape): SeenWindow[] {
  const inDoor = (home.doors ?? []).find((d) => d.to === 'balcony');
  if (!inDoor) return [];
  const wall = balcony.walls.find((w) => w.id === balcony.door.wall);
  if (!wall) return [];
  // Facing a north or east wall from outside, its left and right swap.
  const mirror = inDoor.wall === 'n' || inDoor.wall === 'e';
  const out: SeenWindow[] = [];
  for (const wi of home.windows ?? []) {
    const id = windowDef(home, wi), def = FURNITURE[id];
    if (wi.wall !== inDoor.wall || !def?.window) continue;
    const w = def.size[0];
    const u = mirror ? balcony.door.u + inDoor.u + 1 - (wi.u + w) : balcony.door.u + wi.u - inDoor.u;
    if (u < 0 || u + w > wall.length) continue;
    out.push({ def: id, u, v: wi.v, mirror });
  }
  return out;
}
