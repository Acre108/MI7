// Quizzes. Server-authoritative: the server holds the answers, so the client can
// only report choices, never scores. Minigames are in server/minigames/.

import { randomUUID } from 'node:crypto';
import { keepsakeFurniture } from '../shared/furniture/keepsakes';
import { FINISH_LIST } from '../shared/finishes';
import { GARMENTS } from '../shared/clothing';
import { PERSONA_BY_ID, PERSONA_FIRST_REWARD, PERSONA_REPEAT_REWARD, scorePersona, starSign } from '../shared/personality';
import type { QuizMeta, QuizQuestionPublic, Reward } from '../shared/types';
import { QUIZ_BY_ID, QUIZZES, type QuizQuestion } from './data/quizzes';
import { diminishing, grant } from './economy';
import type { UserData } from './store';

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ================================================================ quizzes

interface QuizSession { id: string; userId: string; quizId: string; questions: QuizQuestion[]; index: number; score: number; startedAt: number }
const quizSessions = new Map<string, QuizSession>();

export function quizList(): QuizMeta[] {
  return QUIZZES.map(({ questions, draw, ...meta }) => ({ ...meta, questionCount: Math.min(draw, questions.length) }));
}

export function startQuiz(userId: string, quizId: string): { sessionId: string; questions: QuizQuestionPublic[] } {
  const quiz = QUIZ_BY_ID[quizId];
  if (!quiz) throw new Error('Unknown quiz');
  for (const [id, s] of quizSessions) if (s.userId === userId) quizSessions.delete(id);
  const questions = shuffle(quiz.questions).slice(0, quiz.draw).map((q) => {
    const order = shuffle(q.options.map((_, i) => i));
    return { q: q.q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
  });
  const id = randomUUID();
  quizSessions.set(id, { id, userId, quizId, questions, index: 0, score: 0, startedAt: Date.now() });
  return { sessionId: id, questions: questions.map(({ q, options }) => ({ q, options })) };
}

export function answerQuiz(user: UserData, userId: string, sessionId: string, index: number, choice: number) {
  const s = quizSessions.get(sessionId);
  if (!s || s.userId !== userId) throw new Error('That quiz has finished');
  if (Date.now() - s.startedAt > 15 * 60 * 1000) { quizSessions.delete(sessionId); throw new Error('That quiz timed out'); }
  if (index !== s.index) throw new Error('Answer the questions in order');
  const q = s.questions[index];
  if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length) throw new Error('Choose one of the answers');
  const correct = choice === q.answer;
  if (correct) s.score++;
  s.index++;
  const done = s.index >= s.questions.length;
  let reward: Reward | undefined;
  if (done) {
    quizSessions.delete(sessionId);
    const quiz = QUIZ_BY_ID[s.quizId];
    const frac = s.score / s.questions.length;
    const band = quiz.bands.find((b) => frac >= b.min) ?? quiz.bands[quiz.bands.length - 1];
    const mult = diminishing(user, `quiz:${quiz.id}`);
    let tokens = band.tokens * mult;
    const items: string[] = [];
    const materials: string[] = [];
    if (frac === 1 && (quiz.rewardItem || quiz.rewardMaterial)) {
      if (quiz.rewardItem && !user.collection.includes(quiz.rewardItem)) items.push(quiz.rewardItem);
      else if (quiz.rewardMaterial && !user.materials.includes(quiz.rewardMaterial)) materials.push(quiz.rewardMaterial);
      else tokens += 15 * mult;
    }
    reward = grant(user, { tokens, items, materials, label: `${band.label} — ${s.score}/${s.questions.length}`, multiplier: mult });
  }
  return { correct, correctIndex: q.answer, score: s.score, done, reward };
}

// ================================================================ personality quizzes

export function canAwardPersonaPrize(lastAward: number | undefined, birthday: boolean, now: number) {
  return lastAward === undefined || (!birthday && now - lastAward >= 7 * 24 * 60 * 60 * 1000);
}

/** Score a personality quiz (or read a star sign) and pay out: generously the first time, a token amount after. */
export function submitPersona(user: UserData, quizId: string, answers?: number[], month?: number, day?: number, now = Date.now()) {
  const quiz = PERSONA_BY_ID[quizId];
  if (!quiz) throw new Error('Unknown quiz');
  const result = quiz.kind === 'birthday'
    ? { outcome: starSign(Number(month), Number(day)), scores: {} }
    : scorePersona(quiz, (answers ?? []).map(Number));
  user.traits ??= {};
  const first = !(quizId in user.traits);
  user.traits[quizId] = result.outcome;
  const mult = first ? 1 : diminishing(user, `persona:${quizId}`);
  const eligible = canAwardPersonaPrize(user.personaRewardAt?.[quizId], quiz.kind === 'birthday', now);
  const items = eligible ? keepsakeFurniture.filter(f => f.source?.type === 'persona' &&
    f.source.id === quizId && f.source.outcome === result.outcome && !user.collection.includes(f.id)).map(f => f.id) : [];
  const finishes = eligible ? FINISH_LIST.filter(f => f.source.quizId === quizId && f.source.outcome === result.outcome).map(f => f.id) : [];
  const garments = eligible ? GARMENTS.filter(({ availability }) => availability !== 'free' &&
    availability.quizId === quizId && availability.outcome === result.outcome).map(g => g.id) : [];
  const reward = grant(user, {
    tokens: first ? PERSONA_FIRST_REWARD : PERSONA_REPEAT_REWARD * mult,
    items, finishes, garments,
    label: first ? 'Result added to your player card' : 'Result updated',
    multiplier: mult,
  });
  if (reward.items.length || reward.garments?.length || reward.finishes?.length) {
    (user.personaRewardAt ??= {})[quizId] = now;
  }
  return { ...result, reward };
}

// Minigames (Tide Pool Pairs, Wind Chimes) live in server/minigames/, one module per game.
