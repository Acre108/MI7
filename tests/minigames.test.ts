// Minigames: the shared listing, each game's server rules, and the session lifecycle
// they all follow (start, actions, completion, expiry, abandonment, pay once).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FURNITURE, FURNITURE_LIST } from '../shared/catalogue';
import { prizeGarments, prizeSource } from '../shared/clothing';
import { CHIMES_GAME, MINIGAMES, minigameCard, chimesRoundSeconds } from '../shared/minigames';
import { Game } from '../server/game';
import { BOARD_GAMES } from '../shared/commonRoom';
import { GAME_OPS, releasePlayer, sweepSessions } from '../server/minigames';
import { chimesSessionCount, endChimes, playChimes, startChimes } from '../server/minigames/chimes';
import { endMemory, flipMemory, MEMORY, memorySessionCount, startMemory } from '../server/minigames/memory';
import { EXPIRY_GRACE_MS } from '../server/minigames/sessions';
import { Store } from '../server/store';
import { assertUniqueIds, signIn, testUser as user } from './helpers';

const C = CHIMES_GAME.rules;

test('every listed game has a prize, server handlers, and a Play card written from its rules', () => {
  assertUniqueIds('minigame', MINIGAMES);
  for (const g of MINIGAMES) {
    const prize = FURNITURE[g.prize];
    assert.ok(prize, `${g.id}: unknown prize ${g.prize}`);
    assert.equal(prize.price, null, `${g.id}: the prize can't be bought`);
    assert.deepEqual([prize.source?.type, prize.source?.id], ['minigame', g.id], `${g.id}: the prize says it comes from this game`);
    const threshold = String(g.rules[g.winRule]);
    assert.ok(prize.source!.label.includes(threshold), `${g.id}: the prize label quotes the winning threshold (${threshold})`);
    assert.ok(minigameCard(g).howTo.includes(threshold), `${g.id}: the card quotes the winning threshold`);
    // Changing the rule changes the instructions.
    assert.ok(g.card({ ...g.rules, [g.winRule]: 97 }, prize.name).howTo.includes('97'), `${g.id}: the card follows the rule`);
    for (const m of g.milestones ?? []) {
      const keepsake = FURNITURE[m.prize];
      assert.ok(keepsake, `${g.id}: unknown milestone prize ${m.prize}`);
      assert.equal(keepsake.price, null, `${m.prize}: can't be bought`);
      assert.deepEqual([keepsake.source?.type, keepsake.source?.id], ['minigame', g.id], `${m.prize}: says it comes from this game`);
      assert.ok(keepsake.source!.label.includes(String(m.wins)), `${m.prize}: its label quotes its milestone (${m.wins})`);
      assert.ok(m.wins > Number(g.rules[g.winRule]), `${m.prize}: a milestone comes after the first prize`);
      assert.ok(minigameCard(g).howTo.includes(String(m.wins)), `${g.id}: the card mentions the ${m.wins}-win keepsake`);
    }
    for (const m of g.guessMilestones ?? []) {
      const keepsake = FURNITURE[m.prize];
      assert.equal(keepsake.price, null, `${m.prize}: can't be bought`);
      assert.deepEqual([keepsake.source?.type, keepsake.source?.id], ['minigame', g.id]);
      assert.ok(keepsake.source!.label.includes(`Make ${m.guesses} correct graveyard guesses`));
      assert.ok(minigameCard(g).howTo.includes(String(m.guesses)));
    }
    if (!(BOARD_GAMES as readonly string[]).includes(g.id) && g.id !== 'werewolf') {
      for (const action of ['start', 'end']) assert.ok(GAME_OPS.includes(`${g.id}.${action}` as never), `${g.id}: no ${action} handler`);
    }
  }
  for (const op of GAME_OPS) assert.ok(MINIGAMES.some((g) => op.startsWith(`${g.id}.`)), `${op}: handler for a game that isn't listed`);
  for (const d of FURNITURE_LIST) {
    if (d.source?.type === 'minigame') assert.ok(MINIGAMES.some(g => g.id === d.source!.id &&
      (g.prize === d.id || g.milestones?.some(m => m.prize === d.id) || g.guessMilestones?.some(m => m.prize === d.id))),
    `${d.id}: not any game's prize`);
  }
});

// ---------------------------------------------------------------- Tide Pool Pairs

test('memory game: server deals the cards and pays out on completion', () => {
  const u = user(0);
  const s = startMemory('u2');
  // Learn every face by flipping cards in pairs (each pair counts as a move).
  const faces: number[] = [];
  let result: ReturnType<typeof flipMemory> | undefined;
  for (let i = 0; i < s.cards; i += 2) {
    faces[i] = flipMemory(u, 'u2', s.sessionId, i).face;
    const b = flipMemory(u, 'u2', s.sessionId, i + 1);
    faces[i + 1] = b.face;
    if (b.done) { result = b; break; }
  }
  assert.equal(faces.filter((f) => f !== undefined).length, s.cards);
  // Now match the remaining pairs.
  const byFace = new Map<number, number[]>();
  faces.forEach((f, i) => byFace.set(f, [...(byFace.get(f) ?? []), i]));
  for (const [, [i, j]] of byFace) {
    try {
      flipMemory(u, 'u2', s.sessionId, i);
      const r = flipMemory(u, 'u2', s.sessionId, j);
      if (r.done) result = r;
    } catch { /* pair already matched in the first sweep */ }
  }
  assert.ok(result?.reward, 'finishing pays out');
  assert.equal(result.newBest, true);
  assert.equal(result.bestMoves, result.moves);
  assert.equal(u.memoryBest, result.moves);
  assert.ok(u.tokens > 0);
  // Finishing twice pays once.
  const paid = u.tokens;
  assert.throws(() => flipMemory(u, 'u2', s.sessionId, 0), /finished/);
  assert.throws(() => endMemory(u, 'u2', s.sessionId), /finished/);
  assert.equal(u.tokens, paid);
});

test('memory game: a flip after the time limit settles the game instead', () => {
  const u = user(0);
  const s = startMemory('late', 0);
  const res = flipMemory(u, 'late', s.sessionId, 0, MEMORY.timeLimit * 1000 + 5000);
  assert.ok(res.done && res.reward && /tide came in/.test(res.reward.label));
  assert.equal(u.memoryBest, undefined);
});

// ---------------------------------------------------------------- Wind Chimes

/** Play Wind Chimes perfectly from `now`, one second per round, until it ends. */
function playPerfectly(u: ReturnType<typeof user>, id: string, now = 0) {
  const s = startChimes(id, now);
  assert.equal(s.tune.length, C.startLength);
  let tune = s.tune;
  let res;
  do {
    now += 1000;
    res = playChimes(u, id, s.sessionId, tune, now);
    assert.ok(res.correct);
    if (!res.done) {
      assert.equal(res.tune!.length, tune.length + 1, 'the tune grows by one note');
      assert.deepEqual(res.tune!.slice(0, tune.length), tune, 'and keeps the notes so far');
      tune = res.tune!;
    }
  } while (!res.done);
  return { s, res };
}

test('Wind Chimes: a perfect run plays every round, pays by tune length, and wins the prize once', () => {
  const u = user(0);
  const { s, res } = playPerfectly(u, 'chimer');
  assert.equal(res.best, C.maxLength);
  assert.deepEqual(res.reward!.items, [CHIMES_GAME.prize]);
  assert.ok(u.tokens >= C.maxLength * C.pebblesPerNote);
  // Finishing twice pays once.
  const paid = u.tokens;
  assert.throws(() => endChimes(u, 'chimer', s.sessionId), /finished/);
  assert.equal(u.tokens, paid);
  // A second perfect run pays pebbles but not the prize again.
  assert.deepEqual(playPerfectly(u, 'chimer').res.reward!.items, []);
});

test('minigame garment prizes: the label and card quote the rule, and only reaching it wins', () => {
  for (const g of MINIGAMES) {
    const garments = prizeGarments('minigame', g.id);
    if (!g.garmentRule) { assert.deepEqual(garments, [], `${g.id}: a garment prize needs a garmentRule`); continue; }
    assert.ok(garments.length, `${g.id}: garmentRule but no garment names this game`);
    const threshold = String(g.rules[g.garmentRule]);
    for (const w of garments) assert.ok(prizeSource(w)!.label.includes(threshold), `${w.id}: the label quotes ${g.garmentRule} (${threshold})`);
    assert.ok(minigameCard(g).howTo.includes(threshold), `${g.id}: the card quotes the garment threshold`);
  }
  // Wind Chimes: the full tune wins the umbrella; stopping at the furniture prize doesn't.
  const umbrella = prizeGarments('minigame', CHIMES_GAME.id).map(w => w.id);
  const u = user(0);
  assert.deepEqual(playPerfectly(u, 'brolly').res.reward!.garments, umbrella, 'a full tune wins the umbrella');
  assert.deepEqual(playPerfectly(u, 'brolly').res.reward!.garments, [], 'only once');
  const short = user(0);
  const s = startChimes('short', 0);
  let tune = s.tune, now = 0;
  while (tune.length < C.prizeLength + 1) { now += 1000; tune = playChimes(short, 'short', s.sessionId, tune, now).tune!; }
  const res = endChimes(short, 'short', s.sessionId);
  assert.deepEqual(res.reward!.items, [CHIMES_GAME.prize], 'the furniture prize is won');
  assert.deepEqual(res.reward!.garments, [], 'but not the umbrella, short of the full tune');
});

test('Wind Chimes: a wrong note or a late answer ends the game, paying for the best tune so far', () => {
  const u = user(0);
  const s = startChimes('wrong', 0);
  const first = playChimes(u, 'wrong', s.sessionId, s.tune, 1000);
  const wrongTune = first.tune!.map((n, i) => (i === 0 ? (n + 1) % C.chimes : n));
  const res = playChimes(u, 'wrong', s.sessionId, wrongTune, 2000);
  assert.ok(!res.correct && res.done);
  assert.deepEqual(res.expected, first.tune, 'the player is shown the right tune');
  assert.equal(res.best, C.startLength);
  assert.equal(u.tokens, C.startLength * C.pebblesPerNote);
  assert.deepEqual(res.reward!.items, [], 'no prize short of the winning length');

  const late = startChimes('late', 0);
  const tooLate = chimesRoundSeconds(C, late.tune.length) * 1000 + 5000;
  const lateRes = playChimes(user(0), 'late', late.sessionId, late.tune, tooLate);
  assert.ok(lateRes.timedOut && lateRes.done && !lateRes.correct);

  const half = startChimes('half', 0);
  assert.throws(() => playChimes(user(0), 'half', half.sessionId, half.tune.slice(1), 500), /whole tune/, 'answers must be the whole tune');
  assert.throws(() => playChimes(user(0), 'half', half.sessionId, half.tune.map(() => 99), 500), /whole tune/, 'and only real chimes');
});

// ---------------------------------------------------------------- session lifecycle

test('sessions: starting again abandons the old one, and expired sessions are released unpaid', () => {
  sweepSessions(Infinity); // start from no games in progress, whatever earlier tests left
  const u = user(0);
  const a = startChimes('restless', 0);
  const b = startChimes('restless', 0);
  assert.throws(() => endChimes(u, 'restless', a.sessionId), /finished/, 'the first game was abandoned');
  assert.equal(u.tokens, 0, 'abandoning pays nothing');

  // Nobody answers round one: the sweep releases it after its deadline plus grace, and not before.
  const deadline = chimesRoundSeconds(C, b.tune.length) * 1000 + 1500;
  assert.equal(chimesSessionCount(), 1);
  sweepSessions(deadline + EXPIRY_GRACE_MS - 1);
  assert.equal(chimesSessionCount(), 1, 'still waiting within the grace period');
  sweepSessions(deadline + EXPIRY_GRACE_MS + 1);
  assert.equal(chimesSessionCount(), 0, 'released once the grace period is over');
  assert.throws(() => playChimes(u, 'restless', b.sessionId, b.tune, deadline + EXPIRY_GRACE_MS + 2), /finished/);
  assert.equal(u.tokens, 0, 'expiry pays nothing');

  // The same sweep covers every game.
  const m = startMemory('quiet', 0);
  sweepSessions(MEMORY.timeLimit * 1000 + 2000 + EXPIRY_GRACE_MS + 1);
  assert.throws(() => endMemory(u, 'quiet', m.sessionId), /finished/);

  // Disconnecting abandons all of a player's games.
  const m2 = startMemory('gone'), c2 = startChimes('gone');
  releasePlayer('gone');
  assert.throws(() => endMemory(u, 'gone', m2.sessionId), /finished/);
  assert.throws(() => endChimes(u, 'gone', c2.sessionId), /finished/);
  assert.equal(memorySessionCount() + chimesSessionCount(), 0, 'nothing left in progress');
});

test('the server composes every game: requests work, rewards persist, and a disconnect abandons play', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const previousBest = MEMORY.perfectMoves + 1;
    const { client: c, ws } = signIn(game, store, 'p', user(0, { memoryBest: previousBest }));
    const h = game.handlers;
    // The original memory messages still work for older clients.
    const mem = await h['memory.start'](c, {});
    assert.equal(mem.cards, MEMORY.pairs * 2);
    assert.equal(mem.bestMoves, previousBest);
    const chimes = await h['chimes.start'](c, {});
    await h['chimes.play'](c, { sessionId: chimes.sessionId, notes: chimes.tune });
    const { reward } = await h['chimes.end'](c, { sessionId: chimes.sessionId });
    assert.equal(reward.tokens, C.startLength * C.pebblesPerNote);
    assert.equal(store.userById('p')!.data.tokens, reward.tokens, 'the reward was saved');
    assert.deepEqual(await h['chimes.end'](c, { sessionId: chimes.sessionId }), { reward }, 'a retry returns the same receipt');
    assert.equal(store.userById('p')!.data.tokens, reward.tokens, 'and only paid once');
    ws.emit('close');
    await assert.rejects(async () => h['memory.end'](c, { sessionId: mem.sessionId }), /finished/, 'disconnecting abandoned the memory game');
  } finally { game.stop(); store.db.close(); }
});

test('failed chimes payout can be retried and its receipt survives reconnect', async t => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const { client, ws } = signIn(game, store, 'chimer', user(0));
    const h = game.handlers;
    const start = await h['chimes.start'](client, {});
    const end = { sessionId: start.sessionId };
    await h['chimes.play'](client, { ...end, notes: start.tune });
    const failure = t.mock.method(store, 'saveUserData', () => { throw new Error('Temporary write failure'); });
    await assert.rejects(async () => h['chimes.end'](client, end), /save your reward/);
    assert.equal(client.user.data.tokens, 0);
    assert.equal(store.userById('chimer')!.data.tokens, 0);
    failure.mock.restore();
    const result = await h['chimes.end'](client, end);
    assert.equal(result.reward.tokens, C.startLength * C.pebblesPerNote);
    ws.emit('close');
    const returning = signIn(game, store, 'chimer').client;
    assert.deepEqual(await h['chimes.end'](returning, end), result);
    assert.equal(store.userById('chimer')!.data.tokens, result.reward.tokens);
  } finally { game.stop(); store.db.close(); }
});
