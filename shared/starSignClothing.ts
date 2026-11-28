import { B, C, K, S, T, PAL } from './furniture/parts';
import { curvedTrim, STAR_SIGN_PALETTES as colours, starSignLabel, type StarSign } from './starSignRewards';
import type { Part } from './types';

const fabric = { role: 'fabric' } as const;

type Outfit = {
  chest: string;
  hat: string;
  legs: string;
  chestParts: Part[];
  hatParts: Part[];
  cut: 'straight' | 'wide' | 'patched' | 'skirt';
  legParts: Part[];
  keepsHair?: boolean;
  twoTone?: boolean;
};

function centred(part: Part): Part {
  const [x, y, z] = part.at;
  return { ...part, at: [x, y + part.size[1] / 2, z] };
}

function brim(colour: string, trim: string) {
  return [
    S([.43, .22, .42], [0, .207, 0], colour, fabric),
    C([.53, .038, .51], [0, .149, 0], trim, fabric),
    C([.44, .042, .43], [0, .174, 0], colour, fabric),
  ];
}

function jacket(trim: string) {
  return [
    C([.28, .035, .25], [0, .487, 0], trim, fabric),
    B([.021, .19, .026], [0, .403, .13], trim, fabric),
    ...[-1, 1].map(side => B([.064, .033, .033], [side * .083, .358, .115], trim, fabric)),
  ];
}

function cuff(colour: string) {
  return C([.156, .035, .149], [0, -.166, 0], colour, fabric);
}

function flower(x: number, y: number, z: number, size: number) {
  return [
    ...Array.from({ length: 5 }, (_, i) => {
      const angle = i * Math.PI * 2 / 5;
      return S([size, size, .019], [x + Math.cos(angle) * size * .74, y + Math.sin(angle) * size * .74, z], PAL.cream, fabric);
    }),
    S([size, size, .025], [x, y, z + .009], PAL.butter, fabric),
  ];
}

function sunRays(x: number, y: number, z: number, radius: number, colour: string) {
  return Array.from({ length: 8 }, (_, i) => {
    const angle = i * Math.PI / 4;
    return B([radius * .29, radius * .53, .022],
      [x + radius * Math.sin(angle), y + radius * Math.cos(angle), z], colour, { ...fabric, rot: [0, 0, -i * 45] });
  });
}

function starPatch(points: Part['at'][], trim: string) {
  return [
    ...curvedTrim(points, .008, .008, trim, 'fabric').map(centred),
    ...points.map(([x, y, z]) => S([.016, .016, .012], [x, y, z + .004], trim, fabric)),
  ];
}

// Wardrobe parts are centred on their attachment point. Trouser details are local to each leg.
const { aries, taurus, gemini, cancer, leo, virgo, libra, scorpio, sagittarius, capricorn, aquarius, pisces } = colours;
const outfits = {
  aries: {
    chest: 'Rust Shearling Jacket', hat: 'Ram-Horn Earmuffs', legs: 'Ember Knee-Panel Trousers',
    cut: 'straight', keepsHair: true,
    chestParts: [
      C([.27, .045, .25], [0, .50, 0], aries.trim, fabric),
      B([.023, .20, .022], [0, .402, .128], aries.trim, fabric),
      ...[-1, 1].map(side => B([.060, .034, .028], [side * .078, .352, .12], aries.trim, { ...fabric, rot: [0, 0, side * 18] })),
    ],
    hatParts: [
      T([.57, .036, .57], [0, .04, -.03], aries.base, { ...fabric, rot: [76, 0, 0] }),
      ...[-1, 1].flatMap(side => [
        S([.095, .15, .18], [side * .25, .055, 0], aries.main, fabric),
        ...curvedTrim([
          [side * .23, .168, -.075], [side * .283, .153, -.061], [side * .306, .102, -.013],
          [side * .316, .054, .058], [side * .325, .002, .047], [side * .332, -.016, -.008],
          [side * .337, .013, -.050], [side * .34, .049, -.035], [side * .34, .060, .003],
        ], .069, .023, aries.trim, 'fabric').map(centred),
      ]),
    ],
    legParts: [B([.078, .058, .028], [0, -.101, .051], aries.trim, fabric)],
  },
  taurus: {
    chest: 'Daisy Velvet Cardigan', hat: 'Daisy Bull-Horn Cap', legs: 'Moss Corduroys', cut: 'straight',
    chestParts: [
      C([.29, .039, .25], [0, .308, 0], taurus.base, fabric),
      B([.029, .160, .025], [0, .401, .133], taurus.base, fabric),
      ...[.355, .419, .483].flatMap(y => flower(0, y, .143, .025)),
    ],
    hatParts: [
      ...brim(taurus.main, taurus.base),
      ...[-1, 1].flatMap(side => curvedTrim([
        [side * .16, .23, .045], [side * .265, .235, .044], [side * .322, .27, .032], [side * .35, .35, .02],
      ], .113, .023, taurus.trim, 'fabric').map(centred)),
      ...[-.084, 0, .084].flatMap(x => flower(x, .19, .207 - Math.abs(x) * .24, .024)),
    ],
    legParts: [cuff(taurus.main), B([.080, .100, .025], [0, -.106, .049], taurus.main, { ...fabric, t: 'stripe', c2: taurus.base })],
  },
  gemini: {
    chest: 'Two-Tone Split Jumper', hat: 'Two-Panel Cap', legs: 'Coral and Lilac Split-Leg Trousers',
    cut: 'straight', twoTone: true,
    chestParts: [
      ...[-1, 1].map(face => S([.143, .286, .139], [.066, .399, face * .066], gemini.trim, fabric)),
      B([.023, .20, .021], [0, .40, .13], PAL.cream, fabric),
      ...starPatch([[-.11, .445, .105], [-.087, .408, .129], [-.043, .413, .137]], PAL.cream),
    ],
    hatParts: [
      S([.43, .24, .40], [0, .210, 0], gemini.main, fabric),
      S([.26, .225, .40], [.094, .209, 0], gemini.trim, fabric),
      B([.20, .038, .26], [-.109, .146, .14], gemini.main, fabric),
      B([.20, .038, .26], [.089, .146, .14], gemini.trim, fabric),
      B([.028, .041, .30], [0, .315, -.01], PAL.cream, fabric),
    ],
    legParts: [cuff(gemini.base)],
  },
  cancer: {
    chest: 'Shell-Pocket Sailor Jacket', hat: 'Shell-Brim Bucket Hat', legs: 'Pearl Claw-Tab Trousers', cut: 'wide',
    chestParts: [
      ...jacket(cancer.trim),
      B([.235, .111, .042], [0, .49, -.102], cancer.trim, fabric),
      ...[-1, 0, 1].map(i => S([.038, .067, .027], [.078 + i * .024, .365, .136], cancer.base,
        { ...fabric, rot: [0, 0, -i * 23] })),
    ],
    hatParts: [
      C([.48, .18, .46], [0, .215, 0], cancer.main, { ...fabric, taper: .80 }),
      C([.60, .043, .57], [0, .139, 0], cancer.trim, fabric),
      ...Array.from({ length: 12 }, (_, i) => {
        const angle = i * Math.PI / 6;
        return S([.111, .051, .083], [.273 * Math.sin(angle), .137, .259 * Math.cos(angle)], cancer.trim,
          { ...fabric, rot: [0, i * 30, 0] });
      }),
    ],
    legParts: [cuff(cancer.trim), ...[-1, 1].map(i => S([.034, .067, .026], [i * .019, -.134, .076],
      cancer.main, { ...fabric, rot: [0, 0, i * 24] }))],
  },
  leo: {
    chest: 'Golden Sunburst Jacket', hat: 'Sun-Mane Bobble Hat', legs: 'Amber Ray-Cuff Flares', cut: 'wide',
    chestParts: [
      ...jacket(leo.base), S([.087, .087, .026], [0, .405, .14], leo.trim, fabric),
      ...sunRays(0, .405, .138, .075, leo.trim),
      ...sunRays(0, .41, -.124, .062, leo.base),
    ],
    hatParts: [
      S([.47, .34, .45], [0, .213, 0], leo.main, fabric),
      ...Array.from({ length: 12 }, (_, i) => {
        const angle = i * Math.PI / 6;
        return S([.118, .114, .118], [.224 * Math.sin(angle), .147, .215 * Math.cos(angle)], i % 2 ? leo.main : leo.trim, fabric);
      }),
      S([.135, .127, .135], [0, .409, 0], leo.trim, fabric),
    ],
    legParts: [cuff(leo.trim), ...[-1, 0, 1].map(i => K([.043, .057, .029], [i * .047, -.137, .073],
      leo.trim, { ...fabric, rot: [0, 0, -i * 18] }))],
  },
  virgo: {
    chest: 'Wheat-Sprig Blouse', hat: 'Wheat-Band Straw Hat', legs: 'Oat Pleated Trousers', cut: 'wide',
    chestParts: [
      C([.28, .044, .25], [0, .474, 0], virgo.trim, fabric),
      B([.012, .153, .023], [.044, .398, .135], virgo.trim, { ...fabric, rot: [0, 0, -19] }),
      ...[-1, 1].flatMap(side => [0, 1, 2].map(i => S([.023, .044, .019],
        [.043 + i * .013 + side * .019, .388 + i * .031, .147], PAL.cream, { ...fabric, rot: [0, 0, -side * 39] }))),
    ],
    hatParts: [
      C([.43, .149, .42], [0, .218, 0], virgo.trim, { ...fabric, taper: .86, t: 'weave' }),
      C([.66, .037, .62], [0, .149, 0], virgo.trim, { ...fabric, t: 'weave' }),
      C([.442, .051, .434], [0, .184, 0], virgo.main, fabric),
      ...[-1, 0, 1].map(i => S([.052, .082, .021], [.11 + i * .038, .222 + i * .031, .193 - i * .019],
        PAL.butter, { ...fabric, rot: [0, 0, -39] })),
    ],
    legParts: [-.039, .039].map(x => B([.019, .139, .028], [x, -.101, .055], virgo.trim, fabric)),
  },
  libra: {
    chest: 'Balance-Scale Capelet', hat: 'Twin-Disc Cap', legs: 'Plum and Cream Pleated Trousers', cut: 'wide',
    chestParts: [
      C([.388, .091, .30], [0, .468, 0], libra.base, { ...fabric, taper: .63 }),
      B([.181, .019, .027], [0, .438, .133], libra.trim, fabric),
      B([.019, .117, .028], [0, .407, .143], libra.trim, fabric),
      ...[-1, 1].map(i => C([.068, .034, .033], [i * .074, .384, .122], libra.trim, { ...fabric, taper: 1.55 })),
    ],
    hatParts: [
      ...brim(libra.main, libra.base),
      ...[-1, 1].map(i => C([.083, .028, .083], [i * .087, .215, .19], PAL.brass,
        { role: 'metal', rot: [91, i * 20, 0] })),
    ],
    legParts: [cuff(libra.trim), ...[-.039, .039].map(x => B([.018, .122, .017], [x, -.10, .064], libra.trim, fabric))],
  },
  scorpio: {
    chest: 'Midnight Tail-Print Coat', hat: 'Scorpion-Crest Cap', legs: 'Violet Segmented-Cuff Trousers', cut: 'straight',
    chestParts: [
      ...jacket(scorpio.base),
      ...curvedTrim([[-.083, .345, .122], [-.003, .321, .145], [.081, .37, .132], [.076, .432, .142],
        [.033, .459, .149], [.010, .422, .151]], .037, .012, scorpio.trim, 'fabric').map(centred),
    ],
    hatParts: [
      ...brim(scorpio.main, scorpio.base),
      ...curvedTrim([[0, .285, -.151], [0, .38, -.124], [0, .422, -.056], [0, .42, .035],
        [0, .37, .111], [0, .318, .12]], .109, .027, scorpio.trim, 'fabric').map(centred),
    ],
    legParts: [.0, .026, .052].map(y => C([.134, .016, .131], [0, -.177 + y, 0], scorpio.trim, fabric)),
  },
  sagittarius: {
    chest: 'Quiver-Seam Field Jacket', hat: 'Feathered Archer’s Cap', legs: 'Arrow-Panel Riding Trousers', cut: 'straight',
    chestParts: [
      ...jacket(sagittarius.base),
      ...[-1, 1].map(face => B([.045, .233, .025], [0, .401, face * .119], sagittarius.trim,
        { ...fabric, rot: [0, 0, -face * 39] })),
      S([.042, .044, .023], [0, .40, .137], PAL.cream, fabric),
    ],
    hatParts: [
      S([.47, .21, .44], [0, .209, 0], sagittarius.main, fabric),
      C([.53, .041, .32], [0, .154, .04], sagittarius.base, { ...fabric, rot: [-12, 0, 0] }),
      S([.093, .227, .033], [.224, .293, -.093], sagittarius.trim, { ...fabric, rot: [-34, 0, -26] }),
      B([.016, .17, .024], [.202, .241, -.077], PAL.cream, { ...fabric, rot: [-34, 0, -26] }),
    ],
    legParts: [
      B([.096, .130, .021], [0, -.092, .052], sagittarius.main, fabric),
      B([.021, .090, .023], [0, -.100, .066], sagittarius.trim, fabric),
      K([.069, .043, .025], [0, -.041, .068], sagittarius.trim, fabric),
    ],
  },
  capricorn: {
    chest: 'Mountain-Knit Jumper', hat: 'Goat-Horn Mountain Beanie', legs: 'Snowline Hiking Trousers', cut: 'straight',
    chestParts: [
      C([.288, .044, .251], [0, .326, 0], capricorn.base, fabric),
      ...[-1, 1].flatMap(face => [-1, 0, 1].map(i => K([.092, .108 - Math.abs(i) * .025, .034],
        [i * .075, .394, face * (.125 - Math.abs(i) * .021)], capricorn.trim, { ...fabric, seg: 4, rot: [0, 45, 0] }))),
    ],
    hatParts: [
      S([.472, .316, .45], [0, .205, 0], capricorn.main, { ...fabric, t: 'knit' }),
      C([.484, .058, .454], [0, .144, 0], capricorn.trim, fabric),
      ...[-1, 1].flatMap(i => curvedTrim([[i * .133, .258, -.1], [i * .203, .294, -.116],
        [i * .231, .363, -.145], [i * .222, .419, -.169]], .102, .022, capricorn.trim, 'fabric').map(centred)),
    ],
    legParts: [cuff(capricorn.trim), K([.077, .038, .025], [0, -.132, .067], capricorn.trim, { ...fabric, seg: 4 })],
  },
  aquarius: {
    chest: 'Wave-Yoke Jacket', hat: 'Spouted Jug Cap', legs: 'Scalloped Wave-Hem Skirt', cut: 'skirt',
    chestParts: [
      B([.024, .18, .024], [0, .392, .132], aquarius.base, fabric),
      ...[-1, 1].flatMap(face => [-2, -1, 0, 1, 2].map(i => S([.073, .067, .036],
        [i * .054, .461 + i * .013, face * (.124 - Math.abs(i) * .01)], aquarius.trim,
        { ...fabric, rot: [0, 0, -23] }))),
    ],
    hatParts: [
      S([.465, .29, .414], [0, .225, -.013], aquarius.main, fabric),
      C([.467, .056, .418], [0, .153, -.01], aquarius.trim, fabric),
      C([.166, .167, .162], [0, .275, .174], aquarius.main, { ...fabric, taper: 1.36, rot: [55, 0, 0] }),
      T([.24, .043, .22], [0, .319, .241], aquarius.trim, { ...fabric, rot: [55, 0, 0] }),
      T([.23, .051, .19], [0, .219, -.241], aquarius.trim, { ...fabric, rot: [45, 0, 0] }),
    ],
    legParts: Array.from({ length: 14 }, (_, i) => {
      const angle = i * 2 * Math.PI / 14;
      return S([.114, .068, .035], [.205 * Math.sin(angle), .209, .205 * Math.cos(angle)],
        aquarius.trim, { ...fabric, rot: [0, angle * 180 / Math.PI, 12] });
    }),
  },
  pisces: {
    chest: 'Scale-Print Raincoat', hat: 'Twin-Fin Rain Hat', legs: 'Sea-Green Fin-Cuff Trousers', cut: 'wide',
    chestParts: [
      ...jacket(pisces.trim),
      ...[-1, 1].flatMap(face => [-1, 0, 1].flatMap(row => [-1, 0, 1].map(i => S([.051, .039, .015],
        [i * .061 + row * .011, .386 + row * .035, face * (.134 - Math.abs(i) * .009)],
        (i + row) % 2 ? pisces.trim : pisces.base, fabric)))),
    ],
    hatParts: [
      ...brim(pisces.main, pisces.trim),
      ...[-1, 1].map(i => S([.062, .162, .17], [i * .126, .293, -.044], pisces.trim,
        { ...fabric, rot: [-20, i * 10, -i * 31] })),
    ],
    legParts: [cuff(pisces.main), ...[-1, 1].map(i => S([.053, .080, .029], [i * .043, -.149, .071],
      pisces.trim, { ...fabric, rot: [0, 0, i * 41] }))],
  },
} satisfies Record<StarSign, Outfit>;

export const starSignGarments = (Object.keys(outfits) as (keyof typeof outfits)[]).flatMap(sign => {
  const outfit: Outfit = outfits[sign];
  const palette = colours[sign];
  const availability = { quizId: 'star-sign', outcome: sign, label: starSignLabel(sign) };
  return [
    { id: `${sign}-chest` as const, name: outfit.chest, slot: 'top', recipe: 'tee', availability, color: palette.main,
      sideColors: outfit.twoTone ? [palette.main, palette.trim] as const : undefined, parts: outfit.chestParts },
    { id: `${sign}-hat` as const, name: outfit.hat, slot: 'hat', availability, keepsHair: outfit.keepsHair, parts: outfit.hatParts },
    { id: `${sign}-legs` as const, name: outfit.legs, slot: 'bottom', recipe: outfit.cut === 'skirt' ? 'skirt' : 'trousers',
      availability, color: palette.base, sideColors: outfit.twoTone ? [palette.main, palette.trim] as const : undefined,
      cut: outfit.cut, legParts: outfit.legParts },
  ] as const;
});
