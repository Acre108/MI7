// Werewolf: the rules engine (shared/werewolf.ts), the server's hall and the post.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canNominateMafia, castVote, channelsFor, dealRoles, endGame, giveOrder, newGame, nominateMafia, NOBODY, orderFor, presence, roleCounts, ROLES, sideOf, startGame, tickGame, viewFor,
  WEREWOLF_MAX_PLAYERS, WEREWOLF_MIN_PLAYERS, WEREWOLF_PRIZE, WEREWOLF_RECONNECT_SECONDS, WEREWOLF_TIMINGS, winners, joinGame,
  PHALLA_MIN_PLAYERS, WEREWOLF_GUESS_MILESTONES, WEREWOLF_MILESTONES, WEREWOLF_SETUPS, werewolfGuessPrizes, werewolfPrizes,
  earnedInteractions, rewardedRoleGuesses, winnerOf, type RoleId, type WerewolfGame, type WerewolfSetup,
} from '../shared/werewolf';
import { letterLines } from '../shared/post';
import { resolveWerewolfNight, type NightOrder } from '../shared/werewolfNight';
import { interactionCandidates, type InteractionPrize } from '../shared/werewolfInteractions';
import { Game } from '../server/game';
import { WerewolfHall, type HallHooks } from '../server/werewolf';
import { Store } from '../server/store';
import { WerewolfMail } from '../server/werewolfMail';
import { addPlayer, emptyLayout, requests, signIn, testUser } from './helpers';

/** A repeatable rng. */
function seeded(seed = 1) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}
const T0 = Date.UTC(2026, 10, 1, 12, 0);
const HOUR = 3_600_000;

test('each interaction prize requires the resolved event that its catalogue entry describes', () => {
  const alive = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  const faction = (id: string) => id === 'a' || id === 'b' ? 'wolves' : id === 'g' ? 'cult' : 'village';
  const role = (id: string) => id === 'h' ? 'serial-killer' : null;
  const context: Parameters<typeof interactionCandidates>[1] = { faction, role, votedOut: null, revealRoles: true, unframedReading: faction };
  const nominate = (actor: string, kind: Exclude<NightOrder['kind'], 'swap'>, target: string): NightOrder => ({ actor, kind, target });
  const swap = (actor: string, first: string, second: string): NightOrder => ({ actor, kind: 'swap', targets: [first, second] });
  const mafia = (target: string): NightOrder => ({ actor: 'a', kind: 'kill', target, mafia: true });
  const hit = (target: string) => nominate('h', 'kill', target);
  const ward = (target: string) => nominate('e', 'protect', target);
  const route = swap('d', 'c', 'b');
  const block = nominate('b', 'block', 'c');
  const see = nominate('e', 'investigate', 'c');
  const options = {
    bulletproof: new Set(['c']),
    paranoid: new Set(['c']),
    votedOut: 'e', bombs: new Map([['e', 'c']]), bombOwners: new Set(['e']),
  };
  const awards = (orders: NightOrder[], input: Partial<Parameters<typeof resolveWerewolfNight>[0]> = {},
    facts: Partial<typeof context> = {}) =>
    interactionCandidates(resolveWerewolfNight({ alive, orders, ...input }), { ...context, votedOut: input.votedOut ?? null, ...facts });
  const check = (prize: InteractionPrize, recipients: string[], yes: ReturnType<typeof awards>, no: ReturnType<typeof awards>) => {
    assert.deepEqual(yes.filter(c => c.prize === prize).map(c => c.player).sort(), recipients, prize);
    assert.ok(!no.some(c => c.prize === prize), `${prize} near miss`);
  };

  check('crossed-routes', ['d', 'f'], awards([route, swap('f', 'c', 'e')]), awards([route, swap('f', 'b', 'c')]));
  check('return-to-sender', ['d'], awards([route, block]), awards([route, nominate('b', 'block', 'e')]));
  check('bus-crash', ['d', 'f'], awards([route, swap('f', 'b', 'c'), mafia('c')]), awards([route, mafia('c'), ward('c')]));
  check('double-cover', ['e'], awards([ward('c'), mafia('c'), hit('c')]), awards([ward('c'), mafia('c'), hit('d')]));
  check('red-signal', ['b'], awards([nominate('b', 'block', 'a'), mafia('c')]),
    awards([nominate('b', 'block', 'a'), nominate('d', 'block', 'b'), mafia('c')]));
  check('the-long-way-round', ['f'], awards([route, see, nominate('f', 'track', 'e')]),
    awards([route, see, nominate('f', 'track', 'e'), nominate('b', 'block', 'e')]));
  check('two-at-the-window', ['f'], awards([mafia('c'), see, ward('c'), nominate('f', 'watch', 'c')]),
    awards([mafia('c'), nominate('f', 'watch', 'c')]));
  const framed = [nominate('b', 'frame', 'c'), see];
  check('false-portrait', ['b'], awards(framed), awards(framed, {}, { unframedReading: () => 'wolves' }));
  const cleaned = [nominate('b', 'janitor', 'c'), mafia('c')];
  check('blank-nameplate', ['b'], awards(cleaned), awards(cleaned, {}, { revealRoles: false }));
  check('last-orders', ['a', 'h'], awards([mafia('h'), hit('a')]), awards([mafia('h'), hit('a'), ward('a')]));
  check('one-dent', ['c'], awards([mafia('c')], { bulletproof: options.bulletproof }),
    awards([mafia('c'), ward('c')], { bulletproof: options.bulletproof }));
  check('second-address', ['e'], awards([route], options), awards([route], { ...options, bombs: undefined }));
  check('mind-the-step', ['c'], awards([see], { paranoid: options.paranoid }),
    awards([nominate('e', 'protect', 'c')], { paranoid: options.paranoid }));
  const recruitment = nominate('g', 'recruit', 'c');
  check('unclaimed-invitation', ['h'], awards([recruitment, hit('c')]), awards([recruitment, hit('c'), mafia('g')]));
  check('old-habits', ['g'], awards([nominate('g', 'track', 'c')]),
    awards([nominate('g', 'track', 'c'), nominate('b', 'block', 'g')]));
});

test('redirects land once, and swaps with competing partners fizzle without cancelling other swaps', () => {
  const alive = new Set(['a', 'b', 'c', 'd', 'e', 'driver', 'seer', 'wolf']);
  const orders: NightOrder[] = [
    { actor: 'driver', kind: 'swap', targets: ['a', 'b'] },
    { actor: 'driver', kind: 'swap', targets: ['b', 'c'] },
    { actor: 'driver', kind: 'swap', targets: ['d', 'e'] },
    { actor: 'driver', kind: 'swap', targets: ['e', 'd'] },
    { actor: 'seer', kind: 'investigate', target: 'a' },
    { actor: 'wolf', kind: 'kill', target: 'd' },
  ];
  for (const nominations of [orders, [...orders].reverse()]) {
    const result = resolveWerewolfNight({ alive, orders: nominations });
    assert.deepEqual(result.swaps, new Map([['d', 'e'], ['e', 'd']]));
    assert.equal(result.visits.find(order => order.actor === 'seer')?.target, 'a');
    assert.deepEqual(result.deaths, new Set(['e']));
  }
});

test('protection beats a redirected kill, and recruitment fizzles when either player dies', () => {
  const alive = new Set(['a', 'b', 'driver', 'guardian', 'wolf', 'recruiter']);
  const orders: NightOrder[] = [
    { actor: 'driver', kind: 'swap', targets: ['a', 'b'] },
    { actor: 'wolf', kind: 'kill', target: 'a' },
    { actor: 'recruiter', kind: 'recruit', target: 'a' },
  ];
  const recruit = { actor: 'recruiter', kind: 'recruit', target: 'b' };
  const unguarded = resolveWerewolfNight({ alive, orders });
  assert.deepEqual(unguarded.deaths, new Set(['b']));
  assert.deepEqual(unguarded.recruitment, []);
  assert.ok(unguarded.visits.some(visit => visit.actor === 'recruiter' && visit.target === 'b'));
  const guarded = resolveWerewolfNight({ alive, orders: [...orders, { actor: 'guardian', kind: 'protect', target: 'a' }] });
  assert.equal(guarded.deaths.size, 0);
  assert.deepEqual(guarded.recruitment, [recruit]);
  assert.ok(guarded.visits.some(visit => visit.actor === 'wolf' && visit.target === 'b'));

  const recruiterKilled = resolveWerewolfNight({ alive, orders: [
    { actor: 'recruiter', kind: 'recruit', target: 'b' },
    { actor: 'wolf', kind: 'kill', target: 'recruiter' },
  ] });
  assert.deepEqual(recruiterKilled.deaths, new Set(['recruiter']));
  assert.deepEqual(recruiterKilled.recruitment, []);
  const simultaneous = resolveWerewolfNight({ alive, orders: [
    { actor: 'recruiter', kind: 'kill', target: 'wolf' },
    { actor: 'wolf', kind: 'kill', target: 'recruiter' },
  ] });
  assert.deepEqual(simultaneous.deaths, new Set(['wolf', 'recruiter']));
});

test('Bombs use the day’s nomination after a kill or vote, and a missing nomination is a dud', () => {
  const alive = new Set(['bomb', 'second', 'bystander', 'wolf', 'driver']);
  const orders: NightOrder[] = [{ actor: 'wolf', kind: 'kill', target: 'bomb' }];
  assert.deepEqual(resolveWerewolfNight({ alive, orders }).deaths, new Set(['bomb']));
  assert.equal(resolveWerewolfNight({ alive, orders: [], votedOut: 'bomb' }).deaths.size, 0);
  const bombs = new Map([['bomb', 'second'], ['second', 'bomb']]);
  assert.deepEqual(resolveWerewolfNight({ alive, orders, bombs }).deaths, new Set(['bomb', 'second']));
  const vote = resolveWerewolfNight({ alive, votedOut: 'bomb', bombs, orders: [
    { actor: 'bomb', kind: 'kill', target: 'wolf' },
    { actor: 'driver', kind: 'swap', targets: ['second', 'bystander'] },
  ] });
  assert.deepEqual(vote.deaths, new Set(['bystander']));
});

test('a circular block fizzles, and blocking a blocker prevents their visit', () => {
  const alive = new Set(['a', 'b', 'c', 'd']);
  const attack: NightOrder = { actor: 'c', kind: 'kill', target: 'd' };
  const chain: NightOrder[] = [{ actor: 'a', kind: 'block', target: 'b' }, { actor: 'b', kind: 'block', target: 'c' }, attack];
  const result = resolveWerewolfNight({ alive, orders: chain });
  assert.deepEqual(result.deaths, new Set(['d']));
  assert.deepEqual(result.visitLog, [{ actor: 'a', target: 'b' }, { actor: 'c', target: 'd' }]);
  const cycle: NightOrder[] = [{ actor: 'a', kind: 'block', target: 'b' }, { actor: 'b', kind: 'block', target: 'a' }];
  for (const orders of [cycle, [...cycle].reverse()]) {
    assert.deepEqual(resolveWerewolfNight({ alive, orders: [...orders, attack] }).visitLog, [{ actor: 'c', target: 'd' }]);
  }
});

test('shields absorb one attack, and the Paranoid Gun Owner fires once per visitor', () => {
  const alive = new Set(['shield', 'paranoid', 'guard', 'visitor', 'mafia']);
  const visit: NightOrder = { actor: 'visitor', kind: 'investigate', target: 'paranoid' };
  const attack: NightOrder = { actor: 'mafia', kind: 'kill', target: 'shield', mafia: true };
  const orders: NightOrder[] = [visit, { ...visit, kind: 'watch' }, attack];
  const night = resolveWerewolfNight({ alive, orders, bulletproof: new Set(['shield']), paranoid: new Set(['paranoid']) });
  assert.deepEqual(night.deaths, new Set(['visitor']));
  assert.deepEqual(night.spentShields, new Set(['shield']));
  const defended = resolveWerewolfNight({ alive, orders: [...orders, { actor: 'guard', kind: 'protect', target: 'shield' },
    { actor: 'guard', kind: 'protect', target: 'visitor' }], bulletproof: new Set(['shield']), paranoid: new Set(['paranoid']) });
  assert.equal(defended.deaths.size, 0);
  assert.equal(defended.spentShields.size, 0);
  assert.deepEqual(resolveWerewolfNight({ alive, orders: [attack] }).mafiaDeaths, new Set(['shield']));
});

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
    assert.equal(counts.wolf, ROLES.wolf.count(n, 'classic'));
    assert.ok(counts.wolf >= 1 && counts.wolf * 2 < n, `${n}: wolves are a minority`);
    const dealt = Object.values(dealRoles(Array.from({ length: n }, (_, i) => `p${i}`), seeded(n)));
    for (const role of Object.keys(counts) as RoleId[]) assert.equal(dealt.filter(r => r === role).length, counts[role], `${n}: ${role}`);
  }
});

test('the hostable presets can deal every planned role without exceeding their seats', () => {
  const all = new Set<RoleId>();
  for (const [setup, rule] of Object.entries(WEREWOLF_SETUPS) as [WerewolfSetup, typeof WEREWOLF_SETUPS.classic][]) {
    for (let n = rule.minimum; n <= WEREWOLF_MAX_PLAYERS; n++) {
      const roles = dealRoles(Array.from({ length: n }, (_, i) => `p${i}`), seeded(n), setup);
      assert.equal(Object.values(roles).length, n);
      assert.ok(Object.values(roles).every(role => !!ROLES[role]), `${setup} at ${n} players`);
      for (const role of Object.values(roles)) all.add(role);
    }
  }
  assert.deepEqual(all, new Set(Object.keys(ROLES)));
});

test('every setup can play to a result at its supported speeds', () => {
  for (const setup of Object.keys(WEREWOLF_SETUPS) as WerewolfSetup[]) for (const speed of ['evening', 'slow'] as const) {
    if (WEREWOLF_SETUPS[setup].slowOnly && speed === 'evening') continue;
    const rng = seeded(42);
    const game = newGame({ id: 'playthrough', roomId: 'court', roomName: 'the Court', host: { id: 'p0', name: 'P0' }, speed, setup }, T0);
    for (let i = 1; i < game.seatLimit!; i++) joinGame(game, { id: `p${i}`, name: `P${i}` }, T0);
    startGame(game, 'p0', T0, rng);
    for (let phase = 0; phase < 50 && game.phase !== 'over'; phase++) {
      const living = game.players.filter(p => p.alive);
      if (game.phase === 'day') for (const p of living) castVote(game, p.id, living[0].id);
      const faction = (p: WerewolfGame['players'][number]) => p.faction ?? sideOf(p.role);
      for (const p of living) {
        const order = orderFor(game, p.id);
        const allowed = living.filter(target => target.id !== p.id &&
          (order !== 'protect' || game.lastProtected[p.id] !== target.id) &&
          (order !== 'take' || faction(target) !== 'wolves'));
        if (order === 'swap' && allowed.length >= 2) giveOrder(game, p.id, allowed[0].id, allowed[1].id);
        else if (order && order !== 'swap' && allowed.length) giveOrder(game, p.id, allowed[Math.floor(rng() * allowed.length)].id);
        if (canNominateMafia(game, p.id)) {
          const victim = living.find(target => faction(target) !== 'wolves');
          if (victim) nominateMafia(game, p.id, victim.id);
        }
      }
      tickGame(game, game.deadline!, rng);
    }
    assert.equal(game.phase, 'over', `${setup} ${speed}`);
    assert.ok(viewFor(game, 'observer').history?.length, `${setup} ${speed} has a replay`);
  }
});

test('the beginner setup publishes exact counts while keeping the deal sealed', () => {
  const fields = { id: 'beginner', roomId: 'court', roomName: 'the Court', host: { id: 'p0', name: 'P0' }, setup: 'beginner' as const };
  assert.throws(() => newGame({ ...fields, speed: 'evening' }, T0), /slow game/);
  for (const size of [8, 9, 10]) {
    const game = newGame({ ...fields, speed: 'slow' }, T0);
    for (let i = 1; i < size; i++) joinGame(game, { id: `p${i}`, name: `P${i}` }, T0);
    if (size === 10) assert.throws(() => joinGame(game, { id: 'extra', name: 'Extra' }, T0), /seats 10/);
    startGame(game, 'p0', T0, seeded());
    const view = viewFor(game, 'spectator');
    const deck = view.rules.decks!.find(deck => deck.seats === size)!;
    assert.deepEqual(Object.fromEntries(deck.roles.map(role => [role.name, role.count])),
      { Goon: 2, Seer: 1, Guardian: 1, Vigilante: 1, Vanillager: size - 5 });
    assert.ok(view.players.every(p => p.role === null && p.faction === undefined && !p.bomb));
    assert.ok(game.players.every(p => !p.bomb && !p.miller && !p.bulletproof && !p.paranoid));
    assert.equal(view.history, null);
    endGame(game, 'p0');
    const cancelled = viewFor(game, 'spectator');
    assert.equal(cancelled.history, null);
    assert.equal(cancelled.result, null);
    assert.ok(cancelled.players.every(p => p.role === null));
  }
});

function advancedGame(setup: WerewolfSetup, now = T0, schedule: { slowDayHours?: 48; weekdaysOnly?: boolean } = {}) {
  const game = newGame({ id: 'advanced', roomId: 'court', roomName: 'the Court', host: { id: 'p0', name: 'P0' },
    speed: 'slow', setup, ...schedule }, now);
  for (let i = 1; i < 16; i++) joinGame(game, { id: `p${i}`, name: `P${i}` }, now);
  startGame(game, 'p0', now, seeded());
  return game;
}

test('slower games keep the chosen UTC dusk and skip weekend deadlines', () => {
  const thursday = Date.UTC(2026, 11, 3, 12);
  const game = advancedGame('intrigue', thursday, { slowDayHours: 48, weekdaysOnly: true });
  assert.equal(game.deadline, Date.UTC(2026, 11, 4, 21));
  for (const p of game.players) castVote(game, p.id, NOBODY);
  tickGame(game, game.deadline!, seeded());
  assert.equal(game.deadline, Date.UTC(2026, 11, 7, 21));
});

test('Intrigue keeps Mason chat and investigation reports private, and preserves a Janitor reveal until the result', () => {
  const game = advancedGame('intrigue');
  const role = (id: RoleId) => game.players.find(p => p.role === id)!;
  const [first, second] = game.players.filter(p => p.role === 'mason');
  const godfather = role('godfather'), seer = role('seer'), framer = role('framer'), janitor = role('janitor'), rolecop = role('rolecop');
  const target = game.players.find(p => p.role === 'villager' && !p.bulletproof && !p.bomb)!;
  assert.deepEqual(viewFor(game, first.id).you?.allies, [second.id]);
  assert.ok(channelsFor(game, first.id).read.includes('masons'));
  assert.ok(!channelsFor(game, seer.id).read.includes('masons'));
  for (const p of game.players) castVote(game, p.id, NOBODY);
  giveOrder(game, seer.id, godfather.id);
  giveOrder(game, rolecop.id, seer.id);
  giveOrder(game, framer.id, target.id);
  giveOrder(game, godfather.id, target.id);
  giveOrder(game, janitor.id, target.id);
  const mail = tickGame(game, game.deadline!, seeded());
  assert.equal(viewFor(game, seer.id).you?.seen[0].alignment, 'village');
  assert.ok(viewFor(game, rolecop.id).you?.reports?.[0].text.endsWith('is a seer.'));
  assert.equal(viewFor(game, first.id).you?.reports?.length, 0);
  assert.ok(mail.find(letter => letter.to === rolecop.id)?.lines.some(line => line.endsWith('is a seer.')));
  assert.equal(viewFor(game, first.id).players.find(p => p.id === target.id)?.role, null);
  assert.equal(viewFor(game, first.id).players.find(p => p.id === target.id)?.faction, undefined);
  assert.equal(target.alive, false);
});

test('a Miller and a framed Village player read as Mafia without changing factions', () => {
  const game = advancedGame('intrigue');
  const miller = game.players.find(p => p.miller)!;
  const framer = game.players.find(p => p.role === 'framer')!;
  const seer = game.players.find(p => p.role === 'seer')!;
  const other = game.players.find(p => p.id !== miller.id && p.id !== seer.id && p.faction === 'village')!;
  for (const p of game.players) castVote(game, p.id, NOBODY);
  if (miller.id === seer.id) {
    seer.miller = undefined;
    other.miller = true;
  }
  const first = game.players.find(p => p.miller)!;
  giveOrder(game, seer.id, first.id);
  tickGame(game, game.deadline!, seeded());
  assert.equal(first.faction, 'village');
  const framed = game.players.find(p => p.faction === 'village' && p.id !== seer.id && !p.miller)!;
  for (const p of game.players) castVote(game, p.id, NOBODY);
  giveOrder(game, seer.id, framed.id);
  giveOrder(game, framer.id, framed.id);
  tickGame(game, game.deadline!, seeded());
  assert.deepEqual(viewFor(game, seer.id).you?.seen.map(report => report.alignment), ['wolves', 'wolves']);
  assert.equal(framed.faction, 'village');
});

test('Rivals distinguishes a Jester’s personal win from faction victory', () => {
  const game = advancedGame('rivals');
  const jester = game.players.find(p => p.role === 'jester')!;
  const survivor = game.players.find(p => p.role === 'survivor')!;
  const killer = game.players.find(p => p.role === 'serial-killer')!;
  for (const p of game.players) castVote(game, p.id, jester.id);
  tickGame(game, game.deadline!, seeded());
  assert.equal(viewFor(game, jester.id).you?.personalWin, true);
  assert.equal(game.phase, 'day');
  assert.equal(winnerOf(game), null);
  for (const p of game.players) p.alive = p.id === killer.id || p.id === survivor.id;
  assert.equal(winnerOf(game), null);
  survivor.alive = false;
  assert.equal(winnerOf(game), 'killer');
  game.phase = 'over';
  game.winner = 'killer';
  assert.deepEqual(new Set(winners(game)), new Set([killer.id, jester.id]));
});

for (const speed of ['evening', 'slow'] as const) test(`Phalla seals daytime nominations and resolves the vote and night at ${speed} speed`, () => {
  const rng = seeded();
  const game = newGame({ id: 'g', roomId: 'court', roomName: 'the Court', host: { id: 'p0', name: 'P0' },
    setup: 'phalla', speed, revealRoles: false }, T0);
  for (let i = 1; i < PHALLA_MIN_PLAYERS - 1; i++) joinGame(game, { id: `p${i}`, name: `P${i}` }, T0);
  assert.throws(() => startGame(game, 'p0', T0, rng), /8 players/);
  joinGame(game, { id: 'last', name: 'Last' }, T0);
  const mail = startGame(game, 'p0', T0, rng);
  assert.equal(game.phase, 'day');
  assert.equal(game.day, 1);
  const bomb = game.players.find(p => p.bomb)!;
  const [wolf, otherWolf] = game.players.filter(p => p.role === 'wolf');
  const driver = game.players.find(p => p.role === 'bus-driver')!;
  const guard = game.players.find(p => p.role === 'doctor')!;
  const vigilante = game.players.find(p => p.role === 'vigilante')!;
  const villager = game.players.find(p => p.role === 'villager' && !p.bomb)!;
  if (speed === 'slow') {
    assert.ok(mail.find(letter => letter.to === bomb.id)?.lines.some(line => line.includes('your Bomb')));
    assert.ok(mail.filter(letter => letter.to !== bomb.id).every(letter => letter.lines.every(line => !line.includes('your Bomb'))));
  }
  giveOrder(game, bomb.id, otherWolf.id);
  assert.throws(() => giveOrder(game, driver.id, guard.id, guard.id), /two different players/);
  giveOrder(game, driver.id, guard.id, villager.id);
  giveOrder(game, driver.id, null);
  assert.equal(viewFor(game, driver.id).you?.secondTarget, undefined);
  giveOrder(game, driver.id, guard.id, villager.id);
  assert.equal(viewFor(game, driver.id).you?.secondTarget, villager.id);
  assert.equal(viewFor(game, wolf.id).you?.secondTarget, undefined);
  assert.ok(!viewFor(game, wolf.id).players.some(p => p.bomb));
  giveOrder(game, guard.id, guard.id);
  giveOrder(game, wolf.id, guard.id);
  giveOrder(game, vigilante.id, guard.id);
  for (const p of game.players) castVote(game, p.id, bomb.id);
  const dusk = game.deadline!;
  tickGame(game, dusk - 1, rng);
  assert.equal(game.phase, 'day', 'a majority cannot close nominations early');
  tickGame(game, dusk, rng);
  if (speed === 'evening') {
    assert.equal(game.phase, 'lastWords');
    assert.throws(() => giveOrder(game, driver.id, wolf.id, villager.id), /only nominate during the day/);
    tickGame(game, game.deadline!, rng);
    assert.equal(game.phase, 'night');
    tickGame(game, game.deadline!, rng);
  }
  assert.equal(game.day, 2);
  assert.equal(bomb.left?.how, 'vote');
  assert.equal(otherWolf.left?.how, 'night', 'the voted-out Bomb used its nomination');
  assert.equal(villager.alive, true, 'the redirected guard stopped both redirected attacks');
  assert.deepEqual(game.history[0].interactionCandidates, [{ player: guard.id, prize: 'double-cover' }]);
  assert.equal(vigilante.shotsUsed, 1, 'the protected shot was spent');
  assert.equal(viewFor(game, vigilante.id).you?.order, null);
  assert.deepEqual(game.orders, {});
  assert.deepEqual(game.secondTargets, {});
});

test('Phalla is hostable through the game protocol and uses its own lobby minimum', async t => {
  const store = new Store(':memory:');
  const game = new Game(store);
  t.after(() => { game.stop(); store.db.close(); });
  const users = Array.from({ length: PHALLA_MIN_PLAYERS }, (_, i) => requests(signIn(game, store, `phalla-${i}`, testUser())));
  const [host, ...guests] = users;
  await host('room.enter', { roomId: 'court' });
  const lobby = await host('werewolf.host', { setup: 'phalla', speed: 'slow', revealRoles: true });
  assert.equal(lobby.setup, 'phalla');
  await assert.rejects(host('werewolf.start', { id: lobby.id }), /8 players/);
  for (const guest of guests) {
    await guest('room.enter', { roomId: 'court' });
    await guest('werewolf.join', { id: lobby.id });
  }
  const begun = await host('werewolf.start', { id: lobby.id });
  assert.equal(begun.phase, 'day');
  for (const [i, user] of users.entries()) {
    const view = await user('werewolf.view', { id: lobby.id });
    if (view.you?.order !== 'swap') continue;
    const [first, second] = view.players.filter(p => p.id !== `phalla-${i}`);
    const order = { id: lobby.id, revision: view.revision, target: first.id, secondTarget: second.id };
    const after = await user('werewolf.order', order);
    assert.equal(after.you?.target, first.id);
    assert.equal(after.you?.secondTarget, second.id);
    const stale = await user('werewolf.order', { ...order, target: null });
    assert.equal(stale.stale, true);
    assert.equal(stale.revision, after.revision);
    assert.equal(stale.you?.target, first.id);
    return;
  }
  assert.fail('A Bus Driver should have been dealt');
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

test('a Cult recruit keeps their role, loses the Mason proboard and cannot see earlier Cult messages', t => {
  const store = new Store(':memory:');
  t.after(() => store.db.close());
  const ids = Array.from({ length: 12 }, (_, i) => `p${i}`);
  for (const id of ids) addPlayer(store, id);
  const hall = new WerewolfHall(store, hooks(), seeded(), T0);
  const { id } = hall.host({ roomId: 'court', roomName: 'the Court', host: { id: ids[0], name: ids[0] }, setup: 'cult', speed: 'slow' }, T0);
  for (const actor of ids.slice(1)) hall.join(id, { id: actor, name: actor }, T0);
  hall.start(id, ids[0], T0);
  const day = hall.get(id)!;
  const leader = day.players.find(p => p.role === 'cult-leader')!;
  const mason = day.players.find(p => p.role === 'mason')!;
  const dusk = day.deadline!;
  hall.say(id, leader, 'cult', 'Before recruitment', dusk - 10);
  hall.order(id, leader.id, mason.id, dusk - 1);
  hall.tick(dusk);
  const recruited = hall.view(id, mason.id);
  assert.equal(recruited.you?.role, 'mason');
  assert.equal(recruited.you?.faction, 'cult');
  assert.ok(!recruited.channels.read.includes('masons'));
  assert.deepEqual(hall.messages(id, mason.id, 'cult'), []);
  hall.say(id, leader, 'cult', 'After recruitment', dusk + 1);
  const actionId = 'repeated-message-12345';
  hall.say(id, leader, 'cult', 'Send once', dusk + 2, actionId);
  const reopened = new WerewolfHall(store, hooks(), seeded(), dusk + 3);
  reopened.say(id, leader, 'cult', 'Send once', dusk + 4, actionId);
  assert.deepEqual(reopened.messages(id, mason.id, 'cult').map(message => message.text), ['After recruitment', 'Send once']);
});

test('Werewolf email requires verification, coalesces notices and retries with the same id before opt-out', async t => {
  const store = new Store(':memory:');
  t.after(() => store.db.close());
  const sent: { to: string; id: string; text: string }[] = [];
  let retry = true;
  const mail = new WerewolfMail(store, async message => {
    sent.push(message);
    if (message.subject === 'Werewolf post is waiting' && retry) { retry = false; throw Error('Temporary delivery failure'); }
  }, 'https://game.example');
  mail.enqueue(['a'], T0);
  await mail.flush(T0);
  assert.equal(sent.length, 0);
  await mail.begin('a', 'a@example.com', T0);
  const code = sent[0].text.match(/[a-f0-9]{12}/)![0];
  assert.throws(() => mail.confirm('b', code, T0), /didn’t match/);
  assert.equal(mail.confirm('a', code, T0).enabled, true);
  mail.enqueue(['a', 'b'], T0);
  mail.enqueue(['a'], T0 + 1_000);
  await mail.flush(T0 + HOUR);
  await mail.flush(T0 + 2 * HOUR);
  assert.equal(sent.length, 3, 'one code and two attempts for a single queued alert');
  assert.equal(sent[1].id, sent[2].id);
  assert.ok(sent.slice(1).every(message => message.to === 'a@example.com' && message.text.includes('https://game.example')));
  mail.enqueue(['a'], T0 + 2 * HOUR);
  assert.equal(mail.disable('a').enabled, false);
  await mail.flush(T0 + 3 * HOUR);
  assert.equal(sent.length, 3);
});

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

test('Phalla rejects late nominations and resolves saved target pairs and Bomb nominations after restart', t => {
  const store = new Store(':memory:');
  t.after(() => store.db.close());
  const ids = Array.from({ length: PHALLA_MIN_PLAYERS }, (_, i) => `p${i}`);
  for (const id of ids) addPlayer(store, id);
  const hall = new WerewolfHall(store, hooks(), seeded(), T0);
  const { id } = hall.host({ roomId: 'court', roomName: 'the Court', host: { id: ids[0], name: ids[0] },
    setup: 'phalla', speed: 'slow', revealRoles: false }, T0);
  for (const userId of ids.slice(1)) hall.join(id, { id: userId, name: userId }, T0);
  hall.start(id, ids[0], T0);
  const day = hall.get(id)!;
  const bomb = day.players.find(p => p.bomb)!;
  const driver = day.players.find(p => p.role === 'bus-driver')!;
  const [first, second] = day.players.filter(p => p.role === 'wolf');
  const deadline = day.deadline!;
  const beforeReminder = deadline - 2 * HOUR;
  hall.vote(id, driver.id, bomb.id, beforeReminder);
  hall.vote(id, driver.id, bomb.id, beforeReminder);
  hall.vote(id, driver.id, NOBODY, beforeReminder);
  hall.vote(id, driver.id, bomb.id, beforeReminder);
  hall.order(id, bomb.id, first.id, beforeReminder);
  hall.order(id, driver.id, first.id, beforeReminder, second.id);
  assert.throws(() => hall.order(id, driver.id, null, deadline), /Dusk has passed/);
  assert.throws(() => hall.vote(id, driver.id, NOBODY, deadline), /Dusk has passed/);

  const settlementHooks = hooks({ user: userId => store.userById(userId) });
  const reopened = new WerewolfHall(store, settlementHooks, seeded(), deadline + 1);
  const next = reopened.get(id)!;
  assert.equal(next.setup, 'phalla');
  assert.equal(next.day, 2);
  assert.equal(next.players.find(p => p.id === bomb.id)?.left?.how, 'vote');
  assert.equal(next.players.find(p => p.id === first.id)?.alive, true);
  assert.equal(next.players.find(p => p.id === second.id)?.left?.how, 'night');
  assert.equal(next.history[0].secondTargets?.[driver.id], second.id);
  assert.deepEqual(next.history[0].resolution?.find(order => order.kind === 'bomb'), {
    actor: bomb.id, kind: 'bomb', submitted: [first.id], effective: [second.id], outcome: 'killed', attackBatch: 0,
  });
  assert.deepEqual(next.history[0].interactionCandidates, [{ player: bomb.id, prize: 'second-address' }]);
  assert.equal(reopened.view(id, bomb.id).interactionAwards, undefined);
  assert.ok(!store.userById(bomb.id)!.data.collection.includes('second-address'));
  const spectator = reopened.view(id, 'spectator');
  assert.deepEqual(spectator.voteHistory.map(event => [event.sequence, event.previous, event.target, event.at]), [
    [1, null, bomb.id, beforeReminder], [2, bomb.id, NOBODY, beforeReminder], [3, NOBODY, bomb.id, beforeReminder],
  ]);
  assert.deepEqual(spectator.closedVotes, [{ day: 1, counts: { [bomb.id]: 1 }, target: bomb.id, outcome: 'eliminated' }]);
  assert.equal(spectator.history, null);
  assert.equal(reopened.view(id, bomb.id).history, null);
  assert.deepEqual(reopened.view(id, bomb.id).recaps, spectator.recaps);
  const [recap] = spectator.recaps;
  assert.equal(spectator.players.find(p => p.id === second.id)?.role, null);
  assert.ok(recap.lines.every(line => !/vanillager|goon|bomb/i.test(line)));
  assert.equal(reopened.post.list(driver.id).length, 2);
  const letter = reopened.post.list(driver.id).find(draft => draft.subject.startsWith('Day 1 '))!;
  assert.deepEqual(letter.lines.slice(0, recap.lines.length + 1), [recap.title, ...recap.lines]);
  reopened.tick(deadline + 2);
  assert.equal(reopened.post.list(driver.id).length, 2);
  assert.equal(reopened.view(id, 'spectator').recaps.length, 1);
  reopened.vote(id, driver.id, first.id, deadline + 2);
  const finishAt = reopened.get(id)!.deadline!;
  const cancelled = structuredClone(reopened.get(id)!);
  endGame(cancelled, cancelled.hostId);
  assert.equal(earnedInteractions(cancelled).size, 0);
  const abandoned = { ...cancelled, endedBy: null, abandoned: true as const };
  assert.equal(earnedInteractions(abandoned).size, 0);
  const settled = new WerewolfHall(store, settlementHooks, seeded(), finishAt);
  const result = settled.view(id, 'spectator');
  assert.ok(result.result);
  assert.equal(result.players.find(p => p.id === second.id)?.role, 'wolf');
  assert.deepEqual(result.recaps[0], recap, 'the published recap stays sealed even after the deal is revealed');
  assert.ok(result.history?.[0].resolution?.some(order => order.kind === 'bomb'));
  assert.ok(!JSON.stringify(result).includes('second-address'));
  assert.deepEqual(settled.view(id, bomb.id).interactionAwards, [{ day: 1, prize: 'second-address' }]);
  assert.equal(store.userById(bomb.id)!.data.inventory['second-address'], 1);
  assert.equal(settled.post.list(bomb.id).filter(letter => letter.lines.some(line => line.includes('Second Address'))).length, 1);
  const restarted = new WerewolfHall(store, settlementHooks, seeded(), finishAt + 1);
  assert.equal(restarted.post.list(bomb.id).length, settled.post.list(bomb.id).length);
  assert.equal(store.userById(bomb.id)!.data.inventory['second-address'], 1);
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

test('graveyard chat and role bets stay private, and saved bets score after the result', async t => {
  const store = new Store(':memory:');
  const game = new Game(store);
  t.after(() => { game.stop(); store.db.close(); });
  const ids = Array.from({ length: 8 }, (_, i) => `ghost-${i}`);
  const connections = new Map([...ids, 'observer'].map(id => [id, signIn(game, store, id, testUser())]));
  const ask = new Map([...connections].map(([id, connection]) => [id, requests(connection)]));
  for (const request of ask.values()) await request('room.enter', { roomId: 'court' });
  const host = ask.get(ids[0])!;
  const { id } = await host('werewolf.host', { setup: 'beginner', speed: 'slow', revealRoles: true });
  for (const guest of ids.slice(1)) await ask.get(guest)!('werewolf.join', { id });
  await host('werewolf.start', { id });
  const match = game.werewolf.get(id)!;
  const [first, second] = match.players.filter(p => p.role === 'wolf');
  const [ghost, otherGhost] = match.players.filter(p => p.role === 'villager' && p.id !== ids[0]);
  const departed = ask.get(ghost.id)!;
  const other = ask.get(otherGhost.id)!;
  const livingVillage = ask.get(match.players.find(p =>
    sideOf(p.role) === 'village' && p.id !== ghost.id && p.id !== otherGhost.id)!.id)!;
  const observer = ask.get('observer')!;
  const bet = { id, target: first.id, role: 'wolf' as const };
  await assert.rejects(departed('werewolf.bet', bet), /after you leave/);
  await departed('werewolf.leave', { id });
  await other('werewolf.leave', { id });
  await departed('werewolf.say', { id, channel: 'graveyard', text: 'Who has a guess?' });
  assert.ok(connections.get(otherGhost.id)!.sent.some(event => event.t === 'werewolf.message' && event.channel === 'graveyard'));
  assert.ok(!connections.get(ids[0])!.sent.some(event => event.t === 'werewolf.message' && event.channel === 'graveyard'));
  assert.equal((await other('werewolf.messages', { id, channel: 'graveyard' }))[0].text, 'Who has a guess?');
  await assert.rejects(observer('werewolf.messages', { id, channel: 'graveyard' }), /can’t read/);
  await assert.rejects(host('werewolf.say', { id, channel: 'graveyard', text: 'I am still alive' }), /can’t post/);

  await assert.rejects(departed('werewolf.bet', { ...bet, target: otherGhost.id }), /still hidden/);
  await assert.rejects(departed('werewolf.bet', { ...bet, role: 'mason' }), /listed roles/);
  const revision = match.revision;
  await departed('werewolf.bet', { ...bet, role: 'seer' });
  assert.deepEqual((await departed('werewolf.bet', { ...bet, role: null })).graveyard?.bets, {});
  assert.deepEqual((await departed('werewolf.bet', bet)).graveyard?.bets, { [first.id]: 'wolf' });
  assert.equal(match.revision, revision, 'private bets do not signal changes to other players');
  assert.deepEqual((await other('werewolf.view', { id })).graveyard?.bets, {});
  assert.equal((await other('werewolf.view', { id })).graveyard?.scores, null);
  assert.equal((await host('werewolf.view', { id })).graveyard, null);

  await livingVillage('werewolf.vote', { id, target: first.id });
  game.werewolf.tick(match.deadline!);
  await assert.rejects(departed('werewolf.bet', { ...bet, role: null }), /still hidden/);
  await livingVillage('werewolf.vote', { id, target: second.id });
  game.werewolf.tick(match.deadline!);
  await assert.rejects(departed('werewolf.bet', bet), /bets are closed/);
  await assert.rejects(livingVillage('werewolf.messages', { id, channel: 'graveyard' }), /can’t read/);
  await assert.rejects(observer('werewolf.messages', { id, channel: 'graveyard' }), /can’t read/);
  assert.equal((await observer('werewolf.view', { id })).graveyard, null);
  const reopened = new WerewolfHall(store, hooks(), seeded(), Date.now());
  assert.deepEqual(reopened.view(id, otherGhost.id).graveyard?.scores, [{ id: ghost.id, correct: 1, total: 1 }]);
  assert.deepEqual(reopened.view(id, ghost.id).graveyard?.bets, { [first.id]: 'wolf' });
  assert.equal(reopened.messages(id, otherGhost.id, 'graveyard')[0].text, 'Who has a guess?');
});

test('Werewolf destinations list live games in other rooms a player may visit', async t => {
  const store = new Store(':memory:');
  const game = new Game(store);
  t.after(() => { game.stop(); store.db.close(); });
  const home = 'apt-host';
  const host = requests(signIn(game, store, 'host', testUser(100, { apartmentId: home })));
  const guest = requests(signIn(game, store, 'guest', testUser()));
  store.saveRoom({
    id: home, name: 'The Lantern Flat', ownerId: 'host', ownerName: 'host',
    kind: 'apartment', shape: 'apartment', access: 'locked', layout: emptyLayout(), createdAt: 0,
  });
  await host('room.enter', { roomId: home });
  await guest('room.enter', { roomId: 'court' });
  const hosted = await host('werewolf.host', { speed: 'slow', revealRoles: true });
  assert.deepEqual(await guest('werewolf.destinations', {}), [], 'locked home');
  await host('room.settings', { access: 'friends' });
  assert.deepEqual(await guest('werewolf.destinations', {}), [], 'friends-only home');
  await host('room.settings', { name: 'The Lantern Room', access: 'open' });
  assert.deepEqual(await guest('werewolf.destinations', {}), [
    { id: hosted.id, roomId: home, roomName: 'The Lantern Room', speed: 'slow', phase: 'lobby' },
  ]);
  store.block('host', 'guest');
  assert.deepEqual(await guest('werewolf.destinations', {}), [], 'blocked visitor');
  store.unblock('host', 'guest');
  await guest('room.enter', { roomId: home });
  assert.deepEqual(await guest('werewolf.destinations', {}), [], 'already here');
  await guest('room.enter', { roomId: 'court' });
  await host('werewolf.end', { id: hosted.id });
  assert.deepEqual(await guest('werewolf.destinations', {}), [], 'game has ended');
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

test('correct graveyard guesses unlock all reached milestones without duplicating owned keepsakes', () => {
  const prizes = WEREWOLF_GUESS_MILESTONES.map(m => m.prize);
  for (const m of WEREWOLF_GUESS_MILESTONES) {
    assert.deepEqual(werewolfGuessPrizes(m.guesses - 1, prizes.filter(prize => prize !== m.prize)), []);
    assert.deepEqual(werewolfGuessPrizes(m.guesses, prizes.filter(prize => prize !== m.prize)), [m.prize]);
    assert.deepEqual(werewolfGuessPrizes(m.guesses, prizes), []);
  }
  assert.deepEqual(werewolfGuessPrizes(WEREWOLF_GUESS_MILESTONES.at(-1)!.guesses, []), prizes);
});

test('a final dusk pays both tracks together and credits only correct bets after elimination', t => {
  const store = new Store(':memory:');
  t.after(() => store.db.close());
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  const firstGuessMilestone = WEREWOLF_GUESS_MILESTONES[0];
  for (const id of ids) addPlayer(store, id, testUser(0, { werewolfCorrectGuesses: firstGuessMilestone.guesses - 1 }));
  const h = hooks({ user: id => store.userById(id) });
  const hall = new WerewolfHall(store, h, seeded(), T0);
  const game = hall.host({ roomId: 'court', roomName: 'the Court', host: { id: 'a', name: 'a' }, speed: 'slow' }, T0);
  for (const id of ids.slice(1)) hall.join(game.id, { id, name: id }, T0);
  hall.start(game.id, 'a', T0);
  const wolf = game.players.find(p => p.role === 'wolf')!;
  const [victim, walked, voter] = game.players.filter(p => p.role === 'villager');
  hall.order(game.id, wolf.id, victim.id, T0 + 1);
  hall.tick(game.deadline!);
  assert.equal(game.players.find(p => p.id === victim.id)?.left?.how, 'night');
  const beforeDusk = game.deadline! - 2 * HOUR;
  hall.leave(game.id, walked.id, beforeDusk);
  hall.bet(game.id, victim.id, wolf.id, 'wolf', beforeDusk);
  hall.bet(game.id, victim.id, voter.id, 'seer', beforeDusk);
  hall.bet(game.id, walked.id, wolf.id, 'wolf', beforeDusk);
  assert.deepEqual(rewardedRoleGuesses(game), [], 'live guesses are not settled');
  hall.vote(game.id, voter.id, wolf.id, beforeDusk);
  const dusk = game.deadline!;
  hall.tick(dusk);
  const data = store.userById(victim.id)!.data;
  assert.equal(data.werewolfWins, 1);
  assert.equal(data.werewolfCorrectGuesses, firstGuessMilestone.guesses);
  assert.ok(data.collection.includes(WEREWOLF_PRIZE));
  assert.ok(data.collection.includes(firstGuessMilestone.prize));
  assert.equal(h.log.filter(entry => entry === `rewarded:${victim.id}`).length, 1);
  assert.equal(store.userById(walked.id)!.data.werewolfCorrectGuesses, firstGuessMilestone.guesses - 1);
  assert.deepEqual(rewardedRoleGuesses({ ...game, endedBy: 'host' }), []);
  assert.deepEqual(rewardedRoleGuesses({ ...game, winner: null }), [], 'an abandoned game does not pay');
  const reopened = new WerewolfHall(store, h, seeded(), dusk + 1);
  reopened.tick(dusk + HOUR);
  assert.equal(store.userById(victim.id)!.data.werewolfCorrectGuesses, firstGuessMilestone.guesses);
  assert.equal(h.log.filter(entry => entry === `rewarded:${victim.id}`).length, 1);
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
