import type { FurnitureDef } from '../types';
import { B, C, K, S, PAL, rad } from './parts';

// More trees and bushes. The trees are fixtures for the shared outdoor spaces (never sold);
// the bushes are on the Greenhouse shelf, so owners can set them on a balcony or indoors.
// Everything that grows is `role: 'natural'`, and leaf parts are `t: 'leaf'`, so they stay
// rounded, sway in the wind and turn with the seasons outdoors: a lot on `deciduous`
// plants, a little on evergreens (see shared/seasons.ts). Tall trees report their real
// height so they fade when they stand in front of someone.

const BIRCH_BARK = '#efeae2';

export const treeFurniture: FurnitureDef[] = [
  {
    id: 'silver-birch', name: 'Silver Birch', theme: 'fixtures', kind: 'floor', size: [1, 1], height: 3.5, price: null, deciduous: true,
    desc: 'Papery white bark and a light, airy crown that goes gold in autumn.',
    parts: [
      C([0.18, 2.3, 0.18], [0, 0, 0], BIRCH_BARK, { t: 'band', c2: '#3f3a36', taper: 0.75, role: 'natural' }),
      ...[40, 200, 310].map((a) => C([0.05, 0.6, 0.05], [Math.sin(rad(a)) * 0.12, 1.55, Math.cos(rad(a)) * 0.12], BIRCH_BARK, { rot: [-38, a, 0], role: 'natural' })),
      S([1.25, 0.95, 1.25], [0, 1.95, 0], '#9cc46a', { t: 'leaf', role: 'natural' }),
      S([0.85, 0.75, 0.85], [0.32, 2.5, -0.2], '#b2d07a', { t: 'leaf', role: 'natural' }),
      S([0.8, 0.7, 0.8], [-0.34, 2.42, 0.26], '#8fbb62', { t: 'leaf', role: 'natural' }),
      S([0.6, 0.55, 0.6], [0, 2.95, 0], '#a6c873', { t: 'leaf', role: 'natural' }),
    ],
  },
  {
    id: 'scots-pine', name: 'Scots Pine', theme: 'fixtures', kind: 'floor', size: [1, 1], height: 3.6, price: null,
    desc: 'Evergreen, with rusty bark and tiers of needles that hold the snow.',
    parts: [
      C([0.24, 1.3, 0.24], [0, 0, 0], '#9a5a3c', { t: 'wood', taper: 0.7, role: 'natural' }),
      K([1.7, 0.9, 1.7], [0, 0.95, 0], '#4f7a4a', { t: 'leaf', seg: 10, role: 'natural' }),
      K([1.3, 0.85, 1.3], [0, 1.55, 0], '#5a8752', { t: 'leaf', seg: 10, role: 'natural' }),
      K([0.92, 0.8, 0.92], [0, 2.15, 0], '#4f7a4a', { t: 'leaf', seg: 9, role: 'natural' }),
      K([0.52, 0.75, 0.52], [0, 2.8, 0], '#5a8752', { t: 'leaf', seg: 8, role: 'natural' }),
    ],
  },
  {
    id: 'bramble-bush', name: 'Bramble', theme: 'fixtures', kind: 'floor', size: [1, 1], height: 0.8, price: null, deciduous: true,
    desc: 'A tangle of blackberries. Mind the thorns; mind the wasps in August.',
    parts: [
      ...[[0, 0.3, 0, 0.75], [0.22, 0.38, 0.12, 0.5], [-0.2, 0.36, -0.1, 0.52], [0.05, 0.5, -0.18, 0.45]].map(([x, y, z, s]) =>
        S([s, s * 0.75, s], [x, y - s * 0.35, z], '#6c9a52', { t: 'leaf', role: 'natural' })),
      ...[[0.3, 0.42, 0.2], [-0.28, 0.4, 0.18], [0.1, 0.62, 0.26], [-0.12, 0.6, -0.3], [0.32, 0.5, -0.12], [-0.05, 0.7, 0.05]].map(([x, y, z]) =>
        S([0.07, 0.07, 0.07], [x, y, z], '#3b2440', { role: 'natural' })),
      ...[[0.18, 0.66, -0.04], [-0.3, 0.52, -0.12]].map(([x, y, z]) => S([0.06, 0.03, 0.06], [x, y, z], PAL.white, { role: 'natural' })),
    ],
  },
  // ---------------------------------------------------------------- Greenhouse shelf bushes
  {
    id: 'box-bush', name: 'Box Topiary', theme: 'garden', kind: 'floor', size: [1, 1], height: 0.95, price: 55,
    desc: 'A neat ball of box in a painted planter. Evergreen, and very patient.',
    parts: [
      B([0.5, 0.36, 0.5], [0, 0, 0], PAL.sage, { role: 'wood', r: 0.03 }),
      B([0.56, 0.05, 0.56], [0, 0.34, 0], PAL.cream, { role: 'wood', r: 0.02 }),
      S([0.6, 0.58, 0.6], [0, 0.37, 0], '#4f7f45', { t: 'leaf', role: 'natural' }),
    ],
  },
  {
    id: 'holly-bush', name: 'Holly Bush', theme: 'garden', kind: 'floor', size: [1, 1], height: 1.15, price: 60,
    desc: 'Glossy, prickly and bright with red berries all winter.',
    parts: [
      C([0.46, 0.34, 0.46], [0, 0, 0], PAL.terracotta, { role: 'hard', taper: 1.15 }),
      ...[[0, 0.32, 0, 0.62], [0.16, 0.6, 0.08, 0.44], [-0.15, 0.62, -0.06, 0.44], [0.02, 0.82, 0.02, 0.32]].map(([x, y, z, s]) =>
        S([s, s * 0.85, s], [x, y, z], '#2f5e3a', { t: 'leaf', role: 'natural' })),
      ...[[0.22, 0.72, 0.18], [-0.2, 0.78, 0.16], [0.08, 0.98, 0.12], [0.26, 0.56, -0.12], [-0.24, 0.6, -0.14], [-0.04, 0.88, -0.2]].map(([x, y, z]) =>
        S([0.06, 0.06, 0.06], [x, y, z], '#c8323a', { role: 'natural' })),
    ],
  },
  {
    id: 'hydrangea', name: 'Hydrangea', theme: 'garden', kind: 'floor', size: [1, 1], height: 0.95, price: 65, deciduous: true,
    desc: 'Big mophead blooms in blue and pink. Outdoors it drops its leaves for winter.',
    parts: [
      C([0.5, 0.36, 0.5], [0, 0, 0], PAL.stone, { role: 'hard', taper: 1.15 }),
      S([0.66, 0.4, 0.66], [0, 0.32, 0], '#6f9e58', { t: 'leaf', role: 'natural' }),
      ...[[0.16, 0.6, 0.1, '#8fb3e6'], [-0.17, 0.6, 0.08, '#c8a4dc'], [0.02, 0.66, -0.17, '#9fc0ec'], [0.04, 0.74, 0.06, '#e3a9c4']].map(([x, y, z, c]) =>
        S([0.26, 0.22, 0.26], [x as number, y as number, z as number], c as string, { role: 'natural' })),
    ],
  },
];
