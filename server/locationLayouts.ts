import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MATERIALS } from '../shared/catalogue';
import { checkFloor, checkWall } from '../shared/placement';
import type { RoomLayout, RoomShape } from '../shared/types';

export const defaultLocationFolder = fileURLToPath(new URL('./data/location-layouts/', import.meta.url));

function layoutPath(folder: string, roomId: string) {
  if (!/^[a-z0-9]+(?:[-:][a-z0-9]+)*$/.test(roomId)) throw new Error('Invalid location ID');
  return join(folder, `${roomId.replaceAll(':', '--')}.json`);
}

/** Missing files use the current defaults. Invalid overrides leave the last saved layout in use. */
export function readLocationLayout(folder: string, roomId: string, shape: RoomShape): RoomLayout | null | undefined {
  const path = layoutPath(folder, roomId);
  try {
    const layout = JSON.parse(readFileSync(path, 'utf8')) as RoomLayout;
    if (!layout || !Array.isArray(layout.items) || !Array.isArray(layout.wallItems)
      || MATERIALS[layout.floor]?.surface !== 'floor' || MATERIALS[layout.wall]?.surface !== 'wall') {
      throw new Error('Expected floor and wall materials and furniture lists');
    }
    const checked: RoomLayout = { floor: layout.floor, wall: layout.wall, items: [], wallItems: [] };
    const uids = new Set<string>();
    // Moving a piece onto a newer surface can leave the child first in save order.
    const floorItems = [...layout.items.filter(item => !item?.parent), ...layout.items.filter(item => item?.parent)];
    for (const item of floorItems) {
      if (!item || typeof item.uid !== 'string' || uids.has(item.uid) || !checkFloor(shape, checked, item).ok) {
        throw new Error('Invalid floor furniture');
      }
      uids.add(item.uid);
      checked.items.push(item);
    }
    for (const item of layout.wallItems) {
      if (!item || typeof item.uid !== 'string' || uids.has(item.uid) || !checkWall(shape, checked, item).ok) {
        throw new Error('Invalid wall furniture');
      }
      uids.add(item.uid);
      checked.wallItems.push(item);
    }
    return { ...checked, items: layout.items };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    console.error(`[location layout] Ignoring ${path}`, error);
    return null;
  }
}

export function writeLocationLayout(folder: string, roomId: string, layout: RoomLayout) {
  const path = layoutPath(folder, roomId);
  const temp = `${path}.${randomUUID()}.tmp`;
  mkdirSync(folder, { recursive: true });
  try {
    writeFileSync(temp, JSON.stringify(layout, null, 2) + '\n', { flag: 'wx' });
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
  return `server/data/location-layouts/${roomId.replaceAll(':', '--')}.json`;
}
