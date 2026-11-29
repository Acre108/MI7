import type { PersonaQuiz } from './personas/definition';
export type { PersonaQuiz, PersonaQuestion, PersonaOption, PersonaOutcome } from './personas/definition';
import { FOUR_LETTERS } from './personas/four-letters';
import { NINE_POINTS } from './personas/nine-points';
import { BIG_FIVE } from './personas/big-five';
import { TEMPERAMENTS } from './personas/temperaments';
import { FOUR_STYLES } from './personas/four-styles';
import { WORK_COMPASS } from './personas/work-compass';
import { CONFLICT } from './personas/conflict';
import { LARK_OWL } from './personas/lark-owl';
import { SOCIAL_BATTERY } from './personas/social-battery';
import { STAR_SIGN } from './personas/star-sign';
import { ELEMENT } from './personas/element';
import { COURT_SET } from './personas/court-set';
import { HOUSEPLANT } from './personas/houseplant';
import { GUEST } from './personas/guest';
import { SEASON } from './personas/season';
import { MARKET_DAY } from './personas/market-day';
import { KEGAN } from './personas/kegan';

/** A quiz pays out once: pebbles and that result's keepsake, the first time it's taken. */
export const PERSONA_FIRST_REWARD = 30;
/** After that it can be retaken once a week. A retake updates the player card and pays nothing. */
export const PERSONA_RETAKE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
/** When a quiz last taken at `takenAt` opens again (0 = open now). */
export const personaRetakeAt = (takenAt: number | undefined) => takenAt === undefined ? 0 : takenAt + PERSONA_RETAKE_DAYS * DAY_MS;
/** Whole days, rounded up, until `opensAt`. */
export const daysUntil = (opensAt: number, now: number) => Math.ceil((opensAt - now) / DAY_MS);

export const PERSONA_QUIZZES: PersonaQuiz[] = [
  FOUR_LETTERS, NINE_POINTS, BIG_FIVE, TEMPERAMENTS, FOUR_STYLES, WORK_COMPASS, CONFLICT,
  LARK_OWL, SOCIAL_BATTERY, STAR_SIGN, ELEMENT, COURT_SET, HOUSEPLANT, GUEST, SEASON, MARKET_DAY, KEGAN,
];
export const PERSONA_BY_ID: Record<string, PersonaQuiz> = Object.fromEntries(PERSONA_QUIZZES.map((q) => [q.id, q]));

// ---------------------------------------------------------------- scoring

export interface PersonaResult {
  outcome: string;
  /** Raw score per outcome key (or per letter for 'axes'). */
  scores: Record<string, number>;
}

/** Score a set of answers (option index per question). Throws on malformed input. */
export function scorePersona(quiz: PersonaQuiz, answers: number[]): PersonaResult {
  if (quiz.kind === 'birthday') throw new Error('Use starSign for this quiz');
  if (!Array.isArray(answers) || answers.length !== quiz.questions.length) throw new Error('Answer every question');
  const scores: Record<string, number> = {};
  const lastHit: Record<string, number> = {};
  const keys = quiz.kind === 'axes' ? quiz.axes!.flat() : Object.keys(quiz.outcomes);
  for (const k of keys) { scores[k] = 0; lastHit[k] = -1; }
  answers.forEach((a, i) => {
    const opt = quiz.questions[i].options[a];
    if (!Number.isInteger(a) || !opt) throw new Error('That answer isn’t one of the options');
    for (const [k, v] of Object.entries(opt.s)) { scores[k] += v; if (v > 0) lastHit[k] = i; }
  });
  if (quiz.kind === 'axes') {
    // Each axis is decided by an odd number of questions, so there are no ties;
    // if a future quiz adds an even count, a tie goes to the more recent answer.
    const outcome = quiz.axes!.map(([a, b]) =>
      scores[a] > scores[b] || (scores[a] === scores[b] && lastHit[a] > lastHit[b]) ? a : b).join('');
    return { outcome, scores };
  }
  // Highest score wins; on a tie, the outcome you picked most recently.
  const outcome = keys.reduce((best, k) =>
    scores[k] > scores[best] || (scores[k] === scores[best] && lastHit[k] > lastHit[best]) ? k : best, keys[0]);
  return { outcome, scores };
}

const SIGN_STARTS: [number, number, string][] = [
  [1, 20, 'aquarius'], [2, 19, 'pisces'], [3, 21, 'aries'], [4, 20, 'taurus'], [5, 21, 'gemini'], [6, 21, 'cancer'],
  [7, 23, 'leo'], [8, 23, 'virgo'], [9, 23, 'libra'], [10, 23, 'scorpio'], [11, 22, 'sagittarius'], [12, 22, 'capricorn'],
];

/** Sun sign from month (1–12) and day. Cusp dates use the common convention and can shift by a day year to year. */
export function starSign(month: number, day: number): string {
  const daysIn = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1 || day > daysIn[month - 1]) {
    throw new Error('That isn’t a real date');
  }
  let sign = 'capricorn'; // 1 Jan – 19 Jan
  for (const [m, d, s] of SIGN_STARTS) if (month > m || (month === m && day >= d)) sign = s;
  return sign;
}

/** Display text for a stored result, e.g. "INFJ · The Lantern". */
export function outcomeLabel(quizId: string, outcome: string): string {
  const quiz = PERSONA_BY_ID[quizId];
  const o = quiz?.outcomes[outcome];
  if (!o) return outcome;
  return quiz.kind === 'axes' ? `${outcome} · ${o.name}` : o.name;
}

/** Lowest and highest score each key can reach, for drawing result bars. */
export function scoreRange(quiz: PersonaQuiz): Record<string, [number, number]> {
  const out: Record<string, [number, number]> = {};
  const keys = quiz.kind === 'axes' ? quiz.axes!.flat() : Object.keys(quiz.outcomes);
  for (const k of keys) {
    let lo = 0, hi = 0;
    for (const q of quiz.questions) {
      const vals = q.options.map((o) => o.s[k] ?? 0);
      lo += Math.min(...vals);
      hi += Math.max(...vals);
    }
    out[k] = [lo, hi];
  }
  return out;
}
