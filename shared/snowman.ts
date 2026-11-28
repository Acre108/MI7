// Snowmen: built together outdoors once the snow has settled, dressed with the clothes
// players have unlocked, and gone when the snow melts. A snowman stands on the avatar's own
// skeleton (body kind 'snowman'), so every garment fits it exactly as it fits an avatar.
// The server keeps one per outdoor room while it lasts; nothing about it is saved.

import { canWear, GARMENTS, type Garment } from './clothing';
import { cells } from './placement';
import type { AvatarLook, FurnitureDef, Rot } from './types';

export const SNOWMAN = {
  /** Rolls of snow to finish one: two for the base, two for the body, two for the head. */
  rolls: 6,
  /** How deep the settled snow must be (GroundState.snow) to build, and below which a
   *  snowman starts to melt. */
  snowToBuild: 0.5,
  meltBelow: 0.25,
  /** Seconds a snowman takes to melt away once the snow has gone. */
  meltSeconds: 90,
};

export const SNOW_WHITE = '#f3f6fa';

/** Clothes a snowman can wear: the same slots as an avatar. Free tops and bottoms also
 *  carry a colour (the dresser's own). */
export type SnowmanSlot = 'top' | 'bottom' | 'hat' | 'neck' | 'umbrella';
export const SNOWMAN_SLOTS: SnowmanSlot[] = ['top', 'bottom', 'hat', 'neck', 'umbrella'];
export interface SnowmanOutfit {
  top?: string; topColor?: string;
  bottom?: string; bottomColor?: string;
  hat?: string; neck?: string; umbrella?: string;
}

export interface SnowmanState {
  /** The tile it stands on (it blocks walking there). */
  x: number;
  z: number;
  facing: number;
  /** Rolls of snow so far; finished at SNOWMAN.rolls. */
  rolls: number;
  /** Who helped build it, in order, for its name tag. */
  builders: string[];
  outfit: SnowmanOutfit;
  /** 0 = standing proud, 1 = melted away. */
  melt: number;
}

export const snowmanDone = (s: Pick<SnowmanState, 'rolls'>) => s.rolls >= SNOWMAN.rolls;

/** Which of the three snowballs (base, body, head) the next roll grows, and how big each
 *  is so far (0–1), for drawing a snowman part-built. */
export function snowballs(rolls: number): [number, number, number] {
  const per = SNOWMAN.rolls / 3;
  return [0, 1, 2].map((i) => Math.min(1, Math.max(0, (rolls - i * per) / per))) as [number, number, number];
}

/** Can this player put this garment on a snowman in this slot? Returns why not, or null. */
export function dressError(slot: SnowmanSlot, garmentId: string | null, wardrobe: readonly string[]): string | null {
  if (!(SNOWMAN_SLOTS as string[]).includes(slot)) return 'A snowman has nowhere to wear that';
  if (garmentId === null) return null;
  const g = GARMENTS.find((x) => x.id === garmentId) as Garment | undefined;
  if (!g || g.slot !== slot) return 'That doesn’t go there';
  if (!canWear(g, wardrobe)) return 'Unlock that before you lend it to a snowman';
  return null;
}

/** Put a garment on (or take it off, with null). Free tops and bottoms take the dresser's
 *  own colour for that slot. Returns the new outfit. */
export function dress(outfit: SnowmanOutfit, slot: SnowmanSlot, garmentId: string | null, dresser: AvatarLook): SnowmanOutfit {
  const next = { ...outfit };
  if (garmentId === null) {
    delete next[slot];
    if (slot === 'top') delete next.topColor;
    if (slot === 'bottom') delete next.bottomColor;
    return next;
  }
  next[slot] = garmentId;
  if (slot === 'top') next.topColor = dresser.topColor;
  if (slot === 'bottom') next.bottomColor = dresser.bottomColor;
  return next;
}

/** The look the renderer builds a snowman from: the avatar skeleton with snow for skin, and
 *  bare snow wherever it isn't dressed. (Not a valid player look: 'snowman' isn't a body
 *  players can pick, so validLook refuses it.) */
export function snowmanLook(outfit: SnowmanOutfit): AvatarLook {
  return {
    body: 'snowman', skin: SNOW_WHITE, hair: 'none', hairColor: '#3b2f2f',
    // An undressed snowman is snow all over: no garment, snow-coloured.
    top: outfit.top as AvatarLook['top'], topColor: outfit.top ? outfit.topColor ?? SNOW_WHITE : SNOW_WHITE,
    bottom: outfit.bottom as AvatarLook['bottom'], bottomColor: outfit.bottom ? outfit.bottomColor ?? SNOW_WHITE : SNOW_WHITE,
    hat: outfit.hat as AvatarLook['hat'], neck: outfit.neck as AvatarLook['neck'],
    // Snowmen don't carry the free brolly; only an umbrella someone lends them.
    umbrella: (outfit.umbrella ?? 'none') as AvatarLook['umbrella'],
  };
}

/** Is the snowman standing where this floor piece would go? Nothing can be placed or moved
 *  onto a snowman's tile while it stands; small pieces stacked on a surface never are. */
export function snowmanInTheWay(s: Pick<SnowmanState, 'x' | 'z'> | null | undefined, def: FurnitureDef, x: number, z: number, rot: Rot, parent?: string): boolean {
  if (!s || parent || def.kind !== 'floor') return false;
  return cells(def, x, z, rot).some(([cx, cz]) => cx === s.x && cz === s.z);
}
