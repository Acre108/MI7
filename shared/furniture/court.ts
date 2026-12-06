import type { FurnitureDef } from '../types';
import { B, C, K, S, PAL, fronds, rad } from './parts';

// Fixed pieces of the Court, the shared garden in the middle of the block.
// They live in the 'fixtures' section, so they are never sold, listed or owned.

const flowers = (n: number, y: number, w: number, d: number, seed: number) => {
  const colours = [PAL.coral, PAL.butter, PAL.lilac, PAL.blush, PAL.white];
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  return Array.from({ length: n }, () => S([0.13, 0.11, 0.13], [(rnd() - 0.5) * w, y + rnd() * 0.08, (rnd() - 0.5) * d], colours[Math.floor(rnd() * colours.length)], { role: 'natural' }));
};

export const courtFurniture: FurnitureDef[] = [
  {
    id: 'park-bench', name: 'Park Bench', theme: 'fixtures', kind: 'floor', size: [2, 1], height: 0.95, seat: 0.46, price: null,
    desc: 'Green slats on curly iron legs. Someone carved a heart into the end.',
    parts: [
      ...[-0.78, 0.78].flatMap((x) => [
        B([0.08, 0.44, 0.56], [x, 0, 0.02], PAL.charcoal, { r: 0.03 }),
        B([0.08, 0.5, 0.08], [x, 0.44, -0.26], PAL.charcoal, { r: 0.03, rot: [-10, 0, 0] }),
      ]),
      ...[-0.18, 0, 0.18].map((z) => B([1.86, 0.06, 0.15], [0, 0.4, z + 0.03], PAL.fern, { t: 'wood', r: 0.025 })),
      ...[0.58, 0.76].map((y) => B([1.86, 0.12, 0.05], [0, y, -0.3], PAL.fern, { t: 'wood', r: 0.025, rot: [-10, 0, 0] })),
    ],
  },
  {
    id: 'lamp-post', name: 'Lamp Post', theme: 'fixtures', kind: 'floor', size: [1, 1], height: 2.7, light: true, price: null,
    desc: 'An old gas lamp, converted. It comes on when the sky goes grey.',
    parts: [
      C([0.34, 0.16, 0.34], [0, 0, 0], PAL.charcoal, { taper: 0.8 }),
      C([0.09, 2.0, 0.09], [0, 0.14, 0], PAL.charcoal),
      C([0.18, 0.1, 0.18], [0, 2.1, 0], PAL.charcoal),
      B([0.28, 0.32, 0.28], [0, 2.2, 0], '#ffe9bf', { t: 'glow', r: 0.05 }),
      K([0.42, 0.22, 0.42], [0, 2.5, 0], PAL.charcoal, { seg: 4, rot: [0, 45, 0] }),
      S([0.08, 0.08, 0.08], [0, 2.7, 0], PAL.brass),
    ],
  },
  {
    id: 'parasol-table', name: 'Parasol Table', theme: 'fixtures', kind: 'floor', size: [1, 1], height: 2.3, surface: .73, table: true, canopy: [3, 3], price: null,
    desc: 'A little round table under a striped parasol, good for waiting out a shower.',
    parts: [
      C([0.4, 0.05, 0.4], [0, 0, 0], PAL.iron),
      C([0.06, 0.66, 0.06], [0, 0.04, 0], PAL.iron),
      C([0.76, 0.05, 0.76], [0, 0.68, 0], PAL.white, { r: 0.02 }),
      C([0.045, 1.5, 0.045], [0, 0.72, 0], PAL.cream),
      K([2.5, 0.5, 2.5], [0, 1.72, 0], PAL.coral, { seg: 8, t: 'stripe', c2: PAL.cream }),
      S([0.1, 0.1, 0.1], [0, 2.2, 0], PAL.cream),
    ],
  },
  {
    id: 'cafe-chair', name: 'Bistro Chair', theme: 'fixtures', kind: 'floor', size: [1, 1], height: 0.95, seat: 0.46, price: null,
    desc: 'Wire-backed and a little wobbly.',
    parts: [
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => C([0.04, 0.44, 0.04], [sx * 0.18, 0, sz * 0.18], PAL.iron))),
      C([0.48, 0.05, 0.46], [0, 0.42, 0], PAL.sea, { r: 0.02 }),
      ...[-0.18, 0.18].map((x) => C([0.04, 0.5, 0.04], [x, 0.44, -0.2], PAL.iron)),
      B([0.42, 0.18, 0.04], [0, 0.74, -0.2], PAL.sea, { r: 0.02 }),
    ],
  },
  {
    id: 'gazebo', name: 'Bandstand', theme: 'fixtures', kind: 'floor', size: [3, 3], height: 3.0, rug: true, canopy: [3, 3], price: null,
    desc: 'A painted bandstand. Stand under it when it pours.',
    parts: [
      B([2.94, 0.05, 2.94], [0, 0, 0], PAL.linen, { t: 'wood', r: 0.03 }),
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => C([0.1, 2.3, 0.1], [sx * 1.4, 0.05, sz * 1.4], PAL.white))),
      ...[-1, 1].map((sz) => B([2.9, 0.1, 0.08], [0, 2.3, sz * 1.4], PAL.white, { r: 0.03 })),
      ...[-1, 1].map((sx) => B([0.08, 0.1, 2.9], [sx * 1.4, 2.3, 0], PAL.white, { r: 0.03 })),
      K([3.6, 0.85, 3.6], [0, 2.38, 0], PAL.sage, { seg: 8, rot: [0, 22.5, 0], t: 'stripe', c2: PAL.cream }),
      S([0.16, 0.16, 0.16], [0, 3.2, 0], PAL.brass),
    ],
  },
  {
    id: 'court-tree', name: 'Old Plane Tree', theme: 'fixtures', kind: 'floor', size: [1, 1], height: 3.6, canopy: [3, 3], price: null, deciduous: true,
    desc: 'Older than the building. The best shelter in the Court.',
    parts: [
      C([0.42, 0.18, 0.42], [0, 0, 0], PAL.bark, { taper: 0.7, role: 'natural' }),
      C([0.26, 1.7, 0.26], [0, 0.1, 0], PAL.bark, { taper: 0.75, t: 'wood', role: 'natural' }),
      ...[0, 120, 240].map((a) => C([0.1, 0.7, 0.1], [Math.sin(rad(a)) * 0.18, 1.4, Math.cos(rad(a)) * 0.18], PAL.bark, { rot: [-35, a, 0], role: 'natural' })),
      S([2.2, 1.4, 2.2], [0, 1.75, 0], PAL.leaf, { t: 'leaf', role: 'natural' }),
      S([1.5, 1.1, 1.5], [0.45, 2.4, -0.3], PAL.moss, { t: 'leaf', role: 'natural' }),
      S([1.4, 1.0, 1.4], [-0.5, 2.3, 0.35], PAL.fern, { t: 'leaf', role: 'natural' }),
    ],
  },
  {
    id: 'planter-box', name: 'Flower Planter', theme: 'fixtures', kind: 'floor', size: [2, 1], height: 0.9, price: null,
    desc: 'Tended by whoever remembers. Mostly geraniums.',
    parts: [
      B([1.8, 0.5, 0.66], [0, 0, 0], PAL.honey, { t: 'wood', r: 0.05 }),
      B([1.66, 0.04, 0.52], [0, 0.48, 0], PAL.bark, { role: 'natural' }),
      ...fronds(6, 0.5, 0.18, [0.16, 0.06, 0.4], PAL.leaf, -30).map((p, i) => ({ ...p, at: [p.at[0] + (i % 3 - 1) * 0.55, p.at[1], p.at[2]] as [number, number, number] })),
      ...flowers(14, 0.62, 1.5, 0.4, 7),
    ],
  },
  {
    id: 'bird-bath', name: 'Bird Bath', theme: 'fixtures', kind: 'floor', size: [1, 1], height: 0.95, price: null,
    desc: 'A stone dish on a pillar. The sparrows queue.',
    parts: [
      C([0.4, 0.1, 0.4], [0, 0, 0], PAL.stone),
      C([0.16, 0.66, 0.16], [0, 0.08, 0], PAL.stone, { taper: 0.8 }),
      C([0.66, 0.14, 0.66], [0, 0.72, 0], PAL.stone, { taper: 1.25, r: 0.04 }),
      C([0.54, 0.02, 0.54], [0, 0.85, 0], PAL.sky),
      S([0.1, 0.09, 0.14], [0.2, 0.88, 0.05], PAL.walnut),
    ],
  },
  {
    id: 'facade-window', name: 'Flat Window', theme: 'fixtures', kind: 'wall', size: [2, 3], height: 1.5, light: true, price: null,
    desc: 'Somebody is home.',
    parts: [
      B([1.5, 1.34, 0.1], [0, 0.08, 0], PAL.white, { r: 0.04 }),
      B([1.26, 1.1, 0.04], [0, 0.2, 0.04], '#ffe3b0', { t: 'glow', afterDark: true }),
      B([0.06, 1.1, 0.06], [0, 0.2, 0.07], PAL.white, { r: 0.02 }),
      B([1.26, 0.06, 0.06], [0, 0.72, 0.07], PAL.white, { r: 0.02 }),
      B([1.66, 0.22, 0.3], [0, 0.0, 0.1], PAL.terracotta, { r: 0.04 }),
      ...flowers(7, 0.2, 1.4, 0.2, 3).map((p) => ({ ...p, at: [p.at[0], p.at[1], p.at[2] + 0.12] as [number, number, number] })),
    ],
  },
];
