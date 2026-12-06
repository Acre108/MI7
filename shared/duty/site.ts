import { HOUSES } from '../houses';
import { SETTLEMENT } from '../settlements';
import { blockedTiles } from '../placement';
import type { RoomShape, RoomLayout } from '../types';

export type Tile = [number, number];
export const flats = ['Flat 03', 'Flat 07'] as const;
export const people = ['June Foster', 'Paul Tate'] as const;
export const officers = ['Mara Bell', 'Idris Hall'] as const;
const flat = HOUSES.flat;
const bay = flat.shape.width;
const landing = 3;
const flatWidth = bay * flats.length;
const width = flatWidth + 5;
const depth = landing + flat.shape.depth;
const city = SETTLEMENT.marrowgate;
export const site: RoomShape = {
  id: 'braken-court', name: 'Braken Court', width, depth, capacity: 8, wallRows: 6, followPlayer: true,
  walls: [{ id: 'n', axis: 'x', x: 0, z: 0, length: width }, { id: 'w', axis: 'z', x: 0, z: 0, length: depth }],
  door: { wall: 'w', x: 0, z: 1, u: 1, to: 'out' },
  doors: [{ wall: 'n', x: 18, z: 0, u: 18, to: 'out' }], outside: ['n', 's'],
  partitions: [
    { id: 'landing', x: 0, z: landing, axis: 'x', length: width, doors: [...flats.map((_, i) => i * bay + flat.shape.door.u), 18] },
    { id: 'party-wall', x: bay, z: landing, axis: 'z', length: flat.shape.depth, doors: [] },
    { id: 'laundry-wall', x: flatWidth, z: landing, axis: 'z', length: flat.shape.depth, doors: [] },
    ...flats.flatMap((_, i) => flat.shape.partitions!.map(p => ({ ...p, id: i + '-' + p.id, x: p.x + i * bay, z: p.z + landing }))),
  ],
  areas: [...flats.flatMap((_, i) => flat.shape.areas!.map(a => ({ ...a, id: i + '-' + a.id, x: a.x + i * bay, z: a.z + landing }))),
    { id: 'laundry', name: 'Laundry', x: flatWidth, z: landing, w: 5, d: flat.shape.depth, floor: 'checker-lino' }],
};
export const layout: RoomLayout = {
  floor: city.floor, wall: city.wall, wallItems: [],
  items: [
    { uid: 'desk', def: 'games-table', x: 1, z: 0, rot: 0 },
    { uid: 'fern', def: 'potted-fern', x: 15, z: 0, rot: 0 },
    { uid: 'laundry-counter', def: 'kitchen-unit', x: 17, z: 8, rot: 0 },
    ...flats.flatMap((_, i) => flat.layout().items.map(it => ({
      ...it, uid: i + '-' + it.uid, parent: it.parent && i + '-' + it.parent,
      x: it.x + bay * i, z: it.z + landing,
    }))),
  ],
};
export const obstacles = blockedTiles(site, layout);
export const deskTile = (i: number): Tile => [2 + 2 * i, 1];
export const safeTile = (i: number): Tile => [2 + 2 * i, 2];
export const visitTile = (i: number): Tile => [i * bay + 6, landing + 4];
export const residentTile = (i: number): Tile => [i * bay + 7, landing + 4];
export function flatAt(x: number, z: number) {
  return z + 0.5 < landing || x + 0.5 >= flatWidth ? -1 : Math.floor((x + 0.5) / bay);
}
