// Werewolf: the party game hosted in a room (docs/plan-werewolf.md).
//
// The rules live here once. The server keeps each game as a `WerewolfGame` and changes it
// only through the functions below, which never read the clock or Math.random themselves:
// the caller passes `now` and an `rng`, so any game can be replayed in a test. What a player
// may see comes from `viewFor`, and nothing else turns a game into something a client gets.
//
// Two speeds share the rules:
//  - an evening game plays the night out in the room, in seconds;
//  - a slow game gives each day a real 24 hours. Night orders are given during the day, and
//    at dusk the vote runs, then the night, and everyone gets a letter.

import { TABLE_RECONNECT_SECONDS } from './boardGame';

export type WerewolfSpeed = 'evening' | 'slow';
export type RoleId = 'villager' | 'wolf' | 'seer' | 'doctor';
export type Side = 'village' | 'wolves';
export type NightAction = 'take' | 'see' | 'protect';
export type Channel = 'village' | 'wolves' | 'graveyard';

export interface RoleDef {
  id: RoleId;
  name: string;
  side: Side;
  /** What the role does at night, if anything. */
  night: NightAction | null;
  /** Players with this role know each other and share a channel. */
  team: boolean;
  /** Who gets the role: the smallest game that has one, and how many for a given size. */
  count(players: number): number;
  /** The role card: what you do and how you win. Plain enough for a first game. */
  card: string;
}

/** Every role. Nothing else in the engine names a role, so adding one is a row here. */
export const ROLES: Record<RoleId, RoleDef> = {
  wolf: {
    id: 'wolf', name: 'Wolf', side: 'wolves', night: 'take', team: true,
    count: players => Math.floor((players + 1) / 4),
    card: 'Each night, choose a villager with the other wolves. By day, blend in. The wolves win once there are as many of you as everyone else.',
  },
  seer: {
    id: 'seer', name: 'Seer', side: 'village', night: 'see', team: false,
    count: players => players >= 5 ? 1 : 0,
    card: 'Each night, ask about one player and learn whether they’re a wolf. Deciding when to share what you know is the hard part.',
  },
  doctor: {
    id: 'doctor', name: 'Doctor', side: 'village', night: 'protect', team: false,
    count: players => players >= 7 ? 1 : 0,
    card: 'Each night, protect one player from the wolves. You can protect yourself, but never the same player two nights running.',
  },
  villager: {
    id: 'villager', name: 'Villager', side: 'village', night: null, team: false,
    count: () => 0, // everyone left over
    card: 'Listen, argue and vote. The village wins when the last wolf is gone.',
  },
};
export const ROLE_LIST = Object.values(ROLES);

export const WEREWOLF_MIN_PLAYERS = 5;
export const WEREWOLF_MAX_PLAYERS = 16;
/** Win this many counted games for the keepsake. */
export const WEREWOLF_WINS = 1;
export const WEREWOLF_PRIZE = 'harvest-moon-lamp';
/** More keepsakes for more counted wins, on either side. */
export const WEREWOLF_MILESTONES = [
  { wins: 5, prize: 'night-watch-lantern' },
  { wins: 10, prize: 'seers-crystal' },
  { wins: 50, prize: 'moonlit-weathervane' },
] as const;

/** The keepsakes a player with this many counted wins has earned and doesn't have yet. */
export function werewolfPrizes(wins: number, collection: readonly string[]): string[] {
  return [{ wins: WEREWOLF_WINS, prize: WEREWOLF_PRIZE }, ...WEREWOLF_MILESTONES]
    .filter(m => wins >= m.wins && !collection.includes(m.prize)).map(m => m.prize);
}
export const WEREWOLF_RECONNECT_SECONDS = TABLE_RECONNECT_SECONDS;
/** A vote for nobody. */
export const NOBODY = 'nobody';

export const WEREWOLF_TIMINGS = {
  evening: {
    /** A day lasts `dayBase + dayPerPlayer × living players` seconds, up to `dayMax`. */
    dayBase: 60, dayPerPlayer: 20, dayMax: 300,
    firstNight: 30,
    night: 45,
    /** A night never ends early before this many seconds. */
    nightMin: 15,
    lastWords: 15,
    /** An evening lobby nobody starts closes after this many minutes. */
    lobbyMinutes: 30,
  },
  slow: {
    dayHours: 24,
    /** The first day runs to the first dusk at least this many hours away. */
    firstDayMinHours: 12,
    /** The reminder letter goes out this long before dusk. */
    reminderMinutes: 60,
    /** Days in a row without a vote before a player is sent home. */
    quietDays: 2,
    /** A slow lobby nobody starts closes after this many days. */
    lobbyDays: 7,
  },
  /** A finished game stays readable for this many days. */
  keepDays: 7,
} as const;

export const MESSAGE_MAX = 280;

export interface WerewolfPlayer {
  id: string;
  name: string;
  role: RoleId | null;
  alive: boolean;
  /** How they left the game, if they have. */
  left: { day: number; how: 'vote' | 'night' | 'home' } | null;
  /** Evening games: when an absent player's grace runs out, and whether it has. */
  awayUntil: number | null;
  away: boolean;
  /** Slow games: days in a row without a vote. */
  missed: number;
}

/** One night (or dusk), kept for the result. */
export interface NightRecord {
  day: number;
  votedOut: string | null;
  taken: string | null;
  saved: boolean;
  sentHome: string[];
  orders: Record<string, string>;
}

/** What everyone has been told, in order. */
export type NewsItem =
  | { kind: 'start'; day: number }
  | { kind: 'votedOut'; day: number; who: string; role: RoleId | null }
  | { kind: 'noVote'; day: number }
  | { kind: 'taken'; day: number; who: string; role: RoleId | null }
  | { kind: 'quietNight'; day: number }
  | { kind: 'sentHome'; day: number; who: string; role: RoleId | null }
  | { kind: 'over'; day: number; winner: Side | null };

export interface WerewolfGame {
  id: string;
  roomId: string;
  roomName: string;
  hostId: string;
  hostName: string;
  speed: WerewolfSpeed;
  /** Show a player's role when they leave. */
  revealRoles: boolean;
  /** Slow games: dusk as minutes after midnight UTC (the host picks it in their own time). */
  duskMinute: number;
  phase: 'lobby' | 'night' | 'day' | 'lastWords' | 'over';
  /** 0 is the first night of an evening game; day 1 is the first day. */
  day: number;
  revision: number;
  createdAt: number;
  deadline: number | null;
  players: WerewolfPlayer[];
  /** voter → player id or NOBODY. */
  votes: Record<string, string>;
  /** actor → target, for tonight (or tonight's orders in a slow game). */
  orders: Record<string, string>;
  /** doctor → the player they protected last night. */
  lastProtected: Record<string, string>;
  /** seer → what they've learned. */
  seen: Record<string, { day: number; target: string; wolf: boolean }[]>;
  news: NewsItem[];
  history: NightRecord[];
  lastWords: string | null;
  winner: Side | null;
  endedBy: 'host' | null;
  /** Slow games: the day whose reminder has gone out. */
  reminded: number;
  /** Whether wins were paid (counted games only). */
  settled: boolean;
}

/** A letter the engine wants posted. The server adds the id and the date. */
export interface LetterDraft {
  to: string;
  subject: string;
  /** Plain lines. `{at}` in a line is replaced with `at` in the reader's own time. */
  lines: string[];
  at?: number;
}

export class WerewolfError extends Error {}
const no = (message: string): never => { throw new WerewolfError(message); };

// ---------------------------------------------------------------- helpers

export const roleOf = (game: WerewolfGame, id: string) => game.players.find(p => p.id === id)?.role ?? null;
export const sideOf = (role: RoleId | null): Side | null => role ? ROLES[role].side : null;
const player = (game: WerewolfGame, id: string) => game.players.find(p => p.id === id);
const nameOf = (game: WerewolfGame, id: string) => player(game, id)?.name ?? 'Someone';
export const living = (game: WerewolfGame) => game.players.filter(p => p.alive);
/** Living players who can still act: in an evening game, not wandered off. */
const active = (game: WerewolfGame) => living(game).filter(p => !p.away);
export const isLive = (game: WerewolfGame) => game.phase !== 'over';
const minutes = (n: number) => n * 60_000;
const hours = (n: number) => n * 3_600_000;

/** How many of each role a game of this size deals. Wolves, seer and doctor come from their
 *  rows; everyone else is a villager. */
export function roleCounts(players: number): Record<RoleId, number> {
  const counts = Object.fromEntries(ROLE_LIST.map(r => [r.id, r.count(players)])) as Record<RoleId, number>;
  counts.villager = players - ROLE_LIST.reduce((n, r) => n + (r.id === 'villager' ? 0 : counts[r.id]), 0);
  return counts;
}

export function dealRoles(ids: string[], rng: () => number): Record<string, RoleId> {
  const order = ids.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const roles: RoleId[] = [];
  for (const [role, n] of Object.entries(roleCounts(ids.length)) as [RoleId, number][]) for (let i = 0; i < n; i++) roles.push(role);
  return Object.fromEntries(order.map((id, i) => [id, roles[i]]));
}

export function eveningDaySeconds(livingPlayers: number) {
  const t = WEREWOLF_TIMINGS.evening;
  return Math.min(t.dayMax, t.dayBase + t.dayPerPlayer * livingPlayers);
}

/** The first dusk after `after`, at `duskMinute` past midnight UTC. */
export function nextDusk(after: number, duskMinute: number): number {
  const day = 86_400_000;
  let at = Math.floor(after / day) * day + minutes(duskMinute);
  while (at <= after) at += day;
  return at;
}

function tally(votes: Record<string, string>, voters: Set<string>) {
  const counts = new Map<string, number>();
  for (const [voter, target] of Object.entries(votes)) if (voters.has(voter)) counts.set(target, (counts.get(target) ?? 0) + 1);
  return counts;
}

/** The single most-chosen target, or null on a tie or no choices. */
function leader(counts: Map<string, number>): string | null {
  let best: string | null = null, top = 0, tied = false;
  for (const [target, n] of counts) {
    if (n > top) { best = target; top = n; tied = false; } else if (n === top) tied = true;
  }
  return tied ? null : best;
}

export function voteCounts(game: WerewolfGame) {
  return tally(game.votes, new Set(active(game).map(p => p.id)));
}

/** The winning side, if either has won. */
export function winnerOf(game: WerewolfGame): Side | null {
  const alive = living(game);
  const wolves = alive.filter(p => sideOf(p.role) === 'wolves').length;
  if (wolves === 0) return 'village';
  if (wolves >= alive.length - wolves) return 'wolves';
  return null;
}

/** The night action a player can take now, if any. */
export function orderFor(game: WerewolfGame, id: string): NightAction | null {
  const p = player(game, id);
  if (!p?.alive || p.away || !p.role) return null;
  const action = ROLES[p.role].night;
  if (!action) return null;
  if (game.speed === 'slow' ? game.phase !== 'day' : game.phase !== 'night') return null;
  // The first night of an evening game is quiet: wolves meet and the seer looks.
  if (game.speed === 'evening' && game.day === 0 && action !== 'see') return null;
  return action;
}

// ---------------------------------------------------------------- setting up

export function newGame(fields: { id: string; roomId: string; roomName: string; host: { id: string; name: string }; speed: WerewolfSpeed; revealRoles?: boolean; duskMinute?: number }, now: number): WerewolfGame {
  const { slow, evening } = WEREWOLF_TIMINGS;
  const game: WerewolfGame = {
    id: fields.id, roomId: fields.roomId, roomName: fields.roomName,
    hostId: fields.host.id, hostName: fields.host.name, speed: fields.speed,
    revealRoles: fields.revealRoles ?? true,
    duskMinute: ((Math.round(fields.duskMinute ?? 21 * 60) % 1440) + 1440) % 1440,
    phase: 'lobby', day: 0, revision: 0, createdAt: now,
    deadline: now + (fields.speed === 'slow' ? hours(24 * slow.lobbyDays) : minutes(evening.lobbyMinutes)),
    players: [], votes: {}, orders: {}, lastProtected: {}, seen: {}, news: [], history: [],
    lastWords: null, winner: null, endedBy: null, reminded: 0, settled: false,
  };
  joinGame(game, fields.host, now);
  return game;
}

export function joinGame(game: WerewolfGame, who: { id: string; name: string }, _now: number) {
  if (game.phase !== 'lobby') no('This game has already started');
  if (player(game, who.id)) return;
  if (game.players.length >= WEREWOLF_MAX_PLAYERS) no(`This game is full: ${WEREWOLF_MAX_PLAYERS} is the most it takes`);
  game.players.push({ id: who.id, name: who.name, role: null, alive: true, left: null, awayUntil: null, away: false, missed: 0 });
}

/** Leave the lobby, or walk out of a game in play (which counts as being sent home). */
export function leaveGame(game: WerewolfGame, id: string, now: number, rng: () => number): LetterDraft[] {
  const p = player(game, id);
  if (!p) return [];
  if (game.phase === 'lobby') {
    game.players = game.players.filter(q => q.id !== id);
    if (!game.players.length) { finish(game, null); return []; }
    if (game.hostId === id) { game.hostId = game.players[0].id; game.hostName = game.players[0].name; }
    return [];
  }
  if (!p.alive || !isLive(game)) return [];
  sendHome(game, p);
  return afterDeparture(game, now, rng);
}

export function startGame(game: WerewolfGame, by: string, now: number, rng: () => number): LetterDraft[] {
  if (game.phase !== 'lobby') no('This game has already started');
  if (by !== game.hostId) no(`Only ${game.hostName} can start this game`);
  if (game.players.length < WEREWOLF_MIN_PLAYERS) no(`It takes ${WEREWOLF_MIN_PLAYERS} players to start. ${game.players.length} so far.`);
  const roles = dealRoles(game.players.map(p => p.id), rng);
  for (const p of game.players) p.role = roles[p.id];
  game.news.push({ kind: 'start', day: game.speed === 'slow' ? 1 : 0 });
  if (game.speed === 'evening') {
    game.phase = 'night';
    game.day = 0;
    game.deadline = now + WEREWOLF_TIMINGS.evening.firstNight * 1000;
    return [];
  }
  game.phase = 'day';
  game.day = 1;
  game.deadline = nextDusk(now + hours(WEREWOLF_TIMINGS.slow.firstDayMinHours), game.duskMinute);
  return game.players.map(p => roleLetter(game, p));
}

/** The host calls the game off for everyone. Nobody wins. */
export function endGame(game: WerewolfGame, by: string): LetterDraft[] {
  if (by !== game.hostId) no(`Only ${game.hostName} can end this game`);
  if (!isLive(game)) return [];
  const started = game.phase !== 'lobby';
  game.endedBy = 'host';
  finish(game, null);
  return started && game.speed === 'slow' ? game.players.map(p => resultLetter(game, p.id, [`${game.hostName} ended the game early, so nobody won.`])) : [];
}

// ---------------------------------------------------------------- playing

export function castVote(game: WerewolfGame, voter: string, target: string) {
  const p = player(game, voter);
  if (!p) no('You’re not in this game');
  if (game.phase !== 'day') no(game.phase === 'night' ? 'Votes are for the daytime' : 'Voting is closed');
  if (!p!.alive) no('You’ve left the game, so you can’t vote');
  if (p!.away) no('Come back into the room to vote');
  if (target !== NOBODY && !player(game, target)?.alive) no('Vote for someone still in the game');
  game.votes[voter] = target;
  p!.missed = 0;
}

/** True when one name has a strict majority of the players who can vote. */
export function hasMajority(game: WerewolfGame) {
  const counts = voteCounts(game);
  const top = leader(counts);
  return !!top && top !== NOBODY && counts.get(top)! * 2 > active(game).length;
}

export function giveOrder(game: WerewolfGame, actor: string, target: string) {
  const action = orderFor(game, actor);
  if (!action) no(game.speed === 'slow' ? 'You have no order to give' : 'You have nothing to do tonight');
  const t = player(game, target);
  if (!t?.alive) no('Choose someone still in the game');
  if (action === 'take' && sideOf(t!.role) === 'wolves') no('Choose someone who isn’t a wolf');
  if (action === 'see' && target === actor) no('Choose someone else to ask about');
  if (action === 'protect' && game.lastProtected[actor] === target) no('You protected them last night. Choose someone else.');
  game.orders[actor] = target;
}

/** Whether everyone with something to do tonight has done it (evening games end the night early). */
function nightDone(game: WerewolfGame) {
  return active(game).every(p => !orderFor(game, p.id) || game.orders[p.id]);
}

/** Run the night's orders: the doctor's protection, the wolves' choice, the seer's question. */
function resolveNight(game: WerewolfGame, record: NightRecord) {
  const actors = active(game).filter(p => orderFor(game, p.id));
  const orders = Object.fromEntries(actors.filter(p => game.orders[p.id] && player(game, game.orders[p.id])?.alive).map(p => [p.id, game.orders[p.id]]));
  record.orders = orders;
  const protectedIds = new Set<string>();
  game.lastProtected = {};
  for (const p of actors) if (ROLES[p.role!].night === 'protect' && orders[p.id]) {
    protectedIds.add(orders[p.id]);
    game.lastProtected[p.id] = orders[p.id];
  }
  const wolves = actors.filter(p => ROLES[p.role!].night === 'take');
  const choice = leader(tally(orders, new Set(wolves.map(p => p.id))));
  if (choice && protectedIds.has(choice)) record.saved = true;
  else if (choice) {
    const victim = player(game, choice)!;
    victim.alive = false;
    victim.left = { day: game.day, how: 'night' };
    record.taken = choice;
  }
  for (const p of actors) if (ROLES[p.role!].night === 'see' && orders[p.id]) {
    (game.seen[p.id] ??= []).push({ day: game.day, target: orders[p.id], wolf: sideOf(roleOf(game, orders[p.id])) === 'wolves' });
  }
  game.news.push(record.taken
    ? { kind: 'taken', day: game.day, who: record.taken, role: game.revealRoles ? roleOf(game, record.taken) : null }
    : { kind: 'quietNight', day: game.day });
  game.orders = {};
}

/** Run the day's vote. Returns who the village sent packing, if anyone. */
function resolveVote(game: WerewolfGame, record: NightRecord) {
  const out = leader(voteCounts(game));
  game.votes = {};
  if (!out || out === NOBODY) { game.news.push({ kind: 'noVote', day: game.day }); return null; }
  const p = player(game, out)!;
  p.alive = false;
  p.left = { day: game.day, how: 'vote' };
  record.votedOut = out;
  // Orders from or aimed at them are dropped: it's up to the wolves to watch the vote.
  delete game.orders[out];
  for (const [actor, target] of Object.entries(game.orders)) if (target === out) delete game.orders[actor];
  game.news.push({ kind: 'votedOut', day: game.day, who: out, role: game.revealRoles ? p.role : null });
  return out;
}

function sendHome(game: WerewolfGame, p: WerewolfPlayer) {
  p.alive = false;
  p.left = { day: game.day, how: 'home' };
  delete game.votes[p.id];
  delete game.orders[p.id];
  game.news.push({ kind: 'sentHome', day: game.day, who: p.id, role: game.revealRoles ? p.role : null });
}

function finish(game: WerewolfGame, winner: Side | null) {
  game.phase = 'over';
  game.winner = winner;
  game.deadline = null;
  game.lastWords = null;
  game.news.push({ kind: 'over', day: game.day, winner });
}

/** Someone left outside the usual order (walked out, sent home): check for a winner. */
function afterDeparture(game: WerewolfGame, _now: number, _rng: () => number): LetterDraft[] {
  const w = winnerOf(game);
  if (!w) return [];
  finish(game, w);
  return game.speed === 'slow' ? game.players.map(p => resultLetter(game, p.id, [])) : [];
}

/** Move the game on when its deadline passes (and end an evening night or day early when it
 *  can). The server calls this every second. Returns the letters to post. */
export function tickGame(game: WerewolfGame, now: number, rng: () => number): LetterDraft[] {
  if (game.phase === 'over') return [];
  const due = game.deadline !== null && now >= game.deadline;
  if (game.phase === 'lobby') {
    if (due) finish(game, null);
    return [];
  }
  if (game.speed === 'slow') {
    if (due) return dusk(game, now);
    return remind(game, now);
  }
  const t = WEREWOLF_TIMINGS.evening;
  // Everyone still in has wandered off: the game is abandoned, and nobody wins.
  if (!active(game).length) { finish(game, null); return []; }
  // A night ends early once everyone has acted, but never before `nightMin`, so there's time
  // to read your role and the timing gives less away.
  const nightStart = (game.deadline ?? now) - (game.day === 0 ? t.firstNight : t.night) * 1000;
  if (game.phase === 'night' && (due || (nightDone(game) && now >= nightStart + t.nightMin * 1000))) {
    const record: NightRecord = { day: game.day, votedOut: null, taken: null, saved: false, sentHome: [], orders: {} };
    if (game.day > 0) resolveNight(game, record);
    else {
      // The first night: only the seer looks.
      const seers = active(game).filter(p => orderFor(game, p.id) === 'see' && game.orders[p.id]);
      for (const p of seers) (game.seen[p.id] ??= []).push({ day: 0, target: game.orders[p.id], wolf: sideOf(roleOf(game, game.orders[p.id])) === 'wolves' });
      record.orders = Object.fromEntries(seers.map(p => [p.id, game.orders[p.id]]));
      game.orders = {};
    }
    game.history.push(record);
    const w = winnerOf(game);
    if (w) { finish(game, w); return []; }
    game.phase = 'day';
    game.day++;
    game.deadline = now + eveningDaySeconds(living(game).length) * 1000;
    return [];
  }
  if (game.phase === 'day' && (due || hasMajority(game))) {
    const record: NightRecord = { day: game.day, votedOut: null, taken: null, saved: false, sentHome: [], orders: {} };
    const out = resolveVote(game, record);
    game.history.push(record);
    const w = winnerOf(game);
    if (w) { finish(game, w); return []; }
    if (out) {
      game.phase = 'lastWords';
      game.lastWords = out;
      game.deadline = now + t.lastWords * 1000;
    } else {
      game.phase = 'night';
      game.deadline = now + t.night * 1000;
    }
    return [];
  }
  if (game.phase === 'lastWords' && due) {
    game.phase = 'night';
    game.lastWords = null;
    game.deadline = now + t.night * 1000;
  }
  return [];
}

/** A slow game's dusk: the vote, then the night, then the quiet, checking for a winner after
 *  each, and a letter to everyone. */
function dusk(game: WerewolfGame, now: number): LetterDraft[] {
  const record: NightRecord = { day: game.day, votedOut: null, taken: null, saved: false, sentHome: [], orders: {} };
  // Who voted today, before the vote clears.
  const voted = new Set(Object.keys(game.votes));
  const seenBefore = Object.fromEntries(Object.entries(game.seen).map(([id, list]) => [id, list.length]));
  const protectors = active(game).filter(p => orderFor(game, p.id) === 'protect').map(p => p.id);
  resolveVote(game, record);
  let winner = winnerOf(game);
  if (!winner) {
    resolveNight(game, record);
    winner = winnerOf(game);
  }
  if (!winner) {
    for (const p of living(game)) {
      p.missed = voted.has(p.id) ? 0 : p.missed + 1;
      if (p.missed >= WEREWOLF_TIMINGS.slow.quietDays) { sendHome(game, p); record.sentHome.push(p.id); }
    }
    winner = winnerOf(game);
  }
  game.orders = {};
  game.votes = {};
  game.history.push(record);
  const day = game.day;
  if (winner) finish(game, winner);
  else {
    game.day++;
    game.deadline = nextDusk(now, game.duskMinute);
  }
  return game.players.map(p => duskLetter(game, p, record, day, seenBefore[p.id] ?? 0, protectors.includes(p.id)));
}

function remind(game: WerewolfGame, now: number): LetterDraft[] {
  if (game.phase !== 'day' || game.deadline === null || game.reminded >= game.day) return [];
  if (now < game.deadline - minutes(WEREWOLF_TIMINGS.slow.reminderMinutes)) return [];
  game.reminded = game.day;
  const letters: LetterDraft[] = [];
  for (const p of living(game)) {
    const lines: string[] = [];
    if (!game.votes[p.id]) lines.push('You haven’t voted yet.');
    if (orderFor(game, p.id) && !game.orders[p.id]) lines.push('You haven’t given your order yet.');
    if (!lines.length) continue;
    letters.push({ to: p.id, subject: `Dusk is coming at ${game.roomName}`, at: game.deadline, lines: [`Day ${game.day} ends at {at}.`, ...lines] });
  }
  return letters;
}

/** Evening games: who's in the room. Absent players get a grace period, then wander off:
 *  they stop voting and their night action is skipped until they're back. In the lobby,
 *  they lose their place instead. */
export function presence(game: WerewolfGame, present: Set<string>, now: number) {
  if (game.speed !== 'evening' || game.phase === 'over') return false;
  let changed = false;
  for (const p of [...game.players]) {
    if (!p.alive) continue;
    if (present.has(p.id)) {
      if (p.awayUntil !== null || p.away) { p.awayUntil = null; p.away = false; changed = true; }
      continue;
    }
    if (p.awayUntil === null) { p.awayUntil = now + WEREWOLF_RECONNECT_SECONDS * 1000; changed = true; continue; }
    if (p.away || now < p.awayUntil) continue;
    changed = true;
    if (game.phase === 'lobby') {
      game.players = game.players.filter(q => q.id !== p.id);
      if (!game.players.length) finish(game, null);
      else if (game.hostId === p.id) { game.hostId = game.players[0].id; game.hostName = game.players[0].name; }
    } else {
      p.away = true;
      delete game.votes[p.id];
      delete game.orders[p.id];
    }
  }
  return changed;
}

// ---------------------------------------------------------------- talking

/** Which channels a player (or a spectator, if they're not in the game) can read and write. */
export function channelsFor(game: WerewolfGame, id: string): { read: Channel[]; write: Channel[] } {
  const p = player(game, id);
  if (game.phase === 'over') return { read: ['village', 'wolves', 'graveyard'], write: p ? ['village'] : [] };
  if (!p) return { read: ['village'], write: [] };
  if (game.phase === 'lobby') return { read: ['village'], write: ['village'] };
  const wolf = sideOf(p.role) === 'wolves';
  if (!p.alive) {
    const lastWords = game.phase === 'lastWords' && game.lastWords === id;
    return { read: ['village', 'graveyard', ...(wolf ? ['wolves' as const] : [])], write: lastWords ? ['village', 'graveyard'] : ['graveyard'] };
  }
  const read: Channel[] = ['village', ...(wolf ? ['wolves' as const] : [])];
  const villageOpen = game.speed === 'slow' || game.phase === 'day';
  return { read, write: [...(villageOpen && !p.away ? ['village' as const] : []), ...(wolf ? ['wolves' as const] : [])] };
}

/** Evening games use room chat as the village channel. Null if this player may speak. */
export function roomChatBlock(game: WerewolfGame, id: string): string | null {
  if (game.speed !== 'evening' || game.phase === 'lobby' || game.phase === 'over') return null;
  const p = player(game, id);
  if (!p) return null;
  if (!p.alive) return game.lastWords === id ? null : 'You’ve left the game. Talk in the graveyard until it’s over.';
  if (game.phase === 'night') return sideOf(p.role) === 'wolves' ? 'It’s night. Talk to the other wolves in the game panel.' : 'It’s night. The village talks again in the morning.';
  return null;
}

// ---------------------------------------------------------------- what players see

export interface WerewolfPlayerView {
  id: string;
  name: string;
  alive: boolean;
  away: boolean;
  left: WerewolfPlayer['left'];
  /** Known to this viewer: their own, a teammate's, a revealed one, or all at the end. */
  role: RoleId | null;
}

export interface WerewolfView {
  id: string;
  roomId: string;
  roomName: string;
  hostId: string;
  hostName: string;
  speed: WerewolfSpeed;
  revealRoles: boolean;
  duskMinute: number;
  phase: WerewolfGame['phase'];
  day: number;
  deadline: number | null;
  revision: number;
  players: WerewolfPlayerView[];
  /** Votes are public. */
  votes: Record<string, string>;
  news: NewsItem[];
  lastWords: string | null;
  winner: Side | null;
  endedBy: 'host' | null;
  channels: { read: Channel[]; write: Channel[] };
  /** Your own part, if you're playing. */
  you: null | {
    role: RoleId | null;
    alive: boolean;
    order: NightAction | null;
    target: string | null;
    /** Who you can't choose tonight (the doctor's last patient). */
    barred: string | null;
    seen: { day: number; target: string; wolf: boolean }[];
    /** Your team's current picks (wolves see each other's). */
    team: Record<string, string | null>;
  };
  /** At the end: every night's orders. */
  history: NightRecord[] | null;
}

export function viewFor(game: WerewolfGame, viewer: string): WerewolfView {
  const me = player(game, viewer);
  const over = game.phase === 'over';
  const myRole = me?.role ?? null;
  const teamRole = myRole && ROLES[myRole].team ? myRole : null;
  const known = (p: WerewolfPlayer): RoleId | null => {
    if (!p.role) return null;
    if (over || p.id === viewer) return p.role;
    if (teamRole && p.role === teamRole) return p.role;
    if (!p.alive && game.revealRoles) return p.role;
    return null;
  };
  const news = game.news.map(n => ('role' in n && !game.revealRoles && !over ? { ...n, role: null } : n));
  return {
    id: game.id, roomId: game.roomId, roomName: game.roomName, hostId: game.hostId, hostName: game.hostName,
    speed: game.speed, revealRoles: game.revealRoles, duskMinute: game.duskMinute,
    phase: game.phase, day: game.day, deadline: game.deadline, revision: game.revision,
    players: game.players.map(p => ({ id: p.id, name: p.name, alive: p.alive, away: p.away, left: p.left, role: known(p) })),
    votes: { ...game.votes },
    news: news as NewsItem[],
    lastWords: game.lastWords, winner: game.winner, endedBy: game.endedBy,
    channels: channelsFor(game, viewer),
    you: me ? {
      role: myRole, alive: me.alive,
      order: orderFor(game, viewer),
      target: game.orders[viewer] ?? null,
      barred: game.lastProtected[viewer] ?? null,
      seen: game.seen[viewer] ?? [],
      team: teamRole && me.alive ? Object.fromEntries(game.players.filter(p => p.role === teamRole && p.alive).map(p => [p.id, game.orders[p.id] ?? null])) : {},
    } : null,
    history: over ? game.history : null,
  };
}

// ---------------------------------------------------------------- words

const roleName = (role: RoleId | null) => role ? ROLES[role].name.toLowerCase() : null;
const article = (word: string) => /^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`;
const winnerLine = (w: Side | null) => w === 'village' ? 'The village wins: the last wolf is gone.' : w === 'wolves' ? 'The wolves win: there are as many of them as everyone else.' : 'Nobody won.';

/** One line of news, as the narrator says it. */
export function newsLine(n: NewsItem, name: (id: string) => string): string {
  const was = (who: string, role: RoleId | null) => role ? ` ${name(who)} was ${article(roleName(role)!)}.` : '';
  switch (n.kind) {
    case 'start': return n.day === 0 ? 'Night falls on the first night. The wolves find each other.' : 'The game begins. Night orders are due by dusk.';
    case 'votedOut': return `The village sent ${name(n.who)} packing.${was(n.who, n.role)}`;
    case 'noVote': return 'The village couldn’t agree, so nobody was sent packing.';
    case 'taken': return `${name(n.who)} was taken in the night.${was(n.who, n.role)}`;
    case 'quietNight': return 'Nobody was taken in the night.';
    case 'sentHome': return `${name(n.who)} went quiet and was sent home.${was(n.who, n.role)}`;
    case 'over': return winnerLine(n.winner);
  }
}

function roleLetter(game: WerewolfGame, p: WerewolfPlayer): LetterDraft {
  const role = ROLES[p.role!];
  const lines = [role.card];
  if (role.team) {
    const others = game.players.filter(q => q.id !== p.id && q.role === p.role).map(q => q.name);
    lines.push(others.length ? `The other ${role.name.toLowerCase()}${others.length > 1 ? 's are' : ' is'} ${others.join(' and ')}.` : `You’re the only ${role.name.toLowerCase()}.`);
  }
  if (role.night) lines.push('Give your order in the game panel before dusk. You can change it until then.');
  lines.push('Vote in the game panel, and change your vote as often as you like. Day 1 ends at {at}.');
  return { to: p.id, subject: `You’re ${article(role.name.toLowerCase())} at ${game.roomName}`, lines, at: game.deadline ?? undefined };
}

function duskLetter(game: WerewolfGame, p: WerewolfPlayer, record: NightRecord, day: number, seenBefore: number, protector: boolean): LetterDraft {
  const name = (id: string) => nameOf(game, id);
  const lines = game.news.filter(n => n.day === day && n.kind !== 'over' && n.kind !== 'start').map(n => newsLine(viewNews(game, n), name));
  // Private lines for those who gave orders.
  for (const s of (game.seen[p.id] ?? []).slice(seenBefore)) lines.push(`You asked about ${name(s.target)}: ${s.wolf ? 'they’re a wolf.' : 'not a wolf.'}`);
  if (protector && record.orders[p.id]) lines.push(`You protected ${name(record.orders[p.id])}.${record.saved ? ' The wolves came, and you kept them away.' : ''}`);
  if (game.phase === 'over') return resultLetter(game, p.id, lines);
  lines.push(`${living(game).length} players are left. Day ${game.day} ends at {at}.`);
  if (p.alive && ROLES[p.role!].night) lines.push('Remember your order for tonight.');
  return { to: p.id, subject: `Day ${day} at ${game.roomName}: what happened`, lines, at: game.deadline ?? undefined };
}

const viewNews = (game: WerewolfGame, n: NewsItem): NewsItem => ('role' in n && !game.revealRoles ? { ...n, role: null } : n);

function resultLetter(game: WerewolfGame, to: string, before: string[]): LetterDraft {
  const lines = [...before, winnerLine(game.winner)];
  if (game.endedBy !== 'host') {
    lines.push('Who was who: ' + game.players.map(q => `${q.name} (${roleName(q.role) ?? 'no role'})`).join(', ') + '.');
    for (const night of game.history) {
      const orders = Object.entries(night.orders).map(([actor, target]) => `${nameOf(game, actor)} chose ${nameOf(game, target)}`);
      if (orders.length) lines.push(`Night ${night.day}: ${orders.join('; ')}.`);
    }
  }
  const side = sideOf(roleOf(game, to));
  const subject = game.winner ? `${game.winner === side ? 'You won' : 'You lost'} at ${game.roomName}` : `The game at ${game.roomName} is over`;
  return { to, subject, lines };
}

/** Players who win this game's keepsake: the winning side, if the game counts. A game counts
 *  when it had enough players and reached a second day; those sent home don't share the win. */
export function winners(game: WerewolfGame): string[] {
  if (game.phase !== 'over' || !game.winner || game.endedBy) return [];
  if (game.players.length < WEREWOLF_MIN_PLAYERS || game.day < 2) return [];
  return game.players.filter(p => sideOf(p.role) === game.winner && p.left?.how !== 'home').map(p => p.id);
}
