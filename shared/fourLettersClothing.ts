import { B, C, K, S, PAL } from './furniture/parts';
import { FOUR_LETTERS } from './personas/four-letters';
import type { Part } from './types';

type Outfit = readonly [chest: string, hat: string, legs: string, main: string, trim: string, base: string,
  chestShape: 'jacket' | 'knit' | 'vest' | 'smock', hatShape: 'cap' | 'beret' | 'nightcap' | 'cloche' | 'band',
  legShape: 'straight' | 'wide' | 'shorts' | 'patched'];

const outfits = {
  ISTJ: ['Organiser’s Jacket', 'Label-Plate Cap', 'Box-Pleat Trousers', PAL.honey, PAL.brass, PAL.charcoal, 'jacket', 'cap', 'straight'],
  ISFJ: ['Tea-Service Cardigan', 'Baker’s Cap', 'Sage Check Trousers', PAL.cream, PAL.sage, '#67836b', 'knit', 'beret', 'patched'],
  INFJ: ['Lantern Jumper', 'Paper Lantern Cap', 'Oak Cuff Trousers', '#cb7d35', PAL.cream, '#876044', 'knit', 'cloche', 'wide'],
  INTJ: ['Blueprint Jacket', 'Engineer’s Cap', 'Ruler-Stripe Trousers', '#3d5475', PAL.powder, '#545865', 'jacket', 'cap', 'straight'],
  ISTP: ['Tool-Pocket Jacket', 'Workshop Cap', 'Reinforced Work Trousers', '#b36b45', PAL.brass, PAL.charcoal, 'jacket', 'cap', 'patched'],
  ISFP: ['Potter’s Smock', 'Clay-Spiral Beret', 'Clay Linen Trousers', PAL.clay, PAL.lilac, '#936255', 'smock', 'beret', 'wide'],
  INFP: ['Crescent Cardigan', 'Moon Sleep Cap', 'Lilac Gathered Trousers', '#7774aa', PAL.lilac, '#9681b8', 'knit', 'nightcap', 'wide'],
  INTP: ['Puzzle-Panel Jumper', 'Puzzle Cap', 'Jigsaw-Knee Trousers', '#427b83', PAL.mint, '#435d7d', 'knit', 'cap', 'patched'],
  ESTP: ['Skate Jacket', 'Two-Tone Skate Cap', 'Asphalt Skate Shorts', '#ce736b', PAL.sky, '#544c57', 'jacket', 'cap', 'shorts'],
  ESFP: ['Garland Party Jacket', 'Amber Garland Headband', 'Rose Flares', '#885689', PAL.glow, '#b56186', 'jacket', 'band', 'wide'],
  ENFP: ['Kite Windbreaker', 'Diamond-Panel Cap', 'Ribbon-Stripe Trousers', '#588daf', PAL.butter, '#596aa1', 'smock', 'cap', 'straight'],
  ENTP: ['Speaker’s Vest', 'Striped Porkpie Hat', 'Tomato Turn-Up Trousers', '#a74e50', PAL.cream, '#674950', 'vest', 'cloche', 'wide'],
  ESTJ: ['Postkeeper’s Jacket', 'Structured Post Cap', 'Postkeeper’s Pressed Trousers', '#9c6939', PAL.brass, '#3e5471', 'jacket', 'cap', 'straight'],
  ESFJ: ['Host’s Cardigan', 'Welcome-Bow Cloche', 'Slat-Stripe Trousers', '#be7882', PAL.linen, '#ad8b72', 'knit', 'cloche', 'straight'],
  ENFJ: ['Rally Jacket', 'Bell Cloche', 'Honey-Stripe Trousers', '#b98743', PAL.butter, '#73523e', 'jacket', 'cloche', 'straight'],
  ENTJ: ['Captain’s Coat', 'Captain’s Peak Cap', 'Gold-Seam Trousers', '#735342', PAL.brass, '#354762', 'jacket', 'cap', 'straight'],
} as const satisfies Record<string, Outfit>;

function chestDetails(shape: Outfit[6], trim: string): Part[] {
  switch (shape) {
    case 'jacket': return [B([.036,.23,.02],[0,.315,.13],trim), ...[-1,1].map(x => B([.085,.055,.025],[x*.078,.29,.12],trim))];
    case 'knit': return [C([.29,.046,.28],[0,.39,0],trim), C([.25,.035,.24],[0,.28,0],trim)];
    case 'vest': return [-1,1].map(x => B([.058,.18,.025],[x*.075,.335,.12],trim,{rot:[0,0,x*14]}));
    case 'smock': return [B([.16,.10,.028],[0,.29,.126],trim), B([.08,.08,.024],[0,.396,.127],trim,{rot:[0,0,45]})];
  }
}

function chestMotif(outcome: keyof typeof outfits, trim: string): Part[] {
  const x = .073, y = .398, z = .123;
  switch (outcome) {
    case 'ISFJ': return [C([.055,.038,.032],[x,y,z],trim,{taper:1.2}), B([.072,.012,.035],[x,y-.023,z],trim)];
    case 'INFJ': return [-1,0,1].map(i => B([.012,.072,.018],[x+i*.019,y,z],trim));
    case 'INTJ': return [-1,0,1].flatMap(i => [B([.062,.007,.017],[x,y+i*.018,z],trim), B([.007,.051,.017],[x+i*.019,y,z],trim)]);
    case 'ISTP': return [B([.017,.067,.021],[x,y,z],trim,{rot:[0,0,-32]}), S([.039,.029,.023],[x+.016,y+.026,z],trim)];
    case 'INFP': return [S([.06,.065,.025],[x,y,z],trim), S([.052,.052,.028],[x+.015,y+.013,z+.008],outfits.INFP[3])];
    case 'INTP': return [B([.055,.054,.019],[x,y,z],trim), S([.022,.021,.022],[x+.033,y,z],trim)];
    case 'ESTP': return [C([.061,.018,.061],[x,y,z],trim,{rot:[90,0,0]}), S([.024,.024,.018],[x,y,z+.014],outfits.ESTP[3])];
    case 'ESFP': return [-1,0,1].map(i => S([.026,.032,.028],[i*.06,.43-i*i*.016,.118],trim));
    case 'ENFP': return [B([.075,.075,.022],[x,y,z],trim,{rot:[0,0,45]}), B([.016,.053,.021],[x-.023,y-.055,z],PAL.coral,{rot:[0,0,-22]})];
    case 'ESTJ': return [B([.075,.051,.024],[x,y,z],trim), B([.048,.013,.019],[x,y+.008,z+.017],PAL.cream)];
    case 'ENFJ': return [C([.061,.056,.035],[x,y,z],trim,{taper:.53}), S([.025,.023,.017],[x,y-.03,z],trim)];
    case 'ENTJ': return [-1,1].map(side => B([.11,.027,.049],[side*.103,.496,.03],trim));
    default: return [];
  }
}

function hatDetails(shape: Outfit[7], main: string, trim: string): Part[] {
  switch (shape) {
    case 'cap': return [B([.39,.13,.37],[0,.17,0],main,{r:.055}), B([.35,.025,.21],[0,.16,.18],trim,{r:.05}), B([.11,.06,.034],[0,.23,.17],trim)];
    case 'beret': return [S([.49,.15,.43],[0,.235,0],main), C([.41,.055,.37],[0,.173,0],trim), S([.064,.05,.064],[.04,.304,0],trim)];
    case 'nightcap': return [C([.44,.068,.41],[0,.178,0],trim), K([.39,.25,.37],[0,.23,0],main,{rot:[0,0,24]}), S([.09,.09,.09],[-.09,.45,0],trim)];
    case 'cloche': return [C([.48,.04,.46],[0,.145,0],trim), S([.42,.24,.4],[0,.248,0],main), C([.42,.065,.4],[0,.19,0],trim)];
    case 'band': return [C([.51,.046,.49],[0,.13,0],main), ...Array.from({length:8}, (_, i) => {
      const angle = i * Math.PI / 4;
      return S([.066,.066,.066],[Math.cos(angle)*.24,.18,Math.sin(angle)*.23],trim);
    })];
  }
}

export const fourLettersGarments = (Object.keys(outfits) as (keyof typeof outfits)[]).flatMap(outcome => {
  const [chest, hat, legs, main, trim, base, chestShape, hatShape, cut] = outfits[outcome];
  const prefix = outcome.toLowerCase();
  const availability = { quizId: FOUR_LETTERS.id, outcome, label: `Get ${outcome} in Four Letters` };
  return [
    { id: `${prefix}-chest` as const, name: chest, slot: 'top', recipe: 'tee', availability, color: main, parts: [...chestDetails(chestShape, trim), ...chestMotif(outcome, trim)] },
    { id: `${prefix}-hat` as const, name: hat, slot: 'hat', availability, keepsHair: hatShape === 'band', parts: hatDetails(hatShape, main, trim) },
    { id: `${prefix}-legs` as const, name: legs, slot: 'bottom', recipe: cut === 'shorts' ? 'shorts' : 'trousers', availability, color: base, trim, cut },
  ] as const;
});
