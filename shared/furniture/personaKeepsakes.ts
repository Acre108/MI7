import { COURT_SET } from '../personas/court-set';
import { GUEST } from '../personas/guest';
import { HOUSEPLANT } from '../personas/houseplant';
import type { PersonaQuiz } from '../personas/definition';
import type { FurnitureDef, Part } from '../types';
import { curvedTrim } from '../starSignRewards';
import { B, C, K, S, T, PAL as P } from './parts';

const wood = { role: 'wood', t: 'wood' } as const;
const fabric = { role: 'fabric', t: 'fabric' } as const;
const metal = { role: 'metal' } as const;
const glass = { role: 'glass' } as const;
const hard = { role: 'hard' } as const;
const natural = { role: 'natural' } as const;
const leaf = { ...natural, t: 'leaf' } as const;
const glow = { t: 'glow' } as const;

function reward(quiz: PersonaQuiz, outcome: string, id: string, name: string, desc: string,
  size: FurnitureDef['size'], height: number, parts: Part[],
  extras: Pick<Partial<FurnitureDef>, 'kind' | 'small' | 'seat' | 'light' | 'rocking'> = {}): FurnitureDef {
  return { id, name, desc, size, height, parts, theme: 'keepsakes', price: null, kind: 'floor', ...extras,
    source: { type: 'persona', id: quiz.id, outcome, label: `Get ${quiz.outcomes[outcome].name} in ${quiz.title}` } };
}

const rocker = [
  ...[-.32, .32].flatMap(x => [
    ...curvedTrim([[x, .102, -.423], [x, .061, -.24], [x, .047, 0], [x, .061, .24], [x, .113, .423]], .094, .094, P.oak, 'wood'),
    ...[-.25, .29].map(z => C([.073, .31, .073], [x, .073, z], P.pine, wood)),
    B([.075, .07, .58], [x, .618, .035], P.honey, wood),
    C([.061, .25, .061], [x, .37, .28], P.pine, wood),
    B([.073, .72, .067], [x, .36, -.277], P.honey, { ...wood, rot: [-11, 0, 0] }),
  ]),
  B([.69, .089, .65], [0, .314, 0], P.pine, wood),
  B([.58, .059, .58], [0, .397, .011], '#a86d62', { ...fabric, t: 'gingham', c2: P.linen }),
  ...[-.21, -.105, 0, .105, .21].map(x => C([.041, .574, .041], [x, .435, -.291], P.pine, { ...wood, rot: [-11, 0, 0] })),
  B([.70, .085, .105], [0, 1.009, -.353], P.honey, { ...wood, r: .031 }),
];

const urn = '#c39a4c';

export const personaKeepsakes: FurnitureDef[] = [
  reward(COURT_SET, 'cabin', 'rocking-chair', 'Rocking Chair',
    'Pine spindles, a checked cushion and curved runners that rock while you sit.', [1, 1], 1.12, rocker,
    { seat: .456, rocking: true }),
  reward(COURT_SET, 'seaside', 'driftwood-hammock', 'Driftwood Hammock',
    'A blue-striped sling between two driftwood frames.', [2, 1], .88, [
      ...[-.835, .835].flatMap(x => [
        ...[-.31, .31].flatMap(z => curvedTrim([[x, .035, z], [x, .43, z * .47], [x, .80, 0]], .109, .065, P.drift, 'wood')),
        B([.09, .077, .62], [x, .193, 0], P.oak, wood),
        S([.108, .108, .108], [x, .759, 0], P.cream, fabric),
        ...[-.262, .262].flatMap(z => curvedTrim([[x, .791, 0], [x * .76, .626, z]], .022, .022, P.linen, 'fabric')),
      ]),
      ...Array.from({ length: 12 }, (_, i) => {
        const x = (i - 5.5) * .107;
        return B([.118, .061, .565], [x, .437 + x * x * .36, 0], i % 3 ? P.cream : P.navy,
          { ...fabric, r: .026, rot: [0, 0, x * 37] });
      }),
      ...[-.271, .271].flatMap(z => curvedTrim([[-.626, .61, z], [-.32, .503, z], [0, .479, z], [.32, .503, z], [.626, .61, z]],
        .034, .034, P.sea, 'fabric')),
    ], { seat: .5 }),
  reward(COURT_SET, 'garden', 'glass-cloche-stand', 'Glass Cloche Stand',
    'A little fern under a glass bell on a footed iron stand.', [1, 1], 1.39, [
      ...[0, 1, 2].flatMap(i => {
        const angle = i * Math.PI * 2 / 3, x = Math.cos(angle), z = Math.sin(angle);
        return curvedTrim([[x * .34, .039, z * .34], [x * .16, .28, z * .16], [x * .12, .62, z * .12]], .085, .053, P.iron, 'metal');
      }),
      C([.76, .070, .76], [0, .634, 0], '#49494c', metal),
      C([.52, .069, .52], [0, .704, 0], P.bark, natural),
      C([.65, .026, .65], [0, .706, 0], '#efdbac', glow),
      C([.69, .37, .69], [0, .717, 0], '#cce9df', glass),
      S([.69, .36, .69], [0, .907, 0], '#cce9df', glass),
      S([.124, .114, .124], [0, 1.265, 0], P.brass, metal),
      ...fern(.805, 0, .17),
    ], { light: true }),
  reward(COURT_SET, 'studio', 'arc-floor-lamp', 'Arc Floor Lamp',
    'A brass arc reaches from a marble foot to a low mushroom shade.', [2, 1], 1.75, [
      C([.63, .112, .66], [-.57, 0, 0], P.cream, { ...hard, t: 'marbled', c2: '#a898a0' }),
      C([.20, .071, .20], [-.57, .106, 0], '#ac7945', metal),
      ...curvedTrim([[-.57, .16, 0], [-.57, 1.13, 0], [-.52, 1.46, 0], [-.35, 1.64, 0],
        [-.08, 1.716, 0], [.19, 1.671, 0], [.42, 1.52, 0], [.52, 1.38, 0]], .065, .046, P.brass, 'metal'),
      S([.67, .28, .63], [.52, 1.15, 0], '#d3a49b', hard),
      T([.665, .038, .63], [.52, 1.237, 0], '#aa7176', hard),
      C([.535, .031, .49], [.52, 1.219, 0], '#ffdaad', glow),
    ], { light: true }),
  reward(HOUSEPLANT, 'fern', 'hanging-fern-basket', 'Hanging Fern Basket',
    'A woven basket of fern fronds hung from a brass bracket.', [1, 2], 1, [
      B([.13, .25, .055], [0, .746, .053], P.brass, metal),
      B([.045, .052, .41], [0, .922, .241], P.brass, metal),
      ...[-.263, .263].flatMap(x => curvedTrim([[0, .932, .366], [x, .525, .367]], .024, .024, P.brass, 'metal')),
      C([.45, .235, .414], [0, .285, .365], '#ad7849', { role: 'wood', t: 'weave', taper: 1.27 }),
      T([.58, .06, .52], [0, .485, .365], '#c38f5b', wood),
      ...fern(.511, .365, .29, true),
    ], { kind: 'wall' }),
  reward(HOUSEPLANT, 'cactus', 'desert-terrarium', 'Desert Terrarium',
    'Two little cacti behind glass, planted in layers of desert sand.', [1, 1], .68, [
      B([.66, .077, .55], [0, 0, 0], '#8f715c', wood),
      B([.61, .096, .49], [0, .064, 0], '#cc9671', natural),
      B([.61, .044, .49], [0, .155, 0], '#f1d69f', natural),
      ...[-1, 1].flatMap(side => [
        B([.035, .415, .533], [side * .311, .089, 0], '#daede8', glass),
        B([.636, .415, .031], [0, .089, side * .251], '#daede8', glass),
        B([.039, .442, .036], [side * .315, .069, -.257], '#9c876c', metal),
        B([.039, .442, .036], [side * .315, .069, .257], '#9c876c', metal),
        B([.658, .028, .035], [0, .493, side * .258], '#ac9170', metal),
        B([.036, .028, .549], [side * .313, .493, 0], '#ac9170', metal),
      ]),
      S([.129, .298, .124], [-.102, .184, -.018], '#6b916f', natural),
      S([.058, .148, .057], [-.175, .255, -.015], '#7fa77b', { ...natural, rot: [0, 0, 28] }),
      S([.146, .149, .137], [.154, .181, .081], '#7da979', natural),
      S([.078, .049, .087], [-.012, .187, .143], '#a99988', natural),
    ], { small: true }),
  reward(HOUSEPLANT, 'monstera', 'monstera-brass-urn', 'Monstera in a Brass Urn',
    'Oversized, split leaves rise out of a polished brass urn.', [1, 1], 1.66, [
      C([.55, .09, .55], [0, 0, 0], urn, metal),
      S([.71, .48, .71], [0, .053, 0], urn, metal),
      C([.50, .16, .50], [0, .408, 0], P.brass, { ...metal, taper: .85 }),
      T([.52, .059, .52], [0, .525, 0], '#e0b96e', metal),
      C([.41, .025, .41], [0, .54, 0], P.bark, natural),
      ...[0, 66, 140, 215, 286].flatMap((yaw, i) => {
        const angle = yaw * Math.PI / 180, x = Math.sin(angle), z = Math.cos(angle);
        const y = [1.01, 1.37, 1.13, 1.43, 1.19][i], tint = i % 2 ? '#538662' : '#6f9b5d';
        return [
          ...curvedTrim([[0, .53, 0], [x * .14, .88, z * .14], [x * .26, y, z * .26]], .036, .022, '#577552', 'natural'),
          S([.29, .39, .07], [x * .29, y - .135, z * .29], tint, { ...leaf, rot: [32, yaw, 0] }),
          ...[-1, 1].flatMap(side => [0, 1, 2].map(slot => S([.16, .094, .057],
            [x * (.26 + slot * .033) + z * .115 * side, y - .08 + slot * .083, z * (.26 + slot * .033) - x * .115 * side],
            tint, { ...leaf, rot: [33, yaw, side * (23 + slot * 3)] }))),
        ];
      }),
    ]),
  reward(HOUSEPLANT, 'ivy', 'ivy-wall-shelf', 'Ivy Wall Shelf',
    'A pine shelf with ivy trailing over its edge.', [2, 1], .47, [
      B([1.55, .076, .35], [0, .318, .179], P.oak, wood),
      ...[-.54, .54].map(x => B([.077, .25, .18], [x, .079, .114], P.pine, wood)),
      B([.69, .079, .23], [0, .384, .177], '#a77a57', hard),
      ...[-.58, -.32, -.075, .22, .51].flatMap((x, i) => {
        const end = i % 2 ? .12 : .033;
        const tip = x + (i % 2 ? -.102 : .084);
        return [
          ...curvedTrim([[x * .66, .446, .242], [x, .338, .372], [tip, end, .388]], .024, .012, '#5a8456', 'natural'),
          ...[0, 1, 2].map(j => S([.138, .104, .044], [x + (tip - x) * j / 3 + (j % 2 ? .041 : -.041),
            .317 - j * (.317 - end) / 2.5 - .035, .394], j % 2 ? '#91ad6d' : '#618954', { ...leaf, rot: [0, 0, j % 2 ? -23 : 24] })),
        ];
      }),
    ], { kind: 'wall' }),
  reward(GUEST, 'early', 'coat-stand', 'Coat Stand',
    'Bentwood hooks with a felt hat and a scarf someone left behind.', [1, 1], 1.69, [
      ...[0, 1, 2, 3].flatMap(i => {
        const angle = i * Math.PI / 2, x = Math.cos(angle), z = Math.sin(angle);
        return [
          ...curvedTrim([[x * .367, .047, z * .367], [x * .221, .09, z * .221], [0, .24, 0]], .087, .068, P.walnut, 'wood'),
          ...curvedTrim([[0, 1.19, 0], [x * .21, 1.17, z * .21], [x * .31, 1.29, z * .31], [x * .30, 1.46, z * .30]], .07, .056, P.oak, 'wood'),
        ];
      }),
      C([.095, 1.49, .095], [0, .06, 0], P.walnut, wood),
      S([.132, .13, .132], [0, 1.548, 0], P.honey, wood),
      C([.385, .036, .34], [0, 1.34, -.286], P.plum, { ...fabric, rot: [22, 0, 0] }),
      S([.28, .17, .256], [0, 1.326, -.289], '#856a85', { ...fabric, rot: [22, 0, 0] }),
      B([.14, .36, .086], [.32, .925, .037], '#a97678', { ...fabric, t: 'band', c2: P.cream, rot: [8, 0, -9] }),
      S([.161, .104, .126], [.302, 1.266, .012], P.rose, fabric),
    ]),
  reward(GUEST, 'snacks', 'snack-board', 'Snack Board',
    'Cheese, crackers and a bunch of grapes on a little wooden board.', [1, 1], .27, [
      B([.64, .053, .473], [-.018, 0, 0], P.oak, wood),
      B([.119, .047, .12], [.321, .003, 0], P.honey, wood),
      ...[-.18, -.046].map(x => C([.187, .113, .155], [x, .055, -.104], P.butter, { ...hard, seg: 3 })),
      ...[0, 1, 2].map(i => B([.161, .022, .113], [.085 + i * .069, .056 + i * .015, .135], '#c79861', { ...hard, rot: [0, -12 + 7 * i, 0] })),
      ...[[-.215, .055, .107], [-.14, .055, .128], [-.17, .055, .041], [-.24, .055, .024], [-.178, .113, .086], [-.219, .115, .065]].map(([x, y, z]) =>
        S([.084, .088, .084], [x, y, z], '#8c6584', natural)),
    ], { small: true }),
  reward(GUEST, 'corner', 'reading-nook-chair', 'Reading Nook Chair',
    'A dusty-blue wingback with a little lamp clipped to one wing.', [1, 1], 1.38, [
      ...[-.28, .28].flatMap(x => [-.28, .28].map(z => B([.086, .20, .085], [x, 0, z], P.walnut, wood))),
      B([.80, .28, .80], [0, .15, 0], '#556987', { ...fabric, r: .13 }),
      B([.63, .093, .60], [0, .357, .055], '#7894a9', { ...fabric, r: .046 }),
      B([.745, .79, .24], [0, .379, -.276], '#657e99', { ...fabric, r: .118 }),
      ...[-.317, .317].flatMap(x => [
        B([.145, .653, .375], [x, .437, -.202], '#657e99', { ...fabric, r: .07 }),
        S([.16, .20, .55], [x, .483, .091], '#7894a9', fabric),
      ]),
      C([.066, .239, .066], [.34, 1.062, -.168], P.brass, metal),
      ...curvedTrim([[.34, 1.25, -.168], [.30, 1.353, -.126], [.236, 1.354, .011]], .037, .028, P.brass, 'metal'),
      C([.25, .115, .24], [.236, 1.257, .037], P.linen, { ...fabric, taper: .62 }),
      C([.216, .025, .205], [.236, 1.245, .037], '#ffddaa', glow),
    ], { seat: .45, light: true }),
  reward(GUEST, 'dancer', 'pastel-jukebox', 'Pastel Jukebox',
    'A mint and rose jukebox with a glowing arch and a chrome grille.', [1, 1], 1.41, [
      B([.82, .12, .67], [0, 0, 0], '#7d7f91', metal),
      B([.76, .95, .60], [0, .11, 0], '#78a8a5', { ...hard, r: .14 }),
      S([.745, .662, .59], [0, .724, 0], P.rose, hard),
      ...[-1, 1].flatMap(side => [
        B([.53, .331, .044], [0, .248, side * .289], '#50666e', hard),
        ...[-.202, -.135, -.067, 0, .067, .135, .202].map(x => B([.024, .282, .034], [x, .274, side * .324], '#bbbbc8', metal)),
        B([.60, .103, .059], [0, .612, side * .281], P.cream, hard),
        S([.54, .517, .068], [0, .733, side * .255], '#c16b78', hard),
        ...curvedTrim([[-.251, .747, side * .291], [-.251, .981, side * .292], [-.179, 1.117, side * .283],
          [0, 1.171, side * .28], [.179, 1.117, side * .283], [.251, .981, side * .292], [.251, .747, side * .291]],
        .051, .051, '#ffb0a4', undefined).map(p => ({ ...p, ...glow })),
        ...[-.13, 0, .13].map(x => C([.064, .025, .064], [x, .65, side * .32], P.brass, { ...metal, rot: [90, 0, 0] })),
      ]),
    ], { light: true }),
  reward(GUEST, 'last', 'dish-rack-teacups', 'Dish Rack & Teacups',
    'A wire rack with drying teacups and a green teapot.', [1, 1], .41, [
      B([.67, .044, .46], [0, 0, 0], '#8baba7', hard),
      ...[-.29, -.195, -.098, 0, .098, .195, .29].map(x => B([.020, .023, .41], [x, .063, 0], '#abaeb2', metal)),
      ...[-.195, .195].map(z => B([.625, .082, .021], [0, .042, z], '#9ba4a9', metal)),
      S([.251, .202, .224], [-.147, .063, -.031], P.sage, hard),
      C([.158, .039, .15], [-.147, .23, -.031], '#789785', hard),
      S([.051, .041, .05], [-.147, .266, -.031], P.cream, hard),
      T([.139, .027, .134], [-.264, .125, -.031], P.sage, { ...hard, rot: [90, 0, 0] }),
      ...curvedTrim([[-.052, .151, -.031], [.013, .177, -.031], [.047, .21, -.032]], .057, .036, P.sage, 'hard'),
      ...[[.155, -.094], [.208, .096]].flatMap(([x, z], i) => [
        C([.126, .102, .127], [x, .077, z], i ? P.blush : P.powder, { ...hard, taper: 1.17 }),
        T([.14, .016, .14], [x, .174, z], P.cream, hard),
        T([.064, .016, .065], [x + .072, .126, z], P.cream, { ...hard, rot: [90, 0, 0] }),
      ]),
    ], { small: true }),
];

function fern(y: number, z: number, radius: number, hanging = false): Part[] {
  return Array.from({ length: 7 }, (_, i) => {
    const yaw = i * 360 / 7, angle = yaw * Math.PI / 180;
    const dx = Math.sin(angle), dz = Math.cos(angle);
    const frondTip = hanging ? -.26 : .185;
    const points: Part['at'][] = [[0, y, z], [dx * radius * .59, y + .105, z + dz * radius * .59], [dx * radius, y + frondTip, z + dz * radius]];
    return [
      ...curvedTrim(points, .024, .009, '#668355', 'natural'),
      ...[.37, .59, .82, .99].flatMap(t => [-1, 1].map(side => {
        const height = t < .59 ? .105 * t / .59 : .105 + (frondTip - .105) * (t - .59) / .41;
        const spread = radius * (.29 - .16 * t);
        return S([.092, .039, .065], [dx * radius * t + dz * spread * side, y + height, z + dz * radius * t - dx * spread * side],
          i % 2 ? '#84a66a' : '#5e895a', { ...leaf, rot: [hanging ? 21 : -15, yaw + side * 31, 0] });
      })),
    ];
  }).flat();
}
