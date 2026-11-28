import type { FurnitureDef, Part } from '../types';
import { B, C, S, T, PAL as P } from './parts';

const metal = { role: 'metal' } as const;
const enamel = { role: 'hard' } as const;
const oak = { role: 'wood', t: 'wood' } as const;
const fabric = { role: 'fabric', t: 'fabric' } as const;
const glow = { t: 'glow' } as const;

function lamp(outcome: string, id: string, name: string, desc: string, height: number, parts: Part[]): FurnitureDef {
  return {
    id, name, desc, height, parts, theme: 'keepsakes', kind: 'floor', size: [1, 1], price: null, light: true,
    source: { type: 'persona', id: 'nine-points', outcome, label: `Get Type ${outcome} in Nine Points` },
  };
}

/** Evenly spaced ribs, stays or legs around the lamp's vertical axis. */
function around(count: number, make: (x: number, z: number, yaw: number) => Part): Part[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = i * Math.PI * 2 / count;
    return make(Math.sin(angle), Math.cos(angle), angle * 180 / Math.PI);
  });
}

export const ninePointsLamps: FurnitureDef[] = [
  lamp('1', 'pinstripe-pleat-lamp', 'Pinstripe Pleat Lamp',
    'Fine cream pleats and charcoal edging on a square black foot.', 1.47, [
      B([.72, .08, .72], [0, 0, 0], '#403b40', enamel),
      B([.59, .055, .59], [0, .078, 0], P.charcoal, enamel),
      C([.07, .91, .07], [0, .132, 0], P.charcoal, metal),
      C([.60, .43, .60], [0, 1.012, 0], P.linen, { ...fabric, taper: .89 }),
      ...around(16, (x, z, yaw) => B([.023, .417, .029],
        [x * .285, 1.025, z * .285], '#d5c6aa', { ...fabric, r: .008, rot: [-5, yaw, 0] })),
      T([.634, .030, .634], [0, 1.011, 0], P.charcoal, fabric),
      T([.566, .034, .566], [0, 1.435, 0], P.charcoal, fabric),
      C([.50, .020, .50], [0, 1.442, 0], P.glow, glow),
    ]),
  lamp('2', 'gingham-kitchen-lamp', 'Gingham Kitchen Lamp',
    'A gingham shade over a rounded enamel base the colour of a red kettle.', 1.32, [
      C([.68, .065, .68], [0, 0, 0], '#913844', enamel),
      S([.69, .38, .69], [0, .025, 0], '#ba4d55', enamel),
      C([.24, .11, .24], [0, .32, 0], '#a4444c', enamel),
      C([.09, .61, .09], [0, .415, 0], P.brass, metal),
      C([.81, .335, .81], [0, .955, 0], '#f5d6c3', { ...fabric, c2: '#ba3643', t: 'gingham', taper: .56 }),
      T([.824, .043, .824], [0, .953, 0], '#ad3f4c', fabric),
      T([.477, .037, .477], [0, 1.28, 0], '#ad3f4c', fabric),
      C([.40, .028, .40], [0, 1.281, 0], '#ffdfa0', glow),
    ]),
  lamp('3', 'gold-thread-spotlight', 'Gold-Thread Spotlight',
    'A tilted butter-yellow spotlight on a stepped brass and walnut plinth.', 1.44, [
      B([.68, .08, .68], [0, 0, 0], '#6b4a3c', oak),
      B([.54, .073, .54], [0, .08, 0], '#996642', oak),
      B([.41, .055, .41], [0, .153, 0], P.brass, metal),
      C([.083, .87, .083], [0, .205, -.07], '#b98b51', metal),
      S([.20, .18, .20], [0, 1.005, -.07], '#a7793f', metal),
      C([.49, .36, .49], [0, 1.018, .023], '#f3c76e', { ...fabric, taper: .55, rot: [-32, 0, 0] }),
      T([.52, .053, .52], [0, 1.020, .118], '#bb904c', { ...metal, rot: [-32, 0, 0] }),
      C([.45, .032, .45], [0, 1.031, .121], '#ffe2a1', { ...glow, rot: [-32, 0, 0] }),
      C([.274, .049, .274], [0, 1.322, -.076], '#c29757', { ...metal, rot: [-32, 0, 0] }),
    ]),
  lamp('4', 'marbled-petal-lamp', 'Marbled Petal Lamp',
    'Five uneven lilac and plum petals cradle a frosted globe.', 1.37, [
      C([.72, .13, .72], [0, 0, 0], '#695575', { ...enamel, taper: .78 }),
      C([.35, .36, .35], [0, .105, 0], '#544464', { ...enamel, t: 'marbled', c2: '#a18bbb', taper: .53 }),
      C([.072, .55, .072], [0, .445, 0], '#827086', metal),
      S([.36, .40, .36], [0, .948, 0], '#ffeadb', glow),
      ...around(5, (x, z, yaw) => {
        const height = [.43, .35, .43, .37, .39][Math.round(yaw / 72)];
        return S([.32, height, .127], [x * .239, .920, z * .239], yaw % 144 ? '#b99dd0' : '#805884',
          { ...enamel, t: 'marbled', c2: '#e3c4e0', rot: [26, yaw, 0] });
      }),
    ]),
  lamp('5', 'blueprint-task-lamp', 'Blueprint Task Lamp',
    'A gridded navy shade on a jointed arm with bright metal pivots.', 1.54, [
      C([.62, .085, .62], [0, 0, -.025], '#364969', metal),
      B([.35, .06, .35], [0, .084, -.025], '#4c6b96', metal),
      ...[-.058, .058].flatMap(x => [
        B([.043, .62, .042], [x, .13, -.120], '#415978', { ...metal, rot: [-18, 0, 0] }),
        B([.043, .62, .042], [x, .68, -.080], '#415978', { ...metal, rot: [26, 0, 0] }),
      ]),
      ...[[.16, -.03], [.70, -.21], [1.225, .034]].map(([y, z]) =>
        C([.135, .17, .135], [0, y - .085, z], '#b7c5d0', { ...metal, rot: [0, 0, 90] })),
      C([.47, .29, .47], [0, 1.193, .160], '#314b75', { ...metal, t: 'blueprint-grid', c2: '#e3eef7', taper: .65, rot: [-35, 0, 0] }),
      T([.495, .044, .495], [0, 1.192, .237], '#b7c5d0', { ...metal, rot: [-35, 0, 0] }),
      C([.433, .030, .433], [0, 1.196, .241], '#ffe1aa', { ...glow, rot: [-35, 0, 0] }),
    ]),
  lamp('6', 'patchwork-lantern', 'Patchwork Lantern',
    'A square oak frame holds panels of sage, sky and butter-yellow cloth.', 1.36, [
      B([.80, .09, .80], [0, 0, 0], P.oak, oak),
      B([.64, .050, .64], [0, .087, 0], P.honey, oak),
      ...[-.27, .27].flatMap(x => [-.27, .27].map(z =>
        B([.073, 1.246, .073], [x, .087, z], P.honey, oak))),
      ...[.232, .755, 1.303].map(y => B([.644, .052, .644], [0, y, 0], P.oak, oak)),
      B([.317, .43, .317], [0, .820, 0], P.glow, glow),
      ...[0, 90, 180, 270].flatMap(yaw => {
        const angle = yaw * Math.PI / 180, sin = Math.sin(angle), cos = Math.cos(angle);
        return [P.sage, P.sky, P.butter, P.cream].map((colour, i) => {
          const side = i % 2 ? .117 : -.117;
          return B([.230, .239, .039], [sin * .266 + cos * side, i < 2 ? .815 : 1.055, cos * .266 - sin * side],
            colour, { ...fabric, t: 'weave', rot: [0, yaw, 0] });
        });
      }),
      C([.29, .028, .29], [0, 1.324, 0], '#ffe0ac', glow),
    ]),
  lamp('7', 'map-tripod-lamp', 'Map Tripod Lamp',
    'A parchment shade covered in contour lines, set on a folding wood tripod.', 1.47, [
      ...around(3, (x, z, yaw) => C([.095, 1.11, .095], [x * .221, .005, z * .221], '#8e6949',
        { ...oak, taper: 1.19, rot: [-20, yaw, 0] })),
      ...around(3, (x, z, yaw) => B([.104, .095, .15], [x * .419, 0, z * .419], '#6a5140',
        { ...oak, r: .024, rot: [0, yaw, 0] })),
      ...around(3, (x, z, yaw) => B([.04, .044, .287], [x * .141, .473, z * .141], P.brass,
        { ...metal, rot: [0, yaw, 0] })),
      C([.19, .14, .19], [0, .96, 0], '#a17044', metal),
      C([.85, .365, .85], [0, 1.070, 0], '#eeddb2',
        { ...fabric, t: 'contour-lines', c2: '#9b6852', taper: .66, seg: 6 }),
      C([.867, .033, .867], [0, 1.067, 0], '#96694d', fabric),
      C([.55, .032, .55], [0, 1.424, 0], '#a57756', { ...fabric, seg: 6 }),
      C([.46, .020, .46], [0, 1.447, 0], '#ffdfa4', glow),
    ]),
  lamp('8', 'waxed-canvas-beacon', 'Waxed Canvas Beacon',
    'A sturdy metal cage around an olive canvas lantern.', 1.42, [
      C([.78, .11, .78], [0, 0, 0], '#424842', metal),
      C([.56, .11, .56], [0, .106, 0], '#666a58', metal),
      C([.12, .70, .12], [0, .19, 0], '#454b42', metal),
      C([.67, .54, .67], [0, .839, 0], '#a9ad70', { ...fabric, t: 'weave' }),
      ...[.82, 1.12, 1.36].map(y => T([.777, .055, .777], [0, y, 0], '#55574c', metal)),
      ...around(8, (x, z) => C([.050, .55, .050], [x * .35, .855, z * .35], '#55574c', metal)),
      C([.61, .026, .61], [0, 1.375, 0], '#f9d79a', glow),
    ]),
  lamp('9', 'sea-mist-dome-lamp', 'Sea-Mist Dome Lamp',
    'A blue-grey velvet dome balanced on a smooth pebble-shaped base.', 1.23, [
      C([.46, .042, .39], [0, 0, 0], '#607c8c', enamel),
      S([.76, .25, .65], [0, .007, 0], '#8599a1', enamel),
      C([.075, .59, .075], [0, .23, 0], '#798a96', metal),
      S([.82, .43, .78], [0, .786, 0], '#71919f', fabric),
      C([.80, .070, .76], [0, .934, 0], '#607c8c', fabric),
      T([.843, .035, .804], [0, .942, 0], '#8ba5b2', fabric),
      C([.53, .048, .49], [0, .804, 0], '#f1dcbd', glow),
    ]),
];
