import { S, K } from '../furniture/parts';
import type { PetDef } from '../pets';

const fur = '#cf966d', cream = '#ffe6cd';
export const rabbit: PetDef = {
  id: 'clover-rabbit', name: 'Clover Rabbit', price: 65, speed: 1.45,
  desc: 'A little lop-eared rabbit that hops around your apartment and pauses to sniff the floor.',
  likedFurniture: 'knit-rug',
  idle: ['sniff', 'rest'],
  parts: {
    body: [S([.52,.48,.69],[0,.12,-.05],fur)],
    head: [S([.43,.39,.42],[0,.35,.23],fur), S([.22,.14,.12],[0,.39,.43],cream),
      ...[-1,1].flatMap(side => [
        S([.13,.40,.14],[side*.19,.52,.19],fur,{rot:[-18,0,side*27]}),
        S([.065,.075,.055],[side*.14,.55,.395],'#443936')]),
      K([.075,.055,.06],[0,.46,.47],'#b77773')],
    feet: [-1,1].map(side => S([.18,.17,.31],[side*.17,.03,.10],cream)),
    tail: [S([.23,.23,.22],[0,.25,-.4],cream)],
  },
};
