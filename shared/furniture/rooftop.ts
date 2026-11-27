import type { FurnitureDef } from '../types';
import { B, C, K, S, T, PAL } from './parts';

// Fixed pieces of the Roof Terrace (shared/rooftop.ts). Like the Court's, they live in the
// 'fixtures' section: never sold, listed or owned. Each is modelled all the way round, and
// the tall ones report their real height so they fade when they stand in front of someone.

const BRICK = '#c9785c';
const SLATE = '#6f7480';

export const rooftopFurniture: FurnitureDef[] = [
  {
    id: 'water-tank', name: 'Water Tank', theme: 'fixtures', kind: 'floor', size: [2, 2], height: 3.05, price: null,
    desc: 'A round timber tank on iron legs. It hums a little when the taps run.',
    parts: [
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => C([0.1, 1.1, 0.1], [sx * 0.6, 0, sz * 0.6], PAL.iron))),
      B([1.5, 0.08, 1.5], [0, 1.1, 0], PAL.iron, { role: 'metal', r: 0.02 }),
      C([1.6, 1.4, 1.6], [0, 1.18, 0], PAL.oak, { role: 'wood', t: 'wood', seg: 16 }),
      ...[1.35, 1.9, 2.45].map((y) => C([1.64, 0.06, 1.64], [0, y, 0], PAL.iron, { role: 'metal', seg: 16 })),
      K([1.72, 0.45, 1.72], [0, 2.58, 0], SLATE, { role: 'hard', seg: 16 }),
      C([0.08, 0.9, 0.08], [0.78, 0.2, 0], PAL.iron, { role: 'metal' }),
    ],
  },
  {
    id: 'chimney-stack', name: 'Chimney Stack', theme: 'fixtures', kind: 'floor', size: [1, 1], height: 2.25, price: null,
    desc: 'Brick, with a pair of clay pots. Warm to lean on in winter.',
    parts: [
      B([0.8, 1.8, 0.62], [0, 0, 0], BRICK, { role: 'hard', t: 'band', c2: '#b9694f', r: 0.03 }),
      B([0.9, 0.1, 0.72], [0, 1.8, 0], PAL.stone, { role: 'hard', r: 0.02 }),
      ...[-0.2, 0.2].map((x) => C([0.2, 0.35, 0.2], [x, 1.9, 0], PAL.terracotta, { role: 'hard', taper: 0.85 })),
    ],
  },
  {
    id: 'roof-telescope', name: 'Brass Telescope', theme: 'fixtures', kind: 'floor', size: [1, 1], height: 1.6, price: null,
    desc: 'Pointed at the sky. On clear nights the queue for it is longer than the stars.',
    parts: [
      ...[0, 120, 240].map((yaw) => C([0.05, 0.95, 0.05], [Math.sin(yaw * Math.PI / 180) * 0.18, 0, Math.cos(yaw * Math.PI / 180) * 0.18], PAL.walnut, { role: 'wood', rot: [Math.cos(yaw * Math.PI / 180) * -12, 0, Math.sin(yaw * Math.PI / 180) * 12] })),
      S([0.12, 0.1, 0.12], [0, 0.92, 0], PAL.brass, { role: 'metal' }),
      C([0.13, 0.75, 0.13], [0, 0.95, 0], PAL.brass, { role: 'metal', taper: 0.7, rot: [55, 0, 0] }),
      // The eyepiece end is low at the back, the lens high at the front.
      C([0.16, 0.06, 0.16], [0, 1.48, 0.31], PAL.navy, { role: 'glass', rot: [55, 0, 0] }),
    ],
  },
  {
    id: 'string-light-post', name: 'Light Post', theme: 'fixtures', kind: 'floor', size: [1, 1], height: 2.4, light: true, price: null,
    desc: 'A painted pole hung with a ring of festoon bulbs.',
    parts: [
      C([0.3, 0.12, 0.3], [0, 0, 0], PAL.charcoal, { role: 'metal', taper: 0.8 }),
      C([0.07, 2.1, 0.07], [0, 0.1, 0], PAL.cream, { role: 'wood' }),
      S([0.1, 0.1, 0.1], [0, 2.2, 0], PAL.brass, { role: 'metal' }),
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return S([0.1, 0.13, 0.1], [Math.cos(a) * 0.32, 1.9 + (i % 2) * 0.06, Math.sin(a) * 0.32], PAL.glow, { role: 'glass', t: 'glow' });
      }),
      T([0.66, 0.02, 0.66], [0, 2.0, 0], PAL.charcoal, { role: 'metal' }),
    ],
  },
];
