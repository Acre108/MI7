import type { FurnitureDef, MaterialDef } from '../types';
import { B, C, S, K, T, PAL, books, quiz, setBonus } from './parts';

export const cabinFurniture: FurnitureDef[] = [
  {
    id: 'log-stool', name: 'Log Stool', theme: 'cabin', kind: 'floor', size: [1, 1], height: 0.46, seat: 0.46, price: 40,
    desc: 'A sawn round of pine. Sturdy, honest, slightly sappy.',
    parts: [C([0.62, 0.42, 0.62], [0, 0, 0], PAL.oak, { role: 'wood', t: 'wood', r: 0.06 }), C([0.56, 0.04, 0.56], [0, 0.42, 0], PAL.pine, { role: 'wood', t: 'wood' })],
  },
  {
    id: 'plaid-armchair', name: 'Plaid Armchair', theme: 'cabin', kind: 'floor', size: [1, 1], height: 0.97, seat: 0.5, price: 120,
    desc: 'Deep, square and upholstered in a red-and-cream check.',
    parts: [
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => C([0.1, 0.08, 0.1], [sx * 0.34, 0, sz * 0.32], PAL.walnut, { role: 'wood' }))),
      B([0.9, 0.4, 0.84], [0, 0.06, 0.02], PAL.tomato, { role: 'fabric', t: 'plaid', c2: PAL.cream, r: 0.12 }),
      B([0.6, 0.14, 0.62], [0, 0.42, 0.08], PAL.cream, { role: 'fabric', t: 'fabric', r: 0.07 }),
      B([0.9, 0.55, 0.24], [0, 0.42, -0.3], PAL.tomato, { role: 'fabric', t: 'plaid', c2: PAL.cream, r: 0.11 }),
      B([0.19, 0.3, 0.8], [-0.355, 0.44, 0.03], PAL.tomato, { role: 'fabric', t: 'plaid', c2: PAL.cream, r: 0.09 }),
      B([0.19, 0.3, 0.8], [0.355, 0.44, 0.03], PAL.tomato, { role: 'fabric', t: 'plaid', c2: PAL.cream, r: 0.09 }),
    ],
  },
  {
    id: 'quilted-bed', name: 'Quilted Bed', theme: 'cabin', kind: 'floor', size: [2, 3], height: 1.15, seat: 0.6, price: 220,
    desc: 'A honey-pine bed with a patchwork quilt and two plump pillows.',
    parts: [
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => C([0.14, 0.1, 0.14], [sx * 0.84, 0, sz * 1.34], PAL.walnut, { role: 'wood' }))),
      B([1.9, 0.32, 2.88], [0, 0.08, 0], PAL.honey, { role: 'wood', t: 'wood', r: 0.1 }),
      B([1.76, 0.2, 2.72], [0, 0.38, 0.06], PAL.white, { role: 'fabric', t: 'fabric', r: 0.1 }),
      B([1.84, 0.1, 1.85], [0, 0.52, 0.5], PAL.sky, { role: 'fabric', t: 'plaid', c2: PAL.white, r: 0.05 }),
      B([0.72, 0.18, 0.46], [-0.44, 0.56, -1.02], PAL.cream, { role: 'fabric', t: 'fabric', r: 0.09 }),
      B([0.72, 0.18, 0.46], [0.44, 0.56, -1.02], PAL.cream, { role: 'fabric', t: 'fabric', r: 0.09 }),
      B([1.95, 1.0, 0.18], [0, 0.08, -1.4], PAL.honey, { role: 'wood', t: 'wood', r: 0.09 }),
      B([2.04, 0.1, 0.26], [0, 1.05, -1.4], PAL.walnut, { role: 'wood', t: 'wood', r: 0.05 }),
    ],
  },
  {
    id: 'stump-table', name: 'Stump Side Table', theme: 'cabin', kind: 'floor', size: [1, 1], height: 0.56, surface: 0.56, table: true, price: 55,
    desc: 'A tree stump with ambitions. Good for a lamp or a mug.',
    parts: [C([0.7, 0.48, 0.7], [0, 0, 0], PAL.oak, { role: 'wood', t: 'wood', taper: 0.88, r: 0.04 }), C([0.8, 0.08, 0.8], [0, 0.48, 0], PAL.pine, { role: 'wood', t: 'wood', r: 0.04 })],
  },
  {
    id: 'log-bookcase', name: 'Log Bookcase', theme: 'cabin', kind: 'floor', size: [2, 1], height: 1.92, price: 150,
    desc: 'Four honey-pine shelves of well-thumbed paperbacks.',
    parts: [
      B([1.86, 1.84, 0.1], [0, 0.04, -0.37], PAL.honey, { role: 'wood', t: 'wood', r: 0.03 }),
      B([0.12, 1.86, 0.82], [-0.89, 0.02, 0], PAL.honey, { role: 'wood', t: 'wood', r: 0.05 }),
      B([0.12, 1.86, 0.82], [0.89, 0.02, 0], PAL.honey, { role: 'wood', t: 'wood', r: 0.05 }),
      ...[0.02, 0.62, 1.2].map((y) => B([1.8, 0.08, 0.78], [0, y, 0], PAL.honey, { role: 'wood', t: 'wood', r: 0.03 })),
      B([1.96, 0.1, 0.86], [0, 1.82, 0], PAL.walnut, { role: 'wood', t: 'wood', r: 0.04 }),
      ...books(0.1, -0.82, 0.82, -0.05, 3), ...books(0.7, -0.82, 0.82, -0.05, 11), ...books(1.28, -0.82, 0.3, -0.05, 27),
      S([0.18, 0.22, 0.18], [0.55, 1.28, -0.02], PAL.sage),
    ],
  },
  {
    id: 'knit-rug', name: 'Knitted Rug', theme: 'cabin', kind: 'floor', size: [2, 3], height: 0.05, rug: true, price: 80,
    desc: 'Chunky cable-knit in toasted apricot. Warm underfoot.',
    parts: [B([1.94, 0.03, 2.94], [0, 0, 0], PAL.clay, { role: 'fabric', r: 0.015 }), B([1.84, 0.045, 2.84], [0, 0, 0], PAL.peach, { role: 'fabric', t: 'knit', r: 0.02 })],
  },
  {
    id: 'brass-lantern', name: 'Brass Lantern', theme: 'cabin', kind: 'floor', size: [1, 1], height: 0.46, small: true, light: true, price: 45,
    desc: 'A little brass lantern with a candle-warm glow.',
    parts: [
      C([0.3, 0.05, 0.3], [0, 0, 0], PAL.brass, { role: 'metal' }),
      C([0.22, 0.24, 0.22], [0, 0.05, 0], PAL.glow, { role: 'glass', t: 'glow' }),
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => B([0.035, 0.24, 0.035], [sx * 0.11, 0.05, sz * 0.11], PAL.iron, { role: 'metal', r: 0.01 }))),
      K([0.36, 0.13, 0.36], [0, 0.29, 0], PAL.brass, { role: 'metal', seg: 4, rot: [0, 45, 0] }),
      T([0.11, 0.028, 0.11], [0, 0.41, 0], PAL.brass, { role: 'metal', rot: [90, 0, 0] }),
    ],
  },
  {
    id: 'cabin-window', name: 'Cabin Window', theme: 'fixtures', kind: 'wall', size: [2, 3], height: 1.5, light: true, price: null, boughtBack: 110,
    window: { view: 'woods', panes: [2, 2] },
    desc: 'Four panes onto the pine woods, in a chunky pine frame. Lets the daylight in.',
    parts: [
      B([1.7, 1.38, 0.12], [0, 0.06, 0.0], PAL.honey, { role: 'wood', t: 'wood', r: 0.05 }),
      B([1.44, 1.12, 0.04], [0, 0.19, 0.05], PAL.daylight, { role: 'glass', t: 'glow' }),
      B([0.07, 1.12, 0.06], [0, 0.19, 0.08], PAL.honey, { role: 'wood', r: 0.02 }),
      B([1.44, 0.07, 0.06], [0, 0.72, 0.08], PAL.honey, { role: 'wood', r: 0.02 }),
      B([1.86, 0.1, 0.28], [0, 0.0, 0.06], PAL.walnut, { role: 'wood', t: 'wood', r: 0.04 }),
    ],
  },
  {
    id: 'wood-stove', name: 'Pot-bellied Stove', theme: 'cabin', kind: 'floor', size: [1, 1], height: 2.35, light: true, price: null,
    source: quiz('general', 'Perfect score in the Pub Quiz'),
    desc: 'Crackles companionably. Earned by acing the Pub Quiz.',
    parts: [
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => C([0.08, 0.12, 0.08], [sx * 0.22, 0, sz * 0.2], PAL.charcoal, { role: 'metal' }))),
      B([0.66, 0.62, 0.6], [0, 0.1, -0.02], PAL.charcoal, { role: 'metal', r: 0.15 }),
      B([0.34, 0.24, 0.04], [0, 0.26, 0.27], PAL.glow, { role: 'glass', t: 'glow', r: 0.05 }),
      B([0.72, 0.06, 0.66], [0, 0.72, -0.02], PAL.iron, { role: 'metal', r: 0.03 }),
      C([0.18, 1.48, 0.18], [0, 0.78, -0.12], PAL.iron, { role: 'metal' }),
      C([0.25, 0.08, 0.25], [0, 2.24, -0.12], PAL.iron, { role: 'metal' }),
    ],
  },
  {
    id: 'long-clock', name: 'Long-case Clock', theme: 'cabin', kind: 'floor', size: [1, 1], height: 2.1, price: null,
    source: setBonus('cabin', 'Complete the Cosy Cabin set'),
    desc: 'Tocks, rather than ticks. A reward for completing the Cosy Cabin set.',
    parts: [
      B([0.56, 0.25, 0.44], [0, 0, -0.14], PAL.walnut, { role: 'wood', t: 'wood', r: 0.05 }),
      B([0.42, 1.2, 0.34], [0, 0.25, -0.14], PAL.honey, { role: 'wood', t: 'wood', r: 0.05 }),
      B([0.2, 0.62, 0.03], [0, 0.44, 0.03], PAL.cream, { role: 'hard', r: 0.02 }),
      C([0.13, 0.025, 0.13], [0, 0.55, 0.05], PAL.brass, { role: 'metal', rot: [90, 0, 0] }),
      B([0.58, 0.56, 0.46], [0, 1.44, -0.14], PAL.walnut, { role: 'wood', t: 'wood', r: 0.08 }),
      C([0.38, 0.04, 0.38], [0, 1.7, 0.09], PAL.cream, { role: 'hard', rot: [90, 0, 0] }),
      B([0.025, 0.14, 0.02], [0, 1.72, 0.12], PAL.charcoal, { role: 'hard', r: 0.008 }),
      B([0.1, 0.025, 0.02], [0.045, 1.71, 0.12], PAL.charcoal, { role: 'hard', r: 0.008 }),
      B([0.64, 0.1, 0.5], [0, 1.99, -0.14], PAL.honey, { role: 'wood', t: 'wood', r: 0.04 }),
    ],
  },
  {
    id: 'spindle-chair', name: 'Spindle Chair', theme: 'cabin', kind: 'floor', size: [1, 1],
    height: 0.98, seat: 0.46, price: 65, desc: 'A honey-pine kitchen chair with a curved green back rail.',
    parts: [
      ...[-0.24, 0.24].flatMap((x) => [-0.22, 0.22].map((z) => C([0.08, 0.37, 0.08], [x, 0, z], PAL.pine, { role: 'wood', t: 'wood' }))),
      B([0.67, 0.09, 0.63], [0, 0.37, 0], PAL.honey, { role: 'wood', t: 'wood', r: 0.04 }),
      ...[-0.24, -0.12, 0, 0.12, 0.24].map((x) => C([0.045, 0.44, 0.045], [x, 0.46, -0.23], PAL.sage, { role: 'wood' })),
      B([0.65, 0.1, 0.09], [0, 0.88, -0.23], PAL.sage, { role: 'wood', r: 0.04 }),
    ],
  },
];

export const cabinMaterials: MaterialDef[] = [
  { id: 'oak-planks', name: 'Honey Oak Planks', surface: 'floor', theme: 'cabin', price: 0, pattern: 'planks', colors: ['#dcab78', '#d3a06c', '#e3b685'] },
  { id: 'log-wall', name: 'Log Wall', surface: 'wall', theme: 'cabin', price: 120, pattern: 'logs', colors: ['#d39b67', '#bf8656', '#e0ae7c'] },
  { id: 'tartan-paper', name: 'Tartan Paper', surface: 'wall', theme: 'cabin', price: 100, pattern: 'tartan', colors: ['#e7c9a8', '#c97b6a', '#9fb28f'] },
];
