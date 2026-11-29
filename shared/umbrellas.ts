// Umbrellas: the outfit's umbrella slot. An avatar carries the free Everyday Brolly
// unless they choose another or "None" (and then the rain soaks them). Each canopy is
// built at its own origin, the top of the shaft, so the renderer can fold it; canopies
// are round, so they read the same from all four views.
//
// New umbrellas come four ways (see `Availability` in clothing.ts): a personality result
// (Which Season?), the Weather shop in its season, a perfect trivia quiz and a minigame.

import { C, K, PAL, S } from './furniture/parts';
import type { Part } from './types';
import type { Season } from './weather';

/** The shaft and handle every umbrella shares unless it brings its own. */
export const UMBRELLA_SHAFT_LENGTH = 0.98;
export const UMBRELLA_SHAFT: readonly Part[] = [
  C([0.04, 0.13, 0.04], [0, -0.07, 0], PAL.walnut, { role: 'wood', r: 0.015 }),
  C([0.018, UMBRELLA_SHAFT_LENGTH, 0.018], [0, 0.05, 0], PAL.iron, { role: 'metal' }),
];

const R = 0.46, H = 0.26;
/** The fabric dome: the first canopy part is always the dome itself. */
const dome = (c: string, o: Partial<Part> = {}): Part => K([R * 2, H, R * 2], [0, 0, 0], c, { seg: 8, role: 'fabric', ...o });
const tip = (c: string = PAL.brass, size = 0.045): Part => S([size, size * 1.3, size], [0, H - 0.02, 0], c, { role: 'metal' });
/** A point on the dome's surface, `f` of the way up, at angle `a`, lifted just off it. */
const onDome = (f: number, a: number, lift = 0.012): [number, number, number] =>
  [Math.cos(a) * (R * (1 - f) + lift), H * f, Math.sin(a) * (R * (1 - f) + lift)];
const ring = (n: number, phase = 0) => Array.from({ length: n }, (_, i) => phase + (i / n) * Math.PI * 2);

/** "Sold in the Weather shop in spring and autumn". */
export function umbrellaShopLabel(seasons: readonly Season[]) {
  const names = seasons.length > 1 ? `${seasons.slice(0, -1).join(', ')} and ${seasons[seasons.length - 1]}` : seasons[0];
  return `Sold in the Weather shop in ${names}`;
}

const persona = (outcome: string, name: string) => ({ quizId: 'season', outcome, label: `Get ${name} in Which Season?` });
const shop = (price: number, seasons: Season[]) => ({ shop: price, seasons, label: umbrellaShopLabel(seasons) });

export const umbrellaGarments = [
  {
    id: 'brolly', name: 'Everyday Brolly', slot: 'umbrella', availability: 'free',
    desc: 'Plain and dependable. The canopy matches your top.',
    // The renderer recolours the dome to the wearer's top.
    tintDome: true,
    canopy: [dome(PAL.coral, { t: 'stripe', c2: PAL.cream }), tip()],
  },
  // ---------------------------------------------------------------- Which Season?
  {
    id: 'blossom-umbrella', name: 'Blossom Umbrella', slot: 'umbrella', availability: persona('spring', 'Spring'),
    desc: 'Pale pink with sprigs of blossom round the rim.',
    canopy: [
      dome(PAL.blush, { t: 'stripe', c2: PAL.white }), tip(PAL.white),
      ...ring(8, 0.2).map((a) => S([0.05, 0.035, 0.05], onDome(0.12, a), PAL.rose, { role: 'fabric' })),
    ],
  },
  {
    id: 'sunshade-umbrella', name: 'Sunshade', slot: 'umbrella', availability: persona('summer', 'Summer'),
    desc: 'Butter-yellow and white, with a scalloped trim. Doubles as a parasol.',
    canopy: [
      dome(PAL.butter, { t: 'stripe', c2: PAL.white }), tip(),
      ...ring(16).map((a) => S([0.07, 0.04, 0.07], [Math.cos(a) * (R - 0.02), -0.012, Math.sin(a) * (R - 0.02)], PAL.white, { role: 'fabric' })),
    ],
  },
  {
    id: 'russet-umbrella', name: 'Russet Leaf', slot: 'umbrella', availability: persona('autumn', 'Autumn'),
    desc: 'Rust and mustard gores, topped with a stitched felt leaf.',
    canopy: [
      dome(PAL.terracotta, { t: 'stripe', c2: PAL.lemon }),
      // Felt, not a real leaf, so it keeps its own role.
      S([0.13, 0.02, 0.07], [0.02, H - 0.01, 0], '#c96a3a', { role: 'fabric', rot: [0, 30, 15] }),
      tip(PAL.walnut, 0.035),
    ],
  },
  {
    id: 'snowfall-umbrella', name: 'Snowfall', slot: 'umbrella', availability: persona('winter', 'Winter'),
    desc: 'Frosty blue with a white pompom on top.',
    canopy: [
      dome(PAL.powder, { t: 'knit', c2: PAL.white }),
      S([0.11, 0.11, 0.11], [0, H - 0.03, 0], PAL.white, { role: 'fabric' }),
    ],
  },
  // ---------------------------------------------------------------- the Weather shop
  {
    id: 'puddle-jumper', name: 'Puddle Jumper', slot: 'umbrella', availability: shop(90, ['spring', 'autumn']),
    desc: 'Duck-yellow, the classic. Made for stamping in puddles.',
    canopy: [dome('#f2c94c'), tip(PAL.white)],
  },
  {
    id: 'paper-parasol', name: 'Paper Parasol', slot: 'umbrella', availability: shop(90, ['summer']),
    desc: 'Waxed paper on sixteen fine ribs. Better for sun than storms.',
    canopy: [
      dome(PAL.coral, { t: 'paper', c2: PAL.cream, seg: 16, size: [R * 2.1, H * 0.75, R * 2.1] }),
      tip(PAL.walnut, 0.035),
    ],
  },
  {
    id: 'starry-night', name: 'Starry Night', slot: 'umbrella', availability: shop(90, ['winter']),
    desc: 'Midnight blue scattered with little golden stars.',
    canopy: [
      dome(PAL.navy), tip(PAL.butter),
      ...ring(7, 0.4).map((a, i) => S([0.035, 0.035, 0.035], onDome(i % 2 ? 0.55 : 0.25, a), PAL.butter, { role: 'fabric' })),
    ],
  },
  // ---------------------------------------------------------------- prizes
  {
    id: 'gingham-brolly', name: 'Gingham Brolly', slot: 'umbrella',
    availability: { prize: 'quiz', id: 'bakers-dozen', label: 'Perfect score in Baker’s Dozen' },
    desc: 'Red gingham, like a picnic blanket. Smells faintly of fresh bread.',
    canopy: [dome(PAL.tomato, { t: 'plaid', c2: PAL.white }), tip(PAL.white)],
  },
  {
    id: 'chime-umbrella', name: 'Chime Umbrella', slot: 'umbrella',
    // The label quotes the game's `garmentRule` (tests/minigames.test.ts checks it).
    availability: { prize: 'minigame', id: 'chimes', label: 'Play back all 12 notes in Wind Chimes' },
    desc: 'Lilac, with a little brass bell on every rib.',
    canopy: [
      dome(PAL.lilac, { t: 'stripe', c2: PAL.plum }), tip(),
      ...ring(8, Math.PI / 8).flatMap((a) => {
        const [x, , z] = onDome(0, a, -0.03);
        return [
          C([0.006, 0.05, 0.006], [x, -0.05, z], PAL.brass, { role: 'metal' }),
          K([0.045, 0.045, 0.045], [x, -0.09, z], PAL.brass, { role: 'metal', seg: 8 }),
        ];
      }),
    ],
  },
] as const;

