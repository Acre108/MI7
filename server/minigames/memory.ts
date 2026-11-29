// Tide Pool Pairs: match pairs of shells against the clock. The server deals the
// cards and reveals faces one flip at a time, so the layout can't be read early.

import { MEMORY_GAME } from '../../shared/minigames';
import type { Reward } from '../../shared/types';
import type { Result } from '../../shared/protocol';
import { diminishing, grant } from '../economy';
import type { UserData } from '../store';
import { SessionStore, shuffle, type GameHandler, type GameSession } from './sessions';

const R = MEMORY_GAME.rules;
/** Kept for older imports: the rules plus the prize. */
export const MEMORY = { ...R, exclusive: MEMORY_GAME.prize };
/** Flips arriving this long after the time limit still count (network lag). */
const LAG_MS = 2000;

interface MemorySession extends GameSession {
  faces: number[]; matched: boolean[]; first: number | null; moves: number; pairs: number;
}
const sessions = new SessionStore<MemorySession>(MEMORY_GAME.id);

export function startMemory(userId: string, now = Date.now()) {
  const faces = shuffle([...Array(R.pairs).keys()].flatMap((f) => [f, f]));
  const s = sessions.start({
    userId, faces, matched: faces.map(() => false), first: null, moves: 0, pairs: 0,
    startedAt: now, expiresAt: now + R.timeLimit * 1000 + LAG_MS,
  });
  return { sessionId: s.id, cards: faces.length, cols: R.cols, timeLimit: R.timeLimit, serverTime: now };
}

function memoryReward(user: UserData, s: MemorySession, now: number): Reward {
  return sessions.settle(s, () => {
    const mult = diminishing(user, `game:${MEMORY_GAME.id}`);
    if (s.pairs < R.pairs) {
      const timedOut = (now - s.startedAt) / 1000 >= R.timeLimit;
      const found = `${s.pairs} pair${s.pairs === 1 ? '' : 's'} found`;
      return grant(user, { tokens: s.pairs * 3 * mult, label: timedOut ? `The tide came in — ${found}` : `Finished early — ${found}`, multiplier: mult });
    }
    const remaining = Math.max(0, R.timeLimit - (now - s.startedAt) / 1000);
    let tokens = 30 + Math.floor(remaining / 6);
    const items: string[] = [];
    let label = `Cleared in ${s.moves} moves`;
    if (s.moves <= R.perfectMoves) {
      tokens += 30;
      label = `Sharp eyes! ${s.moves} moves`;
      if (!user.collection.includes(MEMORY_GAME.prize)) items.push(MEMORY_GAME.prize);
    } else if (s.moves <= R.perfectMoves + 4) tokens += 20;
    else if (s.moves <= R.perfectMoves + 10) tokens += 10;
    return grant(user, { tokens: tokens * mult, items, label, multiplier: mult });
  });
}

export function flipMemory(user: UserData, userId: string, sessionId: string, index: number, now = Date.now()): Result<'memory.flip'> {
  const s = sessions.live(sessionId, userId);
  if (!Number.isInteger(index) || index < 0 || index >= s.faces.length) throw new Error('No card there');
  if (now > s.expiresAt) {
    // Time is up: the flip settles the game instead.
    return { index, face: s.faces[index], moves: s.moves, pairs: s.pairs, done: true, reward: memoryReward(user, s, now) };
  }
  if (s.matched[index] || s.first === index) throw new Error('Pick another card');
  const face = s.faces[index];
  if (s.first === null) {
    s.first = index;
    return { index, face, moves: s.moves, pairs: s.pairs, done: false };
  }
  const other = s.first;
  s.first = null;
  s.moves++;
  const match = s.faces[other] === face;
  if (match) { s.matched[other] = s.matched[index] = true; s.pairs++; }
  const done = s.pairs === R.pairs;
  const newBest = done && (user.memoryBest === undefined || s.moves < user.memoryBest);
  if (newBest) user.memoryBest = s.moves;
  return {
    index, face, pair: { other, otherFace: s.faces[other], match }, moves: s.moves, pairs: s.pairs, done,
    reward: done ? memoryReward(user, s, now) : undefined,
    ...(done ? { bestMoves: user.memoryBest, newBest } : {}),
  };
}

export function endMemory(user: UserData, userId: string, sessionId: string, now = Date.now()) {
  return { reward: memoryReward(user, sessions.live(sessionId, userId), now) };
}

export const memoryHandlers: { [O in 'memory.start' | 'memory.flip' | 'memory.end']: GameHandler<O> } = {
  'memory.start': (p, _params, now) => ({ ...startMemory(p.userId, now), bestMoves: p.data.memoryBest }),
  'memory.flip': (p, { sessionId, index }, now) => {
    const res = flipMemory(p.data, p.userId, String(sessionId), Number(index), now);
    if (res.done) p.save();
    return res;
  },
  'memory.end': (p, { sessionId }, now) => {
    const res = endMemory(p.data, p.userId, String(sessionId), now);
    p.save();
    return res;
  },
};

/** For tests: how many games are in progress. */
export const memorySessionCount = () => sessions.size;
