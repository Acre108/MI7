import * as THREE from 'three';
import { randomLook } from '../../../shared/avatar';
import { HATS, NECKWEAR, UMBRELLAS } from '../../../shared/clothing';
import { findPath, positionAlong } from '../../../shared/pathfinding';
import { blockedTiles } from '../../../shared/placement';
import { doorways, isFloorTile } from '../../../shared/rooms';
import { SHOP_BY_ROOM, SHOPKEEPER_TILE } from '../../../shared/shops';
import { VILLAGE_STREETS } from '../../../shared/village';
import type { RoomLayout, RoomShape } from '../../../shared/types';
import { AvatarModel } from './avatar';

export function passerbyLook() {
  const look = randomLook();
  if (Math.random() < 0.3) look.hat = HATS[Math.floor(Math.random() * HATS.length)].id;
  if (Math.random() < 0.4) look.neck = NECKWEAR[Math.floor(Math.random() * NECKWEAR.length)].id;
  look.umbrella = UMBRELLAS[Math.floor(Math.random() * UMBRELLAS.length)].id;
  return look;
}

const CROWDS: Record<string, number> = {
  'common-room': 2, court: 2, 'lantern-house': 3, rooftop: 2,
  ...Object.fromEntries(VILLAGE_STREETS.map(street => [street.shape.id, street.walkers])),
};
type Tile = [number, number];
interface Walker {
  model: AvatarModel;
  from: Tile;
  path: Tile[];
  elapsed: number;
  wait: number;
  speed: number;
}

/** Locally drawn visitors. They follow the room's walkable grid and never occupy a server slot. */
export class AmbientPeople {
  readonly group = new THREE.Group();
  private walkers: Walker[] = [];
  private keeper?: AvatarModel;
  get keeperHitbox() { return this.keeper?.hitbox; }
  private shape: RoomShape | undefined;
  private tiles: Tile[] = [];
  private blocked = new Set<string>();

  setRoom(shape: RoomShape, layout: RoomLayout) {
    for (const walker of this.walkers) walker.model.dispose();
    this.walkers = [];
    this.keeper?.dispose();
    this.keeper = undefined;
    this.shape = shape;
    const shop = SHOP_BY_ROOM.get(shape.id);
    if (shop) {
      const model = new AvatarModel(shop.keeper.look);
      model.root.position.set(SHOPKEEPER_TILE.x + .5, 0, SHOPKEEPER_TILE.z + .5);
      model.hitbox.userData.shopkeeper = shop.keeper.name;
      this.group.add(model.root);
      this.keeper = model;
    }
    const count = CROWDS[shape.id] ?? 0;
    if (!count) return;
    this.blocked = blockedTiles(shape, layout);
    const doors = new Set(doorways(shape).map(({ x, z }) => `${x},${z}`));
    this.tiles = [];
    for (let z = 0; z < shape.depth; z++) for (let x = 0; x < shape.width; x++) {
      const key = `${x},${z}`;
      if (isFloorTile(shape, x, z) && !this.blocked.has(key) && !doors.has(key)) this.tiles.push([x, z]);
    }
    const starts = [...this.tiles];
    for (let i = 0; i < count && starts.length; i++) {
      const [from] = starts.splice(Math.floor(Math.random() * starts.length), 1);
      const model = new AvatarModel(passerbyLook());
      model.root.position.set(from[0] + 0.5, 0, from[1] + 0.5);
      model.root.rotation.y = Math.random() * 2 * Math.PI;
      this.group.add(model.root);
      this.walkers.push({ model, from, path: [], elapsed: 0, wait: Math.random() * 4, speed: 0.8 + Math.random() * 0.45 });
    }
  }

  refreshStyle() {
    this.keeper?.rebuildAppearance();
    for (const { model } of this.walkers) model.rebuildAppearance();
  }

  update(dt: number, t: number, needsUmbrella: (x: number, z: number) => boolean) {
    this.keeper?.update(dt, t);
    for (const walker of this.walkers) {
      if (!walker.path.length && (walker.wait -= dt) <= 0) {
        walker.wait = 2 + Math.random() * 6;
        const [x, z] = walker.from;
        const destinations = this.tiles.filter(([tx, tz]) => {
          const distance = Math.max(Math.abs(tx - x), Math.abs(tz - z));
          return distance >= 2 && distance <= 8;
        });
        const to = destinations[Math.floor(Math.random() * destinations.length)];
        walker.path = (to && findPath(this.shape!, this.blocked, walker.from, to)) || [];
        walker.elapsed = 0;
      }
      walker.elapsed += dt * 1000;
      const position = positionAlong(walker.from, walker.path, walker.speed, walker.elapsed);
      walker.model.root.position.set(position.x + 0.5, 0, position.z + 0.5);
      if (position.heading !== null) walker.model.root.rotation.y = position.heading;
      if (position.done) { walker.from = position.tile; walker.path = []; }
      walker.model.walking = !position.done;
      walker.model.umbrellaWanted = needsUmbrella(position.tile[0], position.tile[1]);
      walker.model.update(dt, t);
    }
  }
}
