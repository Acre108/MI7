// The homes players live in, one design per kind of settlement (shared/settlements.ts
// picks which). Moving house packs the old home into the player's inventory and lays the
// new one out with its default furniture. The first time a player lives in a kind of
// house, that furniture is theirs to keep (server/game.ts: rehouse). Each settlement sets
// the floor and wall material, so a cottage in Upper Jhana is stone and one in Gwern is not.
//
// Like every location, homes keep real walls to the north and west edges, put tall pieces
// against those walls, and split rooms with partitions (see AGENTS.md). Doors and windows can
// go in the scenery walls along the south and east edges too.

import { groundMask } from './ground';
import { HOUSE_SIZES, PLOT_GARDEN_SHORT, plotDepth, type HouseSize } from './placeMaps';
import type { AddressSide, Doorway, PlacedItem, PlacedWallItem, RoomLayout, RoomShape, Rot } from './types';

export type HouseId = 'flat' | 'terrace' | 'cottage' | 'farmhouse';

export interface HouseDef {
  id: HouseId;
  /** What the home is called on the room card: "Ada's cottage". */
  word: string;
  shape: RoomShape;
  /** Furniture only. The settlement supplies the floor and wall. */
  layout: () => Pick<RoomLayout, 'items' | 'wallItems'>;
  /** Flats on the back of the block, if it differs from the street side (homeDesign). */
  back?: { shape: RoomShape; layout: () => Pick<RoomLayout, 'items' | 'wallItems'> };
  /** Houses: the floor up the stairs, and how it's first furnished. */
  upstairs?: { shape: RoomShape; layout: () => Pick<RoomLayout, 'items' | 'wallItems'> };
  /** Houses: the garden or yard through the back door. */
  garden?: RoomShape;
}

function furnish(build: (put: (def: string, x: number, z: number, rot?: Rot, on?: string) => string, hang: (def: string, wall: 'n' | 'w', u: number, v: number) => void) => void) {
  return () => {
    const items: PlacedItem[] = [], wallItems: PlacedWallItem[] = [];
    let n = 0;
    build(
      (def, x, z, rot = 0, on) => {
        const uid = `h${++n}-${def}`;
        items.push({ uid, def, x, z, rot, ...(on ? { parent: on } : {}) });
        return uid;
      },
      (def, wall, u, v) => { wallItems.push({ uid: `h${++n}-${def}`, def, wall, u, v }); },
    );
    return { items, wallItems };
  };
}

const walls = (width: number, depth: number) => [
  { id: 'n', x: 0, z: 0, axis: 'x' as const, length: width },
  { id: 'w', x: 0, z: 0, axis: 'z' as const, length: depth },
];

// City flats, one bay of the building wide, either side of its shared corridor
// (shared/corridor.ts, docs/plan-homes.md §2). A street flat has its front door on the north,
// onto the corridor, and its balcony on the south over the street. A back flat is the other
// way round, over the inside of the block. Neighbours are east and west, so all the windows
// are on the balcony side: two of them, either side of the balcony door, both seen from the
// balcony too (shared/balcony.ts: windowsSeenFrom).
// Both flats put the bedroom against a window and enclose the bathroom off the living area.
const flat: HouseDef = {
  id: 'flat', word: 'flat',
  shape: {
    id: 'home-flat', name: 'City flat', width: 8, depth: 7, walls: walls(8, 7), wallRows: 6,
    door: { wall: 'n', u: 6, x: 6, z: 0, to: 'corridor' }, capacity: 10,
    doors: [{ wall: 's', u: 3, x: 3, z: 6, to: 'balcony' }],
    outside: ['s'],
    faces: { s: 'street' },
    outsideWindow: 'sash-window',
    windows: [{ wall: 's', u: 1, v: 2 }, { wall: 's', u: 5, v: 2 }],
    partitions: [
      { id: 'private', x: 3, z: 0, axis: 'z', length: 7, doors: [1, 4] },
      { id: 'bath', x: 0, z: 3, axis: 'x', length: 3, doors: [] },
    ],
    areas: [
      { id: 'bathroom', name: 'Bathroom', x: 0, z: 0, w: 3, d: 3, floor: 'checker-lino' },
      { id: 'bedroom', name: 'Bedroom', x: 0, z: 3, w: 3, d: 4 },
      { id: 'kitchen', name: 'Kitchen', x: 3, z: 0, w: 5, d: 3, floor: 'checker-lino' },
      { id: 'living', name: 'Living room', x: 3, z: 3, w: 5, d: 4 },
    ],
  },
  layout: furnish((put, hang) => {
    put('bath-tub', 0, 0);
    put('bath-toilet', 0, 2, 2);
    put('bath-basin', 1, 2, 2);
    put('quilted-bed', 0, 4, 2);
    put('kitchen-unit', 4, 0);
    put('pill-sofa', 5, 5, 2);
    put('squiggle-rug', 5, 3);
    put('succulent', 7, 5, 0, put('terrazzo-plinth', 7, 5));
    hang('wall-sconce', 'n', 4, 3);
  }),
  back: {
    shape: {
      id: 'home-flat-back', name: 'City flat', width: 8, depth: 7, walls: walls(8, 7), wallRows: 6,
      door: { wall: 's', u: 1, x: 1, z: 6, to: 'corridor' }, capacity: 10,
      doors: [{ wall: 'n', u: 4, x: 4, z: 0, to: 'balcony' }],
      outside: ['n'],
      faces: { n: 'back' },
      outsideWindow: 'sash-window',
      windows: [{ wall: 'n', u: 1, v: 2 }, { wall: 'n', u: 5, v: 2 }],
      partitions: [
        { id: 'bedroom', x: 3, z: 0, axis: 'z', length: 4, doors: [2] },
        { id: 'bedroom-back', x: 0, z: 4, axis: 'x', length: 3, doors: [] },
        { id: 'bathroom', x: 5, z: 4, axis: 'z', length: 3, doors: [1] },
        { id: 'bathroom-front', x: 5, z: 4, axis: 'x', length: 3, doors: [] },
      ],
      areas: [
        { id: 'bedroom', name: 'Bedroom', x: 0, z: 0, w: 3, d: 4 },
        { id: 'living', name: 'Living room', x: 3, z: 0, w: 5, d: 4 },
        { id: 'kitchen', name: 'Kitchen', x: 0, z: 4, w: 5, d: 3, floor: 'checker-lino' },
        { id: 'bathroom', name: 'Bathroom', x: 5, z: 4, w: 3, d: 3, floor: 'checker-lino' },
      ],
    },
    layout: furnish((put, hang) => {
      put('quilted-bed', 0, 0);
      put('pill-sofa', 6, 0);
      put('squiggle-rug', 5, 1);
      put('succulent', 7, 3, 0, put('terrazzo-plinth', 7, 3));
      put('kitchen-unit', 2, 6, 2);
      put('bath-tub', 6, 6, 2);
      put('bath-toilet', 7, 4);
      put('bath-basin', 6, 4);
      hang('wall-sconce', 'n', 7, 3);
    }),
  },
};

// Houses: a ground floor with the front door on the north (the street) and a glazed back door
// on the south out to the garden or yard, stairs up the west wall, and an upstairs with the
// bedrooms (docs/plan-homes.md §3). The stairs climb north from (0, 4) over three tiles, so
// upstairs you arrive on the landing at (0, 0) beside the stairwell.

/** A house's garden or yard: a bay wide, at ground level behind the house, with the glazed
 *  door back in on its north wall (the back of the house). It starts bare, like a balcony:
 *  what's planted in the ground is fixed, and everything else comes from the owner. */
function garden(id: string, name: string, ground: string[]): RoomShape {
  return {
    id, name, width: ground[0].length, depth: ground.length,
    walls: [{ id: 'n', x: 0, z: 0, axis: 'x', length: ground[0].length }], wallRows: 6,
    door: { wall: 'n', u: 3, x: 3, z: 0, to: 'home' }, capacity: 10,
    outdoor: true, ground, mask: groundMask(ground),
    decorThemes: ['garden', 'weather'],
    backdrop: 'garden',
  };
}

/** The stairs, from the ground floor up and from upstairs down. */
const STAIRS = { x: 0, z: 4, dir: 'n' as const };
const UP: Doorway = { wall: 'stairs', u: 0, x: 0, z: 4, to: 'upstairs' };
const DOWN: Doorway = { wall: 'stairs', u: 0, x: 0, z: 0, to: 'downstairs' };

//  Terraced town house: front room and kitchen, bedroom and bathroom upstairs, a paved back yard.
//                               x: 0  2    5  8
//                              z0 ┌──door──▭▭─┐   ▭ = window
//                                 │▲ front    │   ▲ = stairs
//                               5 ├───┊───────┤   ┊ = doorway
//                                 │  kitchen  │
//                              10 └─▭▭──door──┘   back door to the yard
const terrace: HouseDef = {
  id: 'terrace', word: 'house',
  shape: {
    id: 'home-terrace', name: 'Terraced house', width: 8, depth: 10, walls: walls(8, 10), wallRows: 6,
    door: { wall: 'n', u: 2, x: 2, z: 0, to: 'out' }, capacity: 12,
    doors: [{ wall: 's', u: 5, x: 5, z: 9, to: 'garden' }, UP],
    stairs: STAIRS,
    // The street at the front, the yard at the back, next door either side.
    outside: ['n', 's'],
    faces: { n: 'street', s: 'back' },
    outsideWindow: 'sash-window',
    windows: [{ wall: 'n', u: 4, v: 2 }, { wall: 's', u: 1, v: 2 }],
    partitions: [{ id: 'mid', x: 0, z: 5, axis: 'x', length: 8, doors: [3] }],
    areas: [
      { id: 'front', name: 'Front room', x: 0, z: 0, w: 8, d: 5 },
      { id: 'kitchen', name: 'Kitchen', x: 0, z: 5, w: 8, d: 5, floor: 'checker-lino' },
    ],
  },
  layout: furnish((put, hang) => {
    put('potted-fern', 3, 0);
    put('log-bookcase', 6, 0);
    put('pill-sofa', 4, 2);
    put('rope-rug', 4, 3);
    put('plaid-armchair', 6, 3, 3);
    put('brass-lantern', 7, 2, 0, put('stump-table', 7, 2));
    put('kitchen-unit', 5, 5);
    put('shell-lamp', 7, 5, 0, put('hut-dresser', 7, 5));
    put('oval-table', 1, 7);
    put('spindle-chair', 1, 6); put('spindle-chair', 2, 6);
    put('spindle-chair', 1, 8, 2); put('spindle-chair', 2, 8, 2);
    put('monstera', 7, 9);
    hang('botanical-print', 'w', 7, 3);
  }),
  upstairs: {
    shape: {
      id: 'upstairs-terrace', name: 'Upstairs', width: 8, depth: 10, walls: walls(8, 10), wallRows: 6,
      door: DOWN, capacity: 10,
      // The balcony is off the front bedroom.
      doors: [{ wall: 'n', u: 5, x: 5, z: 0, to: 'balcony' }],
      stairs: { ...STAIRS, down: true },
      outside: ['n', 's'],
      faces: { n: 'street', s: 'back' },
      outsideWindow: 'sash-window',
      windows: [{ wall: 'n', u: 2, v: 2 }, { wall: 'n', u: 6, v: 2 }, { wall: 's', u: 1, v: 2 }, { wall: 's', u: 5, v: 2 }],
      partitions: [
        { id: 'mid', x: 0, z: 5, axis: 'x', length: 8, doors: [3] },
        { id: 'bathroom', x: 3, z: 5, axis: 'z', length: 5, doors: [2] },
      ],
      areas: [
        { id: 'front', name: 'Front bedroom', x: 0, z: 0, w: 8, d: 5 },
        { id: 'bathroom', name: 'Bathroom', x: 0, z: 5, w: 3, d: 5, floor: 'checker-lino' },
        { id: 'back', name: 'Back room', x: 3, z: 5, w: 5, d: 5 },
      ],
    },
    layout: furnish((put) => {
      put('shell-lamp', 2, 0, 0, put('hut-dresser', 2, 0));
      put('quilted-bed', 6, 1);
      put('knit-rug', 3, 1);
      put('rope-rug', 3, 7);
      put('plaid-armchair', 6, 7, 3);
      put('potted-fern', 7, 9);
      put('bath-tub', 0, 9, 2);
      put('bath-toilet', 0, 5);
      put('bath-basin', 1, 5);
    }),
  },
  garden: garden('garden-terrace', 'Back yard', ['ppppppp', 'bpppppb', 'bpgggpb', 'bpgggpb', 'bpppppb']),
};

//  Village cottage: parlour and kitchen, two rooms upstairs, a cottage garden.
//                               x: 0 1     6    10
//                              z0 ┌door▭▭─┬─▭▭─┐
//                                 │▲      ┊    ▭
//                                 │parlour┊kit.│
//                               8 └─▭▭────┴door┘
const cottage: HouseDef = {
  id: 'cottage', word: 'cottage',
  shape: {
    id: 'home-cottage', name: 'Cottage', width: 10, depth: 8, walls: walls(10, 8), wallRows: 6,
    door: { wall: 'n', u: 1, x: 1, z: 0, to: 'out' }, capacity: 10,
    doors: [{ wall: 's', u: 7, x: 7, z: 7, to: 'garden' }, UP],
    stairs: STAIRS,
    // Detached: windows all round.
    outside: ['n', 'w', 's', 'e'],
    faces: { n: 'street', s: 'back', e: 'back', w: 'back' },
    outsideWindow: 'casement-window',
    windows: [{ wall: 'n', u: 3, v: 2 }, { wall: 'n', u: 7, v: 2 }, { wall: 's', u: 2, v: 2 }, { wall: 'e', u: 1, v: 2 }, { wall: 'e', u: 5, v: 2 }],
    partitions: [{ id: 'mid', x: 6, z: 0, axis: 'z', length: 8, doors: [5] }],
    areas: [
      { id: 'parlour', name: 'Parlour', x: 0, z: 0, w: 6, d: 8 },
      { id: 'kitchen', name: 'Kitchen', x: 6, z: 0, w: 4, d: 8, floor: 'checker-lino' },
    ],
  },
  layout: furnish((put, hang) => {
    put('potted-fern', 5, 0);
    put('brass-lantern', 3, 2, 0, put('stump-table', 3, 2));
    put('knit-rug', 2, 3);
    put('plaid-armchair', 1, 3, 1);
    put('spindle-chair', 4, 3, 3);
    put('shell-lamp', 6, 0, 0, put('hut-dresser', 6, 0));
    put('kitchen-unit', 8, 0);
    put('oval-table', 7, 4);
    put('spindle-chair', 7, 3); put('spindle-chair', 8, 3);
    hang('botanical-print', 'w', 6, 3);
  }),
  upstairs: {
    shape: {
      id: 'upstairs-cottage', name: 'Upstairs', width: 10, depth: 8, walls: walls(10, 8), wallRows: 6,
      door: DOWN, capacity: 8,
      stairs: { ...STAIRS, down: true },
      outside: ['n', 'w', 's', 'e'],
      faces: { n: 'street', s: 'back', e: 'back', w: 'back' },
      outsideWindow: 'casement-window',
      windows: [{ wall: 'n', u: 3, v: 2 }, { wall: 'n', u: 7, v: 2 }, { wall: 's', u: 2, v: 2 }, { wall: 's', u: 7, v: 2 }, { wall: 'e', u: 1, v: 2 }, { wall: 'e', u: 5, v: 2 }],
      partitions: [
        { id: 'mid', x: 6, z: 0, axis: 'z', length: 8, doors: [5] },
        { id: 'bathroom', x: 6, z: 4, axis: 'x', length: 4, doors: [1] },
      ],
      areas: [
        { id: 'bedroom', name: 'Bedroom', x: 0, z: 0, w: 6, d: 8 },
        { id: 'bathroom', name: 'Bathroom', x: 6, z: 0, w: 4, d: 4, floor: 'checker-lino' },
        { id: 'little', name: 'Little room', x: 6, z: 4, w: 4, d: 4 },
      ],
    },
    layout: furnish((put) => {
      put('quilted-bed', 2, 1);
      put('succulent', 5, 0, 0, put('hut-dresser', 5, 0));
      put('rope-rug', 2, 5);
      put('bath-tub', 8, 0);
      put('bath-toilet', 6, 0);
      put('bath-basin', 9, 2, 3);
      put('potted-fern', 9, 7);
    }),
  },
  garden: garden('garden-cottage', 'Cottage garden', ['sssssss', 'bbbsbbb', 'gggsggg', 'gggsggg', 'tttsggg', 'tttsggg', 'gggsggg']),
};

//  Farmhouse: a big kitchen and a snug, bedrooms upstairs, a farmyard with a vegetable patch.
//                               x: 0  2    6    9    13
//                              z0 ┌──▭▭──door─┬─▭▭─┐
//                                 │▲  kitchen ┊snug▭
//                              10 └───door▭▭──┴─▭▭─┘
const farmhouse: HouseDef = {
  id: 'farmhouse', word: 'farmhouse',
  shape: {
    id: 'home-farmhouse', name: 'Farmhouse', width: 13, depth: 10, walls: walls(13, 10), wallRows: 6,
    door: { wall: 'n', u: 6, x: 6, z: 0, to: 'out' }, capacity: 14,
    doors: [{ wall: 's', u: 4, x: 4, z: 9, to: 'garden' }, UP],
    stairs: STAIRS,
    outside: ['n', 'w', 's', 'e'],
    faces: { n: 'street', s: 'back', e: 'back', w: 'back' },
    windows: [{ wall: 'n', u: 2, v: 2 }, { wall: 'n', u: 10, v: 2 }, { wall: 's', u: 6, v: 2 }, { wall: 's', u: 10, v: 2 }, { wall: 'e', u: 2, v: 2 }, { wall: 'e', u: 6, v: 2 }],
    partitions: [{ id: 'mid', x: 9, z: 0, axis: 'z', length: 10, doors: [7] }],
    areas: [
      { id: 'kitchen', name: 'Farmhouse kitchen', x: 0, z: 0, w: 9, d: 10 },
      { id: 'snug', name: 'Snug', x: 9, z: 0, w: 4, d: 10 },
    ],
  },
  layout: furnish((put, hang) => {
    put('shell-lamp', 2, 0, 0, put('hut-dresser', 2, 0));
    put('log-bookcase', 4, 0);
    put('kitchen-unit', 7, 0);
    // The long kitchen table: two tables end to end, with six chairs.
    put('oval-table', 3, 4); put('oval-table', 5, 4);
    for (const x of [3, 4, 5, 6]) put('spindle-chair', x, 3);
    for (const x of [4, 5]) put('spindle-chair', x, 5, 2);
    put('plaid-armchair', 1, 8, 2);
    put('brass-lantern', 10, 0, 0, put('stump-table', 10, 0));
    put('rope-rug', 10, 3);
    put('wicker-chair', 12, 5, 3);
    put('potted-fern', 12, 9);
    hang('botanical-print', 'w', 6, 3);
  }),
  upstairs: {
    shape: {
      id: 'upstairs-farmhouse', name: 'Upstairs', width: 13, depth: 10, walls: walls(13, 10), wallRows: 6,
      door: DOWN, capacity: 10,
      stairs: { ...STAIRS, down: true },
      outside: ['n', 'w', 's', 'e'],
      faces: { n: 'street', s: 'back', e: 'back', w: 'back' },
      windows: [{ wall: 'n', u: 2, v: 2 }, { wall: 'n', u: 10, v: 2 }, { wall: 's', u: 4, v: 2 }, { wall: 's', u: 10, v: 2 }, { wall: 'e', u: 2, v: 2 }, { wall: 'e', u: 6, v: 2 }],
      partitions: [
        { id: 'mid', x: 9, z: 0, axis: 'z', length: 10, doors: [7] },
        { id: 'bathroom-side', x: 5, z: 0, axis: 'z', length: 4, doors: [] },
        { id: 'bathroom-front', x: 5, z: 4, axis: 'x', length: 4, doors: [1] },
      ],
      areas: [
        { id: 'landing', name: 'Landing', x: 0, z: 0, w: 5, d: 10 },
        { id: 'landing-east', name: 'Landing', x: 5, z: 4, w: 4, d: 6 },
        { id: 'bathroom', name: 'Bathroom', x: 5, z: 0, w: 4, d: 4, floor: 'checker-lino' },
        { id: 'bedroom', name: 'Bedroom', x: 9, z: 0, w: 4, d: 10 },
      ],
    },
    layout: furnish((put) => {
      put('quilted-bed', 11, 0);
      put('shell-lamp', 10, 0, 0, put('hut-dresser', 10, 0));
      put('knit-rug', 3, 5);
      put('plaid-armchair', 2, 4, 1);
      put('bath-tub', 7, 0);
      put('bath-toilet', 5, 0);
      put('bath-basin', 8, 2, 3);
    }),
  },
  garden: garden('garden-farmhouse', 'Farmyard', ['sssssss', 'tttsttt', 'tttsttt', 'sssssss', 'ggggggg', 'ggggggg', 'ggggggg']),
};

export const HOUSES: Record<HouseId, HouseDef> = { flat, terrace, cottage, farmhouse };

/** The shape and furniture for a home of this kind on this side of its block. */
export function homeDesign(house: HouseDef, side: AddressSide = 'street') {
  return side === 'back' && house.back ? house.back : { shape: house.shape, layout: house.layout };
}

/** Shapes no home uses any more, and what a home saved with one becomes when it loads. The
 *  starter studio, where everyone lived before choosing a place, is a city flat now. */
export const RETIRED_SHAPES: Record<string, string> = { apartment: 'home-flat' };

/** A home's shape for the side of the block its address is on: a flat's street shape and
 *  back shape swap; a retired shape becomes its replacement; any other stays as it is. */
export function shapeForSide(saved: string, side: AddressSide = 'street'): string {
  const shapeId = RETIRED_SHAPES[saved] ?? saved;
  const house = Object.values(HOUSES).find((h) => h.shape.id === shapeId || h.back?.shape.id === shapeId);
  return house ? homeDesign(house, side).shape.id : shapeId;
}

/** The house a home's shape belongs to: any of its floors, either side of the block. */
export function houseOfShape(shapeId: string): HouseDef | undefined {
  return Object.values(HOUSES).find((h) => [h.shape, h.back?.shape, h.upstairs?.shape].some((s) => s?.id === shapeId));
}

/** Every home shape: both sides of the block, upstairs and gardens. */
export const HOME_SHAPES: RoomShape[] = Object.values(HOUSES).flatMap((h) => [h.shape, h.back?.shape, h.upstairs?.shape, h.garden].filter((s): s is RoomShape => !!s));

/** Gardens on a place's map (shared/placeMaps.ts) fill their house's plot, from the back wall
 *  to just short of the back lane, so the hedge runs where the neighbours' hedges do. A patio by the
 *  house, a path down the middle of the lawn, beds along the sides and the bottom. */
export const PLOT_GARDENS = Object.fromEntries((Object.keys(HOUSE_SIZES) as HouseSize[]).map((size) => {
  // A tile narrower than the plot, half a tile in from each fence, and PLOT_GARDEN_SHORT short
  // of the lane: its hedge stands inside the plot, where the map puts the neighbours' hedges.
  const width = HOUSE_SIZES[size].width - 1, depth = plotDepth(size) - PLOT_GARDEN_SHORT, path = 3;
  const rows = Array.from({ length: depth }, (_, z) => Array.from({ length: width }, (_, x) =>
    z < 2 || x === path ? 'p' : z === depth - 1 || x === 0 || x === width - 1 ? 'b' : 'g').join(''));
  return [size, garden(`garden-plot-${size}`, 'Back garden', rows)];
})) as Record<HouseSize, RoomShape>;

HOME_SHAPES.push(...Object.values(PLOT_GARDENS));
