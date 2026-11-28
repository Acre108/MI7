// Personality quizzes: no right answers, just a result that shows on your player card.
//
// Every question and result here is original writing. Where a quiz follows a
// well-known framework, it follows the public idea (Jung's types, Holland's six
// interests, the classical temperaments) and credits that, never a branded test:
// "Myers-Briggs", "MBTI", "DiSC", "16Personalities" and similar are trademarks
// and their questionnaires are copyrighted, so none of their names or items are used.

export interface PersonaOutcome { name: string; blurb: string }
export interface PersonaOption { text: string; s: Record<string, number> }
/** Options are shown in a random order, so an outcome never sits in the same place. `ordered` keeps a scale in order. */
export interface PersonaQuestion { q: string; options: PersonaOption[]; ordered?: boolean }

export interface PersonaQuiz {
  id: string;
  title: string;
  blurb: string;
  /** Credit for the idea the quiz is built on (shown small on the card). */
  basedOn: string;
  colour: string;
  /** top: highest-scoring outcome wins. axes: one letter per pair. birthday: star sign from month/day. */
  kind: 'top' | 'axes' | 'birthday';
  axes?: [string, string][];
  /** Show every outcome's score as bars on the result screen. */
  showBars?: boolean;
  /** The line above the result's name. Defaults to "You are…"; trait quizzes say what the result is instead. */
  resultIntro?: string;
  outcomes: Record<string, PersonaOutcome>;
  questions: PersonaQuestion[];
}


// ---------------------------------------------------------------- helpers

/** One option per outcome key, each worth a point. */
export const pick = (q: string, ...opts: [string, string][]): PersonaQuestion =>
  ({ q, options: opts.map(([text, key]) => ({ text, s: { [key]: 1 } })) });

/** "How much is this you?" with four answers; reversed statements count against the trait. */
export const agree = (q: string, trait: string, reversed = false): PersonaQuestion => ({
  q,
  ordered: true,
  options: (['That’s me', 'Sort of', 'Not really', 'Not me at all'] as const).map((text, i) => {
    const w = [2, 1, -1, -2][i];
    return { text, s: { [trait]: reversed ? -w : w } };
  }),
});
