import type { FurnitureDef, MaterialDef } from '../types';
import { B, C, S, K, T, PAL, rad, game, setBonus } from './parts';

export const seasideFurniture: FurnitureDef[] = [
  {
    id: 'deckchair', name: 'Striped Deckchair', theme: 'seaside', kind: 'floor', size: [1, 2], height: 0.95, seat: 0.38, price: 90,
    desc: 'Coral-and-white canvas on a driftwood frame. Smells faintly of suncream.',
    parts: [
      ...[-1, 1].flatMap((sx) => [
        B([0.07, 0.42, 0.07], [sx * 0.41, 0, 0.7], PAL.drift, { role: 'wood', r: 0.02, t: 'wood' }),
        B([0.07, 1.0, 0.07], [sx * 0.41, 0, -0.5], PAL.drift, { role: 'wood', r: 0.02, t: 'wood', rot: [-28, 0, 0] }),
        B([0.06, 0.06, 1.25], [sx * 0.41, 0.3, 0.12], PAL.drift, { role: 'wood', r: 0.02, t: 'wood' }),
      ]),
      B([0.74, 0.07, 0.95], [0, 0.32, 0.3], PAL.coral, { role: 'fabric', t: 'stripe', c2: PAL.white, r: 0.03, rot: [-8, 0, 0] }),
      B([0.74, 0.07, 0.85], [0, 0.6, -0.42], PAL.coral, { role: 'fabric', t: 'stripe', c2: PAL.white, r: 0.03, rot: [58, 0, 0] }),
    ],
  },
  {
    id: 'driftwood-bench', name: 'Driftwood Bench', theme: 'seaside', kind: 'floor', size: [2, 1], height: 0.9, seat: 0.46, price: 110,
    desc: 'Sea-smoothed planks with a striped seat pad.',
    parts: [
      B([0.18, 0.34, 0.54], [-0.74, 0, 0.04], PAL.drift, { role: 'wood', t: 'wood', r: 0.05 }),
      B([0.18, 0.34, 0.54], [0.74, 0, 0.04], PAL.drift, { role: 'wood', t: 'wood', r: 0.05 }),
      B([1.86, 0.14, 0.64], [0, 0.32, 0.04], PAL.drift, { role: 'wood', t: 'wood', r: 0.07 }),
      B([1.86, 0.4, 0.13], [0, 0.48, -0.3], PAL.drift, { role: 'wood', t: 'wood', r: 0.06 }),
      B([1.6, 0.08, 0.5], [0, 0.46, 0.07], PAL.sky, { role: 'fabric', t: 'stripe', c2: PAL.white, r: 0.04 }),
    ],
  },
  {
    id: 'hut-dresser', name: 'Beach Hut Dresser', theme: 'seaside', kind: 'floor', size: [1, 1], height: 0.9, surface: 0.9, price: 130,
    desc: 'Painted in beach-hut stripes, with room on top for treasures.',
    parts: [
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => C([0.08, 0.1, 0.08], [sx * 0.3, 0, sz * 0.25], PAL.white))),
      B([0.8, 0.76, 0.66], [0, 0.08, -0.04], PAL.sky, { role: 'fabric', t: 'stripe', c2: PAL.white, r: 0.08 }),
      B([0.64, 0.26, 0.04], [0, 0.17, 0.29], PAL.white, { role: 'wood', r: 0.03 }),
      B([0.64, 0.26, 0.04], [0, 0.49, 0.29], PAL.white, { role: 'wood', r: 0.03 }),
      S([0.07, 0.07, 0.07], [0, 0.265, 0.31], PAL.brass, { role: 'metal' }),
      S([0.07, 0.07, 0.07], [0, 0.585, 0.31], PAL.brass, { role: 'metal' }),
      B([0.86, 0.06, 0.72], [0, 0.84, -0.04], PAL.white, { role: 'wood', r: 0.03 }),
    ],
  },
  {
    id: 'shell-lamp', name: 'Shell Lamp', theme: 'seaside', kind: 'floor', size: [1, 1], height: 0.52, small: true, light: true, price: 50,
    desc: 'A scallop-shell shade on a sandy pebble base.',
    parts: [
      S([0.3, 0.16, 0.3], [0, 0, 0], PAL.sand, { role: 'hard' }),
      C([0.05, 0.14, 0.05], [0, 0.13, 0], PAL.brass, { role: 'metal' }),
      S([0.36, 0.26, 0.36], [0, 0.24, 0], '#ffe3d2', { role: 'glass', t: 'glow' }),
      T([0.34, 0.03, 0.34], [0, 0.34, 0], PAL.blush, { role: 'hard' }),
    ],
  },
  {
    id: 'rope-rug', name: 'Rope Rug', theme: 'seaside', kind: 'floor', size: [2, 2], height: 0.05, rug: true, price: 75,
    desc: 'A big round coil of soft jute rope.',
    parts: [
      C([1.9, 0.035, 1.9], [0, 0, 0], PAL.sand, { role: 'fabric', t: 'weave', seg: 40, r: 0.01 }),
      T([1.62, 0.05, 1.62], [0, 0.0, 0], '#d9bd8c', { role: 'fabric', seg: 40 }),
      C([0.9, 0.045, 0.9], [0, 0, 0], '#f1dcb3', { role: 'fabric', t: 'weave', seg: 32, r: 0.01 }),
    ],
  },
  {
    id: 'sandcastle', name: 'Sandcastle', theme: 'seaside', kind: 'floor', size: [1, 1], height: 1.0, price: 60,
    desc: 'Built to last, which for a sandcastle is quite a claim.',
    parts: [
      B([0.82, 0.22, 0.82], [0, 0, 0], PAL.sand, { role: 'hard', r: 0.1 }),
      ...[-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => [
        C([0.26, 0.38, 0.26], [sx * 0.24, 0.2, sz * 0.24], PAL.sand, { role: 'hard', r: 0.04 }),
        K([0.3, 0.16, 0.3], [sx * 0.24, 0.58, sz * 0.24], PAL.coral, { role: 'hard', seg: 12 }),
      ])),
      C([0.36, 0.56, 0.36], [0, 0.2, 0], PAL.sand, { role: 'hard', r: 0.04 }),
      B([0.025, 0.24, 0.025], [0, 0.76, 0], PAL.iron, { role: 'metal', r: 0.008 }),
      B([0.16, 0.09, 0.02], [0.08, 0.89, 0], PAL.sea, { role: 'hard', r: 0.01 }),
    ],
  },
  {
    id: 'lifebuoy', name: 'Lifebuoy', theme: 'seaside', kind: 'wall', size: [1, 2], height: 1.0, price: 55,
    desc: 'Coral and white, just in case the rug gets choppy.',
    parts: [T([0.82, 0.2, 0.82], [0, 0.4, 0.12], PAL.coral, { role: 'fabric', rot: [90, 0, 0], t: 'stripe', c2: PAL.white, seg: 28 })],
  },
  {
    id: 'porthole', name: 'Porthole Window', theme: 'fixtures', kind: 'wall', size: [2, 3], height: 1.5, light: true, price: null, boughtBack: 120,
    window: { view: 'sea', panes: [1, 1] },
    desc: 'A brass-rimmed round window. The view is always a calm sea.',
    parts: [
      C([1.06, 0.04, 1.06], [0, 0.73, 0.03], PAL.daylight, { role: 'glass', rot: [90, 0, 0], t: 'glow', seg: 32 }),
      T([1.22, 0.17, 1.22], [0, 0.665, 0.07], PAL.brass, { role: 'metal', rot: [90, 0, 0], seg: 32 }),
      ...[0, 90, 180, 270].map((a) => S([0.07, 0.07, 0.07], [Math.cos(rad(a)) * 0.61, 0.715 + Math.sin(rad(a)) * 0.61, 0.15], PAL.iron, { role: 'metal' })),
    ],
  },
  {
    id: 'sailboat', name: 'Model Sailboat', theme: 'seaside', kind: 'floor', size: [1, 1], height: 0.62, small: true, price: null,
    source: game('memory', 'Finish Tide Pool Pairs in 12 moves or fewer'),
    desc: 'A tiny sloop on a walnut stand. Won at Tide Pool Pairs.',
    parts: [
      B([0.32, 0.04, 0.12], [0, 0, 0], PAL.walnut, { role: 'wood', r: 0.015 }),
      C([0.03, 0.12, 0.03], [0, 0.04, 0], PAL.brass, { role: 'metal' }),
      B([0.44, 0.1, 0.15], [0, 0.14, 0], PAL.navy, { role: 'wood', r: 0.05 }),
      C([0.025, 0.42, 0.025], [0.02, 0.22, 0], PAL.drift, { role: 'wood' }),
      B([0.2, 0.32, 0.012], [-0.09, 0.27, 0], PAL.white, { role: 'fabric', r: 0.005 }),
      B([0.11, 0.22, 0.012], [0.11, 0.27, 0], PAL.coral, { role: 'fabric', r: 0.005 }),
    ],
  },
  {
    id: 'lighthouse-lamp', name: 'Lighthouse Lamp', theme: 'seaside', kind: 'floor', size: [1, 1], height: 2.05, light: true, price: null,
    source: setBonus('seaside', 'Complete the Seaside set'),
    desc: 'Guides visitors safely to the sofa. A reward for completing the Seaside set.',
    parts: [
      C([0.62, 0.12, 0.62], [0, 0, 0], PAL.stone, { role: 'hard', r: 0.04 }),
      C([0.52, 1.3, 0.52], [0, 0.12, 0], PAL.white, { role: 'hard', t: 'band', c2: PAL.coral, taper: 0.7, seg: 24 }),
      C([0.5, 0.06, 0.5], [0, 1.42, 0], PAL.iron, { role: 'metal' }),
      C([0.3, 0.3, 0.3], [0, 1.48, 0], PAL.glow, { role: 'glass', t: 'glow' }),
      K([0.42, 0.28, 0.42], [0, 1.78, 0], PAL.coral, { role: 'hard', seg: 16 }),
    ],
  },
];

export const seasideMaterials: MaterialDef[] = [
  { id: 'sandstone-tile', name: 'Sandstone Tile', surface: 'floor', theme: 'seaside', price: 90, pattern: 'tile', colors: ['#ecd9b6', '#e3cba2', '#f2e3c6'] },
  { id: 'driftwood-boards', name: 'Driftwood Boards', surface: 'floor', theme: 'seaside', price: 110, pattern: 'planks', colors: ['#dad2c4', '#d0c7b7', '#e4dccf'] },
  { id: 'hut-stripes', name: 'Beach Hut Stripes', surface: 'wall', theme: 'seaside', price: 90, pattern: 'stripes', colors: ['#f7f1e6', '#a9d0ea'] },
  { id: 'seafoam-check', name: 'Seafoam Checkerboard', surface: 'floor', theme: 'seaside', price: 75, pattern: 'checker', colors: ['#a8d7c9', '#fff1d6'] },
];
