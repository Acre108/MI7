// Backdrops: the out-of-focus scenery around an outdoor room. A balcony hangs off the
// rest of its building, with the street two storeys below and more of the town beyond.
// Each kind of place is one row in BACKDROPS. The renderer (client/src/render/backdrop.ts)
// builds the scenery from that row and the home's address, and blurs it.
//
// Backdrops are scenery: nothing in them is clicked, walked on, saved or sent. The one
// saved thing is each home's address, which says where on the street it is, so no two
// residents of a place look out on the same view.
//
// Seen from all four sides (AGENTS.md): anything above the balcony's floor that would stand
// between the camera and the balcony drops away when its side faces the camera, as the
// walls do. Your own building drops to the balcony's floor when the camera is north of it,
// and the row across the street drops to its ground floor when the camera is south.

import { ELEVATION, PORTRAIT_STRETCH, VIEW_HEIGHT, BACKDROP_MIN_ZOOM, panLimit } from './camera';
import type { GroundKind } from './ground';
import { SETTLEMENT } from './settlements';
import type { AddressSide, AvatarLook, PlacedItem, RoomShape, Side } from './types';
import type { AvatarShape } from './quizCombinations';
import type { WindowView } from './windows';
import type { WeatherFx } from './weather';

export type BackdropId = 'city-street' | 'city-court' | 'back-gardens' | 'seafront' | 'lane-fields' | 'town-gardens' | 'country-gardens' | 'court' | 'roof' | 'willow-lane' | 'quay-market' | 'stoa-promenade';

/** Every storey is this tall, floor to floor: the height of a room's walls (6 rows of 0.5), so
 *  the inside of a home lines up with its building outside. */
export const STOREY_HEIGHT = 3.0;
/** The floor a home is on when its address doesn't say: the second, two storeys above the
 *  ground floor. Every balcony was here before flats had floors (Address.floor). */
export const BALCONY_STOREY = 2;
/** The street's height, relative to the balcony's floor. */
export const STREET_LEVEL = -BALCONY_STOREY * STOREY_HEIGHT;
/** The lane behind a garden sits one low step below the garden floor. */
export const GARDEN_LANE_DROP = 0.38;
/** Each bay of a facade is this wide. A terrace (6 tiles, with its slab and railings) fills one bay. */
export const BAY_WIDTH = 8;
/** Where your bay starts along x: the terrace's slab overhangs the room's tiles a little each side. */
export const BAY_START = -1;

/** Where a home is: which place, which building along its street, which bay of that building.
 *  Saved on the home (and copied to its balcony). Moving house gives a new one. */
export interface Address {
  place: string;
  building: number;
  bay: number;
  /** Flats only: which side of the block the home faces. Missing means the street, as for
   *  every home saved before flats had backs. */
  side?: AddressSide;
  /** Flats only: which floor, from 1 to the storey under the roof (floorsIn). Missing means
   *  the second (BALCONY_STOREY), as for every home saved before flats had floors. */
  floor?: number;
}

/** Homes in no settlement yet (the starter flats) live in Pebble Court's own block. */
export const STARTER_PLACE = 'pebble-court';

export interface BackdropDef {
  id: BackdropId;
  name: string;
  /** Storeys, counting the ground floor. The balcony is on BALCONY_STOREY. */
  storeys: number;
  /** Neighbouring buildings can be up to this many storeys taller (never shorter than the balcony needs). */
  storeysVary: number;
  baysPerBuilding: number;
  /** A side street opens after every this many buildings. */
  buildingsPerBlock: number;
  /** How deep each building is, front to back. */
  depth: number;
  facade: {
    /** Brick, or a smooth painted render. */
    kind: 'brick' | 'render';
    /** One per building, picked by the building number (multiplied over the brick or render). */
    tints: string[];
    trim: string;
    doors: string[];
    roof: 'flat' | 'slate' | 'tile';
    chimneys: boolean;
  };
  /** What lies between the building and the far side, front to back: each band's ground and depth. */
  bands: { ground: GroundKind; depth: number; use: 'pavement' | 'road' | 'garden' | 'lane' | 'beach' | 'sea' | 'field' }[];
  /** Tram rails down the middle of the road. */
  tram?: boolean;
  /** Street lamps along the near edge, and trees along the far one. */
  lamps: boolean;
  trees: 'street' | 'gardens' | 'hedgerow' | 'none';
  /** What stands across the way. */
  opposite: { kind: 'shops' | 'terrace' | 'none' | 'cottages'; tints: string[]; awnings: string[] };
  /** Who passes below: walkers per bay at the busiest, and what drives by. */
  life: { walkers: number; vehicle: 'tram' | 'van' | 'boat' | 'tractor' | null; sheep?: boolean };
  /** What a home's windows show, on its street side and at its back (outlook). */
  views: Record<AddressSide, WindowView>;
  /** Where flats have a back (shared/houses.ts: HouseDef.back), the backdrop their balconies
   *  look onto instead: the inside of the block. */
  back?: BackdropId;
  /** Where homes are houses, what their gardens look onto: a ground-level backdrop. */
  garden?: BackdropId;
  /** 'ground' puts a garden behind its house. 'roof' puts a terrace among the block's other
   *  roofs. 'lane' continues a playable street at either end. Otherwise this is a balcony. */
  level?: 'ground' | 'roof' | 'lane';
  /** Ground behind a playable street and whether its far side borders water. */
  laneSurround?: { ground: GroundKind; waterfront?: boolean };
  /** The room is the yard in the middle of a block, with a wing of flats on every side (the
   *  Court): each wing is one of the place's buildings, its back flats' balconies facing in. */
  enclosed?: boolean;
}

/** A lived-in neighbour's room of the same kind as yours (a balcony from a balcony, a garden from a
 *  garden), at its address (building, side, bay, floor), with the pieces its owner has put out,
 *  none if they haven't yet (Game.neighbourBalconies). One nobody lives in isn't sent, and gets
 *  seeded dressing instead: a player's space is made up until someone moves in. */
export interface NeighbourBalcony { building: number; side: 'street' | 'back'; bay: number; floor: number; items: PlacedItem[] }

/** How far from a room the neighbours' balconies and gardens show what's on them: as their owners
 *  set them out where someone lives there, seeded dressing where nobody does. */
export const BALCONY_DRESSING_REACH = 26;

/** The tallest a piece on a next-door terrace or garden along a row may stand: it's beside the
 *  room and never drops, so anything taller would stand in front of it from the side. */
export const NEIGHBOUR_DRESSING_TOP = 1.1;

/** Pebble Court's block has four wings round the Court, its first four buildings (north 0,
 *  east 1, south 2, west 3). Later buildings stand along the street beyond it. */
export const COURT_WINGS = 4;

/** Does this home's balcony look down into the Court? A back flat in one of its wings does. */
export function overlooksCourt(a?: Address | null): boolean {
  return !!a && a.place === STARTER_PLACE && a.side === 'back' && a.building >= 0 && a.building < COURT_WINGS && floorOf(a) >= 1;
}

/** Someone in the Court, as a balcony above it sees them: where they stand (a tile), the way
 *  they face, and whether they're sitting. Nobody is named: it's scenery, out of focus. */
export interface CourtFigure { id: string; avatar: AvatarLook; shape?: AvatarShape | null; x: number; z: number; facing: number; sitY?: number }

/** The Court as a balcony above it sees it: its pieces as they're set out, and who's there.
 *  Sent with the balcony (RoomSnapshot.court); the people are refreshed while you're out on it. */
export interface CourtView { items: PlacedItem[]; people: CourtFigure[] }

export const BACKDROPS: Record<BackdropId, BackdropDef> = {
  'city-street': {
    id: 'city-street', name: 'City street',
    // Deep enough for a flat each side of the corridor (shared/corridor.ts).
    storeys: 5, storeysVary: 1, baysPerBuilding: 4, buildingsPerBlock: 3, depth: 17,
    facade: { kind: 'brick', tints: ['#ffffff', '#f2d7b6', '#d9c8c0', '#f6e4cf', '#e3b9a4'], trim: '#efe6d6', doors: ['#2f5d50', '#7a2e2e', '#2c3e63', '#3b3b3b'], roof: 'flat', chimneys: true },
    bands: [
      { ground: 'p', depth: 4.4, use: 'pavement' },
      { ground: 'c', depth: 7, use: 'road' },
      { ground: 'p', depth: 3.2, use: 'pavement' },
    ],
    tram: true, lamps: true, trees: 'street',
    opposite: { kind: 'shops', tints: ['#f4e0c2', '#d8e2dc', '#f2c9b8', '#e9d8a6', '#cfd8e6'], awnings: ['#b8483e', '#2f6f5e', '#d9a441', '#3e5c8a'] },
    life: { walkers: 1.4, vehicle: 'tram' },
    views: { street: 'street', back: 'gardens' },
    back: 'city-court',
  },
  // The inside of a city block, seen from a back flat's balcony: the same buildings' backs
  // round a courtyard garden, with the block's far wing across the lawn. No traffic, a few
  // people crossing, trees in the garden.
  'city-court': {
    id: 'city-court', name: 'City courtyard',
    storeys: 5, storeysVary: 1, baysPerBuilding: 4, buildingsPerBlock: 99, depth: 17,
    facade: { kind: 'brick', tints: ['#ffffff', '#f2d7b6', '#d9c8c0', '#f6e4cf', '#e3b9a4'], trim: '#efe6d6', doors: ['#2f5d50', '#7a2e2e', '#2c3e63', '#3b3b3b'], roof: 'flat', chimneys: true },
    bands: [
      { ground: 'p', depth: 3, use: 'pavement' },
      { ground: 'g', depth: 6, use: 'garden' },
      { ground: 's', depth: 2.4, use: 'lane' },
      { ground: 'g', depth: 6, use: 'garden' },
      { ground: 'p', depth: 2.6, use: 'pavement' },
    ],
    lamps: true, trees: 'gardens',
    opposite: { kind: 'terrace', tints: ['#ffffff', '#f2d7b6', '#d9c8c0', '#f6e4cf'], awnings: [] },
    life: { walkers: 0.35, vehicle: null },
    views: { street: 'gardens', back: 'gardens' },
  },
  'back-gardens': {
    id: 'back-gardens', name: 'Back gardens',
    storeys: 2, storeysVary: 0, baysPerBuilding: 2, buildingsPerBlock: 6, depth: 8,
    facade: { kind: 'brick', tints: ['#ffffff', '#f0d2b0', '#e6c2ae'], trim: '#f3ece0', doors: ['#4f6b3a', '#7a2e2e', '#2c3e63'], roof: 'slate', chimneys: true },
    bands: [
      { ground: 'p', depth: 1.6, use: 'pavement' },
      { ground: 'g', depth: 7.4, use: 'garden' },
      { ground: 's', depth: 3, use: 'lane' },
      { ground: 'g', depth: 7, use: 'garden' },
    ],
    lamps: false, trees: 'gardens',
    opposite: { kind: 'terrace', tints: ['#ffffff', '#f0d2b0', '#e6c2ae'], awnings: [] },
    life: { walkers: 0.3, vehicle: null },
    views: { street: 'street', back: 'gardens' },
    garden: 'town-gardens',
  },
  seafront: {
    id: 'seafront', name: 'Seafront',
    storeys: 2, storeysVary: 1, baysPerBuilding: 1, buildingsPerBlock: 8, depth: 8,
    facade: { kind: 'render', tints: ['#f6d6d0', '#cfe3e8', '#f7e8b5', '#d6e8cf', '#e8d5ea', '#fbfaf5'], trim: '#ffffff', doors: ['#2c5f8a', '#c0533f', '#3f7a5c', '#e0a43b'], roof: 'slate', chimneys: true },
    bands: [
      { ground: 'p', depth: 8, use: 'pavement' },
      { ground: 'a', depth: 9, use: 'beach' },
      { ground: 'w', depth: 60, use: 'sea' },
    ],
    lamps: true, trees: 'none',
    opposite: { kind: 'none', tints: [], awnings: [] },
    life: { walkers: 1, vehicle: 'boat' },
    views: { street: 'sea', back: 'gardens' },
    garden: 'town-gardens',
  },
  'lane-fields': {
    id: 'lane-fields', name: 'Lane and fields',
    storeys: 2, storeysVary: 0, baysPerBuilding: 2, buildingsPerBlock: 1, depth: 8,
    facade: { kind: 'render', tints: ['#efe8d8', '#e4e2cf', '#f1e3cc', '#dfe3d6'], trim: '#f7f3ea', doors: ['#5b6f45', '#8a4b32', '#3c5566'], roof: 'tile', chimneys: true },
    bands: [
      { ground: 'g', depth: 5, use: 'garden' },
      { ground: 'e', depth: 3.5, use: 'lane' },
      { ground: 'f', depth: 12, use: 'field' },
      { ground: 'g', depth: 14, use: 'field' },
    ],
    lamps: false, trees: 'hedgerow',
    opposite: { kind: 'cottages', tints: ['#efe8d8', '#f1e3cc'], awnings: [] },
    life: { walkers: 0.25, vehicle: 'tractor', sheep: true },
    views: { street: 'woods', back: 'woods' },
    garden: 'country-gardens',
  },
  // The Court: the yard in the middle of Pebble Court's block. Its walls are the ground floor
  // of the north and west wings; the east and south wings stand across a lawn. Each wing is
  // one of the block's buildings, with its back flats' balconies stacked up its face.
  court: {
    id: 'court', name: 'Pebble Court', level: 'ground', enclosed: true,
    storeys: 5, storeysVary: 0, baysPerBuilding: 4, buildingsPerBlock: 99, depth: 17,
    facade: { kind: 'brick', tints: ['#ffffff', '#f2d7b6', '#d9c8c0', '#f6e4cf', '#e3b9a4'], trim: '#efe6d6', doors: ['#2f5d50', '#7a2e2e', '#2c3e63', '#3b3b3b'], roof: 'flat', chimneys: true },
    bands: [{ ground: 'g', depth: 18, use: 'garden' }],
    lamps: true, trees: 'gardens',
    opposite: { kind: 'none', tints: [], awnings: [] },
    life: { walkers: 0.3, vehicle: null },
    views: { street: 'gardens', back: 'gardens' },
  },
  // The Roof Terrace: on the roof of the block's south wing, on the quay. South, over the
  // railing, the quay and the harbour far below; north, the yard down inside the block.
  roof: {
    id: 'roof', name: 'Rooftops', level: 'roof',
    storeys: 5, storeysVary: 1, baysPerBuilding: 4, buildingsPerBlock: 3, depth: 17,
    facade: { kind: 'brick', tints: ['#ffffff', '#f2d7b6', '#d9c8c0', '#f6e4cf', '#e3b9a4'], trim: '#efe6d6', doors: ['#2f5d50', '#7a2e2e', '#2c3e63', '#3b3b3b'], roof: 'flat', chimneys: true },
    bands: [
      { ground: 'p', depth: 3.5, use: 'pavement' },
      { ground: 'w', depth: 60, use: 'sea' },
    ],
    lamps: true, trees: 'none',
    opposite: { kind: 'none', tints: [], awnings: [] },
    life: { walkers: 0.8, vehicle: 'boat' },
    views: { street: 'sea', back: 'street' },
  },
  // A house's back garden in a town, at ground level: the neighbours' gardens either side over
  // the fence, a lane at the bottom, and the backs of the next row beyond theirs. The house
  // itself rises behind, two storeys and a roof. A place's own row sets its bays and facade.
  'town-gardens': {
    id: 'town-gardens', name: 'Town gardens', level: 'ground',
    storeys: 2, storeysVary: 0, baysPerBuilding: 2, buildingsPerBlock: 6, depth: 10,
    facade: { kind: 'brick', tints: ['#ffffff', '#f0d2b0', '#e6c2ae'], trim: '#f3ece0', doors: ['#4f6b3a', '#7a2e2e', '#2c3e63'], roof: 'slate', chimneys: true },
    bands: [
      { ground: 's', depth: 2.4, use: 'lane' },
      { ground: 'g', depth: 7, use: 'garden' },
    ],
    lamps: false, trees: 'gardens',
    opposite: { kind: 'terrace', tints: ['#ffffff', '#f0d2b0', '#e6c2ae'], awnings: [] },
    life: { walkers: 0.15, vehicle: null },
    views: { street: 'street', back: 'gardens' },
  },
  // A cottage or farmhouse garden: a hedge, a lane, and fields running off to the hills.
  'country-gardens': {
    id: 'country-gardens', name: 'Country gardens', level: 'ground',
    storeys: 2, storeysVary: 0, baysPerBuilding: 2, buildingsPerBlock: 1, depth: 10,
    facade: { kind: 'render', tints: ['#efe8d8', '#e4e2cf', '#f1e3cc', '#dfe3d6'], trim: '#f7f3ea', doors: ['#5b6f45', '#8a4b32', '#3c5566'], roof: 'tile', chimneys: true },
    bands: [
      { ground: 'e', depth: 3, use: 'lane' },
      { ground: 'f', depth: 12, use: 'field' },
      { ground: 'g', depth: 14, use: 'field' },
    ],
    lamps: false, trees: 'hedgerow',
    opposite: { kind: 'none', tints: [], awnings: [] },
    life: { walkers: 0.1, vehicle: 'tractor', sheep: true },
    views: { street: 'woods', back: 'woods' },
  },
  'willow-lane': {
    id: 'willow-lane', name: 'Beyond Willow Lane', level: 'lane',
    storeys: 2, storeysVary: 0, baysPerBuilding: 2, buildingsPerBlock: 1, depth: 8,
    facade: { kind: 'render', tints: ['#efe8d8', '#e4e2cf'], trim: '#f3ece0', doors: ['#4f6b3a'], roof: 'tile', chimneys: false },
    bands: [{ ground: 'p', depth: 2, use: 'pavement' }, { ground: 'c', depth: 3, use: 'road' }],
    lamps: false, trees: 'hedgerow', opposite: { kind: 'none', tints: [], awnings: [] },
    life: { walkers: 0, vehicle: null }, views: { street: 'woods', back: 'woods' },
  },
  'quay-market': {
    id: 'quay-market', name: 'Beyond Quay Market', level: 'lane',
    storeys: 2, storeysVary: 0, baysPerBuilding: 2, buildingsPerBlock: 1, depth: 8,
    facade: { kind: 'brick', tints: ['#e2b6a5', '#eed2ac'], trim: '#eee0c0', doors: ['#39515a'], roof: 'flat', chimneys: true },
    bands: [{ ground: 'p', depth: 2, use: 'pavement' }, { ground: 'c', depth: 3, use: 'road' }],
    laneSurround: { ground: 'p', waterfront: true },
    lamps: true, trees: 'none', opposite: { kind: 'none', tints: [], awnings: [] },
    life: { walkers: 0, vehicle: null }, views: { street: 'street', back: 'gardens' },
  },
  'stoa-promenade': {
    id: 'stoa-promenade', name: 'Beyond Stoa Promenade', level: 'lane',
    storeys: 2, storeysVary: 0, baysPerBuilding: 2, buildingsPerBlock: 1, depth: 8,
    facade: { kind: 'render', tints: ['#e3c8b5', '#c4d6cb'], trim: '#f4ead5', doors: ['#45776e'], roof: 'tile', chimneys: true },
    bands: [{ ground: 'p', depth: 2, use: 'pavement' }, { ground: 'c', depth: 3, use: 'road' }],
    laneSurround: { ground: 'a', waterfront: true },
    lamps: false, trees: 'hedgerow', opposite: { kind: 'none', tints: [], awnings: [] },
    life: { walkers: 0, vehicle: null }, views: { street: 'sea', back: 'gardens' },
  },
};

export const BACKDROP_LIST = Object.values(BACKDROPS);

/** The backdrop a place's homes look out on. */
export function placeBackdrop(place: string): BackdropDef {
  const settlement = Object.hasOwn(SETTLEMENT, place) ? SETTLEMENT[place] : undefined;
  return BACKDROPS[settlement?.backdrop ?? 'city-street'];
}

/** What a room looks out on, or null for none. A balcony's comes from its home's address;
 *  one with no address yet (a preview) gets the first bay of the starter block. */
export function backdropFor(shape: RoomShape, record?: { address?: Address } | null): { def: BackdropDef; address: Address } | null {
  if (!shape.backdrop) return null;
  if (shape.backdrop === 'home' || shape.backdrop === 'garden') {
    const address = record?.address ?? { place: STARTER_PLACE, building: 0, bay: 1 };
    const def = placeBackdrop(address.place);
    // A garden is at ground level behind its house, in the same row: the same buildings its
    // balcony looks out from at the front (storeys, depth, bays and facades), seen from the
    // back, with its own view beyond.
    if (shape.backdrop === 'garden') {
      const g = BACKDROPS[def.garden ?? 'town-gardens'];
      return { def: { ...g, storeys: def.storeys, storeysVary: def.storeysVary, depth: def.depth, baysPerBuilding: def.baysPerBuilding, buildingsPerBlock: def.buildingsPerBlock, facade: def.facade }, address };
    }
    // A back flat's balcony looks onto the inside of the block. In Pebble Court's own block
    // that's the Court itself, seen from a balcony up its wing: the Court's row, but a
    // balcony's backdrop (no `level`), so the room is a terrace, not a patch of ground.
    if (overlooksCourt(address)) return { def: { ...BACKDROPS.court, level: undefined }, address };
    return { def: address.side === 'back' && def.back ? BACKDROPS[def.back] : def, address };
  }
  // A shared place: its own row, at the address it stands at (the Court and the roof are in
  // Pebble Court's block).
  return { def: BACKDROPS[shape.backdrop], address: record?.address ?? { place: shape.id, building: 0, bay: 0 } };
}

/** What each outside side of a home shows through its windows: the view its place's
 *  backdrop has on that side (BackdropDef.views), from the shape's `faces`. Rooms that
 *  don't say what they face keep each window's own view. */
export function outlook(shape: RoomShape, address?: Address | null): Partial<Record<Side, WindowView>> {
  if (!shape.faces) return {};
  const def = placeBackdrop(address?.place ?? STARTER_PLACE);
  const out: Partial<Record<Side, WindowView>> = {};
  for (const [side, facing] of Object.entries(shape.faces) as [Side, AddressSide][]) out[side] = def.views[facing];
  return out;
}

// ---------------------------------------------------------------- addresses

/** Are this place's homes flats? The city's are, and so are the starter flats in Pebble
 *  Court's own block, where everyone lives before they choose a place. */
export function hasFlats(place: string): boolean {
  return place === STARTER_PLACE || (Object.hasOwn(SETTLEMENT, place) && SETTLEMENT[place].house === 'flat');
}

/** How many sides of its building a home in this place can face: two where homes are flats
 *  (either side of the corridor), one elsewhere. */
export function sidesIn(place: string): 1 | 2 {
  return hasFlats(place) ? 2 : 1;
}

/** A house's balcony (a terraced house's, off its upstairs) is on its first floor, over the
 *  ground floor: the same two-storey house its garden looks back at. */
export const HOUSE_BALCONY_STOREY = 1;

/** The floors a place's homes can be on: every storey of a block of flats but the ground
 *  floor, lowest first; a house only its upstairs. */
export function floorsIn(place: string): number[] {
  if (!hasFlats(place)) return [HOUSE_BALCONY_STOREY];
  return Array.from({ length: placeBackdrop(place).storeys - 1 }, (_, i) => i + 1);
}

/** The floor a home is on. A flat saved before flats had floors is on the second. */
export const floorOf = (a: Address) => a.floor ?? (hasFlats(a.place) ? BALCONY_STOREY : HOUSE_BALCONY_STOREY);

/** Addresses count along the street, a building at a time. Within a building, a floor at a
 *  time from the lowest, and on each floor the street bays, then (where flats have backs)
 *  the back bays. */
export function addressAt(place: string, index: number): Address {
  const bays = placeBackdrop(place).baysPerBuilding, sides = sidesIn(place), floors = floorsIn(place);
  const perFloor = bays * sides, per = perFloor * floors.length;
  const r = index % per, f = Math.floor(r / perFloor), s = r % perFloor;
  return {
    place, building: Math.floor(index / per), bay: s % bays,
    ...(s >= bays ? { side: 'back' as const } : {}),
    ...(hasFlats(place) ? { floor: floors[f] } : {}),
  };
}

export function addressIndex(a: Address): number {
  const bays = placeBackdrop(a.place).baysPerBuilding, sides = sidesIn(a.place), floors = floorsIn(a.place);
  const perFloor = bays * sides;
  const f = Math.max(0, floors.indexOf(floorOf(a)));
  return a.building * perFloor * floors.length + f * perFloor + (a.side === 'back' ? bays : 0) + a.bay;
}

/** The lowest address in `place` that none of `taken` holds. */
export function freeAddress(place: string, taken: Address[]): Address {
  const used = new Set(taken.filter((a) => a.place === place).map(addressIndex));
  let i = 0;
  while (used.has(i)) i++;
  return addressAt(place, i);
}

export const sameAddress = (a?: Address | null, b?: Address | null) =>
  !!a && !!b && a.place === b.place && a.building === b.building && a.bay === b.bay && (a.side ?? 'street') === (b.side ?? 'street') && floorOf(a) === floorOf(b);

/** A stable number for anything about a building: its colour, what's opposite, its height. */
export function buildingSeed(place: string, building: number): number {
  let h = 2166136261;
  for (const ch of `${place}#${building}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** A building's tint, from its place and number. Neighbours never share one. */
export function buildingTint(def: BackdropDef, place: string, building: number): string {
  const tints = def.facade.tints, n = tints.length;
  if (n < 2) return tints[0];
  // Each place steps through its colours by its own stride, never a whole turn, so the
  // street changes colour at every party wall and each place's pattern differs.
  const seed = buildingSeed(place, -1);
  const stride = 1 + (seed % (n - 1));
  const at = (b: number) => (((seed >>> 8) + b * stride) % n + n) % n;
  return tints[at(building)];
}

/** How many storeys a building has. Yours always has the backdrop's full count. */
export function buildingStoreys(def: BackdropDef, place: string, building: number, yours: number): number {
  if (building === yours || !def.storeysVary) return def.storeys;
  return def.storeys + (buildingSeed(place, building * 7 + 3) % (def.storeysVary + 1));
}

/** True when a side street opens just after this building. */
export function sideStreetAfter(def: BackdropDef, building: number): boolean {
  const n = def.buildingsPerBlock;
  return ((building % n) + n) % n === n - 1;
}

// ---------------------------------------------------------------- street life

/** How busy the street is (0–1 for walkers and for traffic), from the time of day
 *  (`day` 1 = full daylight) and the weather: night and rain thin the crowd, snow more so. */
export function streetLife(day: number, fx: Pick<WeatherFx, 'rain' | 'snow' | 'storm'>): { walkers: number; traffic: number } {
  const daytime = 0.12 + 0.88 * Math.min(1, Math.max(0, day));
  const weather = Math.max(0, 1 - 0.55 * Math.min(1, fx.rain) - 0.6 * Math.min(1, fx.snow) - 0.4 * fx.storm);
  return { walkers: daytime * weather, traffic: daytime * (0.6 + 0.4 * weather) };
}

// ---------------------------------------------------------------- how far it reaches

/** The narrowest and widest screens the backdrop has to fill (width / height). */
export const SCREEN_ASPECTS: [number, number] = [0.45, 2.4];

/** How far from the room's centre, along the ground, the street can show at the edge of the
 *  screen: the lowest zoom, the widest or tallest screen, and the pan pushed to its limit. */
export function backdropReach(aspects = SCREEN_ASPECTS, minZoom = BACKDROP_MIN_ZOOM): number {
  let reach = 0;
  for (const aspect of aspects) {
    const viewH = aspect < 1 ? (VIEW_HEIGHT * PORTRAIT_STRETCH) / aspect : VIEW_HEIGHT;
    const halfH = viewH / minZoom / 2, halfW = halfH * aspect;
    // A screen row `s` above the centre meets street-level ground this far back (or forward),
    // from the highest floor anyone lives on.
    const top = Math.max(BALCONY_STOREY, ...BACKDROP_LIST.filter((d) => !d.level).map((d) => d.storeys - 1));
    const ground = -top * STOREY_HEIGHT - 0.8;
    const back = Math.max(Math.abs((halfH - ground * Math.cos(ELEVATION)) / Math.sin(ELEVATION)), Math.abs((-halfH - ground * Math.cos(ELEVATION)) / Math.sin(ELEVATION)));
    reach = Math.max(reach, Math.hypot(halfW, back));
  }
  const top = Math.max(BALCONY_STOREY, ...BACKDROP_LIST.filter((d) => !d.level).map((d) => d.storeys - 1));
  return reach + panLimit(minZoom, true, top) * Math.SQRT2;
}

/** Half the size of the backdrop's ground: it has to reach past the edge of every view. */
export const BACKDROP_GROUND_HALF = 110;
