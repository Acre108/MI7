import { PERSONA_BY_ID } from './personality';

interface Combination {
  id: string;
  title: string;
  outcomes: [string, string];
  sources: { quiz: string; first: (outcome: string) => boolean }[];
}

// Each saved result casts one vote. Three votes always give a majority.
export const QUIZ_COMBINATIONS: Combination[] = [
  {
    id: 'wordcel-shape-rotator', title: 'Wordcel vs Shape Rotator', outcomes: ['Wordcel', 'Shape Rotator'],
    sources: [
      { quiz: 'four-letters', first: type => type[1] === 'N' },
      { quiz: 'work-compass', first: type => ['A', 'S', 'E'].includes(type) },
      { quiz: 'four-styles', first: type => ['I', 'S'].includes(type) },
    ],
  },
  {
    id: 'kiki-bouba', title: 'Kiki & Bouba', outcomes: ['Kiki', 'Bouba'],
    sources: [
      { quiz: 'element', first: type => ['air', 'fire'].includes(type) },
      { quiz: 'season', first: type => ['spring', 'winter'].includes(type) },
      { quiz: 'houseplant', first: type => ['cactus', 'monstera'].includes(type) },
    ],
  },
];

export function combinationOutcome(combo: Combination, traits: Record<string, string>) {
  let votes = 0;
  for (const { quiz, first } of combo.sources) {
    const result = traits[quiz];
    if (!Object.hasOwn(PERSONA_BY_ID[quiz].outcomes, result)) return null;
    if (first(result)) votes++;
  }
  return combo.outcomes[votes > combo.sources.length / 2 ? 0 : 1];
}

export type AvatarShape = 'kiki' | 'bouba';
const shapeQuiz = QUIZ_COMBINATIONS.find(combo => combo.id === 'kiki-bouba')!;

/** The visible silhouette is separate from a player's card and its privacy setting. */
export function avatarShapeForTraits(traits: Record<string, string> = {}): AvatarShape | null {
  const result = combinationOutcome(shapeQuiz, traits);
  return result === 'Kiki' ? 'kiki' : result === 'Bouba' ? 'bouba' : null;
}
