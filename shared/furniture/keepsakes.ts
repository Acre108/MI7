import type { FurnitureDef } from '../types';
import { B, C, S, PAL } from './parts';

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
];
