import type { FurnitureDef } from '../types';
import { initialReversiBoard, REVERSI_PRIZE, REVERSI_SIZE, REVERSI_WINS } from '../reversi';
import { GO_PRIZE, GO_SIZE, GO_WINS } from '../go';
import { WEREWOLF_GUESS_MILESTONES, WEREWOLF_MILESTONES, WEREWOLF_PRIZE, WEREWOLF_WINS } from '../werewolf';
import { B, C, K, S, T, PAL, game, quiz } from './parts';
import { fourLettersFurniture } from './fourLetters';
import { chessSetFurniture } from './chessSet';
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
  ...chessSetFurniture,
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
    id: WEREWOLF_PRIZE, name: 'Harvest Moon Lamp', theme: 'keepsakes',
    desc: 'A full moon on a walnut stand, warm enough to argue by. Won at Werewolf.',
    source: game('werewolf', `Win ${WEREWOLF_WINS} counted game of Werewolf`),
    kind: 'floor', size: [1, 1], height: .62, small: true, light: true, price: null,
    parts: [
      C([.34, .06, .34], [0, 0, 0], PAL.walnut, { role: 'wood' }),
      C([.05, .2, .05], [0, .06, 0], PAL.brass, { role: 'metal' }),
      T([.3, .03, .3], [0, .41, 0], PAL.brass, { role: 'metal' }),
      S([.32, .32, .32], [0, .25, 0], '#f3d38a', { t: 'glow' }),
      // Two faint craters, on both faces so it reads from every side.
      ...[-1, 1].flatMap(side => [
        S([.07, .07, .03], [-.05, .45, side * .145], '#e2b86c'),
        S([.05, .05, .03], [.06, .35, side * .145], '#e2b86c'),
      ]),
    ],
  },
  ...werewolfMilestoneFurniture(),
  ...werewolfGuessFurniture(),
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

function werewolfGuessFurniture(): FurnitureDef[] {
  const source = (prize: string) => {
    const { guesses } = WEREWOLF_GUESS_MILESTONES.find(m => m.prize === prize)!;
    return game('werewolf', `Make ${guesses} correct graveyard guesses in Werewolf`);
  };
  return [
    {
      id: 'ghost-in-a-jar', name: 'Ghost in a Jar', theme: 'keepsakes', kind: 'floor', size: [1, 1],
      desc: 'A little porcelain ghost under glass. It looks like it knows something.',
      source: source('ghost-in-a-jar'), height: .56, small: true, price: null,
      parts: [
        C([.41, .06, .41], [0, 0, 0], PAL.plum, { role: 'hard' }),
        C([.37, .4, .37], [0, .06, 0], PAL.powder, { role: 'glass' }),
        C([.39, .06, .39], [0, .46, 0], PAL.honey, { role: 'wood' }),
        S([.08, .04, .08], [0, .52, 0], PAL.brass, { role: 'metal' }),
        S([.21, .28, .17], [0, .11, 0], PAL.white, { role: 'hard' }),
        ...[-.06, 0, .06].map(x => S([.075, .09, .13], [x, .105, 0], PAL.white, { role: 'hard' })),
        ...[-1, 1].flatMap(side => [-.039, .039].map(x =>
          S([.022, .032, .02], [x, .275, side * .079], PAL.charcoal, { role: 'hard' }))),
      ],
    },
    {
      id: 'graveyard-abacus', name: 'Graveyard Abacus', theme: 'keepsakes', kind: 'floor', size: [1, 1],
      desc: 'Lilac and brass beads for keeping count after lights out.',
      source: source('graveyard-abacus'), height: .5, small: true, price: null,
      parts: [
        B([.56, .06, .24], [0, 0, 0], PAL.walnut, { role: 'wood' }),
        ...[-.24, .24].map(x => B([.042, .42, .095], [x, .06, 0], PAL.walnut, { role: 'wood' })),
        B([.52, .04, .095], [0, .46, 0], PAL.honey, { role: 'wood' }),
        ...[.15, .25, .35].flatMap((y, row) => [
          C([.019, .46, .019], [0, y - .23, 0], PAL.brass, { role: 'metal', rot: [0, 0, 90] }),
          ...[-.16, -.1, .04, .105, .17].map((x, index) =>
            S([.06, .074, .074], [x + (index < 2 ? row * .025 : 0), y - .037, 0],
              (row + index) % 2 ? PAL.lilac : PAL.brass, { role: (row + index) % 2 ? 'hard' : 'metal' })),
        ]),
      ],
    },
    {
      id: 'midnight-bell', name: 'Midnight Bell', theme: 'keepsakes', kind: 'floor', size: [1, 1],
      desc: 'A dark bronze bell on a walnut stand, with a moon on either face.',
      source: source('midnight-bell'), height: .74, small: true, price: null,
      parts: [
        B([.61, .07, .39], [0, 0, 0], PAL.walnut, { role: 'wood' }),
        ...[-.245, .245].map(x => B([.065, .61, .09], [x, .07, 0], PAL.walnut, { role: 'wood' })),
        B([.56, .064, .09], [0, .676, 0], PAL.honey, { role: 'wood' }),
        T([.12, .023, .12], [0, .58, 0], PAL.iron, { role: 'metal', rot: [90, 0, 0] }),
        C([.32, .32, .32], [0, .244, 0], '#a37855', { taper: .52, role: 'metal' }),
        C([.38, .052, .38], [0, .207, 0], PAL.brass, { role: 'metal' }),
        S([.085, .08, .085], [0, .16, 0], PAL.iron, { role: 'metal' }),
        ...[-1, 1].map(side => S([.062, .062, .022], [0, .365, side * .127], PAL.butter, { role: 'metal' })),
      ],
    },
  ];
}

/** Werewolf's milestone keepsakes, for 5, 10 and 50 counted wins on either side. Each label
 *  quotes its milestone, so changing one in shared/werewolf.ts changes what players read. */
function werewolfMilestoneFurniture(): FurnitureDef[] {
  const label = (prize: string) => {
    const wins = WEREWOLF_MILESTONES.find(m => m.prize === prize)!.wins;
    return { wins, source: game('werewolf', `Win ${wins} counted games of Werewolf`) };
  };
  const lantern = label('night-watch-lantern');
  const crystal = label('seers-crystal');
  const vane = label('moonlit-weathervane');
  return [
    {
      id: 'night-watch-lantern', name: 'Night Watch Lantern', theme: 'keepsakes',
      desc: `The lantern the village carries on its rounds. Lit for ${lantern.wins} wins at Werewolf.`,
      source: lantern.source, kind: 'floor', size: [1, 1], height: .72, small: true, light: true, price: null,
      parts: [
        B([.34, .05, .34], [0, 0, 0], PAL.walnut, { role: 'wood' }),
        // Four iron posts round a warm pane on every side, so it reads from all four views.
        ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, z]) => C([.035, .4, .035], [x * .13, .05, z * .13], PAL.iron, { role: 'metal' })),
        B([.24, .36, .24], [0, .07, 0], PAL.glow, { t: 'glow' }),
        B([.32, .04, .32], [0, .45, 0], PAL.iron, { role: 'metal' }),
        K([.32, .16, .32], [0, .49, 0], PAL.charcoal, { role: 'metal' }),
        T([.12, .025, .12], [0, .67, 0], PAL.brass, { role: 'metal', rot: [90, 0, 0] }),
      ],
    },
    {
      id: 'seers-crystal', name: 'Seer’s Crystal', theme: 'keepsakes',
      desc: `A clouded crystal on a carved stand. It knows who the wolf is, and it isn’t telling. For ${crystal.wins} wins at Werewolf.`,
      source: crystal.source, kind: 'floor', size: [1, 1], height: .6, small: true, light: true, price: null,
      parts: [
        C([.36, .06, .36], [0, 0, 0], PAL.walnut, { role: 'wood' }),
        C([.12, .16, .12], [0, .06, 0], PAL.honey, { role: 'wood' }),
        T([.24, .05, .24], [0, .22, 0], PAL.brass, { role: 'metal' }),
        S([.34, .34, .34], [0, .24, 0], '#d9c8f2', { t: 'glow' }),
        S([.12, .1, .12], [.04, .36, .02], PAL.plum),
      ],
    },
    {
      id: 'moonlit-weathervane', name: 'Moonlit Weathervane', theme: 'keepsakes',
      desc: `An iron wolf running under a glowing moon, turning with the wind. For ${vane.wins} wins at Werewolf, which is a lot of arguing.`,
      source: vane.source, kind: 'floor', size: [1, 1], height: 1.66, light: true, price: null,
      parts: [
        B([.44, .14, .44], [0, 0, 0], PAL.stone, { role: 'hard' }),
        C([.05, .92, .05], [0, .14, 0], PAL.iron, { role: 'metal' }),
        // The compass arms, one each way.
        B([.5, .03, .03], [0, .9, 0], PAL.brass, { role: 'metal' }),
        B([.03, .03, .5], [0, .9, 0], PAL.brass, { role: 'metal' }),
        ...[[.25, 0], [-.25, 0], [0, .25], [0, -.25]].map(([x, z]) => S([.06, .06, .06], [x, .88, z], PAL.brass, { role: 'metal' })),
        // The wolf, mid-stride, cut from black iron so its outline reads against any wall.
        B([.5, .14, .07], [-.02, 1.2, 0], PAL.charcoal, { role: 'metal' }),
        B([.16, .2, .07], [.2, 1.2, 0], PAL.charcoal, { role: 'metal' }),
        B([.17, .13, .07], [.32, 1.32, 0], PAL.charcoal, { role: 'metal' }),
        B([.11, .06, .06], [.43, 1.33, 0], PAL.charcoal, { role: 'metal' }),
        K([.05, .09, .05], [.28, 1.44, 0], PAL.charcoal, { role: 'metal' }),
        K([.05, .09, .05], [.35, 1.44, 0], PAL.charcoal, { role: 'metal' }),
        B([.24, .05, .06], [-.33, 1.3, 0], PAL.charcoal, { role: 'metal', rot: [0, 0, 35] }),
        ...[-.2, -.11, .12, .21].map((x, i) => B([.04, .17, .05], [x, 1.04, 0], PAL.charcoal, { role: 'metal', rot: [0, 0, i % 2 ? 20 : -20] })),
        // The moon it runs under, glowing, with a brass rim.
        T([.22, .035, .22], [-.1, 1.54, 0], PAL.brass, { role: 'metal', rot: [90, 0, 0] }),
        S([.16, .16, .06], [-.1, 1.54, 0], PAL.butter, { t: 'glow' }),
      ],
    },
  ];
}
