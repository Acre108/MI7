import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RoomLayout } from '../shared/types';

export const defaultLocationFolder = fileURLToPath(new URL('./data/location-layouts/', import.meta.url));

function layoutPath(folder: string, roomId: string) {
  if (!/^[a-z0-9]+(?:[-:][a-z0-9]+)*$/.test(roomId)) throw new Error('Invalid location ID');
  return join(folder, `${roomId.replaceAll(':', '--')}.json`);
}

export function readLocationLayout(folder: string, roomId: string): RoomLayout | undefined {
  try {
    return JSON.parse(readFileSync(layoutPath(folder, roomId), 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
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
