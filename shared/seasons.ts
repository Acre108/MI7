// Seasons follow the real calendar: the block's season is the real one for the server's
// hemisphere (WEATHER_HEMISPHERE), on the meteorological dates (spring from 1 March, and
// so on, flipped for the south). Weather odds and seasonal shop pieces switch on the date
// itself (`seasonAt` in weather.ts). How the world *looks* (leaves, grass, what blows
// about) blends across a fortnight around each change, so trees turn gradually.

import { seasonMix, type Season } from './weather';
export { SEASON_BLEND_DAYS, seasonMix } from './weather';

export type Hemisphere = 'north' | 'south';
export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_LABEL: Record<Season, string> = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };

/** A colour shift: blend `amount` of the way toward a tint that wanders between two
 *  colours across a plant or lawn (so autumn trees are orange *and* gold). */
export interface SeasonTint { a: string; b: string; amount: number }

export interface SeasonLook {
  /** Trees that drop their leaves (FurnitureDef.deciduous). */
  deciduous: SeasonTint;
  /** Everything else green outdoors: hedges, potted plants, evergreens. A light touch. */
  evergreen: SeasonTint;
  /** Grass and meadow ground (GROUND rows with `grows`). */
  grass: SeasonTint;
  /** Crops in the fields round a town (shared/placeMaps.ts: arable): green shoots in spring, gold
   *  in summer, stubble in autumn, ploughed earth in winter. They change right over. */
  crop: SeasonTint;
  /** What drifts about even on a still day, and how much (0–1): petals, falling leaves. */
  drift: { colours: string[]; amount: number };
}

export const SEASON_LOOK: Record<Season, SeasonLook> = {
  spring: {
    deciduous: { a: '#a9d86e', b: '#c8e88f', amount: 0.35 },
    evergreen: { a: '#9ccf6c', b: '#b5dc84', amount: 0.12 },
    grass: { a: '#a4d77a', b: '#bfe08e', amount: 0.2 },
    crop: { a: '#7fae4f', b: '#94c060', amount: 0.95 },
    drift: { colours: ['#f6c6d0', '#fbf7f1', '#f2bcc4', '#f9dbe2'], amount: 0.3 },
  },
  summer: {
    deciduous: { a: '#4f8f3f', b: '#6aa64a', amount: 0.2 },
    evergreen: { a: '#5f9a48', b: '#6fa652', amount: 0.05 },
    grass: { a: '#b7c26a', b: '#9fbc63', amount: 0.15 },
    crop: { a: '#d6b04a', b: '#e2c46a', amount: 0.95 },
    drift: { colours: ['#9db67c', '#86b56f'], amount: 0 },
  },
  autumn: {
    deciduous: { a: '#d9762b', b: '#e8b23c', amount: 0.75 },
    evergreen: { a: '#8a9a52', b: '#a39a4e', amount: 0.15 },
    grass: { a: '#a8a05c', b: '#b59d5a', amount: 0.25 },
    crop: { a: '#c8b27e', b: '#b59d68', amount: 0.95 },
    drift: { colours: ['#e6a35c', '#d98b67', '#c9672f', '#f4dc6b', '#b8562e'], amount: 0.55 },
  },
  winter: {
    // Bare, twiggy brown-grey on the plane trees; frosty, faded lawns.
    deciduous: { a: '#8a7a66', b: '#9c8e7a', amount: 0.8 },
    evergreen: { a: '#5d7a58', b: '#6a8463', amount: 0.2 },
    grass: { a: '#a3ab96', b: '#b4b8a4', amount: 0.45 },
    crop: { a: '#6e5240', b: '#7d5f48', amount: 0.95 },
    drift: { colours: ['#c9b48a'], amount: 0 },
  },
};

// ---------------------------------------------------------------- blending

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex([r, g, b]: number[]): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
}
function blendHex(parts: [string, number][]): string {
  const sum = [0, 0, 0];
  for (const [hex, w] of parts) hexToRgb(hex).forEach((v, i) => { sum[i] += v * w; });
  return rgbToHex(sum);
}
function blendTint(mix: [Season, number][], pick: (l: SeasonLook) => SeasonTint): SeasonTint {
  return {
    a: blendHex(mix.map(([s, w]) => [pick(SEASON_LOOK[s]).a, w])),
    b: blendHex(mix.map(([s, w]) => [pick(SEASON_LOOK[s]).b, w])),
    amount: mix.reduce((n, [s, w]) => n + pick(SEASON_LOOK[s]).amount * w, 0),
  };
}

/** The world's look at time t, blended across a season change. */
export function seasonLookAt(t: number, hemisphere: Hemisphere = 'north'): SeasonLook {
  const mix = Object.entries(seasonMix(t, hemisphere)) as [Season, number][];
  // Drift colours come from whichever season is showing more; the amount blends.
  const lead = mix.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  return {
    deciduous: blendTint(mix, (l) => l.deciduous),
    evergreen: blendTint(mix, (l) => l.evergreen),
    grass: blendTint(mix, (l) => l.grass),
    crop: blendTint(mix, (l) => l.crop),
    drift: { colours: SEASON_LOOK[lead].drift.colours, amount: mix.reduce((n, [s, w]) => n + SEASON_LOOK[s].drift.amount * w, 0) },
  };
}
