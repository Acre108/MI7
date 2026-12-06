import { groundMask } from './ground';
import { HIGH_STREET_SLOTS, highStreetEntrance, villageFurniture } from './furniture/village';
import type { Doorway, PlacedItem, RoomLayout, RoomShape, Rot } from './types';
import type { BackdropId } from './backdrops';

const width = 48, depth = 18;
export const WILLOW_LANE_PAVEMENT = 5;
export const WILLOW_LANE_ROAD = 7;
export const WILLOW_GREEN_PATH = { x: 24, width: 3 };
// Letters from shared/ground.ts. The lane is cobbled, with flagstone pavement in front of
// the shops and gravel round the market. A dirt footpath runs west to a wildflower meadow,
// and the duck pond has a little sandy beach.
const ground = Array.from({ length: depth }, (_, z) => Array.from({ length: width }, (_, x) => {
  const pond = ((x - 38) / 5) ** 2 + ((z - 14) / 2.4) ** 2;
  if (pond < 1) return 'w';
  if (z >= WILLOW_LANE_ROAD && z < WILLOW_LANE_ROAD + 3) return 'c';
  if (z >= WILLOW_LANE_PAVEMENT && z < WILLOW_LANE_ROAD) return 'p';
  if (z === 14 && x <= 17) return 'e';
  if ((z >= 5 && z <= 11) || (x >= 17 && x <= 29 && z <= 16)) return 's';
  if (pond < 1.9) return 'a';
  if (z >= 15 && x <= 15) return 'f';
  return 'g';
}).join(''));
const greenPathStart = WILLOW_GREEN_PATH.x - Math.floor(WILLOW_GREEN_PATH.width / 2);
const willowGround = ground.map((row, z) => z < 15 ? row
  : row.slice(0, greenPathStart) + 's'.repeat(WILLOW_GREEN_PATH.width) + row.slice(greenPathStart + WILLOW_GREEN_PATH.width));

const frontages = HIGH_STREET_SLOTS;

function streetBuildings(streetId: string, designs: string[], slots: number[]) {
  const occurrences = new Map<string, number>();
  return designs.map((def, index) => {
    const model = villageFurniture.find(piece => piece.id === def)!;
    const x = slots[index];
    const [entryX, entryZ] = highStreetEntrance[def];
    const facade = { item: `lane-${def}-${x}-0`, x: x + model.size[0] / 2 + entryX, z: model.size[1] / 2 + entryZ };
    const id = `${streetId}:building-${x}`;
    const copy = occurrences.get(def) ?? 0;
    occurrences.set(def, copy + 1);
    const name = designs.indexOf(def) === designs.lastIndexOf(def) ? model.name : `${model.name} ${copy + 1}`;
    const door: Doorway = { wall: `frontage-${x}`, u: 0, x: Math.floor(facade.x), z: model.size[1], to: 'building', target: id, facade };
    return { id, def, name, copy, x, door };
  });
}

const streetShape = (id: string, name: string, frontDoors: Doorway[], rows: string[], backdrop: BackdropId, quay: boolean): RoomShape => ({
  id, name, width: rows[0].length, depth: rows.length, outdoor: true, ground: rows,
  mask: groundMask(rows),
  walls: [],
  wallRows: 5,
  door: { wall: 'gate', u: 1, x: 0, z: 8, to: 'out', threshold: { side: 'w', width: 3 } },
  doors: [
    { wall: 'lane-east', u: 1, x: rows[0].length - 1, z: 8, to: 'out', threshold: { side: 'e', width: 3 } },
    ...(id === 'willow-lane' ? [willowGreenExit(rows.length)] : []),
    ...frontDoors,
  ],
  capacity: 30,
  followPlayer: true,
  backdrop,
  ...(quay ? { edge: 'railing' } : {}),
});

function willowGreenExit(depth: number): Doorway {
  const { x, width } = WILLOW_GREEN_PATH;
  return { wall: 'green-path', u: x, x, z: depth - 1, to: 'out', threshold: { side: 's', width } };
}

interface StreetDesign {
  id: string;
  name: string;
  place: string;
  blurb: string;
  buildings: string[];
  trees: string[];
  market: boolean;
  /** The little square by the postbox: a café table, a village green, or a riverside corner. */
  square?: 'cafe' | 'green' | 'riverside';
  walkers: number;
  quay?: { width: number; slots: number[]; backdrop: BackdropId; promenade: boolean };
}

const streetDesigns: StreetDesign[] = [
  {
    id: 'willow-lane', name: 'Willow Lane', place: 'fernhollow', blurb: 'Bakery, bookshop and market clock',
    buildings: ['lane-bakery', 'lane-books', 'lane-florist', 'lane-clockhouse', 'lane-cottage', 'lane-pottery', 'lane-cottage'],
    trees: ['court-tree', 'silver-birch', 'court-tree', 'scots-pine', 'silver-birch'],
    market: true, walkers: 3,
  },
  {
    id: 'chapel-lane', name: 'Chapel Lane', place: 'thistle-end', blurb: 'Stone cottages, the post office and the hill chapel',
    buildings: ['jhana-cottage', 'jhana-post-office', 'jhana-inn', 'jhana-chapel', 'jhana-cottage', 'jhana-post-office-cottage', 'jhana-cottage'],
    trees: ['scots-pine', 'silver-birch', 'scots-pine', 'silver-birch', 'scots-pine'],
    market: false, square: 'green', walkers: 2,
  },
  {
    id: 'mill-lane', name: 'Mill Lane', place: 'little-brook', blurb: 'Weatherboard cottages, river stores and Gwern Mill',
    buildings: ['gwern-cottage', 'gwern-stores', 'gwern-inn', 'gwern-cottage', 'gwern-mill', 'gwern-mill-house', 'gwern-cottage'],
    trees: ['silver-birch', 'court-tree', 'silver-birch', 'court-tree', 'silver-birch'],
    market: false, square: 'riverside', walkers: 2,
  },
  {
    id: 'quay-market', name: 'Quay Market', place: 'marrowgate', blurb: 'Showrooms and Harbour Pets above the quay',
    buildings: ['port-sunday-studio', 'port-quay-fittings', 'port-harbour-pets'],
    trees: [], market: true, walkers: 4,
    quay: { width: 23, slots: [2, 9, 16], backdrop: 'quay-market', promenade: false },
  },
  {
    id: 'stoa-promenade', name: 'Stoa Promenade', place: 'saltmere', blurb: 'Painted shopfronts along the seafront',
    buildings: ['stoa-chandlery', 'stoa-outfitters', 'stoa-terrace'],
    trees: [], market: false, walkers: 3,
    quay: { width: 26, slots: [3, 11, 19], backdrop: 'stoa-promenade', promenade: true },
  },
];
export const VILLAGE_STREETS = streetDesigns.map(street => {
  const { quay } = street;
  const buildings = streetBuildings(street.id, street.buildings, quay?.slots ?? frontages);
  const rows = quay ? Array.from({ length: 14 }, (_, z) => {
    const letter = z >= WILLOW_LANE_ROAD && z < WILLOW_LANE_ROAD + 3 ? 'c' : z >= 11 && quay.promenade ? 'd' : 'p';
    return letter.repeat(quay.width);
  }) : street.id === 'willow-lane' ? willowGround : ground;
  return { ...street, frontages: buildings, shape: streetShape(street.id, street.name, buildings.map(building => building.door), rows, quay?.backdrop ?? 'willow-lane', !!quay) };
});
export const villageShape = VILLAGE_STREETS[0].shape;

export function villageLayout(street = VILLAGE_STREETS[0]): RoomLayout {
  const items: PlacedItem[] = [];
  function place(def: string, x: number, z: number, rot: Rot = 0) {
    items.push({ uid: `lane-${def}-${x}-${z}`, def, x, z, rot });
  }
  for (const { def, x } of street.frontages) place(def, x, 0);
  if (street.quay) {
    const promenade = street.quay.promenade;
    for (const x of [2, 9, 16, street.shape.width - 2]) place('lamp-post', x, 6);
    for (const x of [3, 12, street.shape.width - 4]) place('park-bench', x, 12, 2);
    for (const x of [1, 10, 17]) place('planter-box', x, 10);
    if (promenade) {
      place('parasol-table', 7, 12);
      place('cafe-chair', 6, 12, 1);
      place('cafe-chair', 8, 12, 3);
    } else {
      place('lane-stall', 6, 11);
      place('lane-stall', 15, 11, 2);
    }
    return { floor: 'oak-planks', wall: 'buttermilk-plaster', items, wallItems: [] };
  }
  place('lane-postbox', 8, 5);
  for (const x of [3, 13, 26, 33, 44]) place('lamp-post', x, 6);
  for (const x of [5, 15, 32, 45]) place('park-bench', x, 11, 2);
  // A row of mixed trees along the south edge, and brambles in the meadow.
  [3, 10, 16, 31, 46].forEach((x, i) => place(street.trees[i], x, 15));
  place('bramble-bush', 6, 16);
  place('bramble-bush', 13, 17);
  for (const x of [3, 9, 29, 43]) place('planter-box', x, 5);
  if (street.market) {
    place('lane-bread-stall', 18, 12);
    place('lane-produce-stall', 25, 12, 2);
  } else {
    place('park-bench', 18, 12);
    place('park-bench', 25, 12, 2);
  }
  place('bird-bath', street.id === 'willow-lane' ? 21 : 23, 15);
  // Each street's square is its own, so no two lanes look like copies of each other.
  const square = street.square ?? 'cafe';
  if (square === 'cafe') {
    place('parasol-table', 9, 11);
    place('cafe-chair', 8, 11, 1);
    place('cafe-chair', 10, 11, 3);
  } else if (square === 'green') {
    place('holly-bush', 8, 11);
    place('bird-bath', 9, 12);
    place('hydrangea', 10, 11);
  } else {
    place('box-bush', 8, 11);
    place('planter-box', 9, 12);
    place('box-bush', 11, 11);
  }
  return { floor: 'oak-planks', wall: 'buttermilk-plaster', items, wallItems: [] };
}
