// The minigame listing. Each game's rules live here once: the server plays by
// them and the Play card's instructions are written from them, so changing a time
// limit or a winning threshold updates what players read too.

import { FURNITURE } from './catalogue';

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
  card(rules: R, prizeName: string): MinigameCard;
}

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
    howTo: `Turn over shells two at a time and match all ${r.pairs} pairs before the tide comes in. Clear it in ${r.perfectMoves} moves or fewer to win the ${prize}.`,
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
    howTo: `Listen to the chimes, then play the tune back. It starts with ${r.startLength} notes and grows by one each round, and one wrong note ends it. Play back a ${r.prizeLength}-note tune to win the ${prize}, and all ${r.maxLength} notes to win an umbrella too.`,
  }),
} satisfies MinigameDef;

export const MINIGAMES: MinigameDef[] = [MEMORY_GAME, CHIMES_GAME];
export const MINIGAME_BY_ID: Record<string, MinigameDef> = Object.fromEntries(MINIGAMES.map((g) => [g.id, g]));

/** The Play card text for a game, from its current rules. */
export function minigameCard(def: MinigameDef): MinigameCard {
  return def.card(def.rules, FURNITURE[def.prize]?.name ?? def.prize);
}

/** Seconds a Wind Chimes round allows, from the tune starting to play to the last tap. */
export function chimesRoundSeconds(r: typeof CHIMES_GAME.rules, length: number): number {
  return length * r.notePace + r.answerSeconds + length * r.secondsPerNote;
}
