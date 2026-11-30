import type { FurnitureDef } from '../types';
import { B, C, S, T, PAL } from './parts';

const ceramic = { role: 'hard' } as const;
const metal = { role: 'metal' } as const;

export const essentialsFurniture: FurnitureDef[] = [
  {
    id: 'games-table', name: 'Games Table', theme: 'fixtures', kind: 'floor', size: [1, 1],
    height: .75, surface: .75, table: true, price: null,
    desc: 'A square table with room for a board and two players.',
    parts: [
      ...[-.35, .35].flatMap(x => [-.35, .35].map(z => B([.09, .67, .09], [x, 0, z], PAL.walnut, { role: 'wood' }))),
      B([.94, .08, .94], [0, .67, 0], PAL.honey, { role: 'wood' }),
    ],
  },
  {
    id: 'pixel-frame', name: 'Pixel Frame', theme: 'essentials', kind: 'wall', size: [1, 2], height: 0.9, price: null,
    source: { type: 'starter', id: 'pixel-paint', label: 'Free in Pixel Paint' },
    desc: 'A frame for your own pixel picture.',
    parts: [B([0.88, 0.88, 0.09], [0, 0.06, 0.05], PAL.oak, { role: 'wood' }),
      B([0.72, 0.72, 0.03], [0, 0.14, 0.1], PAL.cream)],
  },
  {
    // Letters and postcards pinned to it are drawn on top (client/src/render/pinboard.ts).
    id: 'pinboard', name: 'Pinboard', theme: 'essentials', kind: 'wall', size: [2, 2], height: 1.0, price: 40,
    desc: 'A cork board in a walnut frame, for the letters and postcards worth keeping. Visitors can read what you pin.',
    parts: [
      B([1.7, 1.0, 0.07], [0, 0, 0.035], PAL.walnut, { role: 'wood', r: 0.02 }),
      B([1.56, 0.86, 0.02], [0, 0.07, 0.075], '#c79b6b', { t: 'terrazzo', r: 0.005 }),
    ],
  },
  {
    id: 'pixel-rug', name: 'Pixel Rug', theme: 'essentials', kind: 'floor', size: [2, 2], height: 0.06, rug: true, price: null,
    source: { type: 'starter', id: 'pixel-paint', label: 'Free in Pixel Paint' },
    desc: 'A woven rug for your own repeating pattern.',
    parts: [B([1.88, 0.05, 1.88], [0, 0, 0], PAL.cream, { role: 'fabric' })],
  },
  ...(['work-stand', 'work-stand-brass'] as const).map((id): FurnitureDef => ({
    id, name: 'Work Stand', theme: 'fixtures', kind: 'wall', size: [1, 1], height: 0.47, price: null,
    desc: 'A display for work by the resident.',
    parts: [B([0.82, 0.07, 0.22], [0, 0, 0.12], id === 'work-stand-brass' ? PAL.brass : PAL.oak),
      B([0.66, 0.37, 0.06], [0, 0.07, 0.08], id === 'work-stand-brass' ? PAL.brass : PAL.oak),
      B([0.53, 0.28, 0.025], [0, 0.11, 0.12], PAL.cream),
      B([0.27, 0.025, 0.01], [-0.06, 0.3, 0.14], PAL.sage),
      B([0.32, 0.025, 0.01], [-0.04, 0.22, 0.14], PAL.sage)],
  })),
  {
    id: 'kitchen-unit', name: 'Kitchen Unit', theme: 'essentials', kind: 'floor', size: [2, 1], height: 1.13, price: 110,
    desc: 'A sink and two cooking rings over a cupboard and oven.',
    parts: [
      B([1.85, 0.78, 0.76], [0, 0.06, 0], PAL.sage, { role: 'wood' }),
      B([1.9, 0.08, 0.8], [0, 0.84, 0], PAL.cream, ceramic),
      B([0.74, 0.08, 0.53], [-0.49, 0.88, 0], PAL.iron, metal),
      S([0.59, 0.06, 0.4], [-0.49, 0.91, 0], PAL.charcoal, metal),
      C([0.06, 0.18, 0.06], [-0.49, 0.92, -0.29], PAL.iron, metal),
      B([0.06, 0.04, 0.17], [-0.49, 1.09, -0.225], PAL.iron, metal),
      ...[0.26, 0.69].map(x => C([0.28, 0.03, 0.28], [x, 0.92, 0], PAL.charcoal, metal)),
      B([0.7, 0.47, 0.05], [0.46, 0.19, 0.38], PAL.charcoal, metal),
      B([0.55, 0.24, 0.02], [0.46, 0.26, 0.41], '#41434c', { role: 'glass' }),
      B([0.46, 0.04, 0.05], [0.46, 0.57, 0.42], PAL.iron, metal),
      B([0.22, 0.045, 0.06], [-0.48, 0.65, 0.38], PAL.brass, metal),
    ],
  },
  {
    id: 'bath-tub', name: 'Bathtub', theme: 'essentials', kind: 'floor', size: [2, 1], height: 0.67, price: 85,
    desc: 'A simple enamel tub with a wide rim and brass taps.',
    parts: [
      B([1.76, 0.45, 0.78], [0, 0, 0], PAL.white, { ...ceramic, r: 0.12 }),
      B([1.54, 0.035, 0.56], [0, 0.445, 0], '#bbcbd0', ceramic),
      ...[-1, 1].map(z => B([1.77, 0.12, 0.12], [0, 0.45, z * 0.33], PAL.white, ceramic)),
      ...[-1, 1].map(x => B([0.14, 0.12, 0.6], [x * 0.81, 0.45, 0], PAL.white, ceramic)),
      ...[-0.17, 0.17].map(z => C([0.08, 0.1, 0.08], [0.82, 0.57, z], PAL.brass, metal)),
      B([0.18, 0.05, 0.065], [0.76, 0.62, 0], PAL.brass, metal),
    ],
  },
  {
    id: 'bath-toilet', name: 'Toilet', theme: 'essentials', kind: 'floor', size: [1, 1], height: 0.87, price: 45,
    desc: 'A porcelain toilet with a low cistern.',
    parts: [
      B([0.56, 0.68, 0.23], [0, 0.12, -0.28], PAL.white, ceramic),
      B([0.59, 0.07, 0.26], [0, 0.8, -0.28], PAL.cream, ceramic),
      C([0.12, 0.025, 0.07], [0, 0.845, -0.28], PAL.iron, metal),
      C([0.31, 0.3, 0.38], [0, 0, 0.12], PAL.white, ceramic),
      S([0.55, 0.29, 0.62], [0, 0.2, 0.12], PAL.white, ceramic),
      S([0.53, 0.075, 0.6], [0, 0.46, 0.12], PAL.cream, ceramic),
    ],
  },
  {
    id: 'bath-basin', name: 'Washbasin', theme: 'essentials', kind: 'floor', size: [1, 1], height: 1.02, price: 45,
    desc: 'A small pedestal basin with a brass tap.',
    parts: [
      C([0.29, 0.67, 0.3], [0, 0, -0.07], PAL.white, ceramic),
      S([0.67, 0.19, 0.59], [0, 0.64, 0], PAL.white, ceramic),
      S([0.5, 0.035, 0.4], [0, 0.81, 0.03], '#b6c9cf', ceramic),
      T([0.59, 0.065, 0.5], [0, 0.8, 0.02], PAL.white, ceramic),
      C([0.07, 0.19, 0.07], [0, 0.82, -0.22], PAL.brass, metal),
      B([0.06, 0.04, 0.16], [0, 0.98, -0.17], PAL.brass, metal),
    ],
  },
];
