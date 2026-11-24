import type { PlacedItem, RoomLayout, RoomShape, Rot } from './types';

const width = 48, depth = 18;
const ground = Array.from({ length: depth }, (_, z) => Array.from({ length: width }, (_, x) => {
  if (((x - 38) / 5) ** 2 + ((z - 14) / 2.4) ** 2 < 1) return 'w';
  if (z >= 7 && z <= 9) return 'c';
  if ((z >= 5 && z <= 11) || (x >= 17 && x <= 29 && z <= 16) || (z === 14 && x <= 17)) return 's';
  return 'g';
}).join(''));

export const villageShape: RoomShape = {
  id: 'willow-lane', name: 'Willow Lane', width, depth, outdoor: true, ground,
  mask: ground.map(row => row.replace(/[cgs]/g, '#')),
  walls: [{ id: 'gate', x: 0, z: 7, axis: 'z', length: 3 }],
  wallRows: 5, door: { wall: 'gate', u: 1, x: 0, z: 8 }, capacity: 30,
  followPlayer: true,
};

export function villageLayout(): RoomLayout {
  const items: PlacedItem[] = [];
  function place(def: string, x: number, z: number, rot: Rot = 0) {
    items.push({ uid: `lane-${def}-${x}-${z}`, def, x, z, rot });
  }
  place('lane-bakery', 2, 0);
  place('lane-books', 8, 0);
  place('lane-florist', 14, 0);
  place('lane-clockhouse', 21, 0);
  place('lane-cottage', 29, 0);
  place('lane-pottery', 35, 0);
  place('lane-cottage', 42, 0);
  place('lane-postbox', 8, 5);
  for (const x of [3, 13, 24, 33, 44]) place('lamp-post', x, 6);
  for (const x of [5, 15, 32, 45]) place('park-bench', x, 11, 2);
  for (const x of [3, 10, 16, 31, 46]) place('court-tree', x, 15);
  for (const x of [4, 10, 29, 43]) place('planter-box', x, 5);
  place('lane-stall', 18, 12);
  place('lane-stall', 25, 12, 2);
  place('bird-bath', 23, 15);
  place('parasol-table', 9, 11);
  place('cafe-chair', 8, 11, 1);
  place('cafe-chair', 10, 11, 3);
  return { floor: 'oak-planks', wall: 'buttermilk-plaster', items, wallItems: [] };
}
