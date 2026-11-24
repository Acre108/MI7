import { findPath, positionAlong } from '../shared/pathfinding';
import { blockedTiles } from '../shared/placement';
import { PETS, type PlacedPet, type PetMotion, type Tile } from '../shared/pets';
import { isFloorTile } from '../shared/rooms';
import type { RoomShape, RoomLayout } from '../shared/types';

export function petObstacles(shape: RoomShape, layout: RoomLayout) {
  const blocked = blockedTiles(shape, layout);
  blocked.add(shape.door.x + ',' + shape.door.z);
  return blocked;
}

export class RoomPets {
  constructor(private random = Math.random) {}
  readonly motions = new Map<string, PetMotion>();
  private deadlines = new Map<string, number>();

  update(shape: RoomShape, layout: RoomLayout, now: number, edited: boolean, publish: (m: PetMotion) => void) {
    const homes = layout.pets ?? [];
    if (edited) for (const id of this.motions.keys()) {
      if (!homes.some(p => p.uid === id)) { this.motions.delete(id); this.deadlines.delete(id); }
    }
    if (!homes.length) return;
    const blocked = petObstacles(shape, layout);
    const clear = ([x,z]: Tile) => isFloorTile(shape,x,z) && !blocked.has(x + ',' + z);
    for (const home of homes) {
      const def = PETS.get(home.def);
      if (!def) continue;
      let motion = this.motions.get(home.uid);
      const pos = motion && positionAlong(motion.from, motion.path, def.speed, Math.max(0, now-motion.start));
      let tile: Tile = pos?.tile ?? [home.x, home.z];
      const invalid = !clear(tile) || (edited && motion && !pos?.done && !routeClear(motion, tile, clear));
      if (!motion || invalid) {
        if (!clear(tile)) {
          const vacant = nearestFloor(home, shape, clear);
          if (!vacant) { this.motions.delete(home.uid); continue; }
          tile = vacant;
        }
        motion = { uid: home.uid, def: home.def, from: tile, start: now, path: [], idle: 'sniff' };
      } else if (motion.path.length && pos?.done) {
        motion = { ...motion, from: tile, path: [], start: now, idle: def.idle[Math.floor(this.random() * def.idle.length)] };
      } else if (!motion.path.length && now >= (this.deadlines.get(home.uid) ?? 0)) {
        const roll = this.random();
        const rug = def.likedFurniture && layout.items.find(it => it.def === def.likedFurniture);
        let target: Tile = [home.x, home.z];
        if (rug && roll < .15) target = [rug.x, rug.z];
        if (roll >= .3) target = [
          tile[0] + Math.floor(this.random() * 7) - 3,
          tile[1] + Math.floor(this.random() * 7) - 3,
        ];
        const path = findPath(shape, blocked, tile, target);
        this.deadlines.set(home.uid, now+1000);
        if (!path?.length) continue;
        motion = { ...motion, from: tile, path, start: now };
      } else continue;
      this.motions.set(home.uid, motion);
      this.deadlines.set(home.uid, now + 2000 + this.random() * 3500);
      publish(motion);
    }
  }
}
function routeClear(motion: PetMotion, current: Tile, clear: (p: Tile) => boolean) {
  let [x,z] = current;
  const index = motion.path.findIndex(p => p[0]===x && p[1]===z);
  for (const next of motion.path.slice(index+1)) {
    if (!clear(next) || (next[0]!==x && next[1]!==z && (!clear([next[0],z]) || !clear([x,next[1]])))) return false;
    [x,z] = next;
  }
  return true;
}
function nearestFloor(home: PlacedPet, shape: RoomShape, clear: (p: Tile) => boolean): Tile | undefined {
  let best: Tile | undefined, distance = Infinity;
  for (let z=0; z<shape.depth; z++) for (let x=0; x<shape.width; x++) {
    const d = Math.abs(home.x-x)+Math.abs(home.z-z);
    if (d<distance && clear([x,z])) { best=[x,z]; distance=d; }
  }
  return best;
}
