// Shared fixtures for the test files. Not a test file itself: `npm test` only runs
// tests/*.test.ts.

import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import type { WebSocket } from 'ws';
import { randomLook } from '../shared/avatar';
import type { Op, Params, Result, ServerEvent, ServerMessage } from '../shared/protocol';
import type { AvatarLook, RoomLayout, RoomRecord } from '../shared/types';
import type { Game } from '../server/game';
import type { Store, UserData } from '../server/store';

export const emptyLayout = (): RoomLayout => ({ floor: 'oak-planks', wall: 'buttermilk-plaster', items: [], wallItems: [] });

/** A fresh player record with `tokens` pebbles and nothing else. */
export function testUser(tokens = 100, overrides: Partial<UserData> = {}): UserData {
  return {
    avatar: randomLook(0.5), tokens, inventory: {}, materials: [], collection: [], bonuses: [],
    apartmentId: 'apt', isNew: false, activity: {}, ...overrides,
  };
}

/** Save a player whose id doubles as their username. */
export function addPlayer(store: Store, id: string, data: UserData = testUser()) {
  store.createUser({ id, username: id, passHash: '', salt: '', createdAt: 0, data });
  return store.userById(id)!;
}

/** Connect a saved player to the game over a fake socket. Pass `data` to save them first.
 *  `sent` collects every event the server sends them; `ws.emit('close')` disconnects. */
export function signIn(game: Game, store: Store, id: string, data?: UserData) {
  if (data) addPlayer(store, id, data);
  const sent: ServerEvent[] = [];
  const ws = Object.assign(new EventEmitter(), { OPEN: 1, readyState: 1, send(s: string) {
    const message = JSON.parse(s);
    const count = sent.push(message);
    if (message.t === 'res') ws.emit('response', message);
    return count;
  }, close: () => {} });
  game.connect(ws as unknown as WebSocket, store.userById(id)!);
  return { client: game.clients.get(id)!, sent, ws };
}

export function requests({ ws }: ReturnType<typeof signIn>) {
  let id = 0;
  return <O extends Op>(op: O, p: Params<O>): Promise<Result<O>> => {
    const requestId = ++id;
    return new Promise((resolve, reject) => {
      const receive = (message: Extract<ServerMessage, { t: 'res' }>) => {
        if (message.id !== requestId) return;
        ws.off('response', receive);
        if (message.ok) resolve(message.data as Result<O>);
        else reject(new Error(message.error));
      };
      ws.on('response', receive);
      ws.emit('message', JSON.stringify({ id: requestId, op, p }));
    });
  };
}

/** Sit through the movement request and advance the walk to its destination. */
export async function sitAtBoard(game: Game, roomId: string, userId: string, request: ReturnType<typeof requests>, [x, z]: [number, number]) {
  await request('move', { x, z, sit: true });
  game.rooms.get(roomId)!.occupants.get(userId)!.start = 0;
}

/** A real save written by the code from before the content expansion (commit e797582): one
 *  player who bought everything, furnished their flat, won every trivia quiz and took every
 *  personality quiz, plus one avatar for each old style and colour choice. */
export interface LegacySave { user: UserData; room: RoomRecord; looks: AvatarLook[] }
export const legacySave = (): LegacySave => JSON.parse(readFileSync(new URL('./fixtures/pre-expansion-save.json', import.meta.url), 'utf8'));

export function assertUniqueIds(kind: string, definitions: readonly { id: string }[]) {
  const seen = new Set<string>();
  for (const { id } of definitions) {
    assert.ok(!seen.has(id), `Duplicate ${kind} ID: ${id}`);
    seen.add(id);
  }
}
