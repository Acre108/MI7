import { B, S } from './furniture/parts';
import type { Part } from './types';

type Availability = 'free' | { quizId: string; outcome: string; label: string };
type Garment = { id: string; name: string; availability: Availability } & (
  | { slot: 'top'; recipe: 'tee' | 'hoodie' | 'stripe' | 'pinafore' }
  | { slot: 'bottom'; recipe: 'trousers' | 'shorts' | 'skirt' }
  | { slot: 'neck'; parts: readonly Part[] }
);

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
] as const satisfies readonly Garment[];

type Entry = typeof GARMENTS[number];
export type GarmentId<S extends Garment['slot']> = Extract<Entry, { slot: S }>['id'];
export const TOPS = GARMENTS.filter(g => g.slot === 'top');
export const BOTTOMS = GARMENTS.filter(g => g.slot === 'bottom');
export const NECKWEAR = GARMENTS.filter(g => g.slot === 'neck');

export function canWear(garment: Garment, wardrobe: readonly string[]) {
  return garment.availability === 'free' || wardrobe.includes(garment.id);
}
