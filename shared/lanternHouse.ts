// The Lantern House: a shared indoor house of four rooms off one front door.
// Interior walls (partitions) split it into rooms; each wall drops to a stub
// whenever it would hide someone from the camera, from any of the four views.
//
//   x: 0        8        16
//  z0 ┌────────┬────────┐
//     │ Front  ┊  Café  │      ┊ = doorway
//   3 door→ hall ┊        │
//   7 ├───┊────┼────┊───┤
//     │Library ┊ Music  │
//  10 │        ┊  room  │
//  14 └────────┴────────┘

import type { PlacedItem, PlacedWallItem, RoomLayout, RoomShape, Rot } from './types';

export const lanternHouseShape: RoomShape = {
  id: 'lantern-house',
  name: 'The Lantern House',
  width: 16,
  depth: 14,
  walls: [
    { id: 'n', x: 0, z: 0, axis: 'x', length: 16 },
    { id: 'w', x: 0, z: 0, axis: 'z', length: 14 },
  ],
  partitions: [
    // Down the middle, with doorways hall↔café (z 3) and library↔music room (z 10).
    { id: 'middle', x: 8, z: 0, axis: 'z', length: 14, doors: [3, 10] },
    // Across the middle, with doorways hall↔library (x 4) and café↔music room (x 12).
    { id: 'across', x: 0, z: 7, axis: 'x', length: 16, doors: [4, 12] },
  ],
  areas: [
    { id: 'hall', name: 'Front hall', x: 0, z: 0, w: 8, d: 7, floor: 'sandstone-tile' },
    { id: 'cafe', name: 'Café', x: 8, z: 0, w: 8, d: 7, floor: 'checker-lino' },
    { id: 'library', name: 'Library', x: 0, z: 7, w: 8, d: 7, floor: 'oak-planks' },
    { id: 'music', name: 'Music room', x: 8, z: 7, w: 8, d: 7, floor: 'terrazzo' },
  ],
  wallRows: 6,
  door: { wall: 'w', u: 3, x: 0, z: 3 },
  capacity: 30,
  // A seaside hall on its own: windows all round, portholes to suit.
  outside: ['n', 'w', 's', 'e'],
  outsideWindow: 'porthole',
  windows: [{ wall: 'n', u: 2, v: 2 }, { wall: 'n', u: 12, v: 2 }],
};

export function lanternHouseLayout(): RoomLayout {
  const items: PlacedItem[] = [];
  const wallItems: PlacedWallItem[] = [];
  const put = (def: string, x: number, z: number, rot: Rot = 0, parent?: string) => {
    const uid = `lh-${def}-${x}-${z}`;
    items.push(parent ? { uid, def, x, z, rot, parent } : { uid, def, x, z, rot });
    return uid;
  };
  const hang = (def: string, wall: string, u: number, v: number) => wallItems.push({ uid: `lh-${def}-${wall}${u}`, def, wall, u, v });

  // Front hall: a bench under the window, a rug to wipe your feet on, a clock.
  put('driftwood-bench', 2, 0);
  put('tulip-vase', 5, 0, 0, put('hut-dresser', 5, 0));
  put('potted-fern', 0, 0);
  put('monstera', 7, 0);
  put('rope-rug', 3, 2);
  put('long-clock', 0, 6);
  hang('wall-sconce', 'n', 5, 3);
  hang('botanical-print', 'w', 1, 3);

  // Café: a counter, a stove, two tables for four.
  const counter = put('potting-bench', 9, 0);
  put('shell-lamp', 9, 0, 0, counter);
  put('brass-lantern', 10, 0, 0, counter);
  put('wood-stove', 15, 0);
  put('oval-table', 10, 2);
  put('spindle-chair', 10, 1); put('spindle-chair', 11, 1);
  put('spindle-chair', 10, 3, 2); put('spindle-chair', 11, 3, 2);
  put('oval-table', 13, 4);
  put('spindle-chair', 13, 3); put('spindle-chair', 14, 3);
  put('spindle-chair', 13, 5, 2); put('spindle-chair', 14, 5, 2);
  put('potted-fern', 15, 6);

  // Library: shelves along the wall, armchairs round a rug, a reading lamp.
  put('log-bookcase', 0, 8, 1);
  put('log-bookcase', 0, 11, 1);
  put('knit-rug', 3, 9);
  put('plaid-armchair', 2, 10, 1);
  put('plaid-armchair', 5, 10, 3);
  put('brass-lantern', 5, 12, 0, put('stump-table', 5, 12));
  put('cloud-chair', 3, 12, 2);
  put('globe-lamp', 6, 13);
  hang('botanical-print', 'w', 10, 4);

  // Music room: a record player on a plinth, a sofa and chairs round a rug.
  put('squiggle-rug', 11, 9);
  put('pill-sofa', 11, 12, 2);
  put('cloud-chair', 10, 10, 1);
  put('wicker-chair', 14, 10, 3);
  put('record-player', 15, 8, 0, put('terrazzo-plinth', 15, 8));
  put('cube-shelf', 14, 13);
  put('globe-lamp', 9, 13);
  put('monstera', 9, 7);

  return { floor: 'oak-planks', wall: 'sage-limewash', items, wallItems };
}
