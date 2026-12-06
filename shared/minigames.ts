// The minigame listing. Each game's rules live here once: the server plays by
// them and the Play card's instructions are written from them, so changing a time
// limit or a winning threshold updates what players read too.

import { FURNITURE } from './catalogue';
import { REVERSI_PRIZE, REVERSI_RECONNECT_SECONDS, REVERSI_SIZE, REVERSI_WINS } from './reversi';
import { GO_KOMI, GO_PRIZE, GO_SIZE, GO_WINS } from './go';
import { CHESS_FIFTY_MOVES, CHESS_PRIZE, CHESS_REPETITIONS, CHESS_SIZE, CHESS_WINS } from './chess';
import { TABLE_RECONNECT_SECONDS } from './boardGame';
import { WEREWOLF_GUESS_MILESTONES, WEREWOLF_MAX_PLAYERS, WEREWOLF_MILESTONES, WEREWOLF_MIN_PLAYERS, WEREWOLF_PRIZE, WEREWOLF_TIMINGS, WEREWOLF_WINS } from './werewolf';

export interface MinigameCard {
  /** Short label above the title, e.g. "Minigame · 90 seconds". */
  kind: string;
  /** How to play and how to win, built from the rules. */
  howTo: string;
}

export interface MinigameDef<R extends Record<string, number> = Record<string, number>> {
  id: string;
  title: string;
  colour: string;
  /** Furniture id won by a winning run (once per player). */
  prize: string;
  rules: R;
  /** The rule that sets the winning threshold (the prize's label quotes it). */
  winRule: keyof R & string;
  /** Reaching this rule's value also wins the garment whose availability names this game
   *  as a prize (see shared/umbrellas.ts); its label quotes the value. */
  garmentRule?: keyof R & string;
  /** More keepsakes for reaching further totals of the win rule; each label quotes its total. */
  milestones?: readonly { wins: number; prize: string }[];
  /** Keepsakes for correctly guessing roles after elimination in Werewolf. */
  guessMilestones?: readonly { guesses: number; prize: string }[];
  card(rules: R, prizeName: string): MinigameCard;
}

/** "Win 1 game", "Win 3 games": board games' prize line, quoting the rule. */
const winGames = (n: number) => `Win ${n} game${n === 1 ? '' : 's'}`;

export const MEMORY_GAME = {
  id: 'memory',
  title: 'Tide Pool Pairs',
  colour: '#6fa9c4',
  prize: 'sailboat',
  rules: {
    pairs: 8,
    cols: 4,
    /** Seconds before the tide comes in. */
    timeLimit: 90,
    /** Clear the board in this many moves or fewer to win the prize. */
    perfectMoves: 12,
  },
  winRule: 'perfectMoves',
  card: (r, prize) => ({
    kind: `Minigame · ${r.timeLimit} seconds`,
    howTo: `Flip two shells at a time and match all ${r.pairs} pairs before the tide comes in. Clear it in ${r.perfectMoves} moves or fewer for the ${prize}.`,
  }),
} satisfies MinigameDef;

export const CHIMES_GAME = {
  id: 'chimes',
  title: 'Wind Chimes',
  colour: '#a68cc9',
  prize: 'chime-mobile',
  rules: {
    /** Number of chimes to choose from. */
    chimes: 4,
    /** Notes in the first tune; each round adds one. */
    startLength: 3,
    /** Play back a tune this long to win the prize. */
    prizeLength: 9,
    /** The game ends after a tune this long, win or lose. */
    maxLength: 12,
    /** Seconds between notes when the tune is played to you. */
    notePace: 0.6,
    /** Seconds to answer: this much, plus `secondsPerNote` for each note. */
    answerSeconds: 3,
    secondsPerNote: 1,
    /** Pebbles for each note of the longest tune played back. */
    pebblesPerNote: 3,
  },
  winRule: 'prizeLength',
  garmentRule: 'maxLength' as const,
  card: (r, prize) => ({
    kind: `Minigame · listen and repeat`,
    howTo: `Listen, then play the tune back. It starts at ${r.startLength} notes and grows by one each round. One wrong note ends it. Reach ${r.prizeLength} notes for the ${prize}, and all ${r.maxLength} for an umbrella.`,
  }),
} satisfies MinigameDef;

export const REVERSI_GAME = {
  id: 'reversi',
  title: 'Reversi',
  colour: '#628672',
  prize: REVERSI_PRIZE,
  rules: { seats: 2, size: REVERSI_SIZE, wins: REVERSI_WINS, reconnectSeconds: REVERSI_RECONNECT_SECONDS },
  winRule: 'wins',
  card: (r, prize) => ({
    kind: `Board game · ${r.seats} players`,
    howTo: `Trap a line of your opponent’s discs to flip them. No move? Your turn passes. When neither of you can move, most discs wins. ${winGames(r.wins)} for the ${prize}.`,
  }),
} satisfies MinigameDef;

export const GO_GAME = {
  id: 'go',
  title: 'Go',
  colour: '#c98d53',
  prize: GO_PRIZE,
  rules: { seats: 2, size: GO_SIZE, wins: GO_WINS, komi: GO_KOMI, reconnectSeconds: TABLE_RECONNECT_SECONDS },
  winRule: 'wins',
  card: (r, prize) => ({
    kind: `Board game · ${r.seats} players`,
    howTo: `Surround to capture: a group with no empty point beside it is taken. No self-capture, and no repeating a position. Two passes end the game. Mark the dead groups, then score stones plus surrounded points. White gets ${r.komi} extra. ${winGames(r.wins)} for the ${prize}.`,
  }),
} satisfies MinigameDef;

export const CHESS_GAME = {
  id: 'chess',
  title: 'Chess',
  colour: '#5f7f9a',
  prize: CHESS_PRIZE,
  rules: {
    seats: 2, size: CHESS_SIZE, wins: CHESS_WINS, reconnectSeconds: TABLE_RECONNECT_SECONDS,
    repetitions: CHESS_REPETITIONS, fiftyMoves: CHESS_FIFTY_MOVES / 2,
  },
  winRule: 'wins',
  card: (r, prize) => ({
    kind: `Board game · ${r.seats} players`,
    howTo: `White moves first. Checkmate the other king to win. It’s a draw on stalemate, when neither side has enough left to mate, when a position comes up ${r.repetitions} times, or after ${r.fiftyMoves} moves each with no pawn move or capture. You can offer a draw at any time; it lapses once the other player moves. ${winGames(r.wins)} for the ${prize}.`,
  }),
} satisfies MinigameDef;

export const WEREWOLF_GAME = {
  id: 'werewolf',
  title: 'Werewolf',
  colour: '#7a5c8e',
  prize: WEREWOLF_PRIZE,
  rules: {
    minPlayers: WEREWOLF_MIN_PLAYERS, maxPlayers: WEREWOLF_MAX_PLAYERS, wins: WEREWOLF_WINS,
    eveningMinutes: Math.round(WEREWOLF_TIMINGS.evening.dayMax / 60), slowHours: WEREWOLF_TIMINGS.slow.dayHours,
  },
  winRule: 'wins',
  milestones: WEREWOLF_MILESTONES,
  guessMilestones: WEREWOLF_GUESS_MILESTONES,
  card: (r, prize) => ({
    kind: `Party game · ${r.minPlayers}–${r.maxPlayers} players`,
    howTo: `Host it in your home or a shared room. Each night the wolves carry off a villager; each day the village votes someone out. The village wins when the last wolf is gone, the wolves when they match everyone else. Play an evening game in the room, with days of up to ${r.eveningMinutes} minutes, or a slow one with ${r.slowHours}-hour days and the news by post. ${winGames(r.wins)} on either side for the ${prize}, and more keepsakes at ${WEREWOLF_MILESTONES.map(m => m.wins).join(', ').replace(/, (?=[^,]*$)/, ' and ')} wins. Earn graveyard keepsakes at ${WEREWOLF_GUESS_MILESTONES.map(m => m.guesses).join(', ').replace(/, (?=[^,]*$)/, ' and ')} correct role guesses after elimination.`,
  }),
} satisfies MinigameDef;

export const MINIGAMES: MinigameDef[] = [MEMORY_GAME, CHIMES_GAME, REVERSI_GAME, GO_GAME, CHESS_GAME, WEREWOLF_GAME];
export const MINIGAME_BY_ID: Record<string, MinigameDef> = Object.fromEntries(MINIGAMES.map((g) => [g.id, g]));

/** The Play card text for a game, from its current rules. */
export function minigameCard(def: MinigameDef): MinigameCard {
  return def.card(def.rules, FURNITURE[def.prize]?.name ?? def.prize);
}

/** Seconds a Wind Chimes round allows, from the tune starting to play to the last tap. */
export function chimesRoundSeconds(r: typeof CHIMES_GAME.rules, length: number): number {
  return length * r.notePace + r.answerSeconds + length * r.secondsPerNote;
}
