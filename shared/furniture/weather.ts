import type { FurnitureDef } from '../types';
import { B, C, K, S, T, PAL } from './parts';

// Weather pieces: sold only in their season (see `seasons`), kept all year once bought.
// Clear glass is any `role: 'glass'` part without the glow texture.

const COPPER = '#c98756';
const VERDIGRIS = '#8fbfae';

export const weatherFurniture: FurnitureDef[] = [
  {
    id: 'rain-chain', name: 'Rain Chain', theme: 'weather', kind: 'wall', size: [1, 3], height: 1.5, price: 60, seasons: ['spring', 'autumn'],
    desc: 'Copper cups that pass the rain down from one to the next. Sold in the wet seasons.',
    parts: [
      B([0.34, 0.06, 0.22], [0, 1.4, 0.11], VERDIGRIS, { role: 'metal', r: 0.02 }),
      C([0.14, 0.05, 0.14], [0, 1.35, 0.15], VERDIGRIS, { role: 'metal', taper: 0.7 }),
      // Small cups with a visible link between each, so it reads as a chain, not a stack.
      ...[0, 1, 2, 3, 4, 5].flatMap((i) => {
        const y = 1.1 - i * 0.2;
        return [
          T([0.06, 0.014, 0.06], [0, y + 0.115, 0.15], '#a8673f', { role: 'metal', rot: [90, 0, 0] }),
          C([0.11, 0.085, 0.11], [0, y, 0.15], COPPER, { role: 'metal', taper: 1.5, r: 0.01 }),
        ];
      }),
      S([0.04, 0.06, 0.04], [0, 0.0, 0.15], PAL.sky, { role: 'glass' }),
    ],
  },
  {
    id: 'snow-globe', name: 'Snow Globe', theme: 'weather', kind: 'floor', size: [1, 1], height: 0.34, small: true, price: 45, seasons: ['winter'],
    desc: 'A tiny cottage and a fir tree in a permanent flurry. Sold in winter.',
    parts: [
      C([0.28, 0.09, 0.28], [0, 0, 0], PAL.walnut, { role: 'wood', t: 'wood', taper: 0.86 }),
      C([0.22, 0.02, 0.22], [0, 0.09, 0], PAL.brass, { role: 'metal' }),
      // The scene is a model, so the little tree is painted wood, not a plant.
      S([0.2, 0.05, 0.2], [0, 0.09, 0], PAL.white, { role: 'hard' }),
      B([0.07, 0.055, 0.06], [-0.03, 0.115, 0.01], PAL.coral, { role: 'wood', r: 0.008 }),
      K([0.09, 0.04, 0.075], [-0.03, 0.17, 0.01], PAL.white, { role: 'wood', seg: 4, rot: [0, 45, 0] }),
      K([0.06, 0.1, 0.06], [0.055, 0.11, -0.02], PAL.fern, { role: 'wood', seg: 6 }),
      ...[[-0.06, 0.2, 0.04], [0.04, 0.24, 0.05], [0.0, 0.27, -0.05], [0.07, 0.19, 0.03], [-0.05, 0.25, -0.04]].map(([x, y, z]) =>
        S([0.014, 0.014, 0.014], [x, y, z], PAL.white, { role: 'hard' })),
      S([0.25, 0.25, 0.25], [0, 0.085, 0], '#eaf5fb', { role: 'glass' }),
    ],
  },
  {
    id: 'balcony-parasol', name: 'Balcony Parasol Table', theme: 'weather', kind: 'floor', size: [1, 1], height: 2.15, surface: 0.66, table: true, canopy: [3, 3],
    price: 85, seasons: ['spring', 'summer'],
    desc: 'A little round table under a sage parasol, sized for a balcony. Outdoors it keeps the rain off the tiles around it. Sold in spring and summer.',
    parts: [
      C([0.34, 0.05, 0.34], [0, 0, 0], PAL.iron, { role: 'metal' }),
      C([0.05, 0.6, 0.05], [0, 0.04, 0], PAL.iron, { role: 'metal' }),
      C([0.62, 0.04, 0.62], [0, 0.62, 0], PAL.cream, { role: 'hard', r: 0.02 }),
      C([0.04, 1.3, 0.04], [0, 0.66, 0], PAL.oak, { role: 'wood' }),
      K([2.2, 0.42, 2.2], [0, 1.66, 0], PAL.sage, { role: 'fabric', seg: 8, t: 'stripe', c2: PAL.cream }),
      S([0.09, 0.09, 0.09], [0, 2.06, 0], PAL.oak, { role: 'wood' }),
    ],
  },
  {
    id: 'sun-catcher', name: 'Sun Catcher', theme: 'weather', kind: 'wall', size: [1, 2], height: 1.0, price: 55, seasons: ['summer'],
    desc: 'A brass ring of coloured glass that throws little suns about. Sold in summer.',
    parts: [
      // A ring centred at y 0.35 (rotated parts sit by their unrotated height, so the
      // ring's `at` is its centre less half its thickness). The coloured glass catches the
      // light, so it glows.
      C([0.05, 0.05, 0.05], [0, 0.87, 0.02], PAL.brass, { role: 'metal', rot: [90, 0, 0] }),
      C([0.008, 0.29, 0.008], [0, 0.57, 0.08], PAL.linen, { role: 'fabric' }),
      T([0.46, 0.035, 0.46], [0, 0.35 - 0.0175, 0.08], PAL.brass, { role: 'metal', rot: [90, 0, 0] }),
      C([0.12, 0.02, 0.12], [0, 0.34, 0.08], PAL.butter, { role: 'glass', t: 'glow', rot: [90, 0, 0] }),
      ...[PAL.coral, PAL.sky, PAL.mint, PAL.lilac, PAL.peach, PAL.leaf].map((c, i) => {
        const a = (i / 6) * Math.PI * 2;
        return C([0.11, 0.02, 0.11], [Math.cos(a) * 0.125, 0.34 + Math.sin(a) * 0.125, 0.08], c, { role: 'glass', t: 'glow', rot: [90, 0, 0] });
      }),
      K([0.06, 0.1, 0.06], [0, 0.01, 0.08], '#f4eefb', { role: 'glass', seg: 6, rot: [180, 0, 0] }),
    ],
  },
];
