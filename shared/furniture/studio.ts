import type { FurnitureDef, MaterialDef } from '../types';
import { B, C, S, PAL, books, rad, quiz, setBonus } from './parts';

export const studioFurniture: FurnitureDef[] = [
  {
    id: 'pill-sofa', name: 'Pill Sofa', theme: 'studio', kind: 'floor', size: [2, 1], height: 0.86, seat: 0.5, price: 180,
    desc: 'A rounded two-seater, soft as a peach, on tapered walnut feet.',
    parts: [
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => C([0.07, 0.09, 0.07], [sx * 0.8, 0, sz * 0.3], PAL.walnut, { role: 'wood', taper: 0.7 }))),
      B([1.9, 0.32, 0.82], [0, 0.08, 0.02], PAL.peach, { role: 'fabric', t: 'fabric', r: 0.15 }),
      B([1.9, 0.52, 0.28], [0, 0.32, -0.27], PAL.peach, { role: 'fabric', t: 'fabric', r: 0.14 }),
      B([0.86, 0.14, 0.56], [-0.44, 0.38, 0.1], '#f8cbad', { role: 'fabric', t: 'fabric', r: 0.07 }),
      B([0.86, 0.14, 0.56], [0.44, 0.38, 0.1], '#f8cbad', { role: 'fabric', t: 'fabric', r: 0.07 }),
      B([0.2, 0.34, 0.82], [-0.86, 0.32, 0.02], PAL.peach, { role: 'fabric', t: 'fabric', r: 0.1 }),
      B([0.2, 0.34, 0.82], [0.86, 0.32, 0.02], PAL.peach, { role: 'fabric', t: 'fabric', r: 0.1 }),
    ],
  },
  {
    id: 'oval-table', name: 'Oval Coffee Table', theme: 'studio', kind: 'floor', size: [2, 1], height: 0.46, surface: 0.46, table: true, price: 110,
    desc: 'Walnut, oval and exactly the right height for a vase.',
    parts: [
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => C([0.07, 0.38, 0.07], [sx * 0.58, 0, sz * 0.2], PAL.walnut, { role: 'wood', taper: 0.6 }))),
      C([1.84, 0.08, 0.82], [0, 0.38, 0], PAL.walnut, { role: 'wood', t: 'wood', seg: 36, r: 0.035 }),
    ],
  },
  {
    id: 'globe-lamp', name: 'Globe Floor Lamp', theme: 'studio', kind: 'floor', size: [1, 1], height: 1.66, light: true, price: 95,
    desc: 'A milky glass moon on a slim brass stem.',
    parts: [
      C([0.42, 0.05, 0.42], [0, 0, 0], PAL.brass, { role: 'metal' }),
      C([0.04, 1.24, 0.04], [0, 0.05, 0], PAL.brass, { role: 'metal' }),
      S([0.44, 0.44, 0.44], [0, 1.2, 0], '#fff2da', { role: 'glass', t: 'glow' }),
    ],
  },
  {
    id: 'terrazzo-plinth', name: 'Terrazzo Plinth', theme: 'studio', kind: 'floor', size: [1, 1], height: 0.72, surface: 0.72, price: 70,
    desc: 'A speckled pedestal for showing off small treasures.',
    parts: [B([0.62, 0.72, 0.62], [0, 0, 0], '#f1e6d8', { role: 'hard', t: 'terrazzo', r: 0.06 })],
  },
  {
    id: 'cube-shelf', name: 'Cube Shelf', theme: 'studio', kind: 'floor', size: [2, 1], height: 1.0, price: 120,
    desc: 'Four cubbies, two coloured baskets and a few favourite books.',
    parts: [
      B([1.9, 0.94, 0.06], [0, 0.04, -0.27], PAL.cream, { role: 'wood', r: 0.02 }),
      B([1.92, 0.08, 0.62], [0, 0.0, 0], PAL.cream, { role: 'wood', r: 0.03 }),
      B([1.92, 0.08, 0.62], [0, 0.92, 0], PAL.cream, { role: 'wood', r: 0.03 }),
      B([1.84, 0.06, 0.6], [0, 0.47, 0], PAL.cream, { role: 'wood', r: 0.02 }),
      B([0.08, 0.96, 0.62], [-0.92, 0.0, 0], PAL.cream, { role: 'wood', r: 0.03 }),
      B([0.08, 0.96, 0.62], [0.92, 0.0, 0], PAL.cream, { role: 'wood', r: 0.03 }),
      B([0.06, 0.88, 0.6], [0, 0.04, 0], PAL.cream, { role: 'wood', r: 0.02 }),
      B([0.74, 0.36, 0.48], [-0.46, 0.08, 0.04], PAL.coral, { role: 'fabric', t: 'weave', r: 0.06 }),
      B([0.74, 0.36, 0.48], [0.46, 0.53, 0.04], PAL.sky, { role: 'fabric', t: 'weave', r: 0.06 }),
      ...books(0.08, 0.1, 0.82, 0, 5), ...books(0.53, -0.84, -0.3, 0, 8),
      S([0.2, 0.24, 0.2], [-0.15, 0.53, 0.02], PAL.blush),
    ],
  },
  {
    id: 'squiggle-rug', name: 'Squiggle Rug', theme: 'studio', kind: 'floor', size: [2, 3], height: 0.05, rug: true, price: 85,
    desc: 'Lilac with butter-yellow squiggles. Cheerful in any weather.',
    parts: [B([1.9, 0.04, 2.9], [0, 0, 0], PAL.lilac, { role: 'fabric', t: 'squiggle', c2: PAL.butter, r: 0.03 })],
  },
  {
    id: 'tulip-vase', name: 'Tulip Vase', theme: 'studio', kind: 'floor', size: [1, 1], height: 0.5, small: true, price: 35,
    desc: 'Three tulips in a round blush vase.',
    parts: [
      S([0.22, 0.24, 0.22], [0, 0, 0], PAL.blush, { role: 'hard' }),
      C([0.1, 0.08, 0.1], [0, 0.2, 0], PAL.blush, { role: 'hard' }),
      ...[-20, 0, 20].map((a, i) => C([0.02, 0.18, 0.02], [Math.sin(rad(a)) * 0.04, 0.24, 0], PAL.fern, { rot: [0, 0, -a], role: 'natural' })),
      ...[-20, 0, 20].map((a, i) => S([0.08, 0.1, 0.08], [Math.sin(rad(a)) * 0.11, 0.39 + (i === 1 ? 0.03 : 0), 0], [PAL.coral, PAL.butter, PAL.rose][i], { role: 'natural' })),
    ],
  },
  {
    id: 'abstract-print', name: 'Shapes Print', theme: 'studio', kind: 'wall', size: [2, 2], height: 1.0, price: 80,
    desc: 'A sun, a block and a wobble. Very modern.',
    parts: [
      B([1.6, 0.92, 0.06], [0, 0.04, 0], PAL.white, { role: 'wood', r: 0.03 }),
      B([1.46, 0.78, 0.02], [0, 0.11, 0.045], PAL.cream, { r: 0.005 }),
      C([0.42, 0.02, 0.42], [-0.36, 0.5, 0.06], PAL.coral, { rot: [90, 0, 0] }),
      B([0.36, 0.36, 0.02], [0.22, 0.2, 0.06], PAL.butter, { r: 0.005 }),
      B([0.5, 0.1, 0.02], [0.32, 0.66, 0.06], PAL.sage, { r: 0.04 }),
    ],
  },
  {
    id: 'record-player', name: 'Record Player', theme: 'studio', kind: 'floor', size: [1, 1], height: 0.22, small: true, price: null,
    source: quiz('music', 'Perfect score in Sound Check'),
    desc: 'Plays your favourite crackly LP. Earned by acing Sound Check.',
    parts: [
      B([0.5, 0.1, 0.42], [0, 0, 0], PAL.walnut, { role: 'wood', t: 'wood', r: 0.03 }),
      C([0.34, 0.03, 0.34], [-0.05, 0.1, 0], PAL.charcoal, { seg: 28 }),
      C([0.1, 0.012, 0.1], [-0.05, 0.13, 0], PAL.coral),
      B([0.03, 0.03, 0.24], [0.17, 0.13, 0.0], PAL.brass, { role: 'metal', r: 0.01, rot: [0, 18, 0] }),
    ],
  },
  {
    id: 'cloud-chair', name: 'Cloud Chair', theme: 'studio', kind: 'floor', size: [1, 1], height: 0.95, seat: 0.42, price: null,
    source: setBonus('studio', 'Complete the Sunday Studio set'),
    desc: 'Like sitting in a very supportive cumulus. A reward for completing the Sunday Studio set.',
    parts: [
      S([0.7, 0.42, 0.66], [0, 0.04, 0.06], '#f6f1fb', { role: 'fabric', t: 'fabric' }),
      S([0.42, 0.44, 0.5], [-0.27, 0.14, 0.02], '#f6f1fb', { role: 'fabric', t: 'fabric' }),
      S([0.42, 0.44, 0.5], [0.27, 0.14, 0.02], '#f6f1fb', { role: 'fabric', t: 'fabric' }),
      S([0.86, 0.62, 0.36], [0, 0.3, -0.25], '#f6f1fb', { role: 'fabric', t: 'fabric' }),
      S([0.4, 0.4, 0.3], [-0.24, 0.6, -0.26], '#f6f1fb', { role: 'fabric', t: 'fabric' }),
      S([0.4, 0.4, 0.3], [0.24, 0.6, -0.26], '#f6f1fb', { role: 'fabric', t: 'fabric' }),
    ],
  },
];

export const studioMaterials: MaterialDef[] = [
  { id: 'terrazzo', name: 'Terrazzo', surface: 'floor', theme: 'studio', price: null, source: { type: 'quiz', id: 'design', label: 'Perfect score in Design Eye' }, pattern: 'terrazzo', colors: ['#f1e8dc', '#e59aa6', '#a8c79e', '#f6d88a', '#86bccb'] },
  { id: 'checker-lino', name: 'Checker Lino', surface: 'floor', theme: 'studio', price: 90, pattern: 'checker', colors: ['#f4ead8', '#c8dbf3'] },
  { id: 'buttermilk-plaster', name: 'Buttermilk Plaster', surface: 'wall', theme: 'studio', price: 0, pattern: 'plaster', colors: ['#f6e9cf', '#efdfc0'] },
];
