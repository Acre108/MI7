// Air doodads: the little things that fly about outdoors (butterflies, bees, dragonflies,
// moths, fireflies). This table is the one place a kind is defined: which seasons it's
// out in, whether it flies by day or by night, and where it lives. The renderer
// (client/src/render/airDoodads.ts) builds and flies them; nothing about them is saved or
// sent, so every screen works them out from the same season, time and weather.
//
// To add a kind: add it to AirKind and AIR_DOODADS, and give it a look in the renderer
// (its wings, body and flight). tests/weather.test.ts checks the table's rules.

import type { Season } from './weather';

export type AirKind = 'butterfly' | 'bee' | 'dragonfly' | 'moth' | 'firefly';

export interface AirDoodadDef {
  name: string;
  /** How common it is in each season, 0 (absent) to 1. The real season blends these. */
  seasons: Record<Season, number>;
  /** 'day' needs daylight; 'night' comes out at dusk and after dark. */
  hours: 'day' | 'night';
  /** Where it flies: over growing ground (grass, meadow), or over water. */
  habitat: 'grows' | 'water';
  /** How high it flies, in tiles. */
  height: number;
}

export const AIR_DOODADS: Record<AirKind, AirDoodadDef> = {
  butterfly: { name: 'butterfly', seasons: { spring: 0.8, summer: 1, autumn: 0.3, winter: 0 }, hours: 'day', habitat: 'grows', height: 0.72 },
  bee: { name: 'bumblebee', seasons: { spring: 1, summer: 0.9, autumn: 0.2, winter: 0 }, hours: 'day', habitat: 'grows', height: 0.52 },
  dragonfly: { name: 'dragonfly', seasons: { spring: 0.3, summer: 1, autumn: 0.3, winter: 0 }, hours: 'day', habitat: 'water', height: 0.45 },
  moth: { name: 'moth', seasons: { spring: 0.4, summer: 0.9, autumn: 0.6, winter: 0 }, hours: 'night', habitat: 'grows', height: 0.8 },
  firefly: { name: 'firefly', seasons: { spring: 0.15, summer: 1, autumn: 0, winter: 0 }, hours: 'night', habitat: 'grows', height: 0.6 },
};

export const AIR_KINDS = Object.keys(AIR_DOODADS) as AirKind[];

const smooth = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How much of a kind is about (0–1): its season (blended across a change), the time of
 *  day (`day` 1 = full daylight, 0 = night), and the weather (`wet` 0–1: rain, falling snow
 *  or snow on the ground keeps everything in). */
export function airPresence(kind: AirKind, seasonMix: Partial<Record<Season, number>>, day: number, wet: number): number {
  const def = AIR_DOODADS[kind];
  const season = Object.entries(seasonMix).reduce((n, [s, w]) => n + def.seasons[s as Season] * (w ?? 0), 0);
  const hours = def.hours === 'day' ? smooth(day, 0.22, 0.76) : 1 - smooth(day, 0.15, 0.55);
  return season * hours * (1 - smooth(wet, 0.12, 0.66));
}
