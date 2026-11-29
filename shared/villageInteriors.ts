import type { Doorway, PlacedItem, PlacedWallItem, RoomLayout, RoomShape, Rot } from './types';
import { VILLAGE_STREETS } from './village';
import { SHOP_BY_ROOM, SHOP_COUNTER, SHOP_COUNTER_TILE } from './shops';
import { highStreetInterior } from './furniture/village';

type Put = (def: string, x: number, z: number, rot?: Rot, parent?: string) => string;
type Hang = (def: string, wall: string, u: number, v: number) => void;
type Furnish = (put: Put, hang: Hang) => void;

interface InteriorDesign {
  floor: string;
  wall: string;
  furnish: Furnish;
  workshop?: { back: string; front: string; floor: string };
}

function counterSeat(put: Put, x: number, z: number) {
  put('oval-table', x, z);
  put('spindle-chair', x, z - 1);
  put('spindle-chair', x + 1, z + 1, 2);
}

const inn = (floor: string, wall: string, seaside: boolean): InteriorDesign => ({
  floor, wall,
  furnish(put, hang) {
    put('wood-stove', 0, 0);
    put('potting-bench', 5, 0);
    put('brass-lantern', 7, 0, 0, put('hut-dresser', 7, 0));
    counterSeat(put, 1, 3);
    counterSeat(put, 6, 3);
    put(seaside ? 'rope-rug' : 'knit-rug', 3, 3);
    put(seaside ? 'driftwood-bench' : 'plaid-armchair', 0, 6, 2);
    hang(seaside ? 'lifebuoy' : 'botanical-print', 'w', 4, 3);
  },
});

const designs: Record<string, InteriorDesign> = {
  'lane-bakery': {
    floor: 'checker-lino', wall: 'buttermilk-plaster',
    workshop: { back: 'Bakehouse', front: 'Bakery counter', floor: 'terracotta-tile' },
    furnish(put, hang) {
      put('lane-bake-oven', 0, 0);
      put('kitchen-unit', 3, 0);
      put('hearth-bread-cart', 6, 0);
      put('lane-goods-sacks', 8, 0);
      put('potting-bench', 1, 3);
      put('hearth-bread-cart', 6, 3);
      put('stump-table', 1, 5);
      put('spindle-chair', 1, 4);
      hang('wall-sconce', 'w', 4, 3);
    },
  },
  'lane-books': {
    floor: 'oak-planks', wall: 'sage-limewash',
    furnish(put, hang) {
      for (const x of [0, 3, 6]) put('log-bookcase', x, 0);
      put('cube-shelf', 8, 3, 1);
      put('knit-rug', 2, 3);
      put('plaid-armchair', 1, 4, 1);
      put('globe-lamp', 1, 5);
      put('cloud-chair', 5, 4, 3);
      put('card-index-cabinet', 8, 5, 3);
      hang('botanical-print', 'n', 4, 3);
    },
  },
  'lane-florist': {
    floor: 'terracotta-tile', wall: 'fern-paper',
    furnish(put, hang) {
      const counter = put('potting-bench', 3, 0);
      put('tulip-vase', 3, 0, 0, counter);
      put('watering-can', 4, 0, 0, counter);
      put('monstera', 0, 0);
      put('potted-fern', 0, 5);
      put('lemon-tree', 8, 0);
      put('planter-box', 4, 5);
      put('tulip-vase', 1, 5, 0, put('stump-table', 1, 5));
      put('grass-mat', 3, 4);
      hang('botanical-print', 'w', 5, 3);
    },
  },
  'lane-clockhouse': {
    floor: 'sandstone-tile', wall: 'buttermilk-plaster',
    furnish(put, hang) {
      put('lane-gear-bench', 3, 0);
      put('long-clock', 0, 0);
      put('long-clock', 8, 0);
      put('log-stool', 3, 2);
      put('driftwood-bench', 0, 4, 1);
      put('rope-rug', 3, 4);
      put('brass-lantern', 8, 3, 0, put('stump-table', 8, 3));
      hang('wall-sconce', 'w', 1, 3);
    },
  },
  'lane-pottery': {
    floor: 'terracotta-tile', wall: 'sage-limewash',
    workshop: { back: 'Clay workshop', front: 'Pottery display', floor: 'sandstone-tile' },
    furnish(put, hang) {
      put('wood-stove', 0, 0);
      put('lane-potters-wheel', 2, 1);
      put('log-stool', 2, 2, 2);
      put('potting-bench', 6, 0);
      put('tulip-vase', 1, 4, 0, put('terrazzo-plinth', 1, 4));
      put('tulip-vase', 8, 4, 0, put('terrazzo-plinth', 8, 4));
      put('cube-shelf', 0, 6);
      put('rope-rug', 3, 4);
      hang('abstract-print', 'w', 4, 3);
    },
  },
  'jhana-post-office': {
    floor: 'sandstone-tile', wall: 'sage-limewash',
    furnish(put, hang) {
      put('lane-post-sorting', 2, 0);
      put('lane-post-sorting', 5, 0);
      put('potting-bench', 2, 2);
      put('potting-bench', 5, 2);
      put('card-index-cabinet', 8, 0);
      put('driftwood-bench', 0, 4, 1);
      put('long-clock', 8, 1);
      put('plaid-armchair', 0, 1, 1);
      put('knit-rug', 1, 4);
      hang('wall-sconce', 'w', 4, 3);
    },
  },
  'jhana-inn': inn('oak-planks', 'tartan-paper', false),
  'gwern-inn': inn('driftwood-boards', 'sage-limewash', true),
  'jhana-chapel': {
    floor: 'sandstone-tile', wall: 'buttermilk-plaster',
    furnish(put, hang) {
      put('lane-chapel-altar', 3, 0);
      for (const z of [2, 4, 5]) for (const x of [1, 6]) put('driftwood-bench', x, z, 2);
      put('knit-rug', 3, 2);
      put('potted-fern', 0, 0);
      put('potted-fern', 8, 0);
      hang('wall-sconce', 'w', 2, 3);
      hang('wall-sconce', 'w', 5, 3);
    },
  },
  'gwern-stores': {
    floor: 'driftwood-boards', wall: 'buttermilk-plaster',
    furnish(put, hang) {
      put('cube-shelf', 2, 0);
      put('cube-shelf', 5, 0);
      put('lane-goods-sacks', 0, 0);
      put('lane-goods-sacks', 8, 1);
      put('potting-bench', 4, 2);
      put('lane-goods-sacks', 1, 4);
      put('stump-table', 2, 5);
      put('spindle-chair', 1, 5, 1);
      put('hut-dresser', 8, 4, 3);
      hang('botanical-print', 'w', 4, 3);
    },
  },
  'gwern-mill': {
    floor: 'driftwood-boards', wall: 'log-wall',
    workshop: { back: 'Grinding floor', front: 'Flour store', floor: 'sandstone-tile' },
    furnish(put, hang) {
      put('lane-millstones', 1, 0);
      put('lane-millstones', 6, 0);
      put('lane-goods-sacks', 0, 0);
      put('lane-goods-sacks', 8, 0);
      put('potting-bench', 1, 3);
      put('lane-goods-sacks', 0, 5);
      put('lane-goods-sacks', 8, 3);
      put('lane-goods-sacks', 2, 5);
      put('log-stool', 2, 4);
      hang('wall-sconce', 'w', 4, 3);
    },
  },
  'port-sunday-studio': {
    floor: 'oak-planks', wall: 'buttermilk-plaster',
    furnish(put, hang) {
      put('pill-sofa', 2, 0);
      put('globe-lamp', 0, 5);
      put('oval-table', 2, 2);
      put('squiggle-rug', 2, 2);
      put('cloud-chair', 6, 2, 3);
      hang('abstract-print', 'w', 4, 3);
    },
  },
  'port-quay-fittings': {
    floor: 'checker-lino', wall: 'sage-limewash',
    furnish(put, hang) {
      put('bath-tub', 2, 0);
      put('bath-basin', 5, 0);
      put('bath-toilet', 7, 0);
      put('bath-tub', 1, 4, 1);
      put('cube-shelf', 7, 2);
      hang('wall-sconce', 'w', 5, 3);
    },
  },
  'port-harbour-pets': {
    floor: 'oak-planks', wall: 'sage-limewash',
    furnish(put, hang) {
      put('harbour-rabbit-pen', 2, 2);
      put('lane-goods-sacks', 0, 0);
      put('lane-goods-sacks', 1, 0);
      put('log-bookcase', 4, 0);
      put('driftwood-bench', 0, 6);
      put('grass-mat', 2, 4);
      hang('botanical-print', 'w', 4, 3);
    },
  },
  'stoa-chandlery': {
    floor: 'driftwood-boards', wall: 'hut-stripes',
    furnish(put, hang) {
      put('driftwood-bench', 2, 0);
      put('deckchair', 2, 2);
      put('deckchair', 3, 3, 2);
      put('rope-rug', 2, 2);
      put('shell-lamp', 5, 0, 0, put('hut-dresser', 5, 0));
      put('sandcastle', 8, 2);
      hang('lifebuoy', 'w', 3, 3);
    },
  },
  'stoa-outfitters': {
    floor: 'seafoam-check', wall: 'buttermilk-plaster',
    furnish(put, hang) {
      put('cube-shelf', 2, 0);
      put('snow-globe', 5, 0, 0, put('hut-dresser', 5, 0));
      put('potted-fern', 1, 3);
      put('driftwood-bench', 1, 5);
      put('brass-lantern', 8, 0, 0, put('stump-table', 8, 0));
      hang('rain-chain', 'w', 5, 2);
      hang('sun-catcher', 'n', 4, 2);
    },
  },
};

function cottage(def: string, copy: number): InteriorDesign {
  const river = def.startsWith('gwern-') || def.startsWith('stoa-');
  const hill = def.startsWith('jhana-');
  return {
    floor: river ? 'driftwood-boards' : hill ? 'sandstone-tile' : 'oak-planks',
    wall: (river ? ['fern-paper', 'buttermilk-plaster', 'sage-limewash']
      : hill ? ['sage-limewash', 'tartan-paper', 'buttermilk-plaster']
      : ['buttermilk-plaster', 'fern-paper'])[copy],
    furnish(put, hang) {
      put('quilted-bed', 0, 0);
      put('wood-stove', 8, 0);
      put(copy % 2 ? 'cloud-chair' : 'plaid-armchair', 6, 2, 3);
      put(river ? 'rope-rug' : 'knit-rug', 3, 3);
      const table = put('stump-table', 5, 1);
      put(river ? 'shell-lamp' : 'brass-lantern', 5, 1, 0, table);
      put(def === 'gwern-mill-house' ? 'lane-goods-sacks' : 'potted-fern', 8, 5);
      put(def === 'gwern-mill-house' ? 'potting-bench' : 'kitchen-unit', 0, 6, 2);
      if (copy === 1) put('log-bookcase', 3, 0);
      else if (copy === 2) put('driftwood-bench', 1, 4);
      else put('hut-dresser', 2, 0);
      hang('botanical-print', 'w', 4, 3);
    },
  };
}

const upperRooms: Record<string, { name: string; furnish: Furnish }> = {
  'lane-bakery': { name: 'Bakery tea room', furnish(put) { counterSeat(put, 2, 3); counterSeat(put, 6, 3); put('hearth-bread-cart', 7, 0); } },
  'lane-books': { name: 'Finch reading room', furnish(put) { put('log-bookcase', 4, 0); put('plaid-armchair', 2, 4, 1); put('cloud-chair', 6, 4, 3); put('knit-rug', 3, 4); } },
  'lane-florist': { name: 'Wild Stem potting room', furnish(put) { put('watering-can', 4, 0, 0, put('potting-bench', 4, 0)); put('planter-box', 2, 4); put('monstera', 8, 0); } },
  'lane-pottery': { name: 'Clay & Kiln gallery', furnish(put) { for (const x of [2, 4, 6]) put('tulip-vase', x, 3, 0, put('terrazzo-plinth', x, 3)); put('driftwood-bench', 7, 0); } },
  'gwern-stores': { name: 'Bridge Stores furniture loft', furnish(put) { counterSeat(put, 3, 3); put('log-stool', 6, 4); put('lane-goods-sacks', 8, 0); } },
  'gwern-mill': { name: 'Gwern Mill grain loft', furnish(put) { put('lane-goods-sacks', 2, 0); put('lane-goods-sacks', 7, 0); put('lane-millstones', 4, 2); put('potting-bench', 6, 5); } },
  'port-sunday-studio': { name: 'Sunday Studio upstairs showroom', furnish(put) { put('pill-sofa', 3, 0); put('oval-table', 3, 3); put('squiggle-rug', 3, 3); put('cloud-chair', 6, 3, 3); } },
  'port-quay-fittings': { name: 'Quay Fittings bathroom showroom', furnish(put) { put('bath-tub', 3, 0); put('bath-basin', 2, 4); put('bath-toilet', 7, 0); put('driftwood-bench', 5, 5); } },
  'port-harbour-pets': { name: 'Harbour Pets feed loft', furnish(put) { put('lane-goods-sacks', 2, 0); put('lane-goods-sacks', 7, 0); put('potting-bench', 4, 3); put('driftwood-bench', 6, 5); } },
  'stoa-chandlery': { name: 'Chandlery sail loft', furnish(put) { put('rope-rug', 3, 3); put('deckchair', 5, 4, 2); put('deckchair', 2, 4); put('hut-dresser', 4, 0); } },
  'stoa-outfitters': { name: 'Promenade fitting room', furnish(put) { put('cube-shelf', 4, 0); put('knit-rug', 3, 3); put('driftwood-bench', 5, 5); put('cloud-chair', 7, 1, 3); } },
};

function furnishRoom(design: InteriorDesign, shop: boolean): RoomLayout {
  const items: PlacedItem[] = [], wallItems: PlacedWallItem[] = [];
  design.furnish((def, x, z, rot = 0, parent) => {
    const uid = `interior-${def}-${x}-${z}`;
    items.push({ uid, def, x, z, rot, ...(parent ? { parent } : {}) });
    return uid;
  }, (def, wall, u, v) => {
    wallItems.push({ uid: `interior-${def}-${wall}-${u}`, def, wall, u, v });
  });
  if (shop) items.push({ uid: SHOP_COUNTER, def: SHOP_COUNTER, ...SHOP_COUNTER_TILE, rot: 0 });
  return { floor: design.floor, wall: design.wall, items, wallItems };
}

export const VILLAGE_INTERIORS = VILLAGE_STREETS.flatMap(street => street.frontages.flatMap(building => {
  const shop = SHOP_BY_ROOM.get(building.id);
  const design = designs[building.def] ?? cottage(building.def, building.copy);
  const { workshop } = design;
  const width = 9, depth = 7;
  const architecture = highStreetInterior(building.def, width, depth);
  const upper = shop && architecture.windows.length > 1 ? upperRooms[building.def] : undefined;
  const upperId = `${building.id}:upstairs`;
  const stairs = { x: 0, z: 4, dir: 'n' } as const;
  const upDoor: Doorway = { wall: 'stairs', u: 0, x: stairs.x, z: stairs.z, to: 'upstairs', target: upperId };
  const entry = shop ? architecture.entry : 4;
  const shape: RoomShape = {
    id: building.id, name: shop?.name ?? building.name, width, depth,
    walls: [
      { id: 'n', x: 0, z: 0, axis: 'x', length: width },
      { id: 'w', x: 0, z: 0, axis: 'z', length: depth },
    ],
    wallRows: 6, capacity: 16,
    door: { wall: 's', u: entry, x: entry, z: depth - 1, to: 'street', target: street.id },
    outside: ['n', 'e', 's', 'w'],
    faces: { n: 'back', s: 'street', w: 'back', e: 'back' },
    outsideWindow: street.place === 'fernhollow' || street.place === 'marrowgate' ? 'sash-window' : 'casement-window',
    ...(shop ? { windows: architecture.windows[0], explicitWindows: true }
      : { windows: [{ wall: 's', u: 1, v: 2 }, { wall: 's', u: 6, v: 2 }, { wall: 'n', u: 6, v: 2 }] }),
    ...(upper ? { stairs, doors: [upDoor] } : {}),
    ...(workshop ? {
      partitions: [{ id: 'workshop', x: upper ? 1 : 0, z: 3, axis: 'x', length: width - (upper ? 1 : 0), doors: [upper ? 3 : 4] }],
      areas: [
        { id: 'back', name: workshop.back, x: 0, z: 0, w: width, d: 3, floor: workshop.floor },
        { id: 'front', name: workshop.front, x: 0, z: 3, w: width, d: depth - 3 },
      ],
    } : {}),
  };
  const ground = { id: building.id, shape, layout: () => furnishRoom(design, !!shop), street: street.id, place: street.place };
  if (!upper) return [ground];
  const upstairs: RoomShape = {
    ...shape, id: upperId, name: upper.name, areas: undefined, partitions: undefined, doors: undefined,
    stairs: { ...stairs, down: true },
    door: { wall: 'stairs', u: 0, x: stairs.x, z: stairs.z - 4, to: 'downstairs', target: building.id },
    windows: architecture.windows[1],
  };
  return [ground, { ...ground, id: upperId, shape: upstairs,
    layout: () => furnishRoom({ ...design, furnish: upper.furnish }, false) }];
}));

export const VILLAGE_INTERIOR_IDS = new Set(VILLAGE_INTERIORS.map(interior => interior.id));
