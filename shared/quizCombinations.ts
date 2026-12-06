import { PERSONA_BY_ID } from './personality';

export interface Combination {
  id: string;
  title: string;
  outcomes: [string, string];
  /** Each quiz casts one vote: `vote` gives the share of it, 0 to 1, that goes to the first outcome. */
  sources: { quiz: string; vote: (outcome: string) => number }[];
  /** The quiz whose vote settles a tie. Needed whenever a vote can split. */
  tieBreak?: string;
  /** How the votes are counted, for the results card. */
  rule: string;
}

const either = (first: string[]) => (outcome: string) => first.includes(outcome) ? 1 : 0;

export const QUIZ_COMBINATIONS: Combination[] = [
  {
    id: 'wordcel-shape-rotator', title: 'Wordcel vs Shape Rotator', outcomes: ['Wordcel', 'Shape Rotator'],
    sources: [
      // Half for N over S, half for F over T: an NF is all Wordcel, an ST all Shape Rotator, and an NT or SF splits.
      { quiz: 'four-letters', vote: type => (type[1] === 'N' ? .5 : 0) + (type[2] === 'F' ? .5 : 0) },
      { quiz: 'work-compass', vote: either(['A', 'S', 'E']) },
      { quiz: 'four-styles', vote: either(['I', 'S']) },
    ],
    tieBreak: 'work-compass',
    rule: 'Each quiz casts one vote, and the majority decides. Four Letters splits its vote between S/N and T/F. A tie goes Work Compass’s way.',
  },
  {
    id: 'kiki-bouba', title: 'Kiki & Bouba', outcomes: ['Kiki', 'Bouba'],
    sources: [
      { quiz: 'element', vote: either(['air', 'fire']) },
      { quiz: 'season', vote: either(['spring', 'winter']) },
      { quiz: 'houseplant', vote: either(['cactus', 'monstera']) },
    ],
    rule: 'Each result casts one vote. The majority decides.',
  },
];

export function combinationOutcome(combo: Combination, traits: Record<string, string>) {
  let votes = 0;
  for (const { quiz, vote } of combo.sources) {
    const result = traits[quiz];
    if (!Object.hasOwn(PERSONA_BY_ID[quiz].outcomes, result)) return null;
    votes += vote(result);
  }
  const half = combo.sources.length / 2;
  if (votes === half && combo.tieBreak) votes += combo.sources.find(s => s.quiz === combo.tieBreak)!.vote(traits[combo.tieBreak]) - .5;
  return combo.outcomes[votes > half ? 0 : 1];
}

export type AvatarShape = 'kiki' | 'bouba';
const shapeQuiz = QUIZ_COMBINATIONS.find(combo => combo.id === 'kiki-bouba')!;

/** The visible silhouette is separate from a player's card and its privacy setting. */
export function avatarShapeForTraits(traits: Record<string, string> = {}): AvatarShape | null {
  const result = combinationOutcome(shapeQuiz, traits);
  return result === 'Kiki' ? 'kiki' : result === 'Bouba' ? 'bouba' : null;
}
