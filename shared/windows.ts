// Windows onto the outside. A wall item with `window` set shows a painted view through
// its glass and lets daylight in. This file holds the data and the pane geometry, so the
// renderer and the tests agree on where the glass is.

import type { FurnitureDef, RoomShape } from './types';

/** The window piece a built-in window shows: its own, or the room's, or the Cabin Window. */
export const windowDef = (shape: RoomShape, w?: { def?: string }) => w?.def ?? shape.outsideWindow ?? 'cabin-window';

/** What lies outside. Each view is painted in layers at different depths. A built-in
 *  window shows what its side of the home looks onto (shared/backdrops.ts: outlook):
 *  - `street`: the row across the street, its windows lit after dark
 *  - `gardens`: back gardens over a fence, and the next row's roofs beyond
 *  - `woods`: a meadow, pines and far hills
 *  - `sea`: the sea, an island and a passing boat */
export type WindowView = 'woods' | 'sea' | 'street' | 'gardens';
export const WINDOW_VIEWS: readonly WindowView[] = ['woods', 'sea', 'street', 'gardens'];

export interface WindowDef {
  view: WindowView;
  /** Glazing bars split the glass into [columns, rows] of panes; the sunlit patch on the
   *  floor shows the same split. Match the frame's own bars. */
  panes: [number, number];
}

/** The glass of a window, in the item's own frame: centre [x, y] on the wall (y above the
 *  item's slot), front face z, and size. Round glass is a disc of diameter w. */
export interface WindowPane { x: number; y: number; z: number; w: number; h: number; round: boolean }

/** Finds the glass from the window's glowing part: a flat box, or a disc (a cylinder
 *  tilted 90° to face the room). Returns null for anything else. */
export function windowPane(def: FurnitureDef): WindowPane | null {
  if (!def.window) return null;
  const glass = def.parts.find((p) => p.t === 'glow');
  if (!glass) return null;
  const [w, h, d] = glass.size;
  const [x, y, z] = glass.at;
  const tilt = glass.rot?.[0] ?? 0;
  if (glass.s === 'box' && !glass.rot) return { x, y: y + h / 2, z: z + d / 2, w, h, round: false };
  // A tilted cylinder's height becomes its thickness, now along z.
  if (glass.s === 'cyl' && Math.abs(tilt) === 90 && w === d) return { x, y: y + h / 2, z: z + h / 2, w, h: w, round: true };
  return null;
}
