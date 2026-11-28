import { B, S } from './furniture/parts';
import { fourLettersGarments } from './fourLettersClothing';
import { starSignGarments } from './starSignClothing';
import { personaGarments } from './personaClothing';
import type { Part } from './types';
import { umbrellaGarments } from './umbrellas';
import type { Season } from './weather';

/** How a garment is unlocked. Every kind but 'free' carries the label the wardrobe shows
 *  while it's locked. */
export type Availability =
  | 'free'
  /** A personality result: given with the result, taken back if a retake changes it. */
  | { quizId: string; outcome: string; label: string }
  /** Bought with pebbles in the Weather shop, only in these seasons. Kept for good. */
  | { shop: number; seasons: readonly Season[]; label: string }
  /** Won by a perfect trivia quiz or a minigame's top result. Kept for good. */
  | { prize: 'quiz' | 'minigame'; id: string; label: string };
export type Garment = { id: string; name: string; availability: Availability } & (
  | { slot: 'top'; recipe: 'tee' | 'hoodie' | 'stripe' | 'pinafore' }
  | { slot: 'bottom'; recipe: 'trousers' | 'shorts' | 'skirt' }
  | { slot: 'neck' | 'hat'; parts: readonly Part[] }
  | { slot: 'feet'; parts: readonly Part[] }
  | { slot: 'outfit'; color: string; accent: string; topParts: readonly Part[]; hatParts: readonly Part[] }
  /** Canopy parts sit on the top of the shaft so the canopy can fold. `tintDome` recolours
   *  the dome (the first canopy part) to the wearer's top. */
  | { slot: 'umbrella'; desc: string; canopy: readonly Part[]; tintDome?: boolean }
);

/** The personality result that earns a garment, if that's how it's unlocked. */
export function personaSource(g: Garment) {
  return typeof g.availability === 'object' && 'quizId' in g.availability ? g.availability : undefined;
}
/** The shop price and seasons, if the garment is sold. */
export function shopSource(g: Garment) {
  return typeof g.availability === 'object' && 'shop' in g.availability ? g.availability : undefined;
}
/** The quiz or minigame that awards a garment as a prize. */
export function prizeSource(g: Garment) {
  return typeof g.availability === 'object' && 'prize' in g.availability ? g.availability : undefined;
}

export const GARMENTS = [
  { id: 'tee', name: 'Tee', slot: 'top', recipe: 'tee', availability: 'free' },
  { id: 'hoodie', name: 'Hoodie', slot: 'top', recipe: 'hoodie', availability: 'free' },
  { id: 'stripe', name: 'Breton', slot: 'top', recipe: 'stripe', availability: 'free' },
  { id: 'pinafore', name: 'Pinafore', slot: 'top', recipe: 'pinafore', availability: 'free' },
  { id: 'trousers', name: 'Trousers', slot: 'bottom', recipe: 'trousers', availability: 'free' },
  { id: 'shorts', name: 'Shorts', slot: 'bottom', recipe: 'shorts', availability: 'free' },
  { id: 'skirt', name: 'Skirt', slot: 'bottom', recipe: 'skirt', availability: 'free' },
  {
    id: 'rosy-neckerchief', name: 'Rosy Neckerchief', slot: 'neck',
    availability: { quizId: 'temperaments', outcome: 'sanguine', label: 'Get Sanguine in Four Humours' },
    parts: [
      S([0.31, 0.075, 0.30], [0, -0.035, 0], '#cb5263'),
      B([0.085, 0.14, 0.025], [0.035, -0.12, 0.135], '#cb5263', { rot: [0, 0, -22], r: 0.012 }),
      S([0.065, 0.06, 0.05], [0.016, -0.026, 0.15], '#de6d79'),
      ...[-0.07, -0.035, 0.075].map((x) => S([0.017, 0.017, 0.012], [x, -0.005, Math.sqrt(0.15 ** 2 - x ** 2)], '#fff1d6')),
    ],
  },
  ...fourLettersGarments,
  ...starSignGarments,
  ...personaGarments,
  ...umbrellaGarments,
] as const satisfies readonly Garment[];

type Entry = typeof GARMENTS[number];
export type GarmentId<S extends Garment['slot']> = Extract<Entry, { slot: S }>['id'];
export const TOPS = GARMENTS.filter(g => g.slot === 'top');
export const BOTTOMS = GARMENTS.filter(g => g.slot === 'bottom');
export const NECKWEAR = GARMENTS.filter(g => g.slot === 'neck');
export const HATS = GARMENTS.filter(g => g.slot === 'hat');
export const FOOTWEAR = GARMENTS.filter(g => g.slot === 'feet');
export const OUTFITS = GARMENTS.filter(g => g.slot === 'outfit');
export const UMBRELLAS = GARMENTS.filter(g => g.slot === 'umbrella');
export const GARMENT_FINISH_SLOTS = ['top', 'bottom', 'neck', 'feet', 'outfit'] as const;

/** The umbrella a look carries: the chosen one, the free Everyday Brolly when none is
 *  chosen, or null for "None". */
export function umbrellaOf(look: { umbrella?: string }) {
  if (look.umbrella === 'none') return null;
  return UMBRELLAS.find(g => g.id === look.umbrella) ?? UMBRELLAS.find(g => g.availability === 'free')!;
}

/** What each slot falls back to when an earned garment is taken away. Neck falls back to nothing. */
export const DEFAULT_OUTFIT = { top: 'tee', bottom: 'trousers' } as const satisfies { top: GarmentId<'top'>; bottom: GarmentId<'bottom'> };

export function canWear(garment: Garment, wardrobe: readonly string[]) {
  return garment.availability === 'free' || wardrobe.includes(garment.id);
}

/** Garments a perfect trivia quiz or a minigame's top result awards. */
export function prizeGarments(prize: 'quiz' | 'minigame', id: string) {
  return GARMENTS.filter(g => { const s = prizeSource(g); return s?.prize === prize && s.id === id; });
}
