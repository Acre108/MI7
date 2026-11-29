import type { FurnitureDef, Part } from '../types';
import { B, C, S, T, PAL as P } from './parts';

const wood = { role: 'wood', t: 'wood' } as const;
const cloth = { role: 'fabric', t: 'fabric' } as const;
const metal = { role: 'metal' } as const;

function floor(outcome: string, id: string, name: string, desc: string, size: FurnitureDef['size'], height: number,
  parts: Part[], features: Pick<FurnitureDef, 'surface' | 'seat' | 'light' | 'table'> = {}): FurnitureDef {
  return { id, name, desc, size, height, kind: 'floor', theme: 'keepsakes', price: null, parts, ...features,
    source: { type: 'persona', id: 'four-letters', outcome, label: `Get ${outcome} in Four Letters` } };
}

function wall(outcome: string, id: string, name: string, desc: string, size: FurnitureDef['size'], height: number,
  parts: Part[], light?: true): FurnitureDef {
  return { ...floor(outcome, id, name, desc, size, height, parts, { light }), kind: 'wall' };
}

function legs(x: number, z: number, height: number, color: string) {
  return [-x, x].flatMap(px => [-z, z].map(pz => B([.09,height,.09],[px,0,pz],color,wood)));
}

export const fourLettersFurniture: FurnitureDef[] = [
  floor('ISFJ', 'tea-trolley', 'Tea Trolley', 'A sage trolley with a pot of tea and cups at the ready.', [2,1], 1.04, [
    ...legs(.67,.29,.86,P.sage),
    ...[.17,.72].map(y => B([1.57,.08,.72],[0,y,0],P.sage,wood)),
    ...[-.69,.69].flatMap(x => [-.29,.29].map(z => C([.14,.06,.14],[x,.026,z],P.iron,{...metal,rot:[90,0,0]}))),
    S([.36,.23,.28],[-.23,.33,0],P.cream), C([.16,.045,.16],[-.23,.50,0],P.butter),
    T([.13,.11,.045],[-.41,.38,0],P.cream),
    ...[.18,.36].map(x => C([.15,.11,.15],[x,.25,0],P.cream,{taper:1.12})),
    B([.07,.045,.59],[.71,.995,0],P.brass,metal),
    ...[-.24,.24].map(z => B([.07,.22,.07],[.71,.80,z],P.sage,wood)),
  ], { surface: .8 }),
  floor('INTJ', 'drafting-table', 'Drafting Table', 'A tilted blueprint and an adjustable lamp for plans in progress.', [2,1], 1.54, [
    ...legs(.64,.28,.84,P.navy), B([1.61,.10,.73],[0,.91,0],P.walnut,{...wood,rot:[-19,0,0]}),
    B([1.03,.018,.49],[-.13,.974,.02],P.navy,{rot:[-19,0,0]}),
    ...[-.19,-.04,.11,.26].map(z => B([.91,.008,.012],[-.13,1.014-z*.344,z],P.powder)),
    B([.055,.46,.055],[.63,1.0,-.24],P.iron,{...metal,rot:[-25,0,0]}),
    C([.29,.13,.26],[.63,1.37,-.10],P.brass,{...metal,rot:[18,0,0],taper:.65}),
  ]),
  floor('ISTP', 'tinkerer-tool-station', 'Tinkerer’s Tool Station', 'A sturdy workbench with the tools left close at hand.', [2,1], 1.45, [
    ...legs(.65,.28,.85,P.charcoal), B([1.65,.13,.75],[0,.78,0],P.oak,wood),
    B([1.49,.54,.11],[0,.91,-.27],P.terracotta,wood),
    B([.08,.38,.05],[-.45,.99,-.18],P.iron,{...metal,rot:[0,0,24]}),
    C([.18,.06,.17],[-.53,1.30,-.16],P.brass,{...metal,rot:[90,0,0]}),
    B([.055,.33,.055],[.04,.99,-.16],P.walnut,wood), B([.24,.085,.10],[.04,1.25,-.16],P.iron,metal),
    T([.31,.29,.06],[.42,1.01,-.15],P.charcoal),
  ]),
  floor('ISFP', 'pottery-wheel', 'Pottery Wheel', 'A clay wheel with a half-thrown lilac pot.', [1,1], 1.03, [
    C([.72,.12,.72],[0,0,0],P.clay), C([.49,.54,.49],[0,.12,0],P.lilac,{taper:.87}),
    C([.75,.095,.75],[0,.66,0],P.iron,metal), C([.34,.23,.34],[0,.755,0],P.clay,{taper:.79}),
    T([.29,.045,.29],[0,.98,0],P.lilac), B([.16,.05,.22],[.24,.12,.31],P.walnut,wood),
  ]),
  floor('INFP', 'window-seat-nook', 'Window-Seat Nook', 'A moon-cushioned bench in dusky blue and lilac.', [2,1], .97, [
    ...legs(.66,.31,.37,P.walnut), B([1.67,.13,.77],[0,.31,0],P.navy,wood),
    B([1.58,.12,.70],[0,.38,.02],P.lilac,cloth), B([1.67,.52,.13],[0,.45,-.31],P.navy,wood),
    ...[-.75,.75].map(x => B([.15,.26,.71],[x,.47,0],P.navy,wood)),
    B([.39,.37,.13],[-.42,.53,-.15],P.plum,{...cloth,rot:[-12,0,14]}),
    S([.39,.42,.17],[.31,.51,-.12],P.powder,cloth),
    T([.23,.24,.04],[.29,.61,-.019],P.butter,{rot:[0,0,-22]}),
  ], { seat: .5 }),
  floor('INTP', 'jigsaw-table', 'Half-Done Jigsaw Table', 'Interlocking pieces cover a low table, with one gap left to solve.', [2,2], .61, [
    ...legs(.71,.65,.48,P.navy), B([1.71,.1,1.63],[0,.46,0],P.navy,wood),
    B([1.37,.025,1.24],[0,.56,0],P.cream,wood),
    ...[P.sea,P.mint,P.butter,P.lilac,P.navy,P.mint,P.lilac,P.sea].flatMap((color,i) => {
      const x = (i % 3 - 1)*.32, z = (Math.floor(i / 3)-1)*.29;
      return [B([.31,.018,.28],[x,.585,z],color,{r:.015}), C([.11,.019,.11],[x+.145,.584,z-.035],color)];
    }),
    B([.29,.024,.21],[.54,.586,.47],P.coral,{rot:[0,28,0]}),
  ], { surface: .61, table: true }),
  wall('ESTP', 'skateboard-rack', 'Skateboard Rack', 'Two coral-and-sky decks hung where they can be grabbed on the way out.', [2,2], .98, [
    B([1.39,.16,.15],[0,.44,.067],P.navy,wood),
    ...[-1,1].flatMap(x => [
      B([.30,.90,.09],[x*.33,.055,.19],x < 0 ? P.coral : P.sky,{...wood,r:.07,rot:[0,0,x*12]}),
      ...[.23,.74].flatMap(y => [-.11,.11].map(dx => C([.11,.06,.11],[x*.33+dx,y,.28],x < 0 ? P.sky : P.coral,{rot:[0,0,90]}))),
    ]),
  ]),
  wall('ESFP', 'bulb-garland', 'Bulb Garland', 'A string of warm bulbs looping across the wall.', [3,1], .48,
    Array.from({length:9}, (_, i) => {
      const x = (i-4)*.27, y = .13 + x*x*.13;
      return [B([.33,.035,.035],[x,y+.10,.15],P.plum,{rot:[0,0,x*20]}), S([.14,.16,.14],[x,y-.05,.15],P.glow,{t:'glow'})];
    }).flat(), true),
  wall('ENFP', 'hanging-kite', 'Hanging Kite', 'Four bright panels and a row of bows on a trailing ribbon.', [2,3], 1.50, [
    B([.74,.74,.035],[0,.60,.13],P.sky,{...cloth,rot:[0,0,45]}),
    ...[P.coral,P.butter,P.mint,P.plum].map((c,i) => B([.34,.34,.042],[(i%2-.5)*.26,.83+Math.floor(i/2)*.26,.15],c,{...cloth,rot:[0,0,45]})),
    B([.025,.64,.026],[0,.14,.14],P.linen,{rot:[0,0,-12]}),
    ...[.15,.31,.47].map((y,i) => B([.24,.075,.035],[.05-i*.03,y,.18],[P.rose,P.butter,P.mint][i],{...cloth,rot:[0,0,17]})),
  ]),
  floor('ENTP', 'speaker-stand', 'Speaker’s Stand', 'A tomato-red platform with a little lectern and brass microphone.', [1,1], 1.36, [
    B([.89,.14,.85],[0,0,0],P.tomato,wood), B([.82,.084,.22],[0,0,.32],P.oak,wood),
    B([.45,.84,.35],[0,.14,-.14],P.tomato,wood),
    ...[-.15,0,.15].map(x => B([.049,.63,.026],[x,.25,-.315],P.cream)),
    B([.58,.09,.44],[0,.96,-.12],P.cream,{...wood,rot:[-13,0,0]}),
    C([.028,.25,.028],[.08,1.03,-.14],P.brass,{...metal,rot:[20,0,0]}), S([.09,.08,.09],[.08,1.28,-.08],P.iron,metal),
  ]),
  wall('ESTJ', 'pigeonhole-post-rack', 'Pigeonhole Post Rack', 'Nine cubbies for neighbours’ letters and a brass plate for each.', [2,2], 1.0, [
    B([1.61,.94,.10],[0,.04,.09],P.walnut,wood),
    ...[.06,.35,.64,.93].map(y => B([1.62,.054,.32],[0,y,.22],P.oak,wood)),
    ...[-.8,-.27,.27,.8].map(x => B([.053,.934,.32],[x,.06,.22],P.oak,wood)),
    ...[-.52,0,.52].flatMap((x,i) => [.13,.43,.73].flatMap((y,j) => [
      B([.20,.13,.025],[x,y,.31],[P.cream,P.powder,P.rose][(i+j)%3],{rot:[0,0,(i-j)*8]}),
      B([.12,.047,.021],[x,y-.06,.39],P.brass,metal),
    ])),
  ]),
  floor('ESFJ', 'hall-bench-shoe-rack', 'Hall Bench & Shoe Rack', 'A warm welcome and a place to tuck your shoes.', [2,1], .56, [
    ...legs(.68,.27,.42,P.oak), B([1.65,.09,.68],[0,.37,0],P.oak,wood),
    B([1.58,.10,.65],[0,.46,0],P.rose,cloth),
    ...[-.24,-.12,0,.12,.24].map(z => B([1.57,.046,.074],[0,.105,z],P.oak,wood)),
    ...[-.52,-.34,.25,.43].map((x,i) => S([.15,.11,.28],[x,.16,.045],i < 2 ? P.cream : P.coral,cloth)),
  ], { seat: .56 }),
  floor('ENFJ', 'rallying-bell-post', 'Rallying Bell Post', 'A brass bell under a walnut arch, ready to call everyone over.', [1,1], 1.50, [
    B([.73,.10,.61],[0,0,0],P.honey,wood),
    ...[-.27,.27].map(x => C([.095,1.31,.095],[x,.10,0],P.walnut,wood)),
    B([.67,.10,.18],[0,1.40,0],P.walnut,wood), C([.04,.12,.04],[0,1.29,0],P.iron,metal),
    C([.34,.28,.34],[0,1.01,0],P.brass,{...metal,taper:.49}),
    T([.34,.05,.34],[0,1.0,0],P.brass,metal), S([.10,.10,.10],[0,.94,0],P.honey),
  ]),
  floor('ENTJ', 'captains-desk', 'Captain’s Desk', 'A walnut desk with brass corners and a small globe.', [2,1], 1.33, [
    ...[-.64,.64].map(x => B([.32,.69,.68],[x,0,0],P.walnut,wood)),
    B([1.69,.10,.76],[0,.69,0],P.walnut,wood), B([.93,.01,.54],[-.14,.79,.04],P.charcoal,{role:'hard'}),
    ...[-.64,.64].flatMap(x => [.16,.40].map(y => B([.16,.044,.032],[x,y,.35],P.brass,metal))),
    C([.24,.045,.24],[.57,.79,-.10],P.brass,metal), C([.045,.11,.045],[.57,.835,-.10],P.brass,metal),
    S([.31,.31,.31],[.57,.94,-.10],P.navy), T([.35,.35,.044],[.57,.925,-.10],P.brass,{...metal,rot:[0,0,24]}),
  ], { surface: .8 }),
];
