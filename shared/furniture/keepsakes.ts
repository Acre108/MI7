import type { FurnitureDef } from '../types';
import { initialReversiBoard, REVERSI_PRIZE, REVERSI_SIZE, REVERSI_WINS } from '../reversi';
import { GO_PRIZE, GO_SIZE, GO_WINS } from '../go';
import { B, C, K, S, T, PAL, game, quiz } from './parts';
import { fourLettersFurniture } from './fourLetters';
import { starSignFurniture } from './starSign';
import { ninePointsLamps } from './ninePoints';
import { personaKeepsakes } from './personaKeepsakes';

export const keepsakeFurniture: FurnitureDef[] = [
  {
    id: GO_PRIZE, name: 'Go Board', theme: 'keepsakes', kind: 'floor', size: [1, 1], height: .14, small: true, price: null,
    desc: 'A honeywood Go board with two bowls of stones.',
    source: game('go', `Win ${GO_WINS} completed game of Go`),
    parts: [
      B([.66, .07, .66], [-.09, 0, 0], PAL.honey, { role: 'wood', r: .015 }),
      ...Array.from({ length: GO_SIZE }, (_, i) => {
        const offset = (i - (GO_SIZE - 1) / 2) * .068;
        return [
          B([.546, .003, .004], [-.09, .07, offset], PAL.bark, { r: 0 }),
          B([.004, .003, .546], [-.09 + offset, .07, 0], PAL.bark, { r: 0 }),
        ];
      }).flat(),
      ...[-.19, .19].flatMap((z, i) => [
        C([.18, .10, .18], [.34, 0, z], PAL.walnut, { role: 'wood' }),
        S([.149, .055, .149], [.34, .095, z], i === 0 ? '#302e34' : PAL.cream),
      ]),
    ],
  },
  {
    id: REVERSI_PRIZE, name: 'Reversi Board', theme: 'keepsakes',
    desc: 'A walnut board with a green playing surface and four discs ready to play.',
    source: game('reversi', `Win ${REVERSI_WINS} completed game of Reversi`),
    kind: 'floor', size: [1, 1], height: .09, small: true, price: null,
    parts: [
      B([.76, .052, .76], [0, 0, 0], PAL.walnut, { role: 'wood' }),
      ...initialReversiBoard().flatMap((disc, i) => {
        const x = (i % REVERSI_SIZE - 3.5) * .086;
        const z = (Math.floor(i / REVERSI_SIZE) - 3.5) * .086;
        return [
          B([.083, .008, .083], [x, .052, z], '#628672', { r: 0 }),
          ...(disc ? [C([.065, .026, .065], [x, .06, z], disc === 'white' ? PAL.cream : '#302e34')] : []),
        ];
      }),
    ],
  },
  {
    id: 'wordcel-writing-desk', name: 'The Neverending Draft', theme: 'keepsakes',
    desc: 'A walnut writing desk with an open book that turns its own pages.',
    source: { type: 'combination', id: 'wordcel-shape-rotator', outcome: 'Wordcel', label: 'Unlock Wordcel in Quiz results' },
    kind: 'floor', size: [2, 1], height: 1.26, price: null,
    parts: [
      ...[-.73,.73].flatMap(x => [-.31,.31].map(z => B([.095,.74,.095],[x,0,z],PAL.walnut,{role:'wood'}))),
      B([1.65,.13,.62],[0,.58,0],PAL.walnut,{role:'wood'}),
      B([1.84,.095,.86],[0,.73,0],PAL.honey,{role:'wood'}),
      ...[-.42,.42].map(x => B([.13,.035,.03],[x,.63,.32],PAL.brass,{role:'metal'})),
      B([.83,.035,.56],[0,.826,0],PAL.plum,{role:'fabric'}),
      ...[-.2,.2].map(x => B([.39,.075,.52],[x,.859,0],PAL.linen)),
      ...[-.2,.2].flatMap(x => [-.13,-.05,.03,.11].map(z => B([.23,.004,.012],[x,.935,z],PAL.bark))),
      C([.13,.11,.13],[-.65,.826,-.13],PAL.navy), B([.025,.26,.025],[-.65,.91,-.13],PAL.brass,{rot:[0,0,16]}),
    ],
    animation: { kind: 'turn-page', pivot: [0,.943,0], parts: [
      B([.30,.008,.49],[.15,0,0],PAL.cream),
      ...[-.13,-.05,.03,.11].map(z => B([.21,.004,.012],[.15,.008,z],PAL.bark)),
    ] },
  },
  {
    id: 'orbiting-solid', name: 'The Orbiting Solid', theme: 'keepsakes',
    desc: 'A two-tone crystal turns slowly in the air above its brass display stand.',
    source: { type: 'combination', id: 'wordcel-shape-rotator', outcome: 'Shape Rotator', label: 'Unlock Shape Rotator in Quiz results' },
    kind: 'floor', size: [1, 1], height: 1.41, price: null,
    parts: [
      C([.78,.10,.78],[0,0,0],PAL.navy,{seg:8,role:'hard'}),
      C([.48,.30,.48],[0,.10,0],PAL.navy,{taper:.72,seg:8,role:'hard'}),
      C([.50,.055,.50],[0,.40,0],PAL.brass,{role:'metal'}),
    ],
    animation: { kind: 'hover-spin', pivot: [0,.96,0], parts: [
      K([.61,.37,.61],[0,0,0],PAL.sea,{seg:4,role:'hard'}),
      K([.61,.37,.61],[0,-.37,0],PAL.plum,{seg:4,rot:[180,0,0],role:'hard'}),
      C([.62,.028,.62],[0,-.014,0],PAL.brass,{seg:4,r:0,role:'metal'}),
    ] },
  },
  {
    id: 'paper-lantern-lamp', name: 'Paper Lantern Floor Lamp', theme: 'keepsakes',
    desc: 'Oak feet hold a ribbed paper shade just above the floor.',
    source: { type: 'persona', id: 'four-letters', outcome: 'INFJ', label: 'Get INFJ in Four Letters' },
    kind: 'floor', size: [1, 1], height: 1.35, light: true, price: null,
    parts: [
      ...[-1, 1].flatMap(x => [-1, 1].map(z => B([.07,.38,.07], [x*.19,0,z*.19], PAL.oak, { role: 'wood' }))),
      C([.64,1.03,.64],[0,.30,0],PAL.glow,{t:'glow'}),
      ...Array.from({length: 8}, (_, i) => C([.65,.025,.65],[0,.31+i*.145,0],PAL.pine,{role:'wood'})),
    ],
  },
  {
    id: 'card-index-cabinet', name: 'Card-Index Cabinet', theme: 'keepsakes',
    desc: 'Six little drawers, each with a brass plate for a handwritten label.',
    source: { type: 'persona', id: 'four-letters', outcome: 'ISTJ', label: 'Get ISTJ in Four Letters' },
    kind: 'floor', size: [1, 1], height: .9, surface: .9, price: null,
    parts: [
      B([.9,.9,.72],[0,0,0], PAL.honey, {role:'wood'}),
      ...[-.215,.215].flatMap(x => [0,1,2].flatMap(row => {
        const y = .05 + row*.28;
        return [B([.40,.25,.04],[x,y,.37],PAL.oak,{role:'wood'}),
          B([.18,.07,.025],[x,y+.13,.40],PAL.brass,{role:'metal'}),
          S([.055,.055,.055],[x,y+.045,.41],PAL.brass,{role:'metal'})];
      })),
    ],
  },
  ...fourLettersFurniture,
  ...starSignFurniture,
  ...ninePointsLamps,
  ...personaKeepsakes,
  {
    id: 'hearth-bread-cart', name: 'Hearth Bread Cart', theme: 'keepsakes',
    desc: 'Three scored loaves and ten rolls on a gingham-lined cart from Hearth Bakery.',
    source: quiz('bakers-dozen', 'Perfect score in Baker’s Dozen'),
    kind: 'floor', size: [2, 1], height: 1.15, price: null,
    parts: [
      ...[-.66, .66].flatMap(x => [-.34, .34].flatMap(z => [
        C([.29, .065, .29], [x, .113, z], '#585056', { role: 'metal', rot: [90, 0, 0] }),
        C([.203, .074, .203], [x, .105, z], PAL.honey, { role: 'wood', rot: [90, 0, 0] }),
        C([.069, .105, .069], [x, .09, z], PAL.brass, { role: 'metal', rot: [90, 0, 0] }),
        B([.087, .72, .084], [x, .137, z * .88], PAL.oak, { role: 'wood', t: 'wood' }),
      ])),
      B([1.61, .074, .66], [0, .4, 0], PAL.oak, { role: 'wood', t: 'wood' }),
      B([1.73, .10, .73], [0, .796, 0], PAL.oak, { role: 'wood', t: 'wood' }),
      B([1.58, .017, .625], [0, .896, 0], PAL.cream, { role: 'fabric', t: 'gingham', c2: '#b64a50' }),
      ...[-.295, .295].flatMap(z => [
        B([1.64, .074, .056], [0, .903, z * 1.14], PAL.honey, { role: 'wood' }),
        B([1.12, .151, .036], [0, .674, z * 1.16], PAL.cream, { role: 'fabric', t: 'gingham', c2: '#b64a50' }),
        B([.31, .06, .071], [.788, .775, z], PAL.walnut, { role: 'wood' }),
      ]),
      B([.061, .061, .645], [.912, .775, 0], PAL.walnut, { role: 'wood' }),
      ...[-.814, .814].map(x => B([.06, .073, .703], [x, .903, 0], PAL.honey, { role: 'wood' })),
      ...[-.47, 0, .47].flatMap((x, i) => [
        S([.40, .219, .45], [x, .905, 0], ['#cc8c53', '#a96a47', '#bb7649'][i]),
        ...[-.12, 0, .12].map(z => S([.19, .024, .036], [x, 1.117 - z * z * 1.25, z], '#efc28a', { rot: [0, 18, 0] })),
      ]),
      ...[-.428, -.214, 0, .214, .428].flatMap((x, i) => [-.117, .117].map((z, row) =>
        S([.182, .112, .161], [x, .466, z], (i + row) % 2 ? '#c28448' : '#deb073'))),
    ],
  },
  {
    id: 'chime-mobile', name: 'Chime Mobile', theme: 'keepsakes',
    desc: 'Five brass tubes on a wooden ring, tuned to the tune you played back. Won at Wind Chimes.',
    source: game('chimes', 'Play back a 9-note tune in Wind Chimes'),
    kind: 'wall', size: [1, 2], height: 1.0, price: null,
    parts: [
      // A bracket out from the wall, a ring, and tubes of falling lengths round it.
      B([.06,.06,.36],[0,.9,.18],PAL.brass,{role:'metal'}),
      C([.04,.08,.04],[0,.82,.33],PAL.brass,{role:'metal'}),
      T([.36,.045,.36],[0,.79,.33],PAL.honey,{role:'wood'}),
      ...[0,1,2,3,4].map(i => {
        const a = (i / 5) * Math.PI * 2, len = .5 - i * .05;
        return C([.05,len,.05],[Math.sin(a)*.14,.79-len,.33+Math.cos(a)*.14],'#d9c48a',{role:'metal'});
      }),
      S([.09,.09,.09],[0,.46,.33],PAL.honey,{role:'wood'}),
      C([.012,.2,.012],[0,.27,.33],PAL.linen),
      B([.16,.16,.02],[0,.12,.33],PAL.coral,{role:'fabric',r:.02}),
    ],
  },
];
