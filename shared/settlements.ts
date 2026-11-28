// The region new players settle in: one city, two towns, and a scatter of villages
// and farms. Each place has a resident cap the server enforces. `at` places it on the
// region map (client/src/render/regionMap.ts), in map units on a REGION_SIZE grid.

import type { BackdropId } from './backdrops';
import type { HouseId } from './houses';

export type SettlementTier = 'city' | 'town' | 'rural';

export interface SettlementTierDef {
  id: SettlementTier;
  name: string;
  blurb: string;
}

export interface SettlementDef {
  id: string;
  name: string;
  tier: SettlementTier;
  /** What to call it on its card: 'Market town', 'Farm'… */
  kind: string;
  /** Most residents it can hold. */
  max: number;
  /** The kind of home a new resident gets. */
  home: string;
  blurb: string;
  knownFor: string;
  /** Map position [x, z]. */
  at: [number, number];
  /** The house design residents live in (shared/houses.ts). */
  house: HouseId;
  /** What a home's balcony here looks out on (shared/backdrops.ts). */
  backdrop: BackdropId;
  /** Floor and wall material a new home here starts with. */
  floor: string;
  wall: string;
}

export const REGION_NAME = 'The Commons';
/** Map width and depth, in map units. */
export const REGION_SIZE: [number, number] = [40, 28];

export const SETTLEMENT_TIERS: SettlementTierDef[] = [
  { id: 'city', name: 'The city', blurb: 'Crowds, a market every day, and neighbours on every landing.' },
  { id: 'town', name: 'A town', blurb: 'A square, a bakery, and faces you’ll know by the second week.' },
  { id: 'rural', name: 'Villages & farms', blurb: 'Quiet lanes, open fields, and very few neighbours.' },
];

// Ids are the places' first names and are saved on players, so they stay as they are
// when a place is renamed. Only `name` is shown.
export const SETTLEMENTS: SettlementDef[] = [
  {
    id: 'marrowgate', name: 'Port Schelling', tier: 'city', kind: 'Harbour city', max: 400, home: 'Flat', at: [26.5, 16], house: 'flat', backdrop: 'city-street', floor: 'oak-planks', wall: 'buttermilk-plaster',
    blurb: 'The harbour city where everyone seems to end up without quite deciding to. Tall flats lean over the quay, the market hall never really closes, and the ferry leaves for the islands at dawn.',
    knownFor: 'Market hall, ferry pier',
  },
  {
    id: 'fernhollow', name: 'Dunbar', tier: 'town', kind: 'Market town', max: 150, home: 'Terraced house', at: [15, 13.5], house: 'terrace', backdrop: 'back-gardens', floor: 'oak-planks', wall: 'tartan-paper',
    blurb: 'A timber town where four roads meet on the edge of the wood, just small enough that everyone knows everyone. Fair day is Thursday, and the bakery sells out of buns by nine.',
    knownFor: 'Bandstand, bakery, fair',
  },
  {
    id: 'saltmere', name: 'Stoa-on-Sea', tier: 'town', kind: 'Seaside town', max: 120, home: 'Painted terraced house', at: [26.5, 23.5], house: 'terrace', backdrop: 'seafront', floor: 'driftwood-boards', wall: 'hut-stripes',
    blurb: 'Painted cottages behind a long covered promenade, where people stroll and put the world to rights until the fishing boats come in. The whole town smells of chips by five.',
    knownFor: 'Promenade, beach huts',
  },
  {
    id: 'thistle-end', name: 'Upper Jhana', tier: 'rural', kind: 'Village', max: 40, home: 'Stone cottage', at: [7, 8], house: 'cottage', backdrop: 'lane-fields', floor: 'sandstone-tile', wall: 'sage-limewash',
    blurb: 'A hill village that gets quieter the higher you climb. One pub, one post office, and a view of the whole of the Commons from the chapel wall.',
    knownFor: 'Chapel, hill walks',
  },
  {
    id: 'little-brook', name: 'Gwern', tier: 'rural', kind: 'Village', max: 32, home: 'Riverside cottage', at: [20, 7], house: 'cottage', backdrop: 'lane-fields', floor: 'oak-planks', wall: 'fern-paper',
    blurb: 'A string of cottages among the alders on the upper river, with a mill wheel that still turns and stepping stones to the far bank. The miller has read everything.',
    knownFor: 'Water mill',
  },
  {
    id: 'oakmoor', name: 'Quokka Farm', tier: 'rural', kind: 'Farm', max: 12, home: 'Farmhouse', at: [9.5, 21.5], house: 'farmhouse', backdrop: 'lane-fields', floor: 'terracotta-tile', wall: 'log-wall',
    blurb: 'A big sheep farm where the gate is never locked and everybody trusts everybody. Everyone helps at lambing, and everyone gets cake for it.',
    knownFor: 'Sheep, big kitchen',
  },
  {
    id: 'gorse-hill', name: 'Ribbonfarm', tier: 'rural', kind: 'Farm', max: 8, home: 'Dairy farmhouse', at: [20.5, 21.5], house: 'farmhouse', backdrop: 'lane-fields', floor: 'oak-planks', wall: 'sage-limewash',
    blurb: 'A small dairy farm with a warm farmhouse kitchen and a barn full of cows. Fresh milk at the door each morning, and long, rambling talks over the fence.',
    knownFor: 'Dairy, big barn',
  },
  {
    id: 'wrenfield', name: 'Metis', tier: 'rural', kind: 'Farm', max: 10, home: 'Farmhouse', at: [4.5, 16.5], house: 'farmhouse', backdrop: 'lane-fields', floor: 'driftwood-boards', wall: 'log-wall',
    blurb: 'The furthest farm from anywhere, run on know-how nobody has ever written down. Wheat fields, wrens in the hedges and a kitchen stove that never goes out.',
    knownFor: 'Wheat fields, camp',
  },
];

export const SETTLEMENT: Record<string, SettlementDef> = Object.fromEntries(SETTLEMENTS.map((s) => [s.id, s]));

/** Residents per settlement id. Ids with nobody in them may be missing. */
export type SettlementCounts = Record<string, number>;

/** Why a player can't move to `id`, or null if they can. `current` is where they live now. */
export function settleError(id: string, counts: SettlementCounts, current?: string | null): string | null {
  const place = Object.hasOwn(SETTLEMENT, id) ? SETTLEMENT[id] : undefined;
  if (!place) return 'That place isn’t on the map';
  if (current === id) return `You already live in ${place.name}`;
  if ((counts[id] ?? 0) >= place.max) return `${place.name} is full`;
  return null;
}

export const isFull = (place: SettlementDef, counts: SettlementCounts) => (counts[place.id] ?? 0) >= place.max;
