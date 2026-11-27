// Balconies: every home has one, a small private outdoor room off the home's wall.
// It belongs to the home's owner, who decorates it with garden pieces (and weather
// pieces such as the balcony parasol), and visitors come and go on the home's terms:
// whoever may visit the home may step out onto its balcony.
//
//   x: 0   2     6
//  z0 ═══door════   the home's outside wall, with the french door back in
//     │  decking ┊  ┊ = railing on the three open edges
//   4 ┄┄┄┄┄┄┄┄┄┄┄┄

import type { RoomLayout, RoomShape } from './types';

export const BALCONY_SHAPE_ID = 'balcony';
const SUFFIX = '~balcony';

export const balconyShape: RoomShape = {
  id: BALCONY_SHAPE_ID,
  name: 'Balcony',
  width: 6,
  depth: 4,
  ground: ['dddddd', 'dddddd', 'dddddd', 'dddddd'],
  walls: [{ id: 'n', x: 0, z: 0, axis: 'x', length: 6 }],
  wallRows: 6,
  door: { wall: 'n', u: 2, x: 2, z: 0 },
  capacity: 8,
  outdoor: true,
  edge: 'railing',
  // A little breezier than the Court, a storey or two up.
  wind: 1.25,
  decorThemes: ['garden', 'weather'],
};

/** The balcony room id for a home. */
export const balconyIdFor = (homeId: string) => `${homeId}${SUFFIX}`;

/** The home a balcony belongs to, or null if `roomId` isn't a balcony. */
export function balconyHome(roomId: string): string | null {
  return roomId.endsWith(SUFFIX) ? roomId.slice(0, -SUFFIX.length) : null;
}

/** A new balcony is bare decking: everything on it comes from the owner's inventory. */
export function balconyLayout(): RoomLayout {
  return { floor: 'oak-planks', wall: 'buttermilk-plaster', items: [], wallItems: [] };
}
