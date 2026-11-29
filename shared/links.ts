// Where a room's doors lead. Each door in a shape says what kind of place it opens onto
// (`Doorway.to`); the server turns that into a room for this particular home, building or
// corridor and sends the list with the room (RoomSnapshot.links). The HUD's buttons, clicks
// on doors, the walk-through and the server's choice of arrival door all read it.

import type { Doorway, DoorTo } from './types';

/** One of a room's doors and where it goes. `to` is a room id, or '' for the "where to?"
 *  panel (a front door out, a corridor's lift). `locked` doors stay shut to this player.
 *  A link with no door goes there without walking through one: the starter studio's balcony. */
export interface Link { door?: Doorway; to: string; kind: DoorTo; label: string; locked?: boolean }

/** Opens the "where to?" panel instead of a room. */
export const PANEL = '';

/** What a door's button says, by where it leads. A corridor's flat doors carry the home's name. */
export const LINK_LABEL: Record<DoorTo, string> = {
  out: 'Go out', lift: 'Lift', corridor: 'Corridor', flat: 'Flat', balcony: 'Balcony', garden: 'Garden', home: 'Back inside',
  upstairs: 'Upstairs', downstairs: 'Downstairs',
  building: 'Go inside', street: 'Back to the street',
};

/** The door to arrive through, coming from `from`: the one that leads back there, or the front door. */
export function arrivalDoor(links: Link[], from: string | null, front: Doorway): Doorway {
  return (from && links.find((l) => l.to === from && l.door)?.door) || front;
}
