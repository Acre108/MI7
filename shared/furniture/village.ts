import type { FixedWindow, FurnitureDef, Part, Side } from '../types';
import { B, C, S, T, PAL } from './parts';
import { rabbit } from '../pets/cabin';
import { SHOP_COUNTER } from '../shops';
import { STOREY_HEIGHT } from '../backdrops';

// Flat-painted architectural pieces share one vertex-coloured mesh per building.
const cream = '#fff0d3', slate = '#4e626b', glass = '#8cb5ba', brick = '#b46a54';
/** The same two-unit opening used by the room doors. */
export const HIGH_STREET_DOOR_HEIGHT = 2;
/** How tall each storey of a high street building is, ground floor to upper floor, before it grows. */
export const HIGH_STREET_STOREY = 2.32;
/** How deep a high street building's walls are, front to back, before it grows. */
export const HIGH_STREET_DEPTH = 3.6;
/** How wide a high street building's footprint is, in tiles, before it grows. */
export const HIGH_STREET_SLOT = 5;
/** Where the lanes' buildings stand along them (the quays have their own slots). */
export const HIGH_STREET_SLOTS = [2, 8, 14, 21, 29, 35, 42];
/** The front wall stands this far in front of the footprint's centre, however big the building grows. */
const FRONT = HIGH_STREET_DEPTH / 2;
const DOOR_X = 1.43;
const DOOR_Z = 1.95;
export const highStreetEntrance: Record<string, [number, number]> = {};

/** How much a high street's buildings grow once its place is mapped (docs/plan-place-maps.md
 *  §8.4): up to the map's storey height, so they stand level with its houses, and only as far
 *  as their roofs can go without meeting their neighbours'. Their walls, storeys, roofs and
 *  chimneys grow; their doors, signs, awnings and windows stay the size people are. */
export function highStreetGrowth(slots: readonly number[]): number {
  const xs = [...slots].sort((a, b) => a - b);
  if (xs.length < 2) return 1;
  const gap = Math.min(...xs.slice(1).map((x, i) => x - xs[i]));
  return Math.min(STOREY_HEIGHT / HIGH_STREET_STOREY, gap / HIGH_STREET_SLOT);
}
/** Willow Lane stands on Fernhollow's map, so its buildings grow. Another street's grow when its
 *  place is mapped; tests/placeMaps.test.ts checks that the two always agree. */
const WILLOW_LANE = highStreetGrowth(HIGH_STREET_SLOTS);
const box = (size: Part['size'], at: Part['at'], c: string): Part => B(size, at, c, { r: 0 });
function fixture(id: string, name: string, size: FurnitureDef['size'], height: number, parts: Part[]): FurnitureDef {
  return { id, name, desc: name, size, height, parts, theme: 'fixtures', kind: 'floor', price: null, batchParts: true };
}

function marketStall(id: string, name: string, stock: Part[]): FurnitureDef {
  return fixture(id, name, [3, 2], 2.13, [
    box([2.72, 0.74, 1.45], [0, 0, 0], '#a27350'),
    ...[-1.22, 1.22].flatMap(x => [-0.65, 0.65].map(z => box([0.09, 1.98, 0.09], [x, 0, z], '#825d42'))),
    ...Array.from({ length: 7 }, (_, i) => box([0.42, 0.16, 1.94], [(i - 3) * 0.42, 1.97, 0], i % 2 ? cream : '#bd7356')),
    ...stock,
  ]);
}

const breadStock = [
  ...[-0.88, -0.35, 0.18].flatMap(x => [
    S([0.47, 0.27, 0.57], [x, 0.74, 0.27], '#c58139'),
    S([0.28, 0.07, 0.07], [x, 0.97, 0.27], '#f1c987', { rot: [0, 28, 0] }),
  ]),
  ...[-0.78, -0.2, 0.38, 0.92].map(x =>
    S([0.65, 0.19, 0.19], [x, 0.74, -0.29], '#dfa65c', { rot: [0, 30, 0] })),
  S([0.52, 0.31, 0.59], [0.83, 0.74, 0.25], '#a96635'),
  S([0.29, 0.06, 0.07], [0.83, 1.02, 0.25], '#edbd77', { rot: [0, 28, 0] }),
];

const produceStock = ['#bc4b40', '#729243', '#e4923c'].flatMap((colour, i) => {
  const x = (i - 1) * 0.88;
  const wood = '#bf9769';
  return [
    box([0.78, 0.06, 1.06], [x, 0.74, 0], PAL.walnut),
    ...[-0.37, 0.37].map(dx => box([0.05, 0.15, 1.06], [x + dx, 0.8, 0], wood)),
    ...[-0.5, 0.5].map(z => box([0.74, 0.15, 0.05], [x, 0.8, z], wood)),
    ...[-0.22, 0, 0.22].flatMap(dx => [-0.33, -0.11, 0.11, 0.33].map(z =>
      S([0.22, 0.23, 0.22], [x + dx, 0.8, z], colour, { role: 'natural' }))),
  ];
});

// The same bay supplies the outside model and the indoor glass, including its sill
// height and glazing bars. Positions along a wall use the street model's axes.
const BAY = {
  display: { w: 2.68, h: 1.48, y: .52, columns: 3 },
  shop: { w: 2.38, h: 1.25, y: .76, columns: 2 },
  cottage: { w: 1.65, h: 1.18, y: .76, columns: 2 },
  rear: { w: .78, h: .98, y: 1.02, columns: 2 },
  side: { w: .74, h: .95, y: 1.02, columns: 2 },
  upper: { w: .91, h: 1.02, y: .97, columns: 2 },
};
type BayKind = keyof typeof BAY;
interface Bay {
  wall: Side;
  at: number;
  kind: BayKind;
}
/** A high street building's walls, as built: `centre` is how far its walls' centre stands
 *  from its footprint's along z (it moves back as the building grows, keeping its front wall
 *  in place), and `grow` how much it grew (highStreetGrowth). */
interface HighStreetBuilding {
  entry: number;
  width: number;
  depth: number;
  storey: number;
  centre: number;
  grow: number;
  floors: Bay[][];
}
const highStreetArchitecture: Record<string, HighStreetBuilding> = {};
export const highStreetBuilding = (def: string): Readonly<HighStreetBuilding> | undefined => highStreetArchitecture[def];

const baySlots = ({ w }: typeof BAY[BayKind]) => Math.ceil(w + .26);
export function highStreetInterior(def: string, width: number, depth: number) {
  const architecture = highStreetArchitecture[def];
  const entry = Math.floor((.5 + architecture.entry / architecture.width) * width);
  const windows = architecture.floors.map(floor => floor.map(({ wall, at, kind }): FixedWindow => {
    const across = wall === 'n' || wall === 's';
    const center = across ? (.5 + at / architecture.width) * width : (.5 + at / architecture.depth) * depth;
    return { wall, u: center - baySlots(BAY[kind]) / 2, v: 1, def: `high-street-window-${kind}` };
  }));
  return { entry, windows };
}

/** A window bay in the wall whose outer face is `face` in front of the walls' centre. */
function windowBay(x: number, y: number, { w, h, columns }: typeof BAY[BayKind], face = FRONT): Part[] {
  const z = (d: number) => face + d;
  return [
    box([w + 0.16, h + 0.16, 0.10], [x, y - 0.08, z(.01)], cream),
    { ...box([w, h, 0.10], [x, y, z(.07)], glass), role: 'glass' },
    ...Array.from({ length: columns - 1 }, (_, i) =>
      box([0.055, h, 0.05], [x + w * ((i + 1) / columns - .5), y, z(.14)], cream)),
    box([w, 0.055, 0.05], [x, y + h * 0.5, z(.14)], cream),
    box([w + 0.26, 0.09, 0.28], [x, y - 0.14, z(.07)], slate),
  ];
}

interface HouseStyle {
  sign?: string;
  awning?: boolean;
  twoStoreys?: boolean;
  stone?: string;
  boards?: string;
  roofHeight?: number;
  widthScale?: number;
  flatRoof?: boolean;
  frontBay?: BayKind | false;
  /** How much it grows to stand on its place's map (highStreetGrowth). */
  grow?: number;
  /** More of the building (a tower, say), placed as if it hadn't grown; it grows with the walls. */
  extras?: Part[];
  /** The top of the extras, before growing, when they stand above the chimney. */
  top?: number;
}

function house(id: string, name: string, plaster: string, trim: string, roof: string, style: HouseStyle = {}) {
  const { sign, awning, twoStoreys = !!sign, stone, boards, roofHeight = 1.36, widthScale = 1, flatRoof,
    frontBay = sign ? 'shop' : 'cottage', grow: k = 1, extras = [], top } = style;
  // The walls, storeys, roof and chimney grow, centred on the footprint; then they move back so
  // the front wall stays put. The door, sign, awning and window bays stay the size people are.
  const W = 4.72 * k, D = HIGH_STREET_DEPTH * k, F = D / 2, storey = HIGH_STREET_STOREY * k;
  const h = (twoStoreys ? 2 * HIGH_STREET_STOREY : 3.08) * k;
  const rh = roofHeight * k;
  const chimneyTop = h + rh + .42 * k;
  const body: Part[] = [
    box([W, h, D], [0, 0, 0], plaster),
    box([W + .08, 0.18, D + .08], [0, 0, 0], slate),
    flatRoof ? box([W + .28, rh, D + .35], [0, h, 0], roof)
      : { s: 'gable', size: [W + .28, rh, D + .35], at: [0, h, 0], c: roof },
    box([0.47 * k, chimneyTop - h - .1, 0.55 * k], [1.20 * k, h, -0.9 * k], stone ?? brick),
    box([0.60 * k, 0.10, 0.66 * k], [1.20 * k, chimneyTop - .1, -0.9 * k], cream),
    ...extras.map(part => ({
      ...part,
      at: part.at.map(v => v * k) as Part['at'],
      size: part.size.map(v => v * k) as Part['size'],
    })),
  ];
  const front: Part[] = [
    box([1.15, HIGH_STREET_DOOR_HEIGHT + .16, .13], [DOOR_X * k, .07, 1.80], stone ?? cream),
    box([.94, HIGH_STREET_DOOR_HEIGHT, .10], [DOOR_X * k, .10, 1.89], trim),
    box([.63, .70, .04], [DOOR_X * k, 1.20, 1.96], glass),
    box([.055, .08, .045], [DOOR_X * k + .30, .96, 1.97], '#d4ac65'),
    box([1.14, .10, .44], [DOOR_X * k, 0, 1.88], '#cfbe9f'),
  ];
  const otherWalls: Bay[] = [
    { wall: 'n', at: -.94, kind: 'rear' }, { wall: 'n', at: .94, kind: 'rear' },
    { wall: 'w', at: -.28, kind: 'side' }, { wall: 'e', at: -.28, kind: 'side' },
  ];
  const floors: Bay[][] = [
    [...otherWalls.filter(bay => !twoStoreys || bay.wall !== 'w'),
      ...(frontBay ? [{ wall: 's', at: -.82, kind: frontBay } as const] : [])],
  ];
  if (twoStoreys) floors.push([
    ...otherWalls, { wall: 's', at: -1.24, kind: 'upper' }, { wall: 's', at: 1.24, kind: 'upper' },
  ]);
  highStreetArchitecture[id] = {
    entry: DOOR_X * k * widthScale, width: W * widthScale, depth: D, storey, centre: FRONT - F, grow: k,
    floors: floors.map(floor => floor.map(bay => ({
      ...bay, at: bay.at * k * (bay.wall === 'n' || bay.wall === 's' ? widthScale : 1),
    }))),
  };
  const yawByWall = { s: 0, e: 90, n: 180, w: 270 } as const;
  floors.forEach((floor, level) => {
    for (const { wall, at, kind } of floor) {
      const yaw = yawByWall[wall];
      const bay = BAY[kind];
      const x = (wall === 'n' || wall === 'e' ? -at : at) * k;
      const y = bay.y + level * storey;
      if (!yaw) {
        front.push(...windowBay(x, y, bay));
        continue;
      }
      body.push(...windowBay(x, y, bay, F).map(part => {
        const [px, py, pz] = part.at;
        const side = yaw === 180 ? 0 : W / 2 - F;
        const at: Part['at'] = yaw === 90 ? [pz + side, py, -px]
          : yaw === 180 ? [-px, py, -pz] : [-pz - side, py, px];
        return { ...part, at, rot: [0, yaw, 0] as Part['rot'] };
      }));
    }
  });
  if (stone) {
    for (const x of [-(W / 2 - .06), W / 2 - .06]) for (const z of [-(F - .04), F - .04]) {
      for (let y = .20, i = 0; y < h - .24; y += .40, i++) {
        body.push(box([i % 2 ? .39 : .28, .35, i % 2 ? .25 : .40], [x, y, z], stone));
      }
    }
  }
  if (boards) {
    for (let y = .39; y < h; y += .32) {
      for (const z of [-(F + .01), F + .01]) body.push(box([W - .04, .038, .024], [0, y, z], boards));
      for (const x of [-(W / 2 + .01), W / 2 + .01]) body.push(box([.024, .038, D - .01], [x, y, 0], boards));
    }
  }
  if (sign) {
    front.push({ ...box([4.38 * k, .43, .13], [0, 2.53, 1.88], trim), lettering: sign });
  }
  if (awning) {
    for (let i = 0; i < 9; i++) {
      const x = (-1.88 + i * 0.47) * k, c = i % 2 ? cream : trim;
      front.push(B([.475 * k, .09, .67], [x, 2.36, 2.13], c, { r: 0, rot: [14, 0, 0] }),
        box([.475 * k, .13, .06], [x, 2.23, 2.44], c));
    }
  }
  for (const part of body) part.at = [part.at[0], part.at[1], part.at[2] + FRONT - F];
  const parts = [...body, ...front];
  if (widthScale !== 1) for (const part of parts) {
    part.at = [part.at[0] * widthScale, part.at[1], part.at[2]];
    part.size = part.rot?.[1] === 90 || part.rot?.[1] === 270
      ? [part.size[0], part.size[1], part.size[2] * widthScale]
      : [part.size[0] * widthScale, part.size[1], part.size[2]];
  }
  highStreetEntrance[id] = [DOOR_X * k * widthScale, DOOR_Z];
  // A grown building takes a wider footprint, so nobody walks into the sliver left between it and
  // its neighbour. It's no deeper: its back wall stays at the edge of the street.
  const slot = Math.ceil(HIGH_STREET_SLOT * k - 1e-9);
  return fixture(id, name, [slot, HIGH_STREET_SLOT], Math.max(chimneyTop, (top ?? 0) * k), parts);
}

const marketClock = house('lane-clockhouse', 'Market Clock', '#cc977d', '#4d7771', slate, {
  roofHeight: 1.13, grow: WILLOW_LANE, top: 6.99, extras: [
    box([1.48, 2.75, 1.48], [0, 3.14, .16], cream),
    { s: 'cone', size: [2.52, 1.10, 2.52], at: [0, 5.89, .16], c: '#648c83', seg: 4, rot: [0, 45, 0] },
    ...[-1, 1].flatMap(side => [
      C([1.05, .075, 1.05], [0, 5.08 - .525, .16 + side * .77], slate, { rot: [90, 0, 0], r: 0 }),
      C([.86, .075, .86], [0, 5.08 - .43, .16 + side * .82], cream, { rot: [90, 0, 0], r: 0 }),
      box([.05, .32, .04], [0, 5.08, .16 + side * .87], slate),
      B([.26, .05, .04], [.10, 5.02, .16 + side * .87], slate, { r: 0, rot: [0, 0, -28] }),
    ]),
  ],
});

const chapel = house('jhana-chapel', 'Hill Chapel', '#b5aea4', '#5a5350', '#555b66', { stone: '#d0c6b8', roofHeight: 1.75 });
chapel.parts.push(
  box([1.65, 5.69, 1.62], [-1.43, 0, -.53], '#a9a398'),
  box([1.87, .16, 1.85], [-1.43, 5.56, -.53], '#d0c6b8'),
  { s: 'cone', size: [2.62, 2.07, 2.62], at: [-1.43, 5.72, -.53], c: '#5d6570', seg: 4, rot: [0, 45, 0] },
  ...[-1, 1].flatMap(side => [
    box([.44, .88, .06], [-1.43, 4.60, -.53 + side * .83], '#4e535a'),
    box([.06, .88, .44], [-1.43 + side * .85, 4.60, -.53], '#4e535a'),
  ]),
);
chapel.height = 7.79;

const mill = house('gwern-mill', 'Gwern Mill', '#a38a78', '#584638', '#515e60', { sign: 'GWERN MILL', stone: '#c1aa90', roofHeight: 1.53, frontBay: false });
mill.parts.push(
  T([2.81, .19, 2.81], [-.87, 1.425, 2.14], '#654632', { rot: [90, 0, 0] }),
  ...[0, 45, 90, 135].map(angle => B([.13, 2.54, .14], [-.87, .25, 2.14], '#74513a', { r: 0, rot: [0, 0, angle] })),
  C([.39, .35, .39], [-.87, 1.345, 2.19], slate, { rot: [90, 0, 0] }),
);

function interiorBay(kind: BayKind, { w, h, y, columns }: typeof BAY[BayKind]): FurnitureDef {
  const base = .5;
  return {
    id: `high-street-window-${kind}`, name: kind === 'display' ? 'Shop Display Window' : 'High Street Window',
    desc: 'Glazing built into a high street frontage.', theme: 'fixtures', kind: 'wall', price: null,
    size: [baySlots(BAY[kind]), Math.ceil((y + h + .08 - base) / .5)], height: y + h + .08 - base, light: true,
    window: { view: 'street', panes: [columns, 2] },
    parts: [
      box([w + .16, h + .16, .1], [0, y - base - .08, 0], cream),
      { ...box([w, h, .04], [0, y - base, .06], glass), t: 'glow', role: 'glass' },
      ...Array.from({ length: columns - 1 }, (_, i) =>
        box([.055, h, .05], [w * ((i + 1) / columns - .5), y - base, .09], cream)),
      box([w, .055, .05], [0, y + h * .5 - base, .09], cream),
      box([w + .26, .09, .28], [0, y - .14 - base, .06], slate),
    ],
  };
}

export const villageFurniture: FurnitureDef[] = [
  ...(Object.entries(BAY) as [BayKind, typeof BAY[BayKind]][]).map(([kind, bay]) => interiorBay(kind, bay)),
  house('lane-bakery', 'Hearth Bakery', '#edb580', '#a84939', '#984f41', { sign: 'HEARTH BAKERY', awning: true, grow: WILLOW_LANE }),
  house('lane-books', 'Finch Books', '#bed0ca', '#315c60', slate, { sign: 'FINCH BOOKS', awning: true, roofHeight: 1.6, frontBay: 'display', grow: WILLOW_LANE }),
  house('lane-pottery', 'Clay & Kiln', '#e5c69e', '#785045', '#697982', { sign: 'CLAY & KILN', grow: WILLOW_LANE }),
  house('lane-florist', 'Wild Stem', '#e9bbae', '#587443', '#8b604e', { sign: 'WILD STEM', awning: true, grow: WILLOW_LANE }),
  house('lane-cottage', 'Sage Cottage', '#eeddb9', '#74958b', '#6c7781', { grow: WILLOW_LANE }),
  marketClock,
  house('jhana-cottage', 'Hillstone Cottage', '#c5b49b', '#615e50', '#61656c', { stone: '#d5c8b3', roofHeight: 1.69, widthScale: .83 }),
  house('jhana-post-office', 'Post Office & Home Stores', '#d9cdb7', '#865340', '#63636c', { stone: '#b6a391', sign: 'POST & HOME STORES', twoStoreys: false }),
  house('jhana-inn', 'The Heather Bell', '#bca794', '#60504b', '#4f535d', { stone: '#d9c5ae', sign: 'THE HEATHER BELL' }),
  house('jhana-post-office-cottage', 'Chapel View Cottage', '#dbd0b6', '#7c5c57', '#70757a', { stone: '#b5a99b', roofHeight: 1.50, widthScale: .90 }),
  chapel,
  house('gwern-cottage', 'Alder Cottage', '#c6d3b5', '#548077', '#656956', { boards: '#a8b79e', roofHeight: 1.18, widthScale: .86 }),
  house('gwern-stores', 'Bridge Stores', '#dfd1a9', '#577363', '#927359', { boards: '#cbbd94', sign: 'BRIDGE STORES', awning: true }),
  house('gwern-inn', 'The Reed and Otter', '#b9ccc9', '#455f68', '#616772', { boards: '#a1b3b1', sign: 'THE REED & OTTER' }),
  house('gwern-mill-house', 'Mill House', '#d3ccae', '#837263', '#69655e', { stone: '#bfb097', twoStoreys: true }),
  mill,
  house('port-sunday-studio', 'Sunday Studio', '#bb8c7a', '#415563', '#6d6c75',
    { sign: 'SUNDAY STUDIO', flatRoof: true, roofHeight: .44, stone: '#dac3aa', frontBay: 'display' }),
  house('port-quay-fittings', 'Quay Fittings', '#a5988c', '#305f64', '#6c6a70',
    { sign: 'QUAY FITTINGS', flatRoof: true, roofHeight: .68, stone: '#e2d2bd', frontBay: 'display' }),
  house('port-harbour-pets', 'Harbour Pets', '#ca9a76', '#4a694b', '#766561',
    { sign: 'HARBOUR PETS', awning: true, flatRoof: true, roofHeight: .37 }),
  house('stoa-chandlery', 'Sea Glass & Chandlery', '#a6cfc5', '#40797c', '#9a645e',
    { sign: 'SEA GLASS & CHANDLERY', awning: true, boards: '#88b2aa', roofHeight: 1.05 }),
  house('stoa-outfitters', 'Promenade Outfitters', '#e8bea6', '#674d64', '#647984',
    { sign: 'PROMENADE OUTFITTERS', awning: true, roofHeight: 1.16, frontBay: 'display' }),
  house('stoa-terrace', 'Painted Cottage', '#e5d7a9', '#64847e', '#667b8a',
    { twoStoreys: true, boards: '#c5b992', widthScale: .90 }),
  fixture(SHOP_COUNTER, 'Shop Counter', [1, 1], 1.09, [
    box([.80, .80, .65], [0, 0, 0], PAL.walnut),
    box([.88, .12, .73], [0, .80, 0], PAL.honey),
    box([.17, .50, .035], [-.22, .17, .33], PAL.oak),
    box([.17, .50, .035], [.22, .17, .33], PAL.oak),
    box([.31, .12, .23], [.20, .92, -.12], PAL.sage),
    box([.22, .06, .084], [.20, 1.03, -.18], PAL.cream),
    box([.23, .023, .22], [-.21, .92, .048], PAL.cream),
  ]),
  fixture('harbour-rabbit-pen', 'Rabbit Display Pen', [2, 2], .83, [
    box([1.83, .08, 1.79], [0, 0, 0], '#c8ad78'),
    ...[-.82, .82].flatMap(side => [
      box([1.77, .29, .059], [0, .075, side], PAL.oak),
      box([.059, .29, 1.77], [side, .075, 0], PAL.oak),
    ]),
    ...Object.values(rabbit.parts).flat().map(part => ({ ...part, at: [part.at[0] + .15, part.at[1] + .08, part.at[2]] as Part['at'] })),
  ]),
  fixture('lane-bake-oven', 'Brick Bread Oven', [2, 1], 1.63, [
    box([1.85, .74, .78], [0, 0, 0], '#987866'),
    B([1.7, .93, .81], [0, .70, 0], '#b46a54', { r: .16 }),
    B([.90, .51, .11], [0, .84, .40], '#342b2a', { r: .13 }),
    box([.38, .085, .075], [0, 1.12, .48], PAL.iron),
    box([1.72, .1, .89], [0, .66, .02], '#d8baa0'),
  ]),
  fixture('lane-post-sorting', 'Post Office Pigeonholes', [2, 1], 1.72, [
    box([1.82, .83, .58], [0, 0, -.02], PAL.walnut),
    box([1.82, .87, .58], [0, .85, -.02], '#6a4d3b'),
    ...[-.66, -.22, .22, .66].flatMap((x, column) => [1.02, 1.40].flatMap(y => [
      box([.38, .26, .035], [x, y, .28], '#392e2b'),
      box([.36, .08, .05], [x, y, .32], column % 2 ? PAL.cream : PAL.sand),
    ])),
  ]),
  fixture('lane-potters-wheel', 'Potter’s Wheel', [1, 1], .90, [
    C([.66, .22, .66], [0, 0, 0], PAL.walnut),
    C([.22, .46, .22], [0, .19, 0], PAL.iron),
    C([.75, .10, .75], [0, .65, 0], PAL.iron),
    C([.33, .15, .33], [0, .75, 0], PAL.terracotta, { taper: .78 }),
    C([.21, .021, .21], [0, .879, 0], '#a75c44'),
  ]),
  fixture('lane-gear-bench', 'Clock Gear Workbench', [2, 1], 1.45, [
    box([1.84, .79, .74], [0, 0, 0], PAL.walnut),
    box([1.88, .11, .78], [0, .79, 0], PAL.honey),
    ...[-.48, .43].flatMap((x, i) => {
      const size = i ? .62 : .82;
      return [
        C([size, .075, size], [x, 1.03, .02], PAL.brass, { rot: [90, 0, 0], seg: 12 }),
        C([size * .42, .09, size * .42], [x, 1.025, .07], PAL.iron, { rot: [90, 0, 0] }),
        box([.11, .58, .12], [x, .86, -.09], PAL.bark),
      ];
    }),
  ]),
  fixture('lane-chapel-altar', 'Chapel Altar', [3, 1], 1.20, [
    box([2.66, .12, .80], [0, 0, 0], '#bab0a1'),
    box([2.25, .74, .64], [0, .12, 0], '#d9cbb6'),
    box([2.66, .14, .82], [0, .86, 0], '#eadfcc'),
    box([1.09, .05, .83], [0, 1, .01], '#f6edda'),
    ...[-.84, .84].map(x => C([.1, .20, .10], [x, 1, 0], '#fbefd3')),
  ]),
  fixture('lane-millstones', 'Millstone Pair', [2, 2], 1.26, [
    C([1.52, .59, 1.52], [0, 0, 0], PAL.bark, { seg: 12 }),
    C([1.48, .22, 1.48], [0, .59, 0], '#8e867a'),
    C([1.40, .23, 1.40], [0, .81, 0], '#bbb1a0'),
    C([.42, .14, .42], [0, 1.04, 0], '#6c645a'),
    box([1.14, .08, .11], [.18, 1.18, 0], PAL.walnut),
  ]),
  fixture('lane-goods-sacks', 'Sacks of Provisions', [1, 1], .75, [
    S([.49, .75, .54], [-.17, 0, -.09], '#c6aa80'),
    S([.5, .56, .51], [.20, 0, .10], '#dac097'),
    C([.22, .07, .22], [-.17, .66, -.09], '#9b7f5d'),
  ]),
  fixture('lane-postbox', 'Pillar Box', [1, 1], 1.28, [
    C([0.48, 1.08, 0.48], [0, 0, 0], '#ad4038'), C([0.56, 0.16, 0.56], [0, 0, 0], slate),
    S([0.56, 0.24, 0.56], [0, 0.99, 0], '#c55445'), box([0.26, 0.055, 0.035], [0, 0.86, 0.24], slate),
    box([0.17, 0.20, 0.03], [0, 0.48, 0.24], cream),
  ]),
  marketStall('lane-stall', 'Orchard Stall', [
    ...[-1, 0, 1].map((x, i) => box([0.89, 0.19, 1.15], [x * 0.86, 0.74, 0], ['#dc9150', '#a5ab60', '#c56350'][i])),
  ]),
  marketStall('lane-bread-stall', 'Bread Stall', breadStock),
  marketStall('lane-produce-stall', 'Produce Stall', produceStock),
];
