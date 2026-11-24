import type { FurnitureDef } from '../types';
import { B, C, S, T, PAL, game } from './parts';

export const keepsakeFurniture: FurnitureDef[] = [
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
