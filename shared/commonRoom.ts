// Every place's Common Room: the social space its residents share (docs/plan-homes.md §4).
// A city flat's lift goes there, and so does a house's front door, from the "where to?"
// panel. One design for every place, one room each, made when the server starts. Its
// windows look out on the place's own street (shared/backdrops.ts: outlook).
//
//   x: 0          8    12
//  z0 ┌──▭▭──────▭▭──┬────┐   ▭ = window
//     │              ┊    │
//   4 door  lounge   ┊kit.│   ┊ = doorway
//     │              ┊    │
//   9 └──────────────┴────┘

import type { PlacedItem, PlacedWallItem, RoomLayout, RoomShape, Rot } from './types';
import type { BoardGameId } from './boardGame';

export const COMMON_ROOM_SHAPE_ID = 'common-room';
const PREFIX = 'common:';

export const commonRoomShape: RoomShape = {
  id: COMMON_ROOM_SHAPE_ID,
  name: 'Common Room',
  width: 12,
  depth: 9,
  walls: [
    { id: 'n', x: 0, z: 0, axis: 'x', length: 12 },
    { id: 'w', x: 0, z: 0, axis: 'z', length: 9 },
  ],
  wallRows: 6,
  door: { wall: 'w', u: 4, x: 0, z: 4, to: 'out' },
  capacity: 30,
  outside: ['n'],
  faces: { n: 'street' },
  outsideWindow: 'sash-window',
  windows: [{ wall: 'n', u: 2, v: 2 }, { wall: 'n', u: 6, v: 2 }],
  partitions: [{ id: 'kitchen', x: 8, z: 0, axis: 'z', length: 9, doors: [4] }],
  areas: [
    { id: 'lounge', name: 'Lounge', x: 0, z: 0, w: 8, d: 9 },
    { id: 'kitchen', name: 'Kitchenette', x: 8, z: 0, w: 4, d: 9, floor: 'checker-lino' },
  ],
};

/** A place's Common Room. */
export const commonRoomIdFor = (place: string) => `${PREFIX}${place}`;

/** The place of a Common Room, or null if `id` isn't one. */
export const commonRoomPlace = (id: string) => (id.startsWith(PREFIX) ? id.slice(PREFIX.length) || null : null);

/** The Common Room's two games tables. Any table game can be set out on either; each is named
 *  after the game it first held, and anchors matches saved before tables could host any game. */
export const GAME_TABLES = {
  reversi: { x: 6, z: 3 },
  go: { x: 6, z: 6 },
} satisfies Partial<Record<BoardGameId, { x: number; z: number }>>;
export type GameTableId = keyof typeof GAME_TABLES;
/** Every game that can be set out on a table. */
export const BOARD_GAMES = ['reversi', 'go', 'chess'] as const satisfies readonly BoardGameId[];

export const gameTableUid = (game: GameTableId) => {
  const { x, z } = GAME_TABLES[game];
  return `cr-games-table-${x}-${z}`;
};

export const gameChairTile = (game: GameTableId, chair: number): [number, number] => {
  const { x, z } = GAME_TABLES[game];
  return [x + (chair === 0 ? -1 : 1), z];
};

/** These tables remain in existing rooms and anchor matches saved before tables could host either game. */
export function gameTableFurniture(): PlacedItem[] {
  return (Object.keys(GAME_TABLES) as GameTableId[]).flatMap(game => {
    const { x, z } = GAME_TABLES[game];
    const table: PlacedItem = { uid: gameTableUid(game), def: 'games-table', x, z, rot: 0 };
    return [table, ...([0, 1] as const).map(chair => {
      const [x, z] = gameChairTile(game, chair);
      return { uid: `cr-${game}-chair-${chair}`, def: 'spindle-chair', x, z, rot: (chair === 0 ? 1 : 3) as Rot };
    })];
  });
}

/** What makes one place's Common Room its own: the place's floor and walls, and a few
 *  pieces that suit it. Everything else is the shared design. */
type Flavour = 'harbour' | 'seaside' | 'market' | 'village' | 'farm';
const LOCAL: Record<Flavour, { rug: string; corner: string; print: string; second: string }> = {
  harbour: { rug: 'squiggle-rug', corner: 'monstera', print: 'lifebuoy', second: 'abstract-print' },
  seaside: { rug: 'rope-rug', corner: 'lighthouse-lamp', print: 'lifebuoy', second: 'sun-catcher' },
  market: { rug: 'knit-rug', corner: 'long-clock', print: 'botanical-print', second: 'abstract-print' },
  village: { rug: 'knit-rug', corner: 'wood-stove', print: 'botanical-print', second: 'sun-catcher' },
  farm: { rug: 'knit-rug', corner: 'wood-stove', print: 'botanical-print', second: 'rain-chain' },
};
/** The shared design, before any place's touches: what rooms saved before them still hold. */
const SHARED = { rug: 'knit-rug', corner: 'monstera', print: 'botanical-print', second: 'abstract-print' };
/** The pieces a flavour swaps, as placed by the shared design. Older rooms trade these in. */
export const LOCAL_SLOTS = ['cr-monstera-7-0', 'cr-knit-rug-2-4', 'cr-botanical-print-w1', 'cr-abstract-print-w6'];

export interface CommonRoomPlace { tier: string; kind: string; backdrop: string; floor: string; wall: string }
export function flavourOf(place: CommonRoomPlace): Flavour {
  if (place.backdrop === 'seafront') return 'seaside';
  if (place.tier === 'city') return 'harbour';
  if (place.tier === 'town') return 'market';
  return place.kind === 'Farm' ? 'farm' : 'village';
}

export function commonRoomLayout(place?: CommonRoomPlace): RoomLayout {
  const local = place ? LOCAL[flavourOf(place)] : SHARED;
  const items: PlacedItem[] = [];
  const wallItems: PlacedWallItem[] = [];
  const put = (def: string, x: number, z: number, rot: Rot = 0, parent?: string) => {
    const uid = `cr-${def}-${x}-${z}`;
    items.push(parent ? { uid, def, x, z, rot, parent } : { uid, def, x, z, rot });
    return uid;
  };
  const hang = (def: string, wall: string, u: number, v: number) => wallItems.push({ uid: `cr-${def}-${wall}${u}`, def, wall, u, v });
  // The lounge: a sofa and armchairs round a rug, books, plants and lamps.
  put('potted-fern', 0, 0);
  put('log-bookcase', 4, 0);
  // Tall local pieces (a stove, a clock, a lighthouse lamp) stand against the north wall.
  put(local.corner, 7, 0);
  put('globe-lamp', 0, 2);
  put('pill-sofa', 2, 3);
  put(local.rug, 2, 4);
  put('plaid-armchair', 1, 5, 1);
  put('plaid-armchair', 4, 5, 3);
  items.push(...gameTableFurniture());
  put('potted-fern', 7, 8);
  hang(local.print, 'w', 1, 3);
  hang(local.second, 'w', 6, 3);
  // The kitchenette: a counter with the kettle on, and a table for a cup of tea.
  put('tulip-vase', 10, 0, 0, put('potting-bench', 9, 0));
  put('shell-lamp', 11, 0, 0, put('hut-dresser', 11, 0));
  put('oval-table', 9, 4);
  put('spindle-chair', 9, 3); put('spindle-chair', 10, 3);
  put('spindle-chair', 9, 5, 2); put('spindle-chair', 10, 5, 2);
  put('succulent', 11, 8);
  hang('wall-sconce', 'n', 8, 3);
  return { floor: place?.floor ?? 'oak-planks', wall: place?.wall ?? 'buttermilk-plaster', items, wallItems };
}
