// Outdoor ground: what each letter in a RoomShape's `ground` rows means. This table is
// the one place a kind of ground is defined. Areas only lay letters out, and the walkable
// mask, the renderer (textures, ponds, stepping stones, grass and insects) and the weather
// (puddles) all read their rules from here.
//
// To add a kind of ground: add a letter to GroundKind, a row to GROUND, and a texture
// recipe to `groundTexture` in client/src/render/textures.ts. tests/rooms.test.ts checks
// the table's rules and every area's use of it.

import type { RoomShape } from './types';

export type GroundKind = 'g' | 'c' | 's' | 'd' | 'a' | 'p' | 'e' | 'f' | 'w' | 'o' | 'b' | 't';

export interface GroundDef {
  name: string;
  /** Can people walk on it? Unwalkable ground is drawn but left out of the mask. */
  walkable: boolean;
  /** Share of open tiles (0–1) where puddles gather after rain. 0 where water soaks in or
   *  drains away (grass, sand, soil) or where it's water already. */
  puddles: number;
  /** Do grass blades and insects live on it? */
  grows: boolean;
  /** Drawn as animated water, with `under` ground showing beneath its rounded shore.
   *  `stones` puts stepping stones on each tile, so people can walk across. */
  water?: { under: GroundKind; stones?: boolean };
  /** Drawn this far above the rest of the ground (soil heaped in a bed). */
  raised?: number;
}

export const GROUND: Record<GroundKind, GroundDef> = {
  g: { name: 'grass', walkable: true, puddles: 0, grows: true },
  f: { name: 'wildflower meadow', walkable: true, puddles: 0, grows: true },
  c: { name: 'cobbles', walkable: true, puddles: 0.2, grows: false },
  p: { name: 'flagstones', walkable: true, puddles: 0.14, grows: false },
  s: { name: 'gravel', walkable: true, puddles: 0.2, grows: false },
  e: { name: 'dirt path', walkable: true, puddles: 0.4, grows: false },
  d: { name: 'decking', walkable: true, puddles: 0.12, grows: false },
  a: { name: 'sand', walkable: true, puddles: 0, grows: false },
  w: { name: 'water', walkable: false, puddles: 0, grows: false, water: { under: 'g' } },
  o: { name: 'stepping stones', walkable: true, puddles: 0, grows: false, water: { under: 'g', stones: true } },
  b: { name: 'planting bed', walkable: false, puddles: 0, grows: false, raised: 0.03 },
  t: { name: 'vegetable patch', walkable: false, puddles: 0, grows: false, raised: 0.05 },
};

export const GROUND_KINDS = Object.keys(GROUND) as GroundKind[];

export function isGroundKind(letter: string): letter is GroundKind {
  return Object.hasOwn(GROUND, letter);
}

/** The ground at a tile, or null indoors, off the edge, or for an unknown letter. */
export function groundAtTile(shape: RoomShape, x: number, z: number): GroundDef | null {
  const letter = shape.ground?.[z]?.[x];
  return letter && isGroundKind(letter) ? GROUND[letter] : null;
}

/** The walkable mask for a ground layout: '#' wherever the ground can be walked on. Areas
 *  use this rather than listing their walkable letters themselves. */
export function groundMask(rows: readonly string[]): string[] {
  return rows.map((row) => [...row].map((l) => (isGroundKind(l) && GROUND[l].walkable ? '#' : '.')).join(''));
}
