import { B, C, K, S, T, PAL as P } from './furniture/parts';
import type { Part } from './types';

const fabric = { role: 'fabric' } as const;
const earn = (quizId: string, outcome: string, result: string, quiz: string) => ({ quizId, outcome, label: `Get ${result} in ${quiz}` });
const season = (outcome: string, result: string) => earn('season', outcome, result, 'Which Season?');
const humour = (outcome: string, result: string) => earn('temperaments', outcome, result, 'Four Humours');
const bird = (outcome: string, result: string) => earn('lark-owl', outcome, result, 'Lark or Owl');
const battery = (outcome: string, result: string) => earn('social-battery', outcome, result, 'Social Battery');

function blossom(x: number, y: number, z: number): Part[] {
  return [
    ...Array.from({ length: 5 }, (_, i) => {
      const a = i * Math.PI * 2 / 5;
      return S([.048, .05, .024], [x + .037 * Math.cos(a), y + .037 * Math.sin(a), z], P.blush, fabric);
    }),
    S([.041, .039, .035], [x, y, z + .01], P.butter, fabric),
  ];
}

function fasteners(colour: string) {
  return [
    B([.026, .162, .024], [0, .406, .129], colour, fabric),
    ...[-1, 1].map(side => B([.067, .028, .023], [side * .084, .347, .117], colour, { ...fabric, rot: [0, 0, side * 17] })),
  ];
}

const pyjamaBlue = '#3f527e';
const pyjamaCream = '#efdbad';
const winterWine = '#a9556c';

export const personaGarments = [
  {
    id: 'blossom-sun-hat', name: 'Blossom Sun Hat', slot: 'hat', availability: season('spring', 'Spring'),
    parts: [
      C([.685, .040, .66], [0, .155, 0], '#dcbb87', { ...fabric, t: 'weave' }),
      S([.447, .22, .419], [0, .2, 0], '#e8c99b', { ...fabric, t: 'weave' }),
      C([.457, .057, .43], [0, .177, 0], '#b4737f', fabric),
      ...blossom(.061, .177, .216), ...blossom(.133, .195, .188),
    ],
  }, {
    id: 'seersucker-shorts', name: 'Seersucker Shorts', slot: 'bottom', recipe: 'shorts',
    availability: season('summer', 'Summer'), color: '#82a9c7', trim: '#e9f2ee', cut: 'shorts',
    pattern: 'stripe', accent: '#e9f2ee',
  }, {
    id: 'leaf-knit-scarf', name: 'Leaf-Knit Scarf', slot: 'neck', availability: season('autumn', 'Autumn'),
    parts: [
      S([.327, .094, .324], [0, -.029, 0], '#b66647', { ...fabric, t: 'knit' }),
      S([.096, .075, .067], [.027, -.012, .149], '#bf8450', { ...fabric, t: 'knit' }),
    ],
    tails: [
      B([.083, .237, .035], [.047, -.238, .026], '#b66647', { ...fabric, t: 'knit', rot: [-10, 0, -11] }),
      B([.074, .181, .033], [-.043, -.181, .04], '#d6a452', { ...fabric, t: 'knit', rot: [-11, 0, 16] }),
      ...[.023, .049, .075].map(x => B([.011, .046, .023], [x, -.26, .047], P.butter, { ...fabric, rot: [-10, 0, -11] })),
    ],
  }, {
    id: 'pompom-hat-and-mittens', name: 'Pompom Bobble Hat & Mittens', slot: 'hat', availability: season('winter', 'Winter'),
    parts: [
      S([.482, .304, .467], [0, .204, 0], winterWine, { ...fabric, t: 'knit' }),
      C([.501, .057, .48], [0, .148, 0], '#d68493', { ...fabric, t: 'knit' }),
      S([.13, .13, .133], [0, .399, -.018], P.linen, { ...fabric, t: 'fleece', c2: P.cream }),
    ],
    mittens: [
      S([.132, .133, .138], [.029, -.19, 0], winterWine, { ...fabric, t: 'knit' }),
      S([.049, .082, .054], [-.021, -.179, .03], winterWine, fabric),
      C([.092, .051, .099], [.024, -.142, 0], '#d68493', { ...fabric, rot: [0, 0, 11] }),
    ],
  }, {
    id: 'flame-yellow-bomber', name: 'Flame-Yellow Bomber Jacket', slot: 'top', recipe: 'tee', availability: humour('choleric', 'Choleric'),
    color: '#e6af4c',
    parts: [
      C([.304, .045, .269], [0, .319, 0], '#b66c40', { ...fabric, t: 'knit' }),
      C([.245, .043, .231], [0, .49, 0], '#b66c40', { ...fabric, t: 'knit' }),
      ...fasteners('#9a6650'),
      ...[.067, .103].map((x, i) => S([.025, .064 - i * .016, .027], [x, .433, .124], i ? P.coral : '#fff0b7', { ...fabric, rot: [0, 0, -21] })),
    ],
  }, {
    id: 'poets-polo-neck', name: 'Poet’s Polo-Neck', slot: 'top', recipe: 'tee', availability: humour('melancholic', 'Melancholic'),
    color: '#4f4d61',
    parts: [
      C([.225, .079, .207], [0, .511, 0], '#656176', { ...fabric, t: 'knit' }),
      S([.024, .089, .017], [.081, .435, .117], P.brass, { role: 'metal', rot: [0, 0, -38] }),
      B([.01, .07, .019], [.077, .421, .126], P.linen, { ...fabric, rot: [0, 0, -37] }),
    ],
  }, {
    id: 'moss-fleece-slippers', name: 'Moss Fleece Slippers', slot: 'feet', availability: humour('phlegmatic', 'Phlegmatic'),
    parts: [
      S([.158, .09, .203], [0, -.206, .048], '#82936c', { ...fabric, t: 'fleece', c2: '#bac49a' }),
      S([.157, .04, .204], [0, -.23, .048], '#5c6d53', { role: 'hard' }),
      T([.119, .023, .108], [0, -.17, .021], P.cream, fabric),
    ],
  }, {
    id: 'sunrise-knit-tank', name: 'Sunrise Knit Tank', slot: 'top', recipe: 'tee', availability: bird('lark', 'Lark'),
    color: '#ecad8f', pattern: 'band', accent: '#f7d58a', sleeveless: true,
    parts: [
      C([.295, .034, .25], [0, .327, 0], '#e29b86', { ...fabric, t: 'knit' }),
      ...[-1, 1].map(x => B([.053, .057, .132], [x * .087, .537, 0], P.butter, { ...fabric, r: .021 })),
    ],
  }, {
    id: 'iridescent-feather-clip', name: 'Iridescent Feather Clip', slot: 'hat', availability: bird('hummingbird', 'Hummingbird'), keepsHair: true,
    parts: [
      B([.049, .099, .027], [.235, .151, .093], P.brass, { role: 'metal', rot: [0, 36, -26] }),
      ...['#528c91', '#b6a2d1', '#75b6a7'].map((colour, i) =>
        S([.052, .18 - i * .017, .031], [.229 + i * .021, .22 + i * .013, .093 - i * .017], colour,
          { ...fabric, rot: [0, 34, -23 + 14 * i] })),
    ],
  }, {
    id: 'star-print-pyjamas', name: 'Star-Print Pyjamas', slot: 'outfit', availability: bird('owl', 'Owl'),
    color: pyjamaBlue, accent: pyjamaCream,
    topParts: [
      ...fasteners(pyjamaCream),
      C([.292, .035, .247], [0, .323, 0], pyjamaCream, fabric),
    ],
    hatParts: [
      C([.477, .062, .458], [0, .165, 0], pyjamaCream, fabric),
      K([.445, .286, .429], [-.047, .262, 0], pyjamaBlue, { ...fabric, t: 'stars', c2: pyjamaCream, rot: [0, 0, 23] }),
      S([.087, .078, .086], [-.109, .412, 0], pyjamaCream, fabric),
      ...[-.133, -.111, -.089].map(x => B([.014, .07, .025], [x, .366, 0], pyjamaCream, { ...fabric, rot: [0, 0, -16] })),
    ],
  }, {
    id: 'cosy-headphones', name: 'Cosy Headphones', slot: 'hat', availability: battery('introvert', 'Introvert'), keepsHair: true,
    parts: [
      ...[-1, 1].flatMap(side => [
        S([.115, .181, .186], [side * .247, .014, 0], '#696389', fabric),
        S([.055, .151, .149], [side * .302, .018, 0], '#aea2c1', fabric),
        S([.029, .068, .068], [side * .33, .024, .007], P.cream, fabric),
        S([.024, .055, .055], [side * .341, .033, -.011], '#aea2c1', fabric),
        ...[.43, .72, 1.02, 1.32].map(a => S([.115, .065, .085],
          [side * Math.cos(a) * .263, Math.sin(a) * .279 + .012, -.025], '#696389',
          { ...fabric, rot: [0, 0, side * (90 - a * 180 / Math.PI)] })),
      ]),
      S([.167, .044, .087], [0, .291, -.025], '#696389', fabric),
    ],
  }, {
    id: 'reversible-jacket', name: 'Reversible Jacket', slot: 'top', recipe: 'tee', availability: battery('ambivert', 'Ambivert'),
    color: '#829779', reverseColor: '#d97569', parts: fasteners(P.linen),
  }, {
    id: 'hello-sash', name: '“Hello!” Sash', slot: 'neck', availability: battery('extrovert', 'Extrovert'),
    parts: [
      B([.077, .274, .032], [0, -.233, .132], '#d9909e', { ...fabric, rot: [0, 0, -38] }),
      B([.073, .23, .027], [0, -.196, -.116], '#d9909e', { ...fabric, rot: [0, 0, 38] }),
      B([.123, .06, .026], [.059, -.095, .132], P.cream, { ...fabric, r: .012 }),
      B([.079, .012, .013], [.059, -.063, .15], '#a45a70', { ...fabric, r: .004 }),
      ...Array.from({ length: 7 }, (_, i) => {
        const a = i * Math.PI * 2 / 7;
        return S([.031, .031, .022], [-.058 + .035 * Math.cos(a), -.173 + .035 * Math.sin(a), .151], P.coral, fabric);
      }),
      S([.039, .041, .03], [-.058, -.171, .163], P.butter, fabric),
    ],
  },
] as const;
