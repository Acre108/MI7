// The homes players live in, one design per kind of settlement (shared/settlements.ts
// picks which). Moving house packs the old home into the player's inventory and lays the
// new one out with its default furniture. The first time a player lives in a kind of
// house, that furniture is theirs to keep (server/game.ts: rehouse). Each settlement sets
// the floor and wall material, so a cottage in Upper Jhana is stone and one in Gwern is not.
//
// Like every location, houses keep walls to the north and west edges, put tall pieces
// against those walls, and split rooms with partitions (see AGENTS.md).

import type { PlacedItem, PlacedWallItem, RoomLayout, RoomShape, Rot } from './types';

export type HouseId = 'flat' | 'terrace' | 'cottage' | 'farmhouse';

export interface HouseDef {
  id: HouseId;
  /** What the home is called on the room card: "Ada's cottage". */
  word: string;
  shape: RoomShape;
  /** Furniture only. The settlement supplies the floor and wall. */
  layout: () => Pick<RoomLayout, 'items' | 'wallItems'>;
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

//  City flat, open plan.        x: 0  3        9
//                              z0 ┌──┬─────door─┐
//                                 │K │ living   │   K = kitchen strip
//                               8 └──┴──────────┘
const flat: HouseDef = {
  id: 'flat', word: 'flat',
  shape: {
    id: 'home-flat', name: 'City flat', width: 9, depth: 8, walls: walls(9, 8), wallRows: 6,
    door: { wall: 'n', u: 6, x: 6, z: 0 }, capacity: 10,
    areas: [
      { id: 'kitchen', name: 'Kitchen', x: 0, z: 0, w: 3, d: 8, floor: 'checker-lino' },
      { id: 'living', name: 'Living room', x: 3, z: 0, w: 6, d: 8 },
    ],
  },
  layout: furnish((put, hang) => {
    put('tulip-vase', 1, 0, 0, put('potting-bench', 0, 0));
    put('shell-lamp', 2, 0, 0, put('hut-dresser', 2, 0));
    put('oval-table', 0, 4);
    put('log-stool', 0, 5, 2); put('log-stool', 1, 5, 2);
    put('cube-shelf', 4, 0);
    put('monstera', 8, 0);
    put('pill-sofa', 5, 3);
    put('squiggle-rug', 5, 4);
    put('globe-lamp', 7, 3);
    put('succulent', 8, 6, 0, put('terrazzo-plinth', 8, 6));
    hang('abstract-print', 'w', 4, 3);
    hang('wall-sconce', 'n', 8, 3);
  }),
};

//  Terraced town house.         x: 0 door    7     12
//                              z0 ┌─────────┬──────┐
//                                 │ front   ┊ kit- │   ┊ = doorway at z 4
//                               8 └─────────┴──────┘
const terrace: HouseDef = {
  id: 'terrace', word: 'house',
  shape: {
    id: 'home-terrace', name: 'Terraced house', width: 12, depth: 8, walls: walls(12, 8), wallRows: 6,
    door: { wall: 'n', u: 2, x: 2, z: 0 }, capacity: 12,
    partitions: [{ id: 'mid', x: 7, z: 0, axis: 'z', length: 8, doors: [4] }],
    areas: [
      { id: 'front', name: 'Front room', x: 0, z: 0, w: 7, d: 8 },
      { id: 'kitchen', name: 'Kitchen', x: 7, z: 0, w: 5, d: 8, floor: 'checker-lino' },
    ],
  },
  layout: furnish((put, hang) => {
    put('potted-fern', 0, 0);
    put('log-bookcase', 4, 0);
    put('pill-sofa', 3, 2);
    put('knit-rug', 3, 3);
    put('brass-lantern', 5, 2, 0, put('stump-table', 5, 2));
    put('plaid-armchair', 1, 4, 1);
    put('tulip-vase', 9, 0, 0, put('potting-bench', 8, 0));
    put('shell-lamp', 11, 0, 0, put('hut-dresser', 11, 0));
    put('oval-table', 8, 3);
    put('spindle-chair', 8, 2); put('spindle-chair', 9, 2);
    put('spindle-chair', 8, 4, 2); put('spindle-chair', 9, 4, 2);
    put('monstera', 11, 7);
    hang('botanical-print', 'w', 3, 3);
    hang('cabin-window', 'n', 9, 2);
  }),
};

//  Village cottage.             x: 0       6     10
//                              z0 ┌────────┬─────┐
//                                 │parlour ┊ bed │   ┊ = doorway at z 5
//                           door→ 5        ┊     │
//                               8 └────────┴─────┘
const cottage: HouseDef = {
  id: 'cottage', word: 'cottage',
  shape: {
    id: 'home-cottage', name: 'Cottage', width: 10, depth: 8, walls: walls(10, 8), wallRows: 6,
    door: { wall: 'w', u: 5, x: 0, z: 5 }, capacity: 10,
    partitions: [{ id: 'mid', x: 6, z: 0, axis: 'z', length: 8, doors: [5] }],
    areas: [
      { id: 'parlour', name: 'Parlour', x: 0, z: 0, w: 6, d: 8 },
      { id: 'bedroom', name: 'Bedroom', x: 6, z: 0, w: 4, d: 8 },
    ],
  },
  layout: furnish((put, hang) => {
    put('log-bookcase', 2, 0);
    put('potted-fern', 5, 0);
    put('brass-lantern', 3, 2, 0, put('stump-table', 3, 2));
    put('knit-rug', 2, 3);
    put('plaid-armchair', 1, 3, 1);
    put('spindle-chair', 4, 3, 3);
    put('quilted-bed', 8, 0);
    put('succulent', 6, 0, 0, put('hut-dresser', 6, 0));
    put('rope-rug', 7, 4);
    hang('cabin-window', 'n', 0, 2);
    hang('botanical-print', 'w', 2, 3);
  }),
};

//  Farmhouse.                   x: 0           9     13
//                              z0 ┌────────────┬─────┐
//                                 │  kitchen   ┊ bed │   ┊ = doorway at z 7
//                           door→ 7  (table)   ┊     │
//                              10 └────────────┴─────┘
const farmhouse: HouseDef = {
  id: 'farmhouse', word: 'farmhouse',
  shape: {
    id: 'home-farmhouse', name: 'Farmhouse', width: 13, depth: 10, walls: walls(13, 10), wallRows: 6,
    door: { wall: 'w', u: 7, x: 0, z: 7 }, capacity: 14,
    partitions: [{ id: 'mid', x: 9, z: 0, axis: 'z', length: 10, doors: [7] }],
    areas: [
      { id: 'kitchen', name: 'Farmhouse kitchen', x: 0, z: 0, w: 9, d: 10 },
      { id: 'bedroom', name: 'Bedroom', x: 9, z: 0, w: 4, d: 10 },
    ],
  },
  layout: furnish((put, hang) => {
    put('log-bookcase', 1, 0);
    put('tulip-vase', 5, 0, 0, put('potting-bench', 4, 0));
    put('shell-lamp', 6, 0, 0, put('hut-dresser', 6, 0));
    put('potted-fern', 8, 0);
    // The long kitchen table: two tables end to end, with six chairs.
    put('oval-table', 3, 4); put('oval-table', 5, 4);
    for (const x of [3, 4, 5, 6]) put('spindle-chair', x, 3);
    for (const x of [4, 5]) put('spindle-chair', x, 5, 2);
    put('plaid-armchair', 1, 9, 2);
    put('brass-lantern', 10, 0, 0, put('stump-table', 10, 0));
    put('quilted-bed', 11, 0);
    put('wicker-chair', 12, 5, 3);
    hang('cabin-window', 'n', 4, 2);
    hang('cabin-window', 'n', 10, 3);
    hang('botanical-print', 'w', 4, 3);
  }),
};

export const HOUSES: Record<HouseId, HouseDef> = { flat, terrace, cottage, farmhouse };
