// Werewolf: the rules engine (shared/werewolf.ts), the server's hall and the post.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  castVote, channelsFor, dealRoles, giveOrder, newGame, NOBODY, presence, roleCounts, ROLES, startGame, tickGame, viewFor,
  WEREWOLF_MAX_PLAYERS, WEREWOLF_MIN_PLAYERS, WEREWOLF_PRIZE, WEREWOLF_RECONNECT_SECONDS, WEREWOLF_TIMINGS, winners, joinGame,
  WEREWOLF_MILESTONES, werewolfPrizes, type RoleId, type WerewolfGame,
} from '../shared/werewolf';
import { letterLines } from '../shared/post';
import { Game } from '../server/game';
import { WerewolfHall, type HallHooks } from '../server/werewolf';
import { Store } from '../server/store';
import { addPlayer, requests, signIn, testUser } from './helpers';

/** A repeatable rng. */
function seeded(seed = 1) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}
const T0 = Date.UTC(2026, 10, 1, 12, 0);
const HOUR = 3_600_000;

test('a failed dusk write leaves the live turn available for retry', t => {
  const store = new Store(':memory:');
  t.after(() => store.db.close());
  const hall = new WerewolfHall(store, hooks(), seeded(), T0);
  const game = hall.host({ roomId: 'court', roomName: 'the Court', host: { id: 'a', name: 'A' }, speed: 'slow' }, T0);
  for (const id of ['b', 'c', 'd', 'e', 'f']) hall.join(game.id, { id, name: id }, T0);
  hall.start(game.id, 'a', T0);
  const dusk = game.deadline!;
  const before = structuredClone(game);
  const failed = t.mock.method(hall.post, 'insert', () => { throw new Error('Temporary write failure'); });
  assert.throws(() => hall.tick(dusk), /Temporary write failure/);
  assert.deepEqual(hall.get(game.id), before);
  assert.equal(hall.post.list('a').length, 1);
  failed.mock.restore();
  hall.tick(dusk + 1);
  hall.tick(dusk + 2);
  assert.equal(hall.get(game.id)!.day, 2);
  assert.equal(hall.post.list('a').length, 2);
});

test('Werewolf messages respect a block once the game is over', t => {
  const store = new Store(':memory:');
  t.after(() => store.db.close());
  const hall = new WerewolfHall(store, hooks(), seeded(), T0);
  const host = { id: 'a', name: 'A' }, guest = { id: 'b', name: 'B' };
  const game = hall.host({ roomId: 'court', roomName: 'the Court', host, speed: 'slow' }, T0);
  hall.join(game.id, guest, T0);
  hall.say(game.id, guest, 'village', 'Hello', T0);
  store.block(host.id, guest.id);
  assert.equal(hall.messages(game.id, host.id, 'village').length, 1);
  hall.end(game.id, host.id);
  hall.say(game.id, guest, 'village', 'Good game', T0);
  hall.say(game.id, host, 'village', 'Thanks', T0);
  assert.deepEqual(hall.messages(game.id, host.id, 'village').map(message => message.text), ['Thanks']);
  assert.deepEqual(hall.messages(game.id, guest.id, 'village').map(message => message.text), ['Hello', 'Good game']);
});

/** A started game with these roles, in order: players p0, p1, … */
function started(roles: RoleId[], speed: 'evening' | 'slow' = 'slow', revealRoles = true): WerewolfGame {
  const game = newGame({ id: 'g', roomId: 'room', roomName: 'the Court', host: { id: 'p0', name: 'P0' }, speed, revealRoles, duskMinute: 21 * 60 }, T0);
  for (let i = 1; i < roles.length; i++) joinGame(game, { id: `p${i}`, name: `P${i}` }, T0);
  startGame(game, 'p0', T0, seeded());
  game.players.forEach((p, i) => { p.role = roles[i]; });
  return game;
}
const alive = (game: WerewolfGame) => game.players.filter(p => p.alive).map(p => p.id);

test('the deal follows the role rules for every size of game', () => {
  for (let n = WEREWOLF_MIN_PLAYERS; n <= WEREWOLF_MAX_PLAYERS; n++) {
    const counts = roleCounts(n);
    assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), n);
    assert.equal(counts.wolf, ROLES.wolf.count(n));
    assert.ok(counts.wolf >= 1 && counts.wolf * 2 < n, `${n}: wolves are a minority`);
    const dealt = Object.values(dealRoles(Array.from({ length: n }, (_, i) => `p${i}`), seeded(n)));
    for (const role of Object.keys(counts) as RoleId[]) assert.equal(dealt.filter(r => r === role).length, counts[role], `${n}: ${role}`);
  }
});

test('nobody learns a role, an order or a seer’s answer they aren’t entitled to', () => {
  const game = started(['wolf', 'wolf', 'seer', 'doctor', 'villager', 'villager', 'villager']);
  giveOrder(game, 'p0', 'p4');
  giveOrder(game, 'p2', 'p0');
  giveOrder(game, 'p3', 'p4');
  castVote(game, 'p5', 'p6');
  tickGame(game, game.deadline!, seeded()); // p6 voted out, p4 protected from the wolves
  for (const viewer of [...game.players.map(p => p.id), 'spectator']) {
    const view = viewFor(game, viewer);
    const me = game.players.find(p => p.id === viewer);
    for (const p of view.players) {
      const real = game.players.find(q => q.id === p.id)!;
      const entitled = p.id === viewer || (me?.role === 'wolf' && real.role === 'wolf') || !real.alive;
      assert.equal(p.role, entitled ? real.role : null, `${viewer} sees ${p.id}`);
    }
    if (viewer !== 'p2') assert.deepEqual(view.you?.seen ?? [], [], `${viewer} sees the seer’s answers`);
    assert.equal(JSON.stringify(view).includes('"orders"'), false, `${viewer} sees the night’s orders mid-game`);
  }
  assert.deepEqual(viewFor(game, 'p2').you!.seen.map(s => [s.target, s.wolf]), [['p0', true]]);
  // Hidden roles stay hidden in the news too.
  const hidden = started(['wolf', 'seer', 'villager', 'villager', 'villager'], 'slow', false);
  castVote(hidden, 'p1', 'p2'); castVote(hidden, 'p3', 'p2');
  tickGame(hidden, hidden.deadline!, seeded());
  assert.ok(viewFor(hidden, 'p4').news.every(n => !('role' in n) || n.role === null));
  assert.equal(viewFor(hidden, 'p4').players.find(p => p.id === 'p2')!.role, null);
});

test('evening games play the night out: a quiet first night, a majority ends the day, the doctor saves', () => {
  const game = started(['wolf', 'seer', 'doctor', 'villager', 'villager', 'villager', 'villager'], 'evening');
  assert.equal(game.phase, 'night');
  assert.throws(() => giveOrder(game, 'p0', 'p3'), /nothing to do/, 'no taking on the first night');
  giveOrder(game, 'p1', 'p0');
  const { nightMin } = WEREWOLF_TIMINGS.evening;
  tickGame(game, T0 + nightMin * 1000 - 1, seeded());
  assert.equal(game.phase, 'night', 'never shorter than the minimum, so there’s time to read your role');
  let now = T0 + nightMin * 1000;
  tickGame(game, now, seeded()); // the only order is in, so the night ends early
  assert.equal(game.phase, 'day');
  assert.deepEqual(alive(game).length, 7, 'nobody is taken on the first night');
  assert.equal(viewFor(game, 'p1').you!.seen[0].wolf, true);
  // A strict majority (4 of 7) ends the day at once.
  for (const voter of ['p1', 'p2', 'p3']) castVote(game, voter, 'p4');
  tickGame(game, now, seeded());
  assert.equal(game.phase, 'day', '3 of 7 is not a majority');
  castVote(game, 'p5', 'p4');
  tickGame(game, now, seeded());
  assert.equal(game.phase, 'lastWords');
  assert.equal(channelsFor(game, 'p4').write.includes('village'), true, 'last words');
  now += WEREWOLF_TIMINGS.evening.lastWords * 1000;
  tickGame(game, now, seeded());
  assert.equal(game.phase, 'night');
  giveOrder(game, 'p0', 'p3');
  giveOrder(game, 'p2', 'p3');
  giveOrder(game, 'p1', 'p5');
  now += nightMin * 1000;
  tickGame(game, now, seeded());
  assert.equal(game.phase, 'day');
  assert.ok(alive(game).includes('p3'), 'the doctor kept the wolves away');
  assert.throws(() => { game.phase = 'night'; giveOrder(game, 'p2', 'p3'); }, /last night/, 'never the same patient twice running');
});

test('a tie, or nobody ahead of "nobody", sends nobody packing', () => {
  const tie = started(['wolf', 'seer', 'villager', 'villager', 'villager', 'villager']);
  castVote(tie, 'p1', 'p0'); castVote(tie, 'p2', 'p3');
  tickGame(tie, tie.deadline!, seeded());
  assert.equal(tie.history[0].votedOut, null);
  const nobody = started(['wolf', 'seer', 'villager', 'villager', 'villager', 'villager']);
  castVote(nobody, 'p1', 'p0'); castVote(nobody, 'p2', NOBODY); castVote(nobody, 'p3', NOBODY);
  tickGame(nobody, nobody.deadline!, seeded());
  assert.equal(nobody.history[0].votedOut, null);
});

test('at a slow dusk the vote runs first, so orders on the player sent packing are wasted', () => {
  const game = started(['wolf', 'wolf', 'seer', 'doctor', 'villager', 'villager', 'villager', 'villager']);
  assert.equal(game.phase, 'day', 'no night phase');
  giveOrder(game, 'p0', 'p4');
  giveOrder(game, 'p1', 'p4');
  giveOrder(game, 'p2', 'p4');
  for (const voter of ['p0', 'p1', 'p3', 'p5', 'p6']) castVote(game, voter, 'p4');
  assert.equal(game.phase, 'day', 'a majority doesn’t end a slow day early');
  tickGame(game, game.deadline! - 1, seeded());
  assert.equal(game.phase, 'day');
  const letters = tickGame(game, game.deadline!, seeded());
  assert.equal(game.history[0].votedOut, 'p4');
  assert.equal(game.history[0].taken, null, 'the wolves chose someone already gone');
  assert.deepEqual(game.history[0].orders, {}, 'orders aimed at them fizzled');
  assert.equal(letters.length, game.players.length, 'one letter each');
  assert.equal(game.day, 2);
  assert.equal(new Date(game.deadline!).getUTCHours(), 21, 'dusk stays at the same time');
  // The win check runs between the vote and the night: voting out the last wolf stops the
  // wolf's order from landing.
  const last = started(['wolf', 'seer', 'villager', 'villager', 'villager']);
  giveOrder(last, 'p0', 'p1');
  for (const voter of ['p1', 'p2', 'p3']) castVote(last, voter, 'p0');
  const end = tickGame(last, last.deadline!, seeded());
  assert.equal(last.winner, 'village');
  assert.ok(alive(last).includes('p1'));
  assert.match(end[0].subject, /^You (won|lost)/);
});

test('dusk letters are private; reminders go only to those who haven’t acted', () => {
  const game = started(['wolf', 'seer', 'doctor', 'villager', 'villager', 'villager', 'villager']);
  giveOrder(game, 'p1', 'p0');
  castVote(game, 'p1', 'p3');
  const reminders = tickGame(game, game.deadline! - WEREWOLF_TIMINGS.slow.reminderMinutes * 60_000, seeded());
  const to = reminders.map(l => l.to).sort();
  assert.ok(!to.includes('p1'), 'the seer voted and gave an order');
  assert.ok(to.includes('p2'), 'the doctor has an order to give');
  assert.equal(tickGame(game, game.deadline! - 1000, seeded()).length, 0, 'one reminder a day');
  const letters = tickGame(game, game.deadline!, seeded());
  const seer = letters.find(l => l.to === 'p1')!;
  assert.ok(seer.lines.some(l => /You asked about P0: they’re a wolf/.test(l)));
  for (const l of letters.filter(l => l.to !== 'p1')) assert.ok(!l.lines.some(line => /You asked/.test(line)), `${l.to} reads the seer’s answer`);
  assert.ok(letterLines(seer, () => '21:00').every(line => !line.includes('{at}')));
});

test('quiet players: a slow player who misses two votes is sent home; an evening one wanders off', () => {
  const game = started(['wolf', 'seer', 'villager', 'villager', 'villager', 'villager', 'villager']);
  const voteAllBut = (skip: string) => { for (const p of game.players) if (p.alive && p.id !== skip) castVote(game, p.id, NOBODY); };
  voteAllBut('p6');
  tickGame(game, game.deadline!, seeded());
  assert.ok(alive(game).includes('p6'), 'one missed day is fine');
  voteAllBut('p6');
  tickGame(game, game.deadline!, seeded());
  assert.equal(game.players.find(p => p.id === 'p6')!.left?.how, 'home');

  const evening = started(['wolf', 'seer', 'villager', 'villager', 'villager'], 'evening');
  const everyone = new Set(evening.players.map(p => p.id));
  const without = new Set([...everyone].filter(id => id !== 'p4'));
  presence(evening, without, T0);
  presence(evening, without, T0 + WEREWOLF_RECONNECT_SECONDS * 1000 - 1);
  assert.equal(evening.players[4].away, false, 'still within the grace');
  presence(evening, without, T0 + WEREWOLF_RECONNECT_SECONDS * 1000);
  assert.equal(evening.players[4].away, true);
  evening.phase = 'day';
  assert.throws(() => castVote(evening, 'p4', 'p0'), /Come back/);
  presence(evening, everyone, T0 + WEREWOLF_RECONNECT_SECONDS * 1000 + 1);
  castVote(evening, 'p4', 'p0');
});

test('the keepsake counts only real games: enough players, a second day, and not sent home', () => {
  const quick = started(['wolf', 'seer', 'villager', 'villager', 'villager']);
  for (const voter of ['p1', 'p2', 'p3']) castVote(quick, voter, 'p0');
  tickGame(quick, quick.deadline!, seeded());
  assert.equal(quick.winner, 'village');
  assert.deepEqual(winners(quick), [], 'over on the first day: not counted');
  const game = started(['wolf', 'seer', 'villager', 'villager', 'villager', 'villager']);
  for (const p of game.players) castVote(game, p.id, NOBODY);
  tickGame(game, game.deadline!, seeded());
  for (const voter of ['p1', 'p2', 'p3', 'p4']) castVote(game, voter, 'p0');
  tickGame(game, game.deadline!, seeded());
  assert.equal(game.winner, 'village');
  assert.deepEqual(winners(game).sort(), ['p1', 'p2', 'p3', 'p4', 'p5'].filter(id => game.players.find(p => p.id === id)!.left?.how !== 'home'));
});

// ---------------------------------------------------------------- the server

function hooks(overrides: Partial<HallHooks> = {}): HallHooks & { log: string[] } {
  const log: string[] = [];
  return {
    log,
    changed: g => log.push(`changed:${g.phase}`), message: () => {}, posted: ids => log.push(`posted:${ids.length}`),
    rewarded: u => log.push(`rewarded:${u.id}`), user: () => null, presentIn: () => new Set(), ...overrides,
  };
}

test('a slow game saves with its letters and catches up on a dusk missed while the server was down', () => {
  const store = new Store(':memory:');
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  for (const id of ids) addPlayer(store, id);
  const users = new Map(ids.map(id => [id, store.userById(id)!]));
  const h = hooks({ user: id => users.get(id) ?? null });
  const hall = new WerewolfHall(store, h, seeded(), T0);
  const game = hall.host({ roomId: 'court', roomName: 'the Court', host: { id: 'a', name: 'a' }, speed: 'slow' }, T0);
  for (const id of ids.slice(1)) hall.join(game.id, { id, name: id }, T0);
  hall.start(game.id, 'a', T0);
  assert.equal(hall.post.list('c').length, 1, 'a role letter each');
  const dusk = hall.get(game.id)!.deadline!;
  // The server restarts two hours after dusk: the dusk still runs, once.
  const reopened = new WerewolfHall(store, hooks({ user: id => users.get(id) ?? null }), seeded(), dusk + 2 * HOUR);
  assert.equal(reopened.get(game.id)!.day, 2);
  assert.equal(reopened.post.list('c').length, 2, 'the dusk letter arrived');
  reopened.tick(dusk + 3 * HOUR);
  assert.equal(reopened.post.list('c').length, 2, 'and only once');
  assert.equal(reopened.post.unread('c'), 2);
  const [latest] = reopened.post.list('c');
  reopened.post.read('c', latest.id, dusk + 3 * HOUR);
  assert.equal(reopened.post.unread('c'), 1);
  reopened.post.discard('c', latest.id);
  assert.equal(reopened.post.list('c').length, 1);
});

test('the server pays the keepsake once, to the winners of a counted game', () => {
  const store = new Store(':memory:');
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  for (const id of ids) addPlayer(store, id, testUser(0));
  const users = new Map(ids.map(id => [id, store.userById(id)!]));
  const h = hooks({ user: id => users.get(id) ?? null });
  const hall = new WerewolfHall(store, h, seeded(), T0);
  const game = hall.host({ roomId: 'court', roomName: 'the Court', host: { id: 'a', name: 'a' }, speed: 'slow' }, T0);
  for (const id of ids.slice(1)) hall.join(game.id, { id, name: id }, T0);
  hall.start(game.id, 'a', T0);
  const g = hall.get(game.id)!;
  const wolf = g.players.find(p => p.role === 'wolf')!.id;
  const village = g.players.filter(p => p.role !== 'wolf').map(p => p.id);
  for (const id of ids) hall.vote(game.id, id, NOBODY, T0 + 1);
  hall.tick(g.deadline!);
  for (const id of village) hall.vote(game.id, id, wolf, g.deadline! - HOUR);
  hall.tick(g.deadline!);
  assert.equal(g.winner, 'village');
  for (const id of village) assert.ok(store.userById(id)!.data.collection.includes(WEREWOLF_PRIZE) || users.get(id)!.data.inventory[WEREWOLF_PRIZE], `${id} won the keepsake`);
  assert.ok(!users.get(wolf)!.data.inventory[WEREWOLF_PRIZE]);
  assert.equal(h.log.filter(l => l.startsWith('rewarded')).length, village.length);
  hall.tick(g.deadline! + HOUR);
  assert.equal(h.log.filter(l => l.startsWith('rewarded')).length, village.length, 'paid once');
});

test('in the game: hosting, joining in the room, blocks, and room chat at night', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const ids = ['wa', 'wb', 'wc', 'wd', 'we'];
    const players = ids.map(id => signIn(game, store, id, testUser()));
    const ask = players.map(p => requests(p));
    for (const r of ask) await r('room.enter', { roomId: 'court' });
    const hosted = await ask[0]('werewolf.host', { speed: 'evening', revealRoles: true });
    // A block between two players keeps them out of the same game.
    store.block('wa', 'wb');
    await assert.rejects(ask[1]('werewolf.join', { id: hosted.id }), /block/);
    store.unblock('wa', 'wb');
    for (const r of ask.slice(1)) await r('werewolf.join', { id: hosted.id });
    await assert.rejects(ask[1]('werewolf.start', { id: hosted.id }), /Only wa/);
    const view = await ask[0]('werewolf.start', { id: hosted.id });
    assert.equal(view.phase, 'night');
    await assert.rejects(ask[2]('chat', { text: 'who is it?' }), /night/);
    assert.ok(players[0].sent.some(e => e.t === 'werewolf.changed'));
  } finally {
    game.stop();
  }
});

test('milestone keepsakes come with the 5th, 10th and 50th counted win, once each', () => {
  const all = [WEREWOLF_PRIZE, ...WEREWOLF_MILESTONES.map(m => m.prize)];
  assert.deepEqual(werewolfPrizes(0, []), []);
  assert.deepEqual(werewolfPrizes(1, []), [WEREWOLF_PRIZE]);
  for (const m of WEREWOLF_MILESTONES) {
    assert.deepEqual(werewolfPrizes(m.wins - 1, all.filter(p => p !== m.prize)), [], `not before win ${m.wins}`);
    assert.deepEqual(werewolfPrizes(m.wins, all.filter(p => p !== m.prize)), [m.prize], `at win ${m.wins}`);
    assert.deepEqual(werewolfPrizes(m.wins + 1, all), [], 'never twice');
  }
  // Someone who somehow missed one gets it the next time they win.
  assert.deepEqual(werewolfPrizes(WEREWOLF_MILESTONES.at(-1)!.wins, []), all);
});

test('the server counts every counted win and grants the milestone it reaches', () => {
  const store = new Store(':memory:');
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  const before = WEREWOLF_MILESTONES[0].wins - 1;
  for (const id of ids) addPlayer(store, id, testUser(0, { werewolfWins: before, collection: [WEREWOLF_PRIZE] }));
  const users = new Map(ids.map(id => [id, store.userById(id)!]));
  const hall = new WerewolfHall(store, hooks({ user: id => users.get(id) ?? null }), seeded(), T0);
  const game = hall.host({ roomId: 'court', roomName: 'the Court', host: { id: 'a', name: 'a' }, speed: 'slow' }, T0);
  for (const id of ids.slice(1)) hall.join(game.id, { id, name: id }, T0);
  hall.start(game.id, 'a', T0);
  const g = hall.get(game.id)!;
  const wolf = g.players.find(p => p.role === 'wolf')!.id;
  const village = g.players.filter(p => p.role !== 'wolf').map(p => p.id);
  for (const id of ids) hall.vote(game.id, id, NOBODY, T0 + 1);
  hall.tick(g.deadline!);
  for (const id of village) hall.vote(game.id, id, wolf, g.deadline! - HOUR);
  hall.tick(g.deadline!);
  assert.equal(g.winner, 'village');
  for (const id of village) {
    const saved = store.userById(id)!.data;
    assert.equal(saved.werewolfWins, before + 1, `${id}: the win is saved`);
    assert.ok(saved.inventory[WEREWOLF_MILESTONES[0].prize], `${id}: won the ${WEREWOLF_MILESTONES[0].prize}`);
  }
  assert.equal(store.userById(wolf)!.data.werewolfWins, before, 'a loss isn’t counted');
});
