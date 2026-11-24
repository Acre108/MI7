import { GENERAL } from './trivia/general';
import { NATURE } from './trivia/nature';
import { MUSIC } from './trivia/music';
import { DESIGN } from './trivia/design';
import { BAKERS_DOZEN } from './trivia/bakers-dozen';
import type { QuizDef } from './trivia/definition';
export type { QuizDef, QuizQuestion } from './trivia/definition';

export const QUIZZES: QuizDef[] = [GENERAL, NATURE, MUSIC, DESIGN, BAKERS_DOZEN];
export const QUIZ_BY_ID: Record<string, QuizDef> = Object.fromEntries(QUIZZES.map((q) => [q.id, q]));
