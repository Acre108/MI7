// The room camera's fixed numbers. The renderer (client/src/render/world.ts) uses them to
// frame rooms, and shared/backdrops.ts uses them to work out how far a backdrop has to
// reach to fill the view, so the two can't drift apart.

/** World units visible vertically at zoom 1 (landscape). */
export const VIEW_HEIGHT = 12.5;
/** On portrait screens the view fits the room's width instead: this many times taller. */
export const PORTRAIT_STRETCH = 1.15;
/** How far the camera looks down, in radians (33°). */
export const ELEVATION = (33 * Math.PI) / 180;
/** Which way the camera is from what it looks at, at bearing `az` (π/4 is the first view; each
 *  turn adds π/2): a unit vector, up and back at ELEVATION. */
export function cameraDirection(az: number): [number, number, number] {
  return [Math.sin(az) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(az) * Math.cos(ELEVATION)];
}
export const MAX_ZOOM = 2.6;
/** Most rooms can't zoom out past this. */
export const MIN_ZOOM = 0.7;
/** Rooms with a backdrop zoom out further, so the street below comes into view. */
export const BACKDROP_MIN_ZOOM = 0.55;
/** Large rooms that follow the player zoom out furthest. */
export const FOLLOW_MIN_ZOOM = 0.3;
/** Extra pan, in world units, that rooms with a backdrop allow, to look down to the street
 *  from the second floor. Higher up it grows with the drop (panLimit). */
export const BACKDROP_PAN = 5;
/** The floor BACKDROP_PAN is sized for. */
const PAN_FLOOR = 2;

/** How far the view may be panned from the room's centre at a zoom, in world units. With a
 *  backdrop, far enough to look down to the street from the room's floor: the higher the
 *  floor, the further down the street is (never less than from the second). */
export function panLimit(zoom: number, backdrop: boolean, floor = PAN_FLOOR): number {
  return zoom * 4 + (backdrop ? BACKDROP_PAN * Math.max(1, floor / PAN_FLOOR) : 0);
}
