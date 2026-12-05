import type { FurnitureDef } from '../types';
import { B, C, K, PAL, S, T } from './parts';

const wood = { role: 'wood' } as const;
const metal = { role: 'metal' } as const;
const enamel = { role: 'hard' } as const;
const paper = { t: 'paper' } as const;
const sides = [-1, 1];
const busYaw = Math.PI * 24 / 180;
const busAt = (x: number, y: number, z: number): [number, number, number] => [
  x * Math.cos(busYaw) - z * Math.sin(busYaw), y, .109 + x * Math.sin(busYaw) + z * Math.cos(busYaw),
];

type Design = Pick<FurnitureDef, 'id' | 'name' | 'desc' | 'height' | 'parts'> & { condition: string };

const designs: Design[] = [
  {
    id: 'crossed-routes', name: 'Crossed Routes', height: .79,
    desc: 'Two enamel route arrows on a brass post. Neither is giving way.',
    condition: 'Be one of the Bus Drivers whose conflicting swaps create a paradox.',
    parts: [
      C([.34, .065, .34], [0, 0, 0], PAL.walnut, wood),
      C([.05, .67, .05], [0, .06, 0], PAL.brass, metal),
      S([.078, .058, .078], [0, .729, 0], PAL.brass, metal),
      B([.49, .09, .036], [0, .473, .037], PAL.navy, { ...enamel, rot: [0, 0, 28] }),
      K([.132, .135, .037], [.246, .584, .037], PAL.navy, { ...enamel, seg: 4, rot: [0, 0, -62] }),
      B([.49, .09, .036], [0, .473, -.034], PAL.coral, { ...enamel, rot: [0, 0, -28] }),
      K([.132, .135, .037], [-.246, .584, -.034], PAL.coral, { ...enamel, seg: 4, rot: [0, 0, 62] }),
      ...sides.map(z => S([.052, .052, .023], [0, .49, z * .064], PAL.butter, metal)),
    ],
  },
  {
    id: 'return-to-sender', name: 'Return to Sender', height: .29,
    desc: 'A red-handled rubber stamp and an open tin of plum ink.',
    condition: 'Redirect a Roleblocker’s order back onto them so it fizzles.',
    parts: [
      B([.35, .037, .25], [.139, 0, .085], PAL.charcoal, metal),
      B([.29, .022, .185], [.139, .035, .085], '#493849', { role: 'fabric' }),
      B([.35, .245, .025], [.139, .032, -.064], PAL.plum, { ...metal, rot: [-14, 0, 0] }),
      ...sides.map(x => S([.038, .042, .039], [.139 + x * .117, .165, -.087], PAL.brass, metal)),
      B([.23, .031, .18], [-.168, 0, .13], PAL.charcoal, enamel),
      B([.218, .051, .166], [-.168, .03, .13], PAL.honey, wood),
      C([.083, .128, .083], [-.168, .081, .13], PAL.tomato, enamel),
      S([.142, .095, .142], [-.168, .19, .13], PAL.coral, enamel),
    ],
  },
  {
    id: 'bus-crash', name: 'Bus Crash', height: .43,
    desc: 'A toy bus at an odd angle between two front doors. The timetable is optimistic.',
    condition: 'Redirect the Mafia’s shared kill onto a Mafia member and have it land.',
    parts: [
      B([.75, .048, .59], [0, 0, 0], PAL.stone, enamel),
      B([.63, .016, .31], [0, .047, .085], PAL.charcoal, enamel),
      ...[-.225, -.045, .138].map(x => B([.089, .008, .025], [x, .062, .092], PAL.linen, enamel)),
      ...sides.flatMap((side, index) => {
        const x = side * .228;
        const colour = index ? PAL.coral : PAL.navy;
        return [
          B([.197, .363, .07], [x, .063, -.197], PAL.sand, enamel),
          B([.156, .319, .081], [x, .063, -.193], colour, { ...wood, r: .014 }),
          B([.111, .083, .008], [x, .247, -.147], PAL.powder, { ...enamel, r: .008 }),
          S([.025, .028, .022], [x + .042, .186, -.143], PAL.brass, metal),
          B([.191, .021, .1], [x, .061, -.143], PAL.drift, enamel),
        ];
      }),
      B([.355, .134, .162], [0, .105, .109], PAL.sea, { ...metal, rot: [0, -24, 0] }),
      B([.315, .064, .146], [0, .224, .109], PAL.cream, { ...metal, rot: [0, -24, 0] }),
      ...sides.flatMap(side => [
        B([.014, .052, .115], busAt(side * .166, .18, 0), PAL.powder, { ...enamel, rot: [0, -24, 0] }),
        ...[-.107, -.035, .037, .109].map(x =>
          B([.052, .048, .015], busAt(x, .181, side * .079), PAL.navy, { ...enamel, rot: [0, -24, 0] })),
        ...sides.flatMap(x => [
          C([.081, .037, .081], busAt(x * .113, .087, side * .087), PAL.charcoal, { ...enamel, rot: [90, -24, 0] }),
          C([.035, .014, .035], busAt(x * .113, .098, side * .112), PAL.brass, { ...metal, rot: [90, -24, 0] }),
        ]),
      ]),
    ],
  },
  {
    id: 'double-cover', name: 'Double Cover', height: .735,
    desc: 'Two little umbrellas, one moss green and one coral, hung over a drip tray.',
    condition: 'Protect another player from at least two attacks in the same night.',
    parts: [
      C([.46, .055, .46], [0, 0, 0], PAL.iron, metal),
      T([.44, .032, .44], [0, .055, 0], PAL.brass, metal),
      C([.045, .586, .045], [0, .058, 0], PAL.brass, metal),
      B([.475, .032, .039], [0, .559, 0], PAL.brass, metal),
      S([.075, .065, .075], [0, .67, 0], PAL.honey, wood),
      ...sides.flatMap((side, index) => {
        const x = side * .173, z = side * .073;
        const colour = index ? PAL.coral : PAL.moss;
        const y = index ? .364 : .248;
        return [
          C([.023, .502, .023], [x, .089, z], PAL.iron, metal),
          K([.279, .176, .279], [x, y, z], colour, { role: 'fabric', seg: 8 }),
          T([.278, .02, .278], [x, y, z], index ? PAL.tomato : PAL.fern, { role: 'fabric' }),
          T([.095, .021, .095], [x + .026, .548, z], PAL.walnut, { ...wood, rot: [90, 0, 0] }),
        ];
      }),
    ],
  },
  {
    id: 'red-signal', name: 'Red Signal', height: .62,
    desc: 'A railway signal lamp with a red lens on each face and a brass carry handle.',
    condition: 'Roleblock the chosen carrier of the Mafia’s shared kill.',
    parts: [
      B([.346, .062, .268], [0, 0, 0], PAL.iron, metal),
      C([.236, .306, .185], [0, .062, 0], PAL.charcoal, metal),
      B([.268, .045, .228], [0, .366, 0], PAL.iron, metal),
      T([.202, .027, .202], [0, .502, 0], PAL.brass, { ...metal, rot: [90, 0, 0] }),
      ...sides.flatMap(z => [
        T([.198, .027, .198], [0, .225, z * .099], PAL.brass, { ...metal, rot: [90, 0, 0] }),
        S([.149, .148, .077], [0, .165, z * .117], PAL.tomato, { t: 'glow', ...enamel }),
        B([.211, .024, .081], [0, .32, z * .12], PAL.charcoal, metal),
      ]),
    ],
  },
  {
    id: 'the-long-way-round', name: 'The Long Way Round', height: .11,
    desc: 'A ceramic tray with a trail of footprints that changes direction halfway across.',
    condition: 'As Tracker, get a report of a visit that a swap redirected.',
    parts: [
      B([.638, .055, .436], [0, 0, 0], PAL.clay, { ...enamel, r: .065 }),
      B([.553, .025, .352], [0, .05, 0], PAL.sand, { ...enamel, r: .05 }),
      ...[[-.214, .083, -15], [-.077, .034, 3], [.064, -.046, 63], [.195, .053, 120]].flatMap(([x, z, yaw], i) => [
        S([.069, .021, .127], [x, .072, z], i % 2 ? PAL.clay : PAL.terracotta, { ...enamel, rot: [0, yaw, 0] }),
        S([.034, .016, .039], [x + .025, .079, z - .041], PAL.coral, enamel),
      ]),
    ],
  },
  {
    id: 'two-at-the-window', name: 'Two at the Window', height: .255,
    desc: 'A pair of brass binoculars on a plum-lined rest, lenses turned towards the lane.',
    condition: 'As Watcher, see the Mafia kill carrier and another Village player visit the same target.',
    parts: [
      B([.46, .042, .405], [0, 0, 0], PAL.walnut, wood),
      B([.405, .038, .354], [0, .036, 0], PAL.plum, { role: 'fabric' }),
      B([.122, .052, .13], [0, .13, 0], PAL.brass, metal),
      S([.068, .065, .068], [0, .177, -.079], PAL.iron, metal),
      ...sides.flatMap(x => [
        C([.144, .331, .144], [x * .102, -.003, 0], PAL.charcoal, { ...metal, rot: [90, 0, 0] }),
        C([.179, .06, .179], [x * .102, .111, .144], PAL.brass, { ...metal, rot: [90, 0, 0] }),
        S([.139, .138, .034], [x * .102, .071, .177], PAL.sea, { role: 'glass' }),
        C([.129, .06, .129], [x * .102, .111, -.146], PAL.brass, { ...metal, rot: [90, 0, 0] }),
        S([.089, .088, .024], [x * .102, .096, -.18], PAL.navy, { role: 'glass' }),
      ]),
    ],
  },
  {
    id: 'false-portrait', name: 'False Portrait', height: .59,
    desc: 'A painted face in a crooked little frame. It looks terribly respectable.',
    condition: 'As Framer, make an otherwise Village Seer reading come back as Mafia.',
    parts: [
      B([.481, .041, .291], [0, 0, 0], PAL.walnut, wood),
      B([.06, .273, .061], [.07, .039, -.083], PAL.honey, { ...wood, rot: [-17, 0, -8] }),
      B([.386, .418, .074], [0, .108, 0], PAL.brass, { ...metal, rot: [0, 0, -12] }),
      B([.315, .346, .079], [0, .144, 0], PAL.plum, { ...enamel, rot: [0, 0, -12] }),
      B([.274, .297, .081], [0, .169, 0], PAL.powder, { ...enamel, rot: [0, 0, -12] }),
      S([.135, .098, .034], [.037, .207, .045], PAL.navy, enamel),
      S([.103, .134, .034], [.007, .271, .046], PAL.sand, enamel),
      S([.111, .041, .039], [.012, .377, .051], PAL.charcoal, enamel),
      ...sides.map(x => S([.012, .013, .013], [.007 + x * .024, .335, .069], PAL.charcoal, enamel)),
      T([.12, .016, .12], [0, .339, -.049], PAL.honey, { ...wood, rot: [90, 0, 0] }),
    ],
  },
  {
    id: 'blank-nameplate', name: 'Blank Nameplate', height: .295,
    desc: 'A polished brass nameplate on walnut, with every letter carefully left out.',
    condition: 'As Janitor, conceal a Mafia kill victim’s role in a game with role reveals enabled.',
    parts: [
      B([.595, .044, .232], [0, 0, 0], PAL.walnut, wood),
      B([.538, .217, .114], [0, .042, 0], PAL.iron, metal),
      B([.546, .035, .117], [0, .256, 0], PAL.walnut, wood),
      ...sides.flatMap(z => [
        B([.457, .134, .025], [0, .081, z * .067], PAL.brass, { ...metal, t: 'brushed-lines' }),
        ...sides.map(x => S([.031, .031, .016], [x * .196, .131, z * .085], PAL.iron, metal)),
      ]),
    ],
  },
  {
    id: 'last-orders', name: 'Last Orders', height: .327,
    desc: 'Two pewter cups on a dark coaster, still waiting for their owners.',
    condition: 'As the Serial Killer or Mafia kill carrier, kill each other in the same attack batch.',
    parts: [
      B([.651, .045, .399], [0, 0, 0], PAL.walnut, { ...wood, r: .1 }),
      ...sides.flatMap((side, index) => {
        const x = side * .15, z = side * .043, height = index ? .245 : .276;
        return [
          C([.167, height, .167], [x, .045, z], index ? PAL.iron : '#908887', { ...metal, taper: 1.19 }),
          C([.157, .017, .157], [x, .029 + height, z], PAL.charcoal, metal),
          T([.209, .026, .209], [x, .031 + height, z], '#b9a9a0', metal),
          T([.155, .028, .155], [x + side * .098, .102, z], PAL.iron, { ...metal, rot: [90, 0, 0] }),
        ];
      }),
    ],
  },
  {
    id: 'one-dent', name: 'One Dent', height: .522,
    desc: 'A battered tin shield on a stand. One bright dent catches the light.',
    condition: 'Absorb an attack with Bulletproof and survive the rest of the night.',
    parts: [
      B([.466, .052, .31], [0, 0, 0], PAL.walnut, wood),
      B([.073, .31, .072], [.072, .049, -.127], PAL.honey, { ...wood, rot: [-17, 0, 0] }),
      C([.384, .063, .384], [0, .239, 0], PAL.iron, { ...metal, rot: [90, 0, 0], seg: 10 }),
      T([.418, .033, .418], [0, .252, .028], '#b3a5a0', { ...metal, rot: [90, 0, 0], seg: 10 }),
      S([.1, .093, .034], [0, .219, .046], PAL.brass, metal),
      S([.085, .077, .02], [.105, .311, .032], PAL.charcoal, metal),
      T([.094, .018, .091], [.106, .311, .047], '#a49b9a', { ...metal, rot: [90, 0, -28], seg: 7 }),
      B([.11, .075, .036], [0, .22, -.045], PAL.walnut, wood),
    ],
  },
  {
    id: 'second-address', name: 'Second Address', height: .315,
    desc: 'Two old house-number plates propped on a potter’s shelf.',
    condition: 'As a voted-out Bomb, kill the redirected target of your daytime nomination.',
    parts: [
      B([.601, .052, .234], [0, 0, 0], PAL.honey, wood),
      ...sides.flatMap((side, index) => {
        const x = side * .144;
        const colour = index ? PAL.navy : PAL.coral;
        return [
          B([.243, .254, .078], [x, .051, 0], colour, { ...enamel, r: .035 }),
          ...sides.flatMap(z => [
            B([.201, .208, .016], [x, .071, z * .043], PAL.linen, enamel),
            B([.163, .175, .018], [x, .087, z * .053], colour, enamel),
            ...[.112, .162, .211].map(y => B([.075, .013, .011], [x, y, z * .067], PAL.linen, enamel)),
            B([.014, .046, .012], [x + z * .03, .169, z * .067], PAL.linen, enamel),
            B([.014, .045, .012], [x + z * (index ? .03 : -.03), .118, z * .067], PAL.linen, enamel),
          ]),
        ];
      }),
    ],
  },
  {
    id: 'mind-the-step', name: 'Mind the Step', height: .462,
    desc: 'A crooked doorbell on a dark wood plaque, with a brass push worn smooth.',
    condition: 'As Paranoid Gun Owner, kill a visiting investigator with your retaliation.',
    parts: [
      B([.341, .049, .238], [0, 0, 0], PAL.walnut, wood),
      B([.231, .371, .075], [0, .061, 0], PAL.iron, { ...metal, rot: [0, 0, -10] }),
      B([.185, .297, .086], [0, .092, 0], PAL.navy, { ...enamel, rot: [0, 0, -10] }),
      ...sides.flatMap(z => [
        S([.126, .126, .063], [-.017, .164, z * .065], PAL.brass, metal),
        S([.077, .077, .028], [-.017, .188, z * .099], PAL.butter, enamel),
        S([.032, .032, .019], [.015, .32, z * .051], PAL.brass, metal),
      ]),
    ],
  },
  {
    id: 'unclaimed-invitation', name: 'Unclaimed Invitation', height: .114,
    desc: 'A sealed lavender envelope resting in a shallow walnut tray.',
    condition: 'Kill the intended Cult recruit that night while the Cult Leader survives.',
    parts: [
      B([.579, .051, .401], [0, 0, 0], PAL.walnut, { ...wood, r: .085 }),
      B([.5, .021, .326], [0, .044, 0], PAL.honey, { ...wood, r: .055 }),
      B([.398, .024, .246], [0, .06, 0], PAL.lilac, { ...paper, rot: [0, 13, 0] }),
      B([.206, .01, .012], [-.086, .084, -.021], PAL.plum, { ...paper, rot: [0, -35, 0] }),
      B([.206, .01, .012], [.092, .084, -.027], PAL.plum, { ...paper, rot: [0, 45, 0] }),
      C([.079, .02, .079], [.005, .087, .041], PAL.tomato, enamel),
      S([.034, .01, .034], [.005, .104, .041], PAL.coral, enamel),
    ],
  },
  {
    id: 'old-habits', name: 'Old Habits', height: .351,
    desc: 'A reversible desk sign with a brass sun on one face and a pale moon on the other.',
    condition: 'After joining the Cult, get a later report from your original Seer or Tracker ability.',
    parts: [
      B([.587, .058, .264], [0, 0, 0], PAL.walnut, wood),
      ...sides.map(x => C([.036, .241, .036], [x * .244, .056, 0], PAL.brass, metal)),
      B([.439, .277, .057], [0, .073, 0], PAL.honey, wood),
      B([.385, .219, .016], [0, .102, .032], PAL.navy, enamel),
      B([.385, .219, .016], [0, .102, -.032], PAL.plum, enamel),
      S([.109, .109, .022], [0, .156, .048], PAL.brass, metal),
      ...sides.flatMap(x => [
        B([.035, .01, .012], [x * .087, .205, .047], PAL.butter, enamel),
        B([.01, .035, .012], [0, .187 + x * .088, .047], PAL.butter, enamel),
      ]),
      S([.125, .125, .022], [-.009, .147, -.047], PAL.cream, enamel),
      S([.104, .104, .02], [.017, .172, -.058], PAL.plum, enamel),
    ],
  },
];

export const werewolfInteractionFurniture: FurnitureDef[] = designs.map(({ condition, ...design }) => ({
  ...design, theme: 'werewolf', kind: 'floor', size: [1, 1], small: true, price: null,
  source: { type: 'interaction', id: 'werewolf', label: condition },
}));
