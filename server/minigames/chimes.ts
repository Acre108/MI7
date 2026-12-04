// Wind Chimes: listen to a tune, play it back, and it grows by a note each round.
// The server writes the tune, sets each round's deadline and checks every answer.

import { prizeGarments } from '../../shared/clothing';
import { CHIMES_GAME, chimesRoundSeconds } from '../../shared/minigames';
import type { Reward } from '../../shared/types';
import type { Requests } from '../../shared/protocol';
import { diminishing, grant } from '../economy';
import type { UserData } from '../store';
import { SessionStore, type GameHandler, type GameSession } from './sessions';

const R = CHIMES_GAME.rules;
/** Answers arriving this long after a round's deadline still count (network lag). */
const LAG_MS = 1500;
const WIN_BONUS = 20;

type PlayResult = Requests['chimes.play'][1];
type Payout = { how: 'wrong' | 'late' | 'early' | 'complete'; play?: Omit<PlayResult, 'reward'> };
type Save = (data: UserData) => void;

interface ChimesSession extends GameSession {
  tune: number[];
  /** Length of the longest tune played back correctly. */
  best: number;
  payout?: Payout;
}
const sessions = new SessionStore<ChimesSession>(CHIMES_GAME.id);

const note = () => Math.floor(Math.random() * R.chimes);
const deadline = (now: number, length: number) => now + chimesRoundSeconds(R, length) * 1000 + LAG_MS;

export function startChimes(userId: string, now = Date.now()) {
  const tune = Array.from({ length: R.startLength }, note);
  const s = sessions.start({ userId, tune, best: 0, startedAt: now, expiresAt: deadline(now, tune.length) });
  return { sessionId: s.id, tune: [...tune], roundSeconds: chimesRoundSeconds(R, tune.length), serverTime: now };
}

function settleChimes(data: UserData, s: ChimesSession, payout: Payout, save?: Save): Reward {
  // Keep the terminal result if the write fails, even if a round deadline passes before retry.
  const { how, play } = s.payout ??= payout;
  return sessions.settle(s, () => {
    const user = save ? structuredClone(data) : data;
    const mult = diminishing(user, `game:${CHIMES_GAME.id}`);
    let tokens = s.best * R.pebblesPerNote;
    const items: string[] = [];
    const won = s.best >= R.prizeLength;
    // The full tune also wins the game's garment prize (once; grant skips owned ones).
    const garments = s.best >= R[CHIMES_GAME.garmentRule]
      ? prizeGarments('minigame', CHIMES_GAME.id).map(g => g.id) : [];
    if (won) {
      tokens += WIN_BONUS;
      if (!user.collection.includes(CHIMES_GAME.prize)) items.push(CHIMES_GAME.prize);
    }
    const played = s.best ? `${s.best}-note tune played back` : 'No tunes played back';
    const label = how === 'complete' ? `Every chime in tune! ${played}`
      : won ? `Lovely ear! ${played}`
      : how === 'wrong' ? `A note out of place — ${played}`
      : how === 'late' ? `The wind dropped — ${played}`
      : `Finished early — ${played}`;
    const reward = grant(user, { tokens: tokens * mult, items, garments, label, multiplier: mult });
    if (save) {
      user.chimesReceipt = { sessionId: s.id, reward, ...(play ? { play: { ...play, reward } } : {}) };
      try { save(user); }
      catch (error) {
        console.error('[chimes payout]', error);
        throw new Error('Couldn’t save your reward. Try again.');
      }
    }
    return reward;
  });
}

export function playChimes(user: UserData, userId: string, sessionId: string, notes: unknown, now = Date.now(), save?: Save): PlayResult {
  const receipt = user.chimesReceipt;
  if (save && receipt?.sessionId === sessionId && receipt.play) return receipt.play;
  const s = sessions.live(sessionId, userId);
  const finish = (how: Payout['how'], play: Omit<PlayResult, 'reward'>): PlayResult =>
    ({ ...play, reward: settleChimes(user, s, { how, play }, save) });
  if (s.payout) {
    if (!s.payout.play) throw new Error('Finish this game to collect your reward');
    return finish(s.payout.how, s.payout.play);
  }
  const expected = [...s.tune];
  if (now > s.expiresAt) return finish('late', { correct: false, timedOut: true, expected, best: s.best, done: true });
  if (!Array.isArray(notes) || notes.length !== s.tune.length || !notes.every((n) => Number.isInteger(n) && n >= 0 && n < R.chimes)) {
    throw new Error('Play the whole tune');
  }
  if (!notes.every((n, i) => n === s.tune[i])) {
    return finish('wrong', { correct: false, expected, best: s.best, done: true });
  }
  s.best = s.tune.length;
  if (s.tune.length >= R.maxLength) return finish('complete', { correct: true, best: s.best, done: true });
  s.tune.push(note());
  s.expiresAt = deadline(now, s.tune.length);
  return { correct: true, best: s.best, done: false, tune: [...s.tune], roundSeconds: chimesRoundSeconds(R, s.tune.length) };
}

export function endChimes(user: UserData, userId: string, sessionId: string, save?: Save) {
  const receipt = user.chimesReceipt;
  if (save && receipt?.sessionId === sessionId) return { reward: receipt.reward };
  return { reward: settleChimes(user, sessions.live(sessionId, userId), { how: 'early' }, save) };
}

export const chimesHandlers: { [O in 'chimes.start' | 'chimes.play' | 'chimes.end']: GameHandler<O> } = {
  'chimes.start': (p, _params, now) => startChimes(p.userId, now),
  'chimes.play': (p, { sessionId, notes }, now) => playChimes(p.data, p.userId, String(sessionId), notes, now, p.save),
  'chimes.end': (p, { sessionId }) => endChimes(p.data, p.userId, String(sessionId), p.save),
};

export const chimesSessionCount = () => sessions.size;
