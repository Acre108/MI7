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
import { resolveWerewolfNight, type NightOrder, type NightTrace } from './werewolfNight';
import { interactionCandidates, type InteractionAward, type InteractionCandidate } from './werewolfInteractions';

export type WerewolfSpeed = 'evening' | 'slow';
export type WerewolfSetup = 'classic' | 'phalla' | 'intrigue' | 'rivals' | 'cult' | 'beginner';
export type RoleId = 'villager' | 'wolf' | 'seer' | 'doctor' | 'vigilante' | 'bus-driver' | 'mason' | 'roleblocker' |
  'tracker' | 'watcher' | 'godfather' | 'rolecop' | 'framer' | 'janitor' | 'serial-killer' | 'survivor' | 'jester' | 'cult-leader';
export type Side = 'village' | 'wolves' | 'cult' | 'killer' | 'neutral';
export type NightAction = 'take' | 'see' | 'protect' | 'kill' | 'swap' | 'bomb' | 'block' | 'track' | 'watch' | 'rolecop' | 'frame' | 'janitor' | 'recruit';
export type Channel = 'village' | 'wolves' | 'graveyard' | 'masons' | 'cult';
export const WEREWOLF_CHANNELS: readonly Channel[] = ['village', 'wolves', 'graveyard', 'masons', 'cult'];
export const isPhalla = (setup?: WerewolfSetup) => setup !== undefined && setup !== 'classic';

export interface RoleDef {
  id: RoleId;
  name: string;
  side: Side;
  /** What the role does at night, if anything. */
  night: NightAction | null;
  /** Players with this role know each other and share a channel. */
  team: boolean;
  /** Who gets the role: the smallest game that has one, and how many for a given size. */
  count(players: number, setup: WerewolfSetup): number;
  shots?: number;
  /** The role card: what you do and how you win. Plain enough for a first game. */
  card: string;
  phalla?: { name: string; card: string };
  proboard?: 'masons';
  apparent?: Side;
  personalWin?: 'survive' | 'votedOut';
  fills?: 'village' | 'wolves';
  specialist?: true;
}

/** Every role. Nothing else in the engine names a role, so adding one is a row here. */
export const ROLES: Record<RoleId, RoleDef> = {
  wolf: {
    id: 'wolf', name: 'Wolf', side: 'wolves', night: 'take', team: true,
    fills: 'wolves',
    count: (players, setup) => setup === 'beginner' ? 2 : Math.floor((players + 1) / 4),
    card: 'Each night, choose a villager with the other wolves. By day, blend in. The wolves win once there are as many of you as everyone else.',
    phalla: { name: 'Goon', card: 'Nominate a target by dusk. The wolves’ most-picked target is attacked, and a tie sends nobody. You win once there are as many wolves as everyone else.' },
  },
  seer: {
    id: 'seer', name: 'Seer', side: 'village', night: 'see', team: false,
    count: players => players >= 5 ? 1 : 0,
    card: 'Each night, ask about one player and learn whether they’re a wolf. Deciding when to share what you know is the hard part.',
    phalla: { name: 'Seer', card: 'Nominate one player by dusk to learn whether they’re a wolf.' },
  },
  doctor: {
    id: 'doctor', name: 'Doctor', side: 'village', night: 'protect', team: false,
    count: players => players >= 7 ? 1 : 0,
    card: 'Each night, protect one player from the wolves. You can protect yourself, but never the same player two nights running.',
    phalla: { name: 'Guardian', card: 'Nominate one player by dusk to protect them from attacks. You can protect yourself, but never the same player two nights running.' },
  },
  vigilante: {
    id: 'vigilante', name: 'Vigilante', side: 'village', night: 'kill', team: false,
    count: (_, setup) => setup === 'phalla' || setup === 'rivals' || setup === 'beginner' ? 1 : 0, shots: 1,
    card: 'You have one shot for the whole game. When you’re ready to use it, nominate someone before dusk.',
  },
  'bus-driver': {
    id: 'bus-driver', name: 'Bus Driver', side: 'village', night: 'swap', team: false,
    count: (players, setup) => setup === 'phalla' ? (players >= 12 ? 2 : 1) : setup === 'intrigue' || setup === 'cult' ? 1 : 0,
    card: 'Nominate two players by dusk. Night actions aimed at either go to the other. Swaps with competing partners fizzle.',
  },
  mason: { id: 'mason', name: 'Mason', side: 'village', night: null, team: false, proboard: 'masons',
    count: (_, setup) => setup === 'intrigue' || setup === 'cult' ? 2 : 0, card: 'You know the other Masons. Talk privately on your proboard and work together to help the village win.' },
  roleblocker: { id: 'roleblocker', name: 'Roleblocker', side: 'village', night: 'block', team: false,
    count: (_, setup) => setup === 'intrigue' || setup === 'cult' ? 1 : 0, card: 'Nominate someone by dusk to stop their night action. Redirects resolve before blocks.' },
  tracker: { id: 'tracker', name: 'Tracker', side: 'village', night: 'track', team: false,
    count: (_, setup) => setup === 'intrigue' || setup === 'cult' ? 1 : 0, card: 'Nominate someone by dusk to find out whom they visit that night.' },
  watcher: { id: 'watcher', name: 'Watcher', side: 'village', night: 'watch', team: false,
    count: (_, setup) => setup === 'intrigue' || setup === 'rivals' ? 1 : 0, card: 'Nominate someone by dusk to find out who visits them that night.' },
  godfather: { id: 'godfather', name: 'Godfather', side: 'wolves', night: 'take', team: true, specialist: true, apparent: 'village',
    count: (_, setup) => setup === 'intrigue' || setup === 'cult' ? 1 : 0, card: 'You help the Mafia choose its nightly target. The Seer reads you as Village.' },
  rolecop: { id: 'rolecop', name: 'Rolecop', side: 'wolves', night: 'rolecop', team: true, specialist: true,
    count: (_, setup) => setup === 'intrigue' ? 1 : 0, card: 'Nominate someone by dusk to learn their role. You share the Mafia proboard.' },
  framer: { id: 'framer', name: 'Framer', side: 'wolves', night: 'frame', team: true, specialist: true,
    count: (_, setup) => setup === 'intrigue' || setup === 'cult' ? 1 : 0, card: 'Nominate a Village player by dusk. If the Seer checks them tonight, they look Mafia.' },
  janitor: { id: 'janitor', name: 'Janitor', side: 'wolves', night: 'janitor', team: true, specialist: true,
    count: (players, setup) => setup === 'rivals' || (setup === 'intrigue' && players >= 15) ? 1 : 0,
    card: 'Nominate someone by dusk. If the Mafia kill lands on them, their role and faction stay hidden until the game ends.' },
  'serial-killer': { id: 'serial-killer', name: 'Serial Killer', side: 'killer', night: 'kill', team: false,
    count: (_, setup) => setup === 'rivals' ? 1 : 0, card: 'Nominate someone by dusk. You can attack each night, and you win if you are the last player alive.' },
  survivor: { id: 'survivor', name: 'Survivor', side: 'neutral', night: null, team: false, personalWin: 'survive',
    count: (_, setup) => setup === 'rivals' ? 1 : 0, card: 'Stay alive until the game ends. You can win alongside the winning faction.' },
  jester: { id: 'jester', name: 'Jester', side: 'neutral', night: null, team: false, personalWin: 'votedOut',
    count: (_, setup) => setup === 'rivals' ? 1 : 0, card: 'Convince the village to vote you out. You win when they do, and the game carries on.' },
  'cult-leader': { id: 'cult-leader', name: 'Cult Leader', side: 'cult', night: 'recruit', team: false,
    count: (_, setup) => setup === 'cult' ? 1 : 0, card: 'Nominate a Village player by dusk to recruit them. You both need to survive the night. The Cult wins with a majority.' },
  villager: {
    id: 'villager', name: 'Villager', side: 'village', night: null, team: false,
    fills: 'village',
    count: () => 0, // everyone left over
    card: 'Listen, argue and vote. The village wins when the last wolf is gone.',
    phalla: { name: 'Vanillager', card: 'Listen, argue and vote. The village wins when the last wolf is gone.' },
  },
};
export const ROLE_LIST = Object.values(ROLES);
const DEFAULT_VILLAGE = ROLE_LIST.find(role => role.fills === 'village')!.id;
const DEFAULT_MAFIA = ROLE_LIST.find(role => role.fills === 'wolves')!.id;
export function werewolfRoleCard(role: RoleId, setup: WerewolfSetup = 'classic') {
  return (isPhalla(setup) ? ROLES[role].phalla : undefined) ?? ROLES[role];
}

export const WEREWOLF_MIN_PLAYERS = 5;
export const WEREWOLF_MAX_PLAYERS = 16;
export const PHALLA_MIN_PLAYERS = 8;
export const SLOW_DAY_LENGTHS = [24, 48] as const;
export type SlowDayHours = typeof SLOW_DAY_LENGTHS[number];
export const WEREWOLF_SETUPS: Record<WerewolfSetup, {
  name: string; minimum: number; summary: string; maximum?: number; open?: true; slowOnly?: true;
  extraWins?: readonly ('cult' | 'killer' | 'survive' | 'votedOut')[];
}> = {
  classic: { name: 'Classic Werewolf', minimum: WEREWOLF_MIN_PLAYERS, summary: '' },
  phalla: { name: 'Phalla', minimum: PHALLA_MIN_PLAYERS, summary: 'Nominate by day. The Vigilante, Bus Driver and Bomb join the village.' },
  intrigue: { name: 'Phalla · Intrigue', minimum: 12, summary: 'Masons and investigators face Mafia specialists. Swaps, blocks and false readings can change what you learn.' },
  rivals: { name: 'Phalla · Rivals', minimum: 12, summary: 'The Serial Killer, Survivor and Jester each have a goal of their own.', extraWins: ['killer', 'survive', 'votedOut'] },
  cult: { name: 'Phalla · Cult', minimum: 12, summary: 'The Cult can recruit Village players. Your role can stay the same even when your allegiance changes.', extraWins: ['cult'] },
  beginner: { name: 'Phalla · Beginner', minimum: PHALLA_MIN_PLAYERS, maximum: 10, open: true, slowOnly: true,
    summary: 'See which roles are in the deck. Find out who has them by talking and voting over several days.' },
};
export const minWerewolfPlayers = (setup: WerewolfSetup) => WEREWOLF_SETUPS[setup].minimum;
export const maxWerewolfPlayers = (setup: WerewolfSetup, limit = WEREWOLF_MAX_PLAYERS) =>
  Math.min(limit, WEREWOLF_SETUPS[setup].maximum ?? WEREWOLF_MAX_PLAYERS);
export const isWerewolfSetup = (value: unknown): value is WerewolfSetup => typeof value === 'string' && Object.hasOwn(WEREWOLF_SETUPS, value);
export const BOMB_CARD = 'Nominate someone by dusk. If you’re voted out or taken that night, your Bomb targets your nominee. With nobody nominated, it fizzles.';
export const WEREWOLF_MODIFIER_CARDS = {
  Miller: 'The Seer reads you as Mafia.',
  Bulletproof: 'Your shield absorbs one night attack.',
  'Paranoid Gun Owner': 'You fire at anyone who visits you at night.',
} as const;
type WerewolfModifier = keyof typeof WEREWOLF_MODIFIER_CARDS;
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

export const WEREWOLF_GUESS_MILESTONES = [
  { guesses: 5, prize: 'ghost-in-a-jar' },
  { guesses: 15, prize: 'graveyard-abacus' },
  { guesses: 50, prize: 'midnight-bell' },
] as const;

export function werewolfGuessPrizes(guesses: number, collection: readonly string[]): string[] {
  return WEREWOLF_GUESS_MILESTONES.filter(m => m.guesses <= guesses && !collection.includes(m.prize)).map(m => m.prize);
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
  /** Older games derive faction from their original deal. */
  faction?: Side;
  bomb?: true;
  miller?: true;
  bulletproof?: true;
  shieldSpent?: true;
  paranoid?: true;
  recruitedAt?: number;
  cleaned?: true;
  shotsUsed?: number;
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
  secondTargets?: Record<string, string>;
  mafiaTargets?: Record<string, string>;
  /** Effective destinations of protection, for private dusk reports. */
  protections?: Record<string, string>;
  stoppedAttacks?: string[];
  resolution?: NightTrace[];
  interactionCandidates?: InteractionCandidate[];
}

export interface VoteChange {
  sequence: number;
  day: number;
  voter: string;
  previous: string | null;
  target: string;
  at?: number;
}

export interface ClosedVote {
  day: number;
  counts: Record<string, number>;
  outcome: 'eliminated' | 'tie' | 'nobody' | 'empty';
  target: string | null;
}

export interface DuskRecap {
  day: number;
  title: string;
  lines: string[];
}

/** What everyone has been told, in order. */
export type NewsItem =
  | { kind: 'start'; day: number }
  | { kind: 'votedOut'; day: number; who: string; role: RoleId | null }
  | { kind: 'noVote'; day: number }
  | { kind: 'taken'; day: number; who: string; role: RoleId | null }
  | { kind: 'quietNight'; day: number }
  | { kind: 'sentHome'; day: number; who: string; role: RoleId | null }
  | { kind: 'over'; day: number; winner: Side | null; personalWins?: true };

export interface WerewolfGame {
  id: string;
  roomId: string;
  roomName: string;
  hostId: string;
  hostName: string;
  speed: WerewolfSpeed;
  /** Saves without a setup use the classic rules. */
  setup?: WerewolfSetup;
  seatLimit?: number;
  /** Show a player's role when they leave. */
  revealRoles: boolean;
  /** Slow games: dusk as minutes after midnight UTC (the host picks it in their own time). */
  duskMinute: number;
  slowDayHours?: SlowDayHours;
  weekdaysOnly?: boolean;
  phase: 'lobby' | 'night' | 'day' | 'lastWords' | 'over';
  /** 0 is the first night of an evening game; day 1 is the first day. */
  day: number;
  revision: number;
  createdAt: number;
  deadline: number | null;
  players: WerewolfPlayer[];
  /** voter → player id or NOBODY. */
  votes: Record<string, string>;
  voteHistory?: VoteChange[];
  closedVotes?: ClosedVote[];
  recaps?: DuskRecap[];
  rules?: PublicWerewolfRules;
  /** Private predictions, by eliminated player then by the player they guessed. */
  roleBets?: Record<string, Record<string, RoleId>>;
  /** actor → target, for tonight (or tonight's orders in a slow game). */
  orders: Record<string, string>;
  secondTargets?: Record<string, string>;
  mafiaTargets?: Record<string, string>;
  /** An evening Phalla vote waits here for its night's resolution. */
  pendingVote?: string | null;
  /** doctor → the player they protected last night. */
  lastProtected: Record<string, string>;
  /** seer → what they've learned. */
  seen: Record<string, { day: number; target: string; wolf: boolean; alignment?: Side }[]>;
  reports?: Record<string, { day: number; text: string }[]>;
  news: NewsItem[];
  history: NightRecord[];
  lastWords: string | null;
  winner: Side | null;
  endedBy: 'host' | null;
  /** Slow games: the day whose reminder has gone out. */
  reminded: number;
  /** Whether wins were paid (counted games only). */
  settled: boolean;
  abandoned?: true;
  interactionAwards?: Record<string, InteractionAward[]>;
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
const factionOf = (p: WerewolfPlayer | undefined) => p?.faction ?? sideOf(p?.role ?? null);
const player = (game: WerewolfGame, id: string) => game.players.find(p => p.id === id);
const nameOf = (game: WerewolfGame, id: string) => player(game, id)?.name ?? 'Someone';
export const living = (game: WerewolfGame) => game.players.filter(p => p.alive);
/** Living players who can still act: in an evening game, not wandered off. */
const active = (game: WerewolfGame) => living(game).filter(p => !p.away);
export const isLive = (game: WerewolfGame) => game.phase !== 'over';

function knownRole(game: WerewolfGame, viewer: WerewolfPlayer | undefined, subject: WerewolfPlayer): RoleId | null {
  if (subject.id === viewer?.id || (game.phase === 'over' && !game.endedBy)) return subject.role;
  if (factionOf(viewer) === 'wolves' && factionOf(subject) === 'wolves') return subject.role;
  return !subject.alive && game.revealRoles && !subject.cleaned ? subject.role : null;
}

function betRoles(game: WerewolfGame): RoleId[] {
  const setup = game.setup ?? 'classic';
  if (isPhalla(setup) && !WEREWOLF_SETUPS[setup].open) return ROLE_LIST.map(role => role.id);
  const counts = roleCounts(game.players.length, setup);
  return ROLE_LIST.filter(role => counts[role.id] > 0).map(role => role.id);
}

export function betOnRole(game: WerewolfGame, bettor: string, target: string, role: RoleId | null): boolean {
  const me = player(game, bettor);
  if (!me || me.alive || !me.left) return no('You can make role bets after you leave the game.');
  if (!isLive(game)) return no('Role bets are closed. Open the result to see how you did.');
  const subject = player(game, target);
  if (!subject?.role || knownRole(game, me, subject)) return no('Choose a player whose role is still hidden.');
  if (role !== null && !betRoles(game).includes(role)) return no('Choose one of the listed roles.');
  const previous = game.roleBets?.[bettor]?.[target] ?? null;
  if (previous === role) return false;
  const bets = (game.roleBets ??= {})[bettor] ??= {};
  if (role === null) delete bets[target];
  else bets[target] = role;
  return true;
}
const minutes = (n: number) => n * 60_000;
const hours = (n: number) => n * 3_600_000;

/** How many of each role a game of this size deals. Wolves, seer and doctor come from their
 *  rows; everyone else is a villager. */
export function roleCounts(players: number, setup: WerewolfSetup = 'classic'): Record<RoleId, number> {
  const rules = players < minWerewolfPlayers(setup) ? 'classic' : setup;
  const counts = Object.fromEntries(ROLE_LIST.map(r => [r.id, r.count(players, rules)])) as Record<RoleId, number>;
  counts[DEFAULT_MAFIA] -= ROLE_LIST.reduce((n, r) => n + (r.specialist ? counts[r.id] : 0), 0);
  counts[DEFAULT_VILLAGE] = players - Object.values(counts).reduce((a, b) => a + b, 0);
  return counts;
}

export interface PublicWerewolfRules {
  name: string;
  minimum: number;
  maximum: number;
  lines: string[];
  decks?: { seats: number; roles: { name: string; count: number; card: string }[] }[];
}

type RulesOptions = Pick<WerewolfGame, 'setup' | 'speed' | 'seatLimit' | 'revealRoles' | 'slowDayHours' | 'weekdaysOnly'>;

export function publicWerewolfRules(options: RulesOptions): PublicWerewolfRules {
  const { setup = 'classic', speed, seatLimit, revealRoles, slowDayHours, weekdaysOnly } = options;
  const { name, minimum, open, extraWins = [] } = WEREWOLF_SETUPS[setup];
  const maximum = maxWerewolfPlayers(setup, seatLimit);
  const phalla = isPhalla(setup);
  const slow = speed === 'slow';
  const mafia = phalla ? 'Mafia' : 'wolves';
  const wins = {
    cult: 'The Cult wins with a majority of living players.',
    killer: 'The Serial Killer wins by being the last player alive. While they live, neither faction can win.',
    survive: 'The Survivor wins by staying alive through the result.',
    votedOut: 'The Jester wins if voted out. The game continues.',
  };
  const lines = [
    slow ? `Each day runs to a scheduled dusk, normally every ${slowDayHours ?? WEREWOLF_TIMINGS.slow.dayHours} hours.${weekdaysOnly ? ' Dusk skips Saturday and Sunday in UTC.' : ''} After ${WEREWOLF_TIMINGS.slow.quietDays} days in a row without a vote, you’re sent home.`
      : 'Evening games run on short timers in the room.',
    slow || phalla ? 'Vote and nominate in the game panel before dusk. You can change either until the day closes.'
      : 'Vote by day and choose targets at night. A strict majority for a player closes the vote early.',
    'At the close, the highest vote total decides who leaves. A tie or a lead for Nobody sends nobody out.',
    phalla ? 'The vote comes first. Redirects resolve next, and conflicting swaps fizzle. Night effects resolve together. Protection beats attacks, and recruitment requires both players to survive.'
      : slow ? 'Dusk resolves the vote before the night. A winning vote ends the game there.' : 'Play starts with a quiet first night for the Seer.',
    revealRoles ? 'Departures reveal roles unless an ability conceals them.' : 'Roles stay hidden when players leave. The result shows the deal.',
    `The Village wins when the other threats are gone. The ${mafia} win at parity${extraWins.includes('cult') ? ', or need a majority while the Cult is active' : ''}.`,
    ...extraWins.map(rule => wins[rule]),
    'Describe what you learned in your own words. Keep private messages and screenshots out of the discussion as proof. Once you leave, discuss the game only in the graveyard until the result.',
  ];
  const decks = open ? Array.from({ length: maximum - minimum + 1 }, (_, index) => {
    const seats = minimum + index;
    const counts = roleCounts(seats, setup);
    return { seats, roles: ROLE_LIST.flatMap(role => {
      const count = counts[role.id];
      const { name, card } = werewolfRoleCard(role.id, setup);
      return count ? [{ count, name, card }] : [];
    }) };
  }) : undefined;
  return { name, minimum, maximum, lines, decks };
}

export function dealRoles(ids: string[], rng: () => number, setup: WerewolfSetup = 'classic'): Record<string, RoleId> {
  const order = ids.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const roles: RoleId[] = [];
  for (const [role, n] of Object.entries(roleCounts(ids.length, setup)) as [RoleId, number][]) for (let i = 0; i < n; i++) roles.push(role);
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

function onWeekday(at: number, weekdaysOnly?: boolean) {
  if (!weekdaysOnly) return at;
  const day = new Date(at).getUTCDay();
  return at + hours(day === 6 ? 48 : day === 0 ? 24 : 0);
}

function nextSlowDay(game: WerewolfGame, now: number) {
  const length = hours(game.slowDayHours ?? WEREWOLF_TIMINGS.slow.dayHours);
  const closedAt = game.deadline ?? now;
  const after = closedAt + Math.max(1, Math.floor((now - closedAt) / length) + 1) * length;
  return onWeekday(after, game.weekdaysOnly);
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
  const targets = new Set([NOBODY, ...living(game).map(p => p.id)]);
  return tally(Object.fromEntries(Object.entries(game.votes).filter(([, target]) => targets.has(target))),
    new Set(active(game).map(p => p.id)));
}

export function voteOutcomeLine(vote: ClosedVote, name: (id: string) => string): string {
  switch (vote.outcome) {
    case 'eliminated': return vote.target ? `${name(vote.target)} was voted out.` : 'Nobody was voted out.';
    case 'tie': return 'The vote tied. Nobody left.';
    case 'nobody': return 'The option to send nobody out won the vote.';
    case 'empty': return 'The day closed without any votes.';
  }
}

/** The winning side, if either has won. */
export function winnerOf(game: WerewolfGame): Side | null {
  const alive = living(game);
  if (!alive.length && isPhalla(game.setup)) return null;
  const wolves = alive.filter(p => factionOf(p) === 'wolves').length;
  const cult = alive.filter(p => factionOf(p) === 'cult').length;
  const killer = alive.some(p => factionOf(p) === 'killer');
  if (killer) return alive.length === 1 ? 'killer' : null;
  if (cult) {
    if (cult * 2 > alive.length) return 'cult';
    return wolves * 2 > alive.length ? 'wolves' : null;
  }
  if (wolves === 0) return 'village';
  if (wolves >= alive.length - wolves) return 'wolves';
  return null;
}

function abilityOf(p: WerewolfPlayer | undefined): NightAction | null {
  if (!p?.alive || p.away || !p.role) return null;
  if (p.bomb) return 'bomb';
  const role = ROLES[p.role];
  return role.shots !== undefined && (p.shotsUsed ?? 0) >= role.shots ? null : role.night;
}

/** The night action a player can nominate for now, if any. */
export function orderFor(game: WerewolfGame, id: string): NightAction | null {
  const action = abilityOf(player(game, id));
  if (!action) return null;
  if (game.speed === 'slow' || isPhalla(game.setup)) return game.phase === 'day' ? action : null;
  if (game.phase !== 'night') return null;
  // The first night of an evening game is quiet: wolves meet and the seer looks.
  if (game.speed === 'evening' && game.day === 0 && action !== 'see') return null;
  return action;
}

// ---------------------------------------------------------------- setting up

export function newGame(fields: { id: string; roomId: string; roomName: string; host: { id: string; name: string }; speed: WerewolfSpeed; setup?: WerewolfSetup; seatLimit?: number; revealRoles?: boolean; duskMinute?: number; slowDayHours?: SlowDayHours; weekdaysOnly?: boolean }, now: number): WerewolfGame {
  const { slow, evening } = WEREWOLF_TIMINGS;
  const setup = fields.setup ?? 'classic';
  if (WEREWOLF_SETUPS[setup].slowOnly && fields.speed !== 'slow') no('This setup plays as a slow game.');
  const game: WerewolfGame = {
    id: fields.id, roomId: fields.roomId, roomName: fields.roomName,
    hostId: fields.host.id, hostName: fields.host.name, speed: fields.speed, setup,
    seatLimit: maxWerewolfPlayers(setup, fields.seatLimit),
    revealRoles: fields.revealRoles ?? true,
    duskMinute: ((Math.round(fields.duskMinute ?? 21 * 60) % 1440) + 1440) % 1440,
    ...(fields.speed === 'slow' ? { slowDayHours: fields.slowDayHours, weekdaysOnly: fields.weekdaysOnly } : {}),
    phase: 'lobby', day: 0, revision: 0, createdAt: now,
    deadline: now + (fields.speed === 'slow' ? hours(24 * slow.lobbyDays) : minutes(evening.lobbyMinutes)),
    players: [], votes: {}, voteHistory: [], closedVotes: [], recaps: [], orders: {}, lastProtected: {}, seen: {}, news: [], history: [],
    lastWords: null, winner: null, endedBy: null, reminded: 0, settled: false,
  };
  game.rules = publicWerewolfRules(game);
  joinGame(game, fields.host, now);
  return game;
}

export function joinGame(game: WerewolfGame, who: { id: string; name: string }, _now: number) {
  if (game.phase !== 'lobby') no('This game has already started');
  if (player(game, who.id)) return;
  const max = maxWerewolfPlayers(game.setup ?? 'classic', game.seatLimit);
  if (game.players.length >= max) no(`This game is full. It seats ${max} players.`);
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
  const minimum = minWerewolfPlayers(game.setup ?? 'classic');
  if (game.players.length < minimum) no(`It takes ${minimum} players to start. ${game.players.length} so far.`);
  const roles = dealRoles(game.players.map(p => p.id), rng, game.setup);
  for (const p of game.players) {
    p.role = roles[p.id];
    if (isPhalla(game.setup)) p.faction = ROLES[p.role].side;
  }
  if (isPhalla(game.setup) && !WEREWOLF_SETUPS[game.setup ?? 'classic'].open) {
    const villagers = game.players.filter(p => p.role === DEFAULT_VILLAGE);
    villagers[Math.floor(rng() * villagers.length)].bomb = true;
    if (game.setup !== 'phalla') {
      const village = game.players.filter(p => factionOf(p) === 'village' && !p.bomb);
      const remove = () => village.splice(Math.floor(rng() * village.length), 1)[0];
      if (game.setup === 'intrigue') remove().miller = true;
      if (game.setup === 'rivals') remove().paranoid = true;
      remove().bulletproof = true;
    }
  }
  const firstNight = game.speed === 'evening' && !isPhalla(game.setup);
  game.news.push({ kind: 'start', day: firstNight ? 0 : 1 });
  if (firstNight) {
    game.phase = 'night';
    game.day = 0;
    game.deadline = now + WEREWOLF_TIMINGS.evening.firstNight * 1000;
    return [];
  }
  game.phase = 'day';
  game.day = 1;
  if (game.speed === 'evening') {
    game.deadline = now + eveningDaySeconds(living(game).length) * 1000;
    return [];
  }
  const firstMin = game.slowDayHours === 48 ? 24 : WEREWOLF_TIMINGS.slow.firstDayMinHours;
  game.deadline = onWeekday(nextDusk(now + hours(firstMin), game.duskMinute), game.weekdaysOnly);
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

export function castVote(game: WerewolfGame, voter: string, target: string, now?: number) {
  const p = player(game, voter);
  if (!p) no('You’re not in this game');
  if (game.phase !== 'day') no(game.phase === 'night' ? 'Votes are for the daytime' : 'Voting is closed');
  if (!p!.alive) no('You’ve left the game, so you can’t vote');
  if (p!.away) no('Come back into the room to vote');
  if (target !== NOBODY && !player(game, target)?.alive) no('Vote for someone still in the game');
  const previous = game.votes[voter] ?? null;
  if (previous !== target) {
    const history = game.voteHistory ??= [];
    history.push({ sequence: history.length + 1, day: game.day, voter, previous, target, at: now });
    game.votes[voter] = target;
  }
  p!.missed = 0;
}

/** True when one name has a strict majority of the players who can vote. */
export function hasMajority(game: WerewolfGame) {
  const counts = voteCounts(game);
  const top = leader(counts);
  return !!top && top !== NOBODY && counts.get(top)! * 2 > active(game).length;
}

export function giveOrder(game: WerewolfGame, actor: string, target: string | null, secondTarget?: string) {
  const action = orderFor(game, actor);
  if (!action) no(isPhalla(game.setup) ? 'You can only nominate during the day when you have an action.' : game.speed === 'slow' ? 'You have no order to give' : 'You have nothing to do tonight');
  if (target === null && isPhalla(game.setup)) {
    delete game.orders[actor];
    if (game.secondTargets) delete game.secondTargets[actor];
    return;
  }
  if (target === null) return no('Choose someone still in the game');
  const t = player(game, target);
  if (!t?.alive) no('Choose someone still in the game');
  if (action === 'take' && factionOf(t) === 'wolves') no('Choose someone who isn’t a wolf');
  if (['see', 'kill', 'bomb', 'recruit', 'block', 'rolecop'].includes(action!) && target === actor) no('Choose someone else');
  if (action === 'protect' && game.lastProtected[actor] === target) no('You protected them last night. Choose someone else.');
  if (action === 'swap') {
    if (!secondTarget || secondTarget === target || !player(game, secondTarget)?.alive) return no('Choose two different players still in the game');
    (game.secondTargets ??= {})[actor] = secondTarget;
  }
  game.orders[actor] = target;
}

export function canNominateMafia(game: WerewolfGame, id: string) {
  const p = player(game, id);
  return isPhalla(game.setup) && game.phase === 'day' && !!p?.alive && !p.away && factionOf(p) === 'wolves' && abilityOf(p) !== 'take';
}

export function nominateMafia(game: WerewolfGame, actor: string, target: string | null) {
  if (!canNominateMafia(game, actor)) return no('You can only nominate for the Mafia during the day.');
  const targets = game.mafiaTargets ??= {};
  if (target === null) { delete targets[actor]; return; }
  const nominee = player(game, target);
  if (!nominee?.alive || factionOf(nominee) === 'wolves') return no('Choose someone still in the game outside the Mafia.');
  targets[actor] = target;
}

/** Whether everyone with something to do tonight has done it (evening games end the night early). */
function nightDone(game: WerewolfGame) {
  return active(game).every(p => !orderFor(game, p.id) || game.orders[p.id]);
}

/** Run the night's orders: the doctor's protection, the wolves' choice, the seer's question. */
function resolveNight(game: WerewolfGame, record: NightRecord, now: number, firstNight = false) {
  const phalla = isPhalla(game.setup);
  const actors = active(game).filter(p => (phalla ? abilityOf(p) : orderFor(game, p.id)));
  const orders = Object.fromEntries(actors.filter(p => game.orders[p.id] && player(game, game.orders[p.id])?.alive).map(p => [p.id, game.orders[p.id]]));
  record.orders = phalla ? { ...game.orders } : orders;
  if (game.secondTargets && Object.keys(game.secondTargets).length) record.secondTargets = { ...game.secondTargets };
  if (game.mafiaTargets && Object.keys(game.mafiaTargets).length) record.mafiaTargets = { ...game.mafiaTargets };
  const nominations: NightOrder[] = [];
  for (const { id, role, away } of phalla ? game.players : actors) {
    if (!role || away) continue;
    const target = phalla ? game.orders[id] : orders[id];
    if (!target) continue;
    const ability = ROLES[role!].night;
    const second = game.secondTargets?.[id];
    if (ability === 'swap' && second) {
      nominations.push({ actor: id, kind: 'swap', targets: [target, second] });
    } else if (ability && ability !== 'take' && ability !== 'bomb' && ability !== 'swap') {
      nominations.push({ actor: id, kind: ability === 'see' ? 'investigate' : ability, target });
    }
  }
  const wolves = active(game).filter(p => factionOf(p) === 'wolves' && (phalla || orderFor(game, p.id) === 'take'));
  const killVotes = Object.fromEntries(wolves.flatMap(p => {
    const target = abilityOf(p) === 'take' ? orders[p.id] : game.mafiaTargets?.[p.id];
    return target && player(game, target)?.alive ? [[p.id, target]] : [];
  }));
  const choice = leader(tally(killVotes, new Set(wolves.map(p => p.id))));
  const carrier = choice ? wolves.find(p => killVotes[p.id] === choice) : undefined;
  if (choice && carrier) nominations.push({ actor: carrier.id, kind: 'kill', target: choice, mafia: true });
  const bombs = new Map<string, string>();
  if (phalla) for (const p of game.players) {
    const target = game.orders[p.id];
    if (p.bomb && target && (p.alive || p.id === record.votedOut)) bombs.set(p.id, target);
  }
  const night = resolveWerewolfNight({
    alive: new Set(living(game).map(p => p.id)), orders: nominations, votedOut: record.votedOut, bombs,
    bombOwners: new Set(game.players.filter(p => p.bomb).map(p => p.id)),
    bulletproof: new Set(living(game).filter(p => p.bulletproof && !p.shieldSpent).map(p => p.id)),
    paranoid: new Set(living(game).filter(p => p.paranoid).map(p => p.id)),
    canTarget: ({ actor, kind, target }) => {
      if (kind === 'protect' && phalla) return game.lastProtected[actor] !== target;
      if (kind === 'frame' || kind === 'recruit') return factionOf(player(game, target)) === 'village';
      return true;
    },
  });
  for (const id of night.spentShields) player(game, id)!.shieldSpent = true;
  game.lastProtected = Object.fromEntries(night.visits.filter(order => order.kind === 'protect').map(order => [order.actor, order.target]));
  record.saved = night.stoppedAttacks.size > 0;
  if (phalla) {
    record.resolution = night.resolution;
    const candidates = interactionCandidates(night, {
      votedOut: record.votedOut, revealRoles: game.revealRoles,
      faction: id => factionOf(player(game, id)), role: id => roleOf(game, id),
      unframedReading: id => investigationReading(player(game, id)!),
    });
    if (candidates.length) record.interactionCandidates = candidates;
    for (const p of game.players) {
      const target = p.role && ROLES[p.role].night === 'take' ? game.orders[p.id] : game.mafiaTargets?.[p.id];
      if (!target || (p.id === carrier?.id && choice === target)) continue;
      const outcome = !p.alive || p.away ? 'actor-gone' : !player(game, target)?.alive ? 'target-gone'
        : !choice ? 'no-consensus' : 'not-selected';
      record.resolution.push({ actor: p.id, kind: 'mafia', submitted: [target], outcome });
    }
    record.protections = { ...game.lastProtected };
    record.stoppedAttacks = [...night.stoppedAttacks];
  }
  for (const target of night.deaths) {
    const victim = player(game, target)!;
    victim.alive = false;
    victim.left = { day: game.day, how: 'night' };
    record.taken ??= target;
    if (night.mafiaDeaths.has(target) && night.visits.some(order => order.kind === 'janitor' && order.target === target)) victim.cleaned = true;
    game.news.push({ kind: 'taken', day: game.day, who: target, role: game.revealRoles && !victim.cleaned ? roleOf(game, target) : null });
  }
  const report = (actor: string, text: string) => ((game.reports ??= {})[actor] ??= []).push({ day: game.day, text });
  for (const id of night.spentShields) report(id, 'Your Bulletproof shield was spent.');
  const name = (id: string) => nameOf(game, id);
  for (const { actor, kind, target } of night.visits) {
    if (kind === 'investigate') {
      const subject = player(game, target)!;
      const framed = night.visits.some(order => order.kind === 'frame' && order.target === target);
      const alignment = framed ? 'wolves' : investigationReading(subject);
      (game.seen[actor] ??= []).push({ day: game.day, target, wolf: alignment === 'wolves', ...(phalla ? { alignment } : {}) });
    } else if (kind === 'rolecop') {
      report(actor, `${name(target)} is ${article(roleName(roleOf(game, target), game.setup)!)}.`);
    } else if (kind === 'track' || kind === 'watch') {
      const tracked = kind === 'track';
      const visitors = [...new Set(night.visitLog.filter(v => (tracked ? v.actor : v.target) === target)
        .map(v => tracked ? v.target : v.actor))].map(name).sort();
      report(actor, tracked ? `${name(target)} visited ${visitors.join(', ') || 'nobody'}.`
        : `${visitors.join(', ') || 'Nobody'} visited ${name(target)}.`);
    } else if (kind === 'kill') {
      const shooter = player(game, actor)!;
      if (ROLES[shooter.role!].shots !== undefined) shooter.shotsUsed = (shooter.shotsUsed ?? 0) + 1;
    }
  }
  for (const { actor, target } of night.recruitment) {
    const recruit = player(game, target)!;
    recruit.faction = 'cult';
    recruit.recruitedAt = now;
    report(actor, `${name(target)} joined the Cult.`);
    report(target, 'You have joined the Cult. You keep your role and now win with the Cult.');
  }
  if (!firstNight && !record.taken) game.news.push({ kind: 'quietNight', day: game.day });
  game.orders = {};
  if (phalla) { game.secondTargets = {}; game.mafiaTargets = {}; }
}

function investigationReading(subject: WerewolfPlayer): Side {
  return subject.miller ? 'wolves' : ROLES[subject.role!].apparent ?? factionOf(subject)!;
}

/** Run the day's vote. Returns who the village sent packing, if anyone. */
function resolveVote(game: WerewolfGame, record: NightRecord) {
  const counts = voteCounts(game);
  const out = leader(counts);
  (game.closedVotes ??= []).push({
    day: game.day, counts: Object.fromEntries(counts), target: out && out !== NOBODY ? out : null,
    outcome: !counts.size ? 'empty' : !out ? 'tie' : out === NOBODY ? 'nobody' : 'eliminated',
  });
  game.votes = {};
  if (!out || out === NOBODY) { game.news.push({ kind: 'noVote', day: game.day }); return null; }
  const p = player(game, out)!;
  p.alive = false;
  p.left = { day: game.day, how: 'vote' };
  record.votedOut = out;
  // Orders from or aimed at them are dropped: it's up to the wolves to watch the vote.
  if (!isPhalla(game.setup)) {
    delete game.orders[out];
    for (const [actor, target] of Object.entries(game.orders)) if (target === out) delete game.orders[actor];
  }
  game.news.push({ kind: 'votedOut', day: game.day, who: out, role: game.revealRoles ? p.role : null });
  return out;
}

function sendHome(game: WerewolfGame, p: WerewolfPlayer) {
  p.alive = false;
  p.left = { day: game.day, how: 'home' };
  delete game.votes[p.id];
  delete game.orders[p.id];
  if (game.secondTargets) delete game.secondTargets[p.id];
  if (game.mafiaTargets) delete game.mafiaTargets[p.id];
  game.news.push({ kind: 'sentHome', day: game.day, who: p.id, role: game.revealRoles ? p.role : null });
}

function finish(game: WerewolfGame, winner: Side | null) {
  game.phase = 'over';
  game.winner = winner;
  game.deadline = null;
  game.lastWords = null;
  const personalWins = !game.endedBy && game.players.some(p => hasPersonalWin(p, true));
  game.news.push({ kind: 'over', day: game.day, winner, ...(personalWins ? { personalWins: true as const } : {}) });
}

/** Someone left outside the usual order (walked out, sent home): check for a winner. */
function afterDeparture(game: WerewolfGame, _now: number, _rng: () => number): LetterDraft[] {
  if (isPhalla(game.setup) && (game.phase === 'night' || game.phase === 'lastWords')) return [];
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
  const phalla = isPhalla(game.setup);
  const nightSeconds = phalla ? t.nightMin : t.night;
  // Everyone still in has wandered off: the game is abandoned, and nobody wins.
  if (!active(game).length) { game.abandoned = true; finish(game, null); return []; }
  // A night ends early once everyone has acted, but never before `nightMin`, so there's time
  // to read your role and the timing gives less away.
  const nightStart = (game.deadline ?? now) - (game.day === 0 ? t.firstNight : t.night) * 1000;
  if (game.phase === 'night' && (due || (!phalla && nightDone(game) && now >= nightStart + t.nightMin * 1000))) {
    const record: NightRecord = { day: game.day, votedOut: game.pendingVote ?? null, taken: null, saved: false, sentHome: [], orders: {} };
    resolveNight(game, record, now, game.day === 0);
    if (phalla) saveDuskRecap(game);
    if (phalla) game.pendingVote = null;
    game.history.push(record);
    const w = winnerOf(game);
    if (w || (phalla && !living(game).length)) { finish(game, w); return []; }
    game.phase = 'day';
    game.day++;
    game.deadline = now + eveningDaySeconds(living(game).length) * 1000;
    return [];
  }
  if (game.phase === 'day' && (due || (!phalla && hasMajority(game)))) {
    const record: NightRecord = { day: game.day, votedOut: null, taken: null, saved: false, sentHome: [], orders: {} };
    const out = resolveVote(game, record);
    if (phalla) game.pendingVote = out;
    else {
      game.history.push(record);
      const w = winnerOf(game);
      if (w) { finish(game, w); return []; }
    }
    if (out) {
      game.phase = 'lastWords';
      game.lastWords = out;
      game.deadline = now + t.lastWords * 1000;
    } else {
      game.phase = 'night';
      game.deadline = now + nightSeconds * 1000;
    }
    return [];
  }
  if (game.phase === 'lastWords' && due) {
    game.phase = 'night';
    game.lastWords = null;
    game.deadline = now + nightSeconds * 1000;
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
  const phalla = isPhalla(game.setup);
  let winner = phalla ? null : winnerOf(game);
  if (!winner) {
    resolveNight(game, record, now);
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
  if (phalla) { game.secondTargets = {}; game.mafiaTargets = {}; }
  game.votes = {};
  game.history.push(record);
  if (phalla) saveDuskRecap(game);
  const day = game.day;
  if (winner || (phalla && !living(game).length)) {
    if (!winner && record.sentHome.length) game.abandoned = true;
    finish(game, winner);
  }
  else {
    game.day++;
    game.deadline = nextSlowDay(game, now);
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
    if (canNominateMafia(game, p.id) && !game.mafiaTargets?.[p.id]) lines.push('You haven’t nominated for the Mafia kill yet.');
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
  const faction = factionOf(p);
  const proboard: Channel | null = faction === 'wolves' ? 'wolves' : faction === 'cult' ? 'cult'
    : p?.role && faction === 'village' ? ROLES[p.role].proboard ?? null : null;
  if (game.phase === 'over') {
    const graveyard: Channel[] = p?.left ? ['graveyard'] : [];
    return {
      read: isPhalla(game.setup) ? ['village', ...graveyard, ...(proboard ? [proboard] : [])] : ['village', 'wolves', ...graveyard],
      write: p ? ['village', ...graveyard] : [],
    };
  }
  if (!p) return { read: ['village'], write: [] };
  if (game.phase === 'lobby') return { read: ['village'], write: ['village'] };
  if (!p.alive) {
    const lastWords = game.phase === 'lastWords' && game.lastWords === id;
    return { read: ['village', 'graveyard', ...(proboard && !isPhalla(game.setup) ? [proboard] : [])], write: lastWords ? ['village', 'graveyard'] : ['graveyard'] };
  }
  const read: Channel[] = ['village', ...(proboard ? [proboard] : [])];
  const villageOpen = game.speed === 'slow' || game.phase === 'day';
  return { read, write: [...(villageOpen && !p.away ? ['village' as const] : []), ...(proboard ? [proboard] : [])] };
}

export const werewolfChannelSince = (game: WerewolfGame, id: string, channel: Channel) =>
  channel === 'cult' ? player(game, id)?.recruitedAt ?? 0 : 0;

/** Evening games use room chat as the village channel. Null if this player may speak. */
export function roomChatBlock(game: WerewolfGame, id: string): string | null {
  if (game.speed !== 'evening' || game.phase === 'lobby' || game.phase === 'over') return null;
  const p = player(game, id);
  if (!p) return null;
  if (!p.alive) return game.lastWords === id ? null : 'You’ve left the game. Talk in the graveyard until it’s over.';
  if (game.phase === 'night') return factionOf(p) === 'wolves' ? 'It’s night. Talk to the other wolves in the game panel.' : 'It’s night. The village talks again in the morning.';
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
  bomb?: true;
  faction?: Side;
  modifiers?: WerewolfModifier[];
}

export interface WerewolfView {
  id: string;
  roomId: string;
  roomName: string;
  hostId: string;
  hostName: string;
  speed: WerewolfSpeed;
  setup: WerewolfSetup;
  revealRoles: boolean;
  duskMinute: number;
  slowDayHours?: SlowDayHours;
  weekdaysOnly?: boolean;
  phase: WerewolfGame['phase'];
  day: number;
  deadline: number | null;
  revision: number;
  /** This request carried an older revision. Its action was not applied. */
  stale?: true;
  players: WerewolfPlayerView[];
  /** Votes are public. */
  votes: Record<string, string>;
  rules: PublicWerewolfRules;
  currentTally: Record<string, number>;
  voteHistory: VoteChange[];
  closedVotes: ClosedVote[];
  recaps: DuskRecap[];
  result: null | {
    winners: string[];
    recruits: { id: string; from: Side; to: Side; at: number }[];
  };
  news: NewsItem[];
  lastWords: string | null;
  winner: Side | null;
  endedBy: 'host' | null;
  channels: { read: Channel[]; write: Channel[] };
  graveyard: null | {
    targets: string[];
    roles: RoleId[];
    bets: Record<string, RoleId>;
    scores: { id: string; correct: number; total: number }[] | null;
  };
  /** Your own part, if you're playing. */
  you: null | {
    role: RoleId | null;
    alive: boolean;
    order: NightAction | null;
    target: string | null;
    secondTarget?: string;
    canNominateMafia?: boolean;
    mafiaTarget?: string;
    faction?: Side;
    reports?: { day: number; text: string }[];
    allies?: string[];
    personalWin?: boolean;
    /** Who you can't choose tonight (the doctor's last patient). */
    barred: string | null;
    seen: { day: number; target: string; wolf: boolean; alignment?: Side }[];
    /** Your team's current picks (wolves see each other's). */
    team: Record<string, string | null>;
  };
  /** At the end: every night's orders. */
  history: Omit<NightRecord, 'interactionCandidates'>[] | null;
  interactionAwards?: InteractionAward[];
}

export function viewFor(game: WerewolfGame, viewer: string): WerewolfView {
  const me = player(game, viewer);
  const over = game.phase === 'over';
  const revealDeal = over && !game.endedBy;
  const myRole = me?.role ?? null;
  const faction = factionOf(me);
  const wolf = faction === 'wolves';
  const allied = (p: WerewolfPlayer) => (faction === 'wolves' || faction === 'cult') ? factionOf(p) === faction
    : faction === 'village' && myRole && ROLES[myRole].proboard === 'masons' && factionOf(p) === 'village' && p.role && ROLES[p.role].proboard === 'masons';
  const news = game.news.map(n => ('role' in n && !game.revealRoles && !over ? { ...n, role: null } : n));
  return {
    id: game.id, roomId: game.roomId, roomName: game.roomName, hostId: game.hostId, hostName: game.hostName,
    speed: game.speed, setup: game.setup ?? 'classic', revealRoles: game.revealRoles, duskMinute: game.duskMinute,
    slowDayHours: game.slowDayHours, weekdaysOnly: game.weekdaysOnly,
    phase: game.phase, day: game.day, deadline: game.deadline, revision: game.revision,
    players: game.players.map(p => {
      const revealed = revealDeal || p.id === viewer || (!p.alive && game.revealRoles && !p.cleaned);
      const active: (WerewolfModifier | undefined)[] = [p.miller && 'Miller', p.bulletproof && 'Bulletproof', p.paranoid && 'Paranoid Gun Owner'];
      const modifiers = revealed ? active.filter((m): m is WerewolfModifier => !!m) : [];
      return {
        id: p.id, name: p.name, alive: p.alive, away: p.away, left: p.left, role: knownRole(game, me, p),
        ...(p.bomb && revealed ? { bomb: true as const } : {}),
        ...(isPhalla(game.setup) && revealed && p.faction ? { faction: p.faction } : {}),
        ...(modifiers.length ? { modifiers } : {}),
      };
    }),
    votes: { ...game.votes },
    rules: game.rules ?? publicWerewolfRules(game),
    currentTally: Object.fromEntries(voteCounts(game)),
    voteHistory: game.voteHistory ?? [],
    closedVotes: game.closedVotes ?? [],
    recaps: game.recaps ?? (isPhalla(game.setup) ? game.history.map(night => duskRecap(game, night.day)) : []),
    result: revealDeal && game.players.some(p => p.role) ? {
      winners: resultWinners(game),
      recruits: game.players.flatMap(p => p.recruitedAt !== undefined && p.role && factionOf(p)
        ? [{ id: p.id, from: ROLES[p.role].side, to: factionOf(p)!, at: p.recruitedAt }] : []),
    } : null,
    news: news as NewsItem[],
    lastWords: game.lastWords, winner: game.winner, endedBy: game.endedBy,
    channels: channelsFor(game, viewer),
    graveyard: me?.left ? {
      targets: over ? [] : game.players.filter(p => p.role && !knownRole(game, me, p)).map(p => p.id),
      roles: over ? [] : betRoles(game),
      bets: { ...game.roleBets?.[viewer] },
      scores: revealDeal ? roleBetScores(game).sort((a, b) => b.correct - a.correct) : null,
    } : null,
    you: me ? {
      role: myRole, alive: me.alive,
      order: orderFor(game, viewer),
      target: game.orders[viewer] ?? null,
      ...(game.secondTargets?.[viewer] ? { secondTarget: game.secondTargets[viewer] } : {}),
      ...(canNominateMafia(game, viewer) ? { canNominateMafia: true, mafiaTarget: game.mafiaTargets?.[viewer] } : {}),
      ...(isPhalla(game.setup) && faction ? {
        faction, reports: game.reports?.[viewer] ?? [],
        allies: me.alive && !wolf ? game.players.filter(p => p.id !== viewer && allied(p)).map(p => p.id) : [],
        personalWin: !!me.role && hasPersonalWin(me, over && !game.endedBy),
      } : {}),
      barred: game.lastProtected[viewer] ?? null,
      seen: game.seen[viewer] ?? [],
      team: wolf && me.alive ? Object.fromEntries(game.players.filter(p => allied(p) && p.alive)
        .map(p => [p.id, (abilityOf(p) === 'take' ? game.orders[p.id] : game.mafiaTargets?.[p.id]) ?? null])) : {},
    } : null,
    history: revealDeal ? game.history.map(({ interactionCandidates: _, ...night }) => night) : null,
    interactionAwards: over && me ? game.interactionAwards?.[viewer] : undefined,
  };
}

// ---------------------------------------------------------------- words

const roleName = (role: RoleId | null, setup?: WerewolfSetup) => role ? werewolfRoleCard(role, setup).name.toLowerCase() : null;
const article = (word: string) => /^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`;
export const sideName = (side: Side) => ({ village: 'Village', wolves: 'Mafia', cult: 'Cult', killer: 'Independent', neutral: 'Independent' })[side];
const winnerLine = (w: Side | null, personalWins = false) => w === 'village' ? 'The village wins.' : w === 'wolves' ? 'The wolves win.'
  : w === 'cult' ? 'The Cult wins.' : w === 'killer' ? 'The Serial Killer wins.'
  : personalWins ? 'The game ended with individual wins.' : 'Nobody won.';
export const investigationLine = (s: { wolf: boolean; alignment?: Side }) => s.alignment
  ? `appears to be ${sideName(s.alignment)}` : s.wolf ? 'is a wolf' : 'is not a wolf';

function hasPersonalWin(p: WerewolfPlayer, finished: boolean) {
  const rule = p.role && ROLES[p.role].personalWin;
  return rule === 'votedOut' ? p.left?.how === 'vote' : rule === 'survive' && finished && p.alive;
}

/** One line of news, as the narrator says it. */
export function newsLine(n: NewsItem, name: (id: string) => string, setup?: WerewolfSetup): string {
  const was = (who: string, role: RoleId | null) => role ? ` ${name(who)} was ${article(roleName(role, setup)!)}.` : '';
  switch (n.kind) {
    case 'start': return n.day === 0 ? 'Night falls on the first night. The wolves find each other.' : 'The game begins. Night orders are due by dusk.';
    case 'votedOut': return `The village sent ${name(n.who)} packing.${was(n.who, n.role)}`;
    case 'noVote': return 'The village couldn’t agree, so nobody was sent packing.';
    case 'taken': return `${name(n.who)} was taken in the night.${was(n.who, n.role)}`;
    case 'quietNight': return 'Nobody was taken in the night.';
    case 'sentHome': return `${name(n.who)} went quiet and was sent home.${was(n.who, n.role)}`;
    case 'over': return winnerLine(n.winner, n.personalWins);
  }
}

function roleLetter(game: WerewolfGame, p: WerewolfPlayer): LetterDraft {
  const { name, card } = werewolfRoleCard(p.role!, game.setup);
  const lines = [card];
  if (ROLES[p.role!].team) {
    const others = game.players.filter(q => q.id !== p.id && factionOf(q) === factionOf(p)).map(q => q.name);
    lines.push(others.length ? `The other ${name.toLowerCase()}${others.length > 1 ? 's are' : ' is'} ${others.join(' and ')}.` : `You’re the only ${name.toLowerCase()}.`);
  }
  if (ROLES[p.role!].proboard === 'masons') {
    lines.push(`The other Masons are ${game.players.filter(q => q.id !== p.id && q.role && ROLES[q.role].proboard === 'masons').map(q => q.name).join(', ')}.`);
  }
  if (p.bomb) lines.push(BOMB_CARD);
  if (p.miller) lines.push(`Miller. ${WEREWOLF_MODIFIER_CARDS.Miller}`);
  if (p.bulletproof) lines.push(`Bulletproof. ${WEREWOLF_MODIFIER_CARDS.Bulletproof}`);
  if (p.paranoid) lines.push(`Paranoid Gun Owner. ${WEREWOLF_MODIFIER_CARDS['Paranoid Gun Owner']}`);
  if (abilityOf(p)) lines.push('Give your order in the game panel before dusk. You can change it until then.');
  lines.push('Vote in the game panel, and change your vote as often as you like. Day 1 ends at {at}.');
  return { to: p.id, subject: `You’re ${article(name.toLowerCase())} at ${game.roomName}`, lines, at: game.deadline ?? undefined };
}

function duskLetter(game: WerewolfGame, p: WerewolfPlayer, record: NightRecord, day: number, seenBefore: number, protector: boolean): LetterDraft {
  const name = (id: string) => nameOf(game, id);
  const recap = game.recaps?.findLast(r => r.day === day);
  const lines = recap ? [recap.title, ...recap.lines] : publicDuskLines(game, day);
  // Private lines for those who gave orders.
  for (const s of (game.seen[p.id] ?? []).slice(seenBefore)) {
    lines.push(s.alignment ? `${name(s.target)} ${investigationLine(s)}.`
      : `You asked about ${name(s.target)}: ${s.wolf ? 'they’re a wolf.' : 'not a wolf.'}`);
  }
  for (const report of game.reports?.[p.id] ?? []) if (report.day === day) lines.push(report.text);
  const protectedPlayer = isPhalla(game.setup) ? record.protections?.[p.id] : record.orders[p.id];
  if (protector && protectedPlayer) {
    const stopped = record.stoppedAttacks?.includes(protectedPlayer);
    lines.push(`You protected ${name(protectedPlayer)}.${stopped ? ' You stopped an attack.' : record.saved && !isPhalla(game.setup) ? ' The wolves came, and you kept them away.' : ''}`);
  }
  if (game.phase === 'over') return resultLetter(game, p.id, lines);
  lines.push(`${living(game).length} players are left. Day ${game.day} ends at {at}.`);
  if (abilityOf(p)) lines.push('Remember your order for tonight.');
  return { to: p.id, subject: `Day ${day} at ${game.roomName}: what happened`, lines, at: game.deadline ?? undefined };
}

const viewNews = (game: WerewolfGame, n: NewsItem): NewsItem => ('role' in n && !game.revealRoles ? { ...n, role: null } : n);

function publicDuskLines(game: WerewolfGame, day: number): string[] {
  const vote = game.closedVotes?.find(vote => vote.day === day);
  const name = (id: string) => nameOf(game, id);
  return game.news.filter(n => n.day === day && n.kind !== 'over' && n.kind !== 'start')
    .map(n => n.kind === 'noVote' && vote && isPhalla(game.setup) ? voteOutcomeLine(vote, name) : newsLine(viewNews(game, n), name, game.setup));
}

function duskRecap(game: WerewolfGame, day: number): DuskRecap {
  const narration = [
    'The narrator pinned the day’s news to the board.',
    'The last few voices died away as the lamps came on.',
    'By lamplight, the narrator read out the day’s result.',
  ];
  return { day, title: `Day ${day} at dusk`, lines: [narration[(day - 1) % narration.length], ...publicDuskLines(game, day)] };
}

function saveDuskRecap(game: WerewolfGame) {
  game.recaps ??= game.history.filter(night => night.day < game.day).map(night => duskRecap(game, night.day));
  game.recaps.push(duskRecap(game, game.day));
}

function resultLetter(game: WerewolfGame, to: string, before: string[]): LetterDraft {
  const result = game.news.findLast(n => n.kind === 'over');
  const lines = [...before, winnerLine(game.winner, result?.personalWins)];
  if (game.endedBy !== 'host' && isPhalla(game.setup)) {
    lines.push('Open the game from this letter to see the postgame breakdown.');
  } else if (game.endedBy !== 'host') {
    lines.push('Who was who: ' + game.players.map(q => `${q.name} (${roleName(q.role, game.setup) ?? 'no role'}${q.bomb ? ', Bomb' : ''})`).join(', ') + '.');
    for (const night of game.history) {
      const orders = Object.entries(night.orders).map(([actor, target]) => {
        const second = night.secondTargets?.[actor];
        return `${nameOf(game, actor)} chose ${nameOf(game, target)}${second ? ` and ${nameOf(game, second)}` : ''}`;
      });
      for (const [actor, target] of Object.entries(night.mafiaTargets ?? {})) orders.push(`${nameOf(game, actor)} nominated ${nameOf(game, target)} for the Mafia kill`);
      if (orders.length) lines.push(`Night ${night.day}: ${orders.join('; ')}.`);
    }
  }
  const p = player(game, to);
  const personalWin = !!p && !game.endedBy && hasPersonalWin(p, true);
  if (personalWin) lines.push('You met your own win condition.');
  const subject = personalWin || game.winner ? `${personalWin || game.winner === factionOf(p) ? 'You won' : 'You lost'} at ${game.roomName}` : `The game at ${game.roomName} is over`;
  return { to, subject, lines };
}

function resultWinners(game: WerewolfGame): string[] {
  return game.players.filter(p => ((!!game.winner && p.left?.how !== 'home' && factionOf(p) === game.winner) || hasPersonalWin(p, true)))
    .map(p => p.id);
}

function countsForKeepsakes(game: WerewolfGame) {
  return game.phase === 'over' && !game.endedBy && game.day >= 2 &&
    game.players.length >= minWerewolfPlayers(game.setup ?? 'classic');
}

/** Only new resolutions have candidates, and each piece counts at its first qualifying dusk. */
export function earnedInteractions(game: WerewolfGame): Map<string, InteractionAward[]> {
  const earned = new Map<string, InteractionAward[]>();
  if (!countsForKeepsakes(game) || game.abandoned || (!game.winner && living(game).length)) return earned;
  for (const { day, interactionCandidates } of game.history) {
    for (const { player, prize } of interactionCandidates ?? []) {
      const awards = earned.get(player) ?? [];
      if (!awards.some(award => award.prize === prize)) awards.push({ prize, day });
      earned.set(player, awards);
    }
  }
  return earned;
}

function roleBetScores(game: WerewolfGame) {
  return game.players.flatMap(p => {
    const bets = Object.entries(game.roleBets?.[p.id] ?? {});
    return bets.length ? [{
      id: p.id, correct: bets.filter(([target, role]) => roleOf(game, target) === role).length, total: bets.length,
    }] : [];
  });
}

/** Lifetime guess credit comes from counted games, after elimination in the vote or at night. */
export function rewardedRoleGuesses(game: WerewolfGame) {
  if (!countsForKeepsakes(game) || (!game.winner && living(game).length)) return [];
  return roleBetScores(game).filter(score => {
    const how = player(game, score.id)?.left?.how;
    return score.correct > 0 && (how === 'vote' || how === 'night');
  });
}

/** Players on the winning side and personal winners who weren't sent home. */
export function winners(game: WerewolfGame): string[] {
  if (!countsForKeepsakes(game)) return [];
  return game.players.filter(p => p.left?.how !== 'home' && ((!!game.winner && factionOf(p) === game.winner) || hasPersonalWin(p, true))).map(p => p.id);
}
