// Shared fixtures for the test files. Not a test file itself: `npm test` only runs
// tests/*.test.ts.

import assert from 'node:assert/strict';
import { randomLook } from '../shared/avatar';
import type { RoomLayout } from '../shared/types';
import type { UserData } from '../server/store';

export const emptyLayout = (): RoomLayout => ({ floor: 'oak-planks', wall: 'buttermilk-plaster', items: [], wallItems: [] });

/** A fresh player record with `tokens` pebbles and nothing else. */
export function testUser(tokens = 100, overrides: Partial<UserData> = {}): UserData {
  return {
    avatar: randomLook(0.5), tokens, inventory: {}, materials: [], collection: [], bonuses: [],
    apartmentId: 'apt', isNew: false, activity: {}, ...overrides,
  };
}

export function assertUniqueIds(kind: string, definitions: { id: string }[]) {
  const seen = new Set<string>();
  for (const { id } of definitions) {
    assert.ok(!seen.has(id), `Duplicate ${kind} ID: ${id}`);
    seen.add(id);
  }
}
