import type { FurnitureDef } from '../types';
import { B, C, S, T, PAL, fronds, rad, quiz, setBonus } from './parts';

export const gardenFurniture: FurnitureDef[] = [
  {
    id: 'potted-fern', name: 'Potted Fern', theme: 'garden', kind: 'floor', size: [1, 1], height: 0.95, price: 45,
    desc: 'A Boston fern in a terracotta pot. Forgives the occasional missed watering.',
    parts: [
      C([0.46, 0.38, 0.46], [0, 0, 0], PAL.terracotta, { taper: 1.2 }),
      C([0.62, 0.08, 0.62], [0, 0.36, 0], PAL.clay, { r: 0.03 }),
      C([0.52, 0.02, 0.52], [0, 0.43, 0], PAL.bark),
      ...fronds(7, 0.42, 0.2, [0.2, 0.07, 0.62], PAL.leaf, -30),
      ...fronds(5, 0.5, 0.1, [0.16, 0.07, 0.48], PAL.moss, -55, 30),
    ],
  },
  {
    id: 'monstera', name: 'Monstera', theme: 'garden', kind: 'floor', size: [1, 1], height: 1.45, price: 85,
    desc: 'Big, glossy, slightly dramatic leaves.',
    parts: [
      C([0.5, 0.46, 0.5], [0, 0, 0], PAL.cream, { taper: 1.1, r: 0.05 }),
      C([0.5, 0.02, 0.5], [0, 0.45, 0], PAL.bark),
      ...[0, 72, 144, 216, 288].map((a, i) => C([0.035, 0.5 + (i % 3) * 0.15, 0.035], [Math.sin(rad(a)) * 0.08, 0.46, Math.cos(rad(a)) * 0.08], PAL.fern, { rot: [-14, a, 0] })),
      ...[0, 72, 144, 216, 288].map((a, i) => S([0.5, 0.06, 0.44], [Math.sin(rad(a)) * 0.24, 0.85 + (i % 3) * 0.15, Math.cos(rad(a)) * 0.24], PAL.fern, { rot: [-22, a, 0], t: 'leaf' })),
    ],
  },
  {
    id: 'wicker-chair', name: 'Wicker Chair', theme: 'garden', kind: 'floor', size: [1, 1], height: 1.3, seat: 0.48, price: 100,
    desc: 'A grand fan-backed chair woven from rattan.',
    parts: [
      C([0.48, 0.34, 0.48], [0, 0, 0], PAL.sand, { t: 'weave', taper: 1.25 }),
      C([0.8, 0.12, 0.74], [0, 0.32, 0.04], PAL.sand, { t: 'weave', r: 0.05 }),
      C([0.64, 0.08, 0.58], [0, 0.42, 0.06], PAL.mint, { t: 'fabric', r: 0.04 }),
      S([1.0, 1.0, 0.22], [0, 0.32, -0.32], PAL.sand, { t: 'weave', rot: [-8, 0, 0] }),
    ],
  },
  {
    id: 'potting-bench', name: 'Potting Bench', theme: 'garden', kind: 'floor', size: [2, 1], height: 0.86, surface: 0.86, price: 140,
    desc: 'A workbench for repotting. Plenty of room on top.',
    parts: [
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => B([0.1, 0.78, 0.1], [sx * 0.84, 0, sz * 0.29], PAL.pine, { t: 'wood', r: 0.03 }))),
      B([1.76, 0.06, 0.62], [0, 0.22, 0], PAL.pine, { t: 'wood', r: 0.02 }),
      B([1.92, 0.1, 0.78], [0, 0.76, 0], PAL.pine, { t: 'wood', r: 0.04 }),
      C([0.24, 0.2, 0.24], [-0.52, 0.28, 0], PAL.terracotta, { taper: 1.2 }),
      C([0.2, 0.17, 0.2], [-0.2, 0.28, 0.08], PAL.terracotta, { taper: 1.2 }),
      B([0.44, 0.32, 0.32], [0.48, 0.28, 0], PAL.linen, { t: 'weave', r: 0.13 }),
    ],
  },
  {
    id: 'succulent', name: 'Succulent', theme: 'garden', kind: 'floor', size: [1, 1], height: 0.34, small: true, price: 30,
    desc: 'A chubby rosette in a powder-blue pot.',
    parts: [
      C([0.24, 0.18, 0.24], [0, 0, 0], PAL.powder, { taper: 1.15 }),
      ...fronds(6, 0.15, 0.07, [0.1, 0.07, 0.16], PAL.sage, -28),
      S([0.12, 0.12, 0.12], [0, 0.17, 0], PAL.mint),
    ],
  },
  {
    id: 'grass-mat', name: 'Meadow Mat', theme: 'garden', kind: 'floor', size: [2, 2], height: 0.06, rug: true, price: 60,
    desc: 'A soft green mat scattered with embroidered daisies.',
    parts: [
      B([1.9, 0.04, 1.9], [0, 0, 0], PAL.moss, { t: 'knit', r: 0.04 }),
      ...[[-0.5, -0.4], [0.45, 0.2], [-0.1, 0.6], [0.6, -0.6]].flatMap(([x, z]) => [
        S([0.12, 0.035, 0.12], [x, 0.035, z], PAL.white), S([0.05, 0.03, 0.05], [x, 0.05, z], PAL.lemon),
      ]),
    ],
  },
  {
    id: 'botanical-print', name: 'Botanical Print', theme: 'garden', kind: 'wall', size: [1, 2], height: 1.0, price: 65,
    desc: 'A pressed-fern illustration in a slim oak frame.',
    parts: [B([0.8, 0.95, 0.06], [0, 0.02, 0], PAL.oak, { t: 'wood', r: 0.03 }), B([0.66, 0.8, 0.02], [0, 0.095, 0.045], PAL.cream, { t: 'paper', c2: PAL.fern, r: 0.005 })],
  },
  {
    id: 'wall-sconce', name: 'Tulip Sconce', theme: 'garden', kind: 'wall', size: [1, 2], height: 1.0, light: true, price: 70,
    desc: 'A frosted tulip of light on a brass arm.',
    parts: [
      C([0.22, 0.04, 0.22], [0, 0.43, 0.0], PAL.brass, { rot: [90, 0, 0] }),
      B([0.04, 0.04, 0.22], [0, 0.52, 0.1], PAL.brass, { r: 0.015 }),
      S([0.26, 0.3, 0.26], [0, 0.42, 0.24], '#ffe7c2', { t: 'glow' }),
    ],
  },
  {
    id: 'watering-can', name: 'Watering Can', theme: 'garden', kind: 'floor', size: [1, 1], height: 0.4, small: true, price: null,
    source: quiz('nature', 'Perfect score in Field Notes'),
    desc: 'Sage-green enamel with a rose spout. Earned by acing Field Notes.',
    parts: [
      C([0.26, 0.22, 0.22], [0, 0, 0], '#9ec3a8', { r: 0.05 }),
      C([0.04, 0.28, 0.04], [0.18, 0.06, 0], '#9ec3a8', { rot: [0, 0, -55] }),
      C([0.09, 0.04, 0.09], [0.3, 0.24, 0], PAL.brass, { rot: [0, 0, -55] }),
      T([0.2, 0.035, 0.2], [0, 0.2, 0], '#9ec3a8', { rot: [90, 0, 0] }),
    ],
  },
  {
    id: 'lemon-tree', name: 'Lemon Tree', theme: 'garden', kind: 'floor', size: [1, 1], height: 1.75, price: null,
    source: setBonus('garden', 'Complete the Greenhouse set'),
    desc: 'Sunshine you can pick. A reward for completing the Greenhouse set.',
    parts: [
      B([0.56, 0.46, 0.56], [0, 0, 0], PAL.cream, { r: 0.1 }),
      C([0.08, 0.6, 0.08], [0, 0.46, 0], PAL.bark),
      S([0.86, 0.76, 0.86], [0, 0.92, 0], PAL.leaf, { t: 'leaf' }),
      ...[[0.3, 1.2, 0.25], [-0.32, 1.35, 0.1], [0.1, 1.55, -0.3], [-0.1, 1.05, 0.36], [0.36, 1.45, -0.12]].map(([x, y, z]) =>
        S([0.12, 0.14, 0.12], [x, y, z], PAL.lemon)),
    ],
  },
];
