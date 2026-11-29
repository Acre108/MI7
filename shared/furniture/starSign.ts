import type { FurnitureDef, Part } from '../types';
import { curvedTrim, STAR_SIGN_PALETTES as colours, starSignLabel, type StarSign } from '../starSignRewards';
import { B, C, K, S, T, books, PAL as P } from './parts';

const wood = { role: 'wood', t: 'wood' } as const;
const fabric = { role: 'fabric', t: 'fabric' } as const;
const metal = { role: 'metal' } as const;
const hard = { role: 'hard' } as const;

function reward(sign: StarSign, id: string, name: string, desc: string, size: FurnitureDef['size'], height: number,
  parts: Part[], features: Pick<FurnitureDef, 'seat' | 'surface' | 'light' | 'table'> = {}): FurnitureDef {
  return { id, name, desc, theme: 'keepsakes', kind: 'floor', size, height, price: null, parts, ...features,
    source: { type: 'persona', id: 'star-sign', outcome: sign, label: starSignLabel(sign) } };
}

function feet(x: number, z: number, height: number, colour: string): Part[] {
  return [-x, x].flatMap(px => [-z, z].map(pz => C([.10, height, .10], [px, 0, pz], colour, { ...wood, taper: 1.2 })));
}

const aries = colours.aries;
const { taurus, gemini, cancer, leo, virgo, libra, scorpio, sagittarius, capricorn, aquarius, pisces } = colours;

function daisy(x: number, y: number, z: number): Part[] {
  return [
    ...Array.from({ length: 6 }, (_, i) => {
      const angle = i * Math.PI / 3;
      return S([.053, .053, .026], [x + Math.cos(angle) * .045, y + Math.sin(angle) * .045, z], P.cream, fabric);
    }),
    S([.054, .054, .034], [x, y, z + .006], taurus.trim, fabric),
  ];
}

export const starSignFurniture: FurnitureDef[] = [
  reward('aries', 'ram-horn-reading-chair', 'Ram-Horn Reading Chair',
    'Rust upholstery and a pair of cream ram-horn arms.', [1, 1], 1.02, [
      ...feet(.30, .27, .24, P.walnut),
      B([.76, .20, .77], [0, .19, 0], aries.base, fabric),
      B([.67, .10, .66], [0, .38, .04], aries.main, fabric),
      B([.72, .62, .19], [0, .39, -.30], aries.main, { ...fabric, r: .105 }),
      B([.53, .39, .11], [0, .55, -.19], aries.main, { ...fabric, t: 'knit', r: .05 }),
      ...[-.34, .34].flatMap(x => curvedTrim([
        [x, .74, -.31], [x, .75, -.12], [x, .72, .09], [x, .66, .27], [x, .54, .35],
        [x, .43, .29], [x, .42, .15], [x, .49, .11], [x, .55, .17],
      ], .15, .055, aries.trim, 'wood')),
    ], { seat: .48 }),
  reward('taurus', 'daisy-velvet-loveseat', 'Daisy Velvet Loveseat',
    'Moss velvet, embroidered daisies and two gently upturned horn armrests.', [2, 1], 1.04, [
      ...feet(.72, .26, .24, P.walnut),
      B([1.72, .22, .79], [0, .19, 0], taurus.base, fabric),
      ...[-.38, .38].map(x => B([.73, .10, .66], [x, .38, .04], taurus.main, { ...fabric, r: .045 })),
      B([1.61, .58, .20], [0, .45, -.30], taurus.main, { ...fabric, r: .098 }),
      ...[-1, 1].flatMap(side => [
        ...curvedTrim([[side * .67, .71, -.29], [side * .79, .60, -.07], [side * .81, .58, .17],
          [side * .85, .70, .31], [side * .94, .86, .34]], .22, .045, taurus.trim, 'wood'),
        ...daisy(side * .39, .73, -.18),
        ...daisy(side * .39, .68, -.41),
      ]),
    ], { seat: .48 }),
  reward('gemini', 'twin-side-table', 'Twin Side Table',
    'Coral and lilac tabletops stand shoulder to shoulder on matching pedestals.', [2, 1], .72, [
      B([1.50, .09, .18], [0, .15, 0], gemini.base, wood),
      ...[-1, 1].flatMap(side => {
        const tint = side < 0 ? gemini.main : gemini.trim;
        const x = side * .44;
        return [
          C([.67, .075, .63], [x, 0, 0], tint, wood),
          C([.19, .56, .19], [x, .075, 0], gemini.base, { ...wood, taper: .78 }),
          C([.28, .07, .28], [x, .56, 0], P.brass, metal),
          C([.84, .09, .79], [x, .63, 0], tint, wood),
        ];
      }),
    ], { surface: .72, table: true }),
  reward('cancer', 'crab-shell-seat', 'Crab-Shell Seat',
    'A scalloped shell back with a little claw on either side.', [1, 1], 1.04, [
      ...feet(.25, .24, .25, cancer.main),
      S([.85, .25, .77], [0, .13, 0], cancer.main, fabric),
      S([.72, .16, .69], [0, .31, .045], cancer.trim, fabric),
      ...[-2, -1, 0, 1, 2].map(rib => S([.23, .61 - Math.abs(rib) * .072, .20],
        [rib * .143, .40, -.28], rib % 2 ? cancer.base : cancer.trim, { ...fabric, rot: [0, 0, -rib * 9] })),
      ...[-1, 1].flatMap(side => [
        S([.17, .27, .36], [side * .34, .34, .045], cancer.main, fabric),
        S([.18, .13, .31], [side * .33, .52, .24], cancer.main, { ...fabric, rot: [0, -side * 17, 0] }),
        S([.097, .085, .23], [side * .24, .45, .26], cancer.base, { ...fabric, rot: [0, side * 15, 0] }),
      ]),
    ], { seat: .47 }),
  reward('leo', 'sun-mane-settee', 'Sun-Mane Settee',
    'An orange settee with a fan of golden upholstery rays.', [2, 1], 1.29, [
      ...feet(.71, .26, .23, leo.base),
      B([1.69, .22, .79], [0, .18, 0], leo.base, fabric),
      B([1.62, .12, .72], [0, .36, .035], leo.main, fabric),
      ...Array.from({ length: 9 }, (_, i) => {
        const angle = (i - 4) * Math.PI / 11;
        const x = .69 * Math.sin(angle), y = .5 + .47 * Math.cos(angle);
        return S([.26, .59, .20], [x, y - .295, -.28],
          i % 2 ? leo.trim : leo.main, { ...fabric, rot: [0, 0, -angle * 180 / Math.PI] });
      }),
      S([1.15, .55, .24], [0, .44, -.223], leo.main, fabric),
      ...[-.72, .72].map(x => S([.24, .25, .65], [x, .46, .035], leo.main, fabric)),
    ], { seat: .48 }),
  reward('virgo', 'wheat-sheaf-cabinet', 'Wheat-Sheaf Cabinet',
    'Oat-coloured wood with two handles carved like ears of wheat.', [1, 1], .88, [
      ...feet(.32, .26, .16, virgo.main),
      B([.80, .65, .68], [0, .14, 0], virgo.base, wood),
      B([.90, .09, .76], [0, .79, 0], virgo.base, wood),
      ...[-1, 1].flatMap(side => {
        const x = side * .192;
        return [
          B([.37, .59, .075], [x, .17, .332], virgo.main, wood),
          B([.28, .48, .023], [x, .22, .371], virgo.base, wood),
          B([.025, .29, .036], [x, .30, .407], virgo.trim, wood),
          ...[-1, 1].flatMap(leaf => [0, 1, 2].map(i =>
            S([.036, .081, .041], [x + leaf * .041, .38 + i * .052, .421], virgo.trim, { ...wood, rot: [0, 0, -leaf * 40] }))),
        ];
      }),
      B([.68, .49, .027], [0, .22, -.344], virgo.main, wood),
    ], { surface: .88 }),
  reward('libra', 'balance-scale-sideboard', 'Balance-Scale Sideboard',
    'Two brass trays hang level above a low plum sideboard.', [2, 1], 1.13, [
      ...feet(.73, .27, .18, libra.base),
      B([1.68, .41, .72], [0, .16, 0], libra.main, wood),
      B([1.79, .085, .78], [0, .57, 0], libra.base, wood),
      C([.30, .05, .30], [0, .655, 0], P.brass, metal),
      C([.075, .39, .075], [0, .705, 0], P.brass, metal),
      S([.100, .10, .10], [0, 1.015, 0], P.brass, metal),
      B([1.24, .044, .062], [0, 1.01, 0], P.brass, metal),
      ...[-.57, .57].flatMap(x => [
        C([.32, .05, .31], [x, .738, 0], P.brass, { ...metal, taper: 1.18 }),
        T([.39, .025, .39], [x, .775, 0], libra.trim, metal),
        ...curvedTrim([[x - .15, .78, 0], [x, 1.014, 0], [x + .15, .78, 0]], .022, .022, P.brass, 'metal'),
        B([.68, .28, .056], [x * .71, .225, .363], libra.base, wood),
        C([.068, .035, .068], [x * .71, .33, .411], P.brass, { ...metal, rot: [90, 0, 0] }),
      ]),
    ]),
  reward('scorpio', 'scorpion-tail-floor-lamp', 'Scorpion-Tail Floor Lamp',
    'A segmented midnight-blue tail curls over a violet glass light.', [1, 1], 1.46, [
      C([.79, .10, .72], [0, 0, 0], scorpio.base, metal),
      C([.49, .09, .43], [0, .10, -.06], scorpio.main, metal),
      ...curvedTrim([[0, .16, -.20], [0, .39, -.27], [0, .67, -.29], [0, .94, -.25], [0, 1.19, -.15],
        [0, 1.36, .013], [0, 1.39, .20], [0, 1.29, .33]], .24, .11, scorpio.main, 'metal'),
      ...[[.41, -.27], [.68, -.29], [.94, -.25], [1.19, -.15]].map(([y, z], i) =>
        T([.243 - i * .026, .034, .243 - i * .026], [0, y - .017, z], scorpio.trim, { ...metal, rot: [i * 12, 0, 0] })),
      S([.25, .28, .25], [0, 1.04, .31], scorpio.trim, { role: 'glass', t: 'glow' }),
    ], { light: true }),
  reward('sagittarius', 'archers-bow-bookstand', 'Archer’s Bow Bookstand',
    'A chestnut bow frame holds an angled shelf with a few books.', [1, 1], 1.31, [
      B([.82, .09, .64], [0, 0, 0], sagittarius.base, wood),
      ...curvedTrim([[-.34, .22, -.04], [-.38, .49, -.04], [-.29, .81, -.04], [-.09, 1.10, -.04],
        [.14, 1.24, -.04], [.37, 1.28, -.04]], .094, .055, sagittarius.main, 'wood'),
      ...curvedTrim([[-.34, .22, -.04], [.37, 1.28, -.04]], .022, .022, sagittarius.trim, 'fabric'),
      B([.75, .093, .64], [0, .62, .035], sagittarius.main, { ...wood, rot: [-13, 0, 0] }),
      B([.72, .064, .078], [0, .68, .309], sagittarius.trim, wood),
      ...books(.72, -.28, .25, .02, 37).map(p => ({ ...p, size: [p.size[0], p.size[1] * .65, .24] as Part['size'] })),
      B([.12, .57, .16], [.18, .08, -.19], sagittarius.base, wood),
    ]),
  reward('capricorn', 'mountain-step-shelf', 'Mountain-Step Shelf',
    'Slate-blue shelves climb in three steps, capped with pale peaks and curled ends.', [2, 1], 1.30, [
      B([1.81, .085, .67], [0, 0, 0], capricorn.base, wood),
      ...[.42, .72, 1.02].flatMap((y, i) => {
        const x = (i - 1) * .57;
        return [
          B([.56, .078, .64], [x, y, 0], capricorn.main, wood),
          B([.083, y, .57], [x + .237, .075, 0], capricorn.base, wood),
          B([.49, y - .16, .057], [x, .15, -.28], capricorn.main, wood),
          K([.48, .20, .36], [x, y + .078, -.05], capricorn.trim, { ...wood, seg: 4 }),
        ];
      }),
      ...[-1, 1].map(side => T([.226, .046, .226], [side * .79, side < 0 ? .34 : .94, .27],
        capricorn.trim, { ...wood, rot: [90, 0, 0] })),
    ]),
  reward('aquarius', 'water-bearers-fountain', 'Water-Bearer’s Fountain',
    'A tipped blue jug pours a ribbon of water into a round basin.', [1, 1], 1.03, [
      C([.87, .16, .87], [0, 0, 0], aquarius.base, hard),
      C([.73, .025, .73], [0, .163, 0], aquarius.trim, { ...hard, t: 'squiggle', c2: '#83bdd7' }),
      T([.85, .075, .85], [0, .15, 0], aquarius.main, hard),
      C([.19, .64, .19], [0, .16, -.22], aquarius.base, hard),
      S([.36, .43, .37], [0, .60, -.20], aquarius.main, { ...hard, rot: [47, 0, 0] }),
      C([.163, .17, .163], [0, .76, -.015], aquarius.base, { ...hard, rot: [72, 0, 0], taper: 1.26 }),
      T([.22, .043, .22], [0, .815, .067], aquarius.trim, { ...hard, rot: [72, 0, 0] }),
      T([.24, .047, .24], [.164, .78, -.24], aquarius.trim, { ...hard, rot: [74, 0, 80] }),
      ...curvedTrim([[0, .83, .093], [0, .76, .15], [0, .60, .20], [0, .41, .23], [0, .18, .24]],
        .044, .028, aquarius.trim, 'hard'),
      T([.25, .016, .22], [0, .182, .22], '#d4f0e6', hard),
    ]),
  reward('pisces', 'twin-fish-accent-table', 'Twin-Fish Accent Table',
    'Two sea-green fish curl around each other beneath a pale oval top.', [1, 1], .81, [
      C([.77, .08, .69], [0, 0, 0], pisces.base, wood),
      ...[-1, 1].flatMap(side => [
        ...curvedTrim([[side * .26, .095, side * .11], [side * .14, .22, side * .088], [side * .12, .42, side * .049],
          [side * .19, .60, side * .026], [side * .26, .69, side * .01]], .092, .16, pisces.main, 'wood'),
        ...[-1, 1].map(fin => S([.12, .17, .052], [side * .25 + fin * .042, .08, side * .12],
          pisces.trim, { ...wood, rot: [0, 0, fin * 29] })),
        ...[-1, 1].map(face => S([.041, .042, .022], [side * .252, .63, side * .016 + face * .074], pisces.trim, wood)),
      ]),
      C([.84, .09, .77], [0, .72, 0], pisces.trim, wood),
    ], { surface: .81, table: true }),
];
