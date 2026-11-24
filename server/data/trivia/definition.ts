// Trivia quizzes. The answers live only here on the server; the client is sent
// questions and options (reshuffled every run) and reports one choice at a time.

import type { QuizMeta } from '../../../shared/types';

export interface QuizQuestion { q: string; options: string[]; answer: number }
export interface QuizDef extends Omit<QuizMeta, 'questionCount'> {
  /** Questions per run, drawn at random from `questions`. */
  draw: number;
  questions: QuizQuestion[];
}

/** Pebbles for 100%, 75%, 50% and below. Every band pays something. */
export const bands = (top: number): QuizMeta['bands'] => [
  { min: 1, tokens: top, label: 'Perfect score' },
  { min: 0.75, tokens: Math.round(top * 0.65), label: 'Nicely done' },
  { min: 0.5, tokens: Math.round(top * 0.4), label: 'Not bad' },
  { min: 0, tokens: Math.round(top * 0.15), label: 'Thanks for playing' },
];
