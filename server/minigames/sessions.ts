// The lifecycle every minigame session follows.
//
//  start ─→ live ─┬─ completion (won, lost, timed out, or "finish early") ─→ settled: paid once
//                 ├─ expiry: no action by `expiresAt` + grace ─→ released by the sweep, unpaid
//                 └─ abandonment: the player starts again or disconnects ─→ released, unpaid
//
// A session is retired after its synchronous payout succeeds.

import { randomUUID } from 'node:crypto';
import type { Requests } from '../../shared/protocol';
import type { Reward } from '../../shared/types';
import type { UserData } from '../store';

/** How long past its deadline a session waits for the player's last message before the sweep releases it. */
export const EXPIRY_GRACE_MS = 30_000;

export interface GameSession {
  id: string;
  userId: string;
  startedAt: number;
  /** When the game is over if nothing happens (the time limit, or the current round's deadline). */
  expiresAt: number;
  done: boolean;
}

/** The player a minigame handler acts for. `save` persists their data and pushes their profile. */
export interface Player {
  userId: string;
  data: UserData;
  save(data?: UserData): void;
}

export type GameHandler<O extends keyof Requests> = (player: Player, params: Requests[O][0], now?: number) => Requests[O][1];

const stores: SessionStore<GameSession>[] = [];

export class SessionStore<S extends GameSession> {
  private sessions = new Map<string, S>();

  constructor(readonly gameId: string) {
    stores.push(this as unknown as SessionStore<GameSession>);
  }

  /** Begin a session. The player's previous session of this game, if any, is abandoned unpaid. */
  start(fields: Omit<S, 'id' | 'done'>): S {
    this.releaseUser(fields.userId);
    const s = { ...fields, id: randomUUID(), done: false } as S;
    this.sessions.set(s.id, s);
    return s;
  }

  /** The player's live session, or an error if it has finished, expired away or isn't theirs. */
  live(sessionId: string, userId: string): S {
    const s = this.sessions.get(sessionId);
    if (!s || s.userId !== userId || s.done) throw new Error('That game has finished');
    return s;
  }

  /** Finish a session and pay out exactly once. */
  settle(s: S, pay: () => Reward): Reward {
    if (s.done) throw new Error('That game has finished');
    const reward = pay();
    s.done = true;
    this.sessions.delete(s.id);
    return reward;
  }

  /** Release sessions whose deadline (plus grace) has passed without a word from the player. */
  sweep(now: number): number {
    let released = 0;
    for (const [id, s] of this.sessions) {
      if (now > s.expiresAt + EXPIRY_GRACE_MS) { this.sessions.delete(id); released++; }
    }
    return released;
  }

  releaseUser(userId: string) {
    for (const [id, s] of this.sessions) if (s.userId === userId) this.sessions.delete(id);
  }

  get size() { return this.sessions.size; }
}

/** Run by the server's once-a-second tick. */
export function sweepSessions(now: number): number {
  return stores.reduce((n, store) => n + store.sweep(now), 0);
}

/** A player disconnected: abandon all their games. */
export function releasePlayer(userId: string) {
  for (const store of stores) store.releaseUser(userId);
}

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
