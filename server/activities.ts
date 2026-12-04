// Quizzes. Server-authoritative: the server holds the answers, so the client can
// only report choices, never scores. Minigames are in server/minigames/.

import { randomUUID } from 'node:crypto';
import { QUIZ_COMBINATIONS, combinationOutcome } from '../shared/quizCombinations';
import type { QuizResult } from '../shared/protocol';
import { keepsakeFurniture } from '../shared/furniture/keepsakes';
import { FINISH_LIST } from '../shared/finishes';
import { DEFAULT_OUTFIT, GARMENTS, GARMENT_FINISH_SLOTS, personaSource, prizeGarments } from '../shared/clothing';
import { daysUntil, PERSONA_BY_ID, PERSONA_FIRST_REWARD, personaRetakeAt, scorePersona, starSign } from '../shared/personality';
import type { QuizMeta, QuizQuestionPublic, Reward, RoomLayout } from '../shared/types';
import { MINIGAMES } from '../shared/minigames';
import { QUIZ_BY_ID, QUIZZES, type QuizQuestion } from './data/quizzes';
import { diminishing, grant } from './economy';
import type { Store, UserData } from './store';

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
const QUIZ_SESSION_MS = 15 * 60 * 1000;

export function releaseQuiz(userId: string) {
  for (const [id, session] of quizSessions) if (session.userId === userId) quizSessions.delete(id);
}

export function sweepQuizzes(now: number) {
  for (const [id, session] of quizSessions) if (now - session.startedAt > QUIZ_SESSION_MS) quizSessions.delete(id);
}

export function quizList(): QuizMeta[] {
  return QUIZZES.map(({ questions, draw, ...meta }) => ({ ...meta, questionCount: Math.min(draw, questions.length) }));
}

export function playerQuizResults(store: Store, userId: string) {
  const results: QuizResult[] = store.quizResults(userId).map(result => {
    const catalogue = result.kind === 'personality' ? PERSONA_BY_ID : QUIZ_BY_ID;
    return { ...result, title: catalogue[result.quizId]?.title ?? result.quizId };
  });
  const traits = Object.fromEntries(results.flatMap(r => r.kind === 'personality' ? [[r.quizId, r.outcome]] : []));
  let peers: Record<string, string>[] | undefined;
  for (const combo of QUIZ_COMBINATIONS) {
    const outcome = combinationOutcome(combo, traits);
    if (!outcome) continue;
    peers ??= store.sharedTraitsFromOthers(userId);
    const eligible = peers.map(peer => combinationOutcome(combo, peer)).filter(Boolean);
    results.push({ kind: 'combination', quizId: combo.id, title: combo.title, outcome, score: null, questionCount: null,
      comparedPlayers: eligible.length, matchingPlayers: eligible.filter(peer => peer === outcome).length });
  }
  return results;
}

export function startQuiz(userId: string, quizId: string): { sessionId: string; questions: QuizQuestionPublic[] } {
  const quiz = QUIZ_BY_ID[quizId];
  if (!quiz) throw new Error('Unknown quiz');
  releaseQuiz(userId);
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
  if (Date.now() - s.startedAt > QUIZ_SESSION_MS) { quizSessions.delete(sessionId); throw new Error('That quiz timed out'); }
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
    // A garment prize (such as an umbrella) names its quiz in its own availability.
    const prizeWear = prizeGarments('quiz', quiz.id).map(g => g.id);
    const garments = frac === 1 ? prizeWear.filter(id => !user.wardrobe?.includes(id)) : [];
    if (frac === 1 && (quiz.rewardItem || quiz.rewardMaterial || prizeWear.length)) {
      if (quiz.rewardItem && !user.collection.includes(quiz.rewardItem)) items.push(quiz.rewardItem);
      else if (quiz.rewardMaterial && !user.materials.includes(quiz.rewardMaterial)) materials.push(quiz.rewardMaterial);
      else if (!garments.length) tokens += 15 * mult;
    }
    reward = grant(user, { tokens, items, materials, garments, label: `${band.label} — ${s.score}/${s.questions.length}`, multiplier: mult });
    (user.triviaResults ??= {})[s.quizId] = { score: s.score, questionCount: s.questions.length, completedAt: Date.now() };
  }
  return { correct, correctIndex: q.answer, score: s.score, done, reward };
}

// ================================================================ personality quizzes

/** Keepsakes taken back from a player because their result changed. */
export interface LostKeepsakes { items: string[]; garments: string[]; finishes: string[] }

/** Whether the player's current results earn a keepsake from this personality quiz or combination. */
function resultEarns(traits: Record<string, string>, kind: 'persona' | 'combination', id: string, outcome: string) {
  if (kind === 'persona') return traits[id] === outcome;
  const combo = QUIZ_COMBINATIONS.find(c => c.id === id)!;
  return combinationOutcome(combo, traits) === outcome;
}

/** Everything the player's current results entitle them to, compared with what they own (the
 *  collection includes placed furniture). Personality and combination keepsakes follow the latest
 *  results both ways. A perfect latest trivia run earns that quiz's prizes,
 *  which are never taken back. Minigame bests aren't stored, so their prizes can't be checked. */
export function rewardChanges(user: UserData): { earned: LostKeepsakes & { materials: string[] }; lost: LostKeepsakes } {
  const traits = user.traits ?? {};
  const owned = { items: user.collection, garments: user.wardrobe ?? [], finishes: user.finishes ?? [] };
  const earned = { items: [] as string[], garments: [] as string[], finishes: [] as string[], materials: [] as string[] };
  const lost: LostKeepsakes = { items: [], garments: [], finishes: [] };
  const settle = (k: keyof LostKeepsakes, id: string, due: boolean) => {
    if (due && !owned[k].includes(id)) earned[k].push(id);
    if (!due && owned[k].includes(id)) lost[k].push(id);
  };
  for (const f of keepsakeFurniture) {
    const s = f.source;
    if (s?.type === 'persona' || s?.type === 'combination') settle('items', f.id, resultEarns(traits, s.type, s.id, s.outcome));
  }
  for (const g of GARMENTS) {
    const s = personaSource(g);
    if (s) settle('garments', g.id, traits[s.quizId] === s.outcome);
  }
  for (const f of FINISH_LIST) settle('finishes', f.id, traits[f.source.quizId] === f.source.outcome);
  for (const [quizId, r] of Object.entries(user.triviaResults ?? {})) {
    const quiz = QUIZ_BY_ID[quizId];
    if (!quiz || r.score < r.questionCount) continue;
    if (quiz.rewardItem && !owned.items.includes(quiz.rewardItem)) earned.items.push(quiz.rewardItem);
    if (quiz.rewardMaterial && !user.materials.includes(quiz.rewardMaterial)) earned.materials.push(quiz.rewardMaterial);
    for (const g of prizeGarments('quiz', quizId)) if (!owned.garments.includes(g.id)) earned.garments.push(g.id);
  }
  return { earned, lost };
}

/** Bring a player's keepsakes and prizes in line with their results, and award any set bonus
 *  they've completed. Returns what changed; the caller clears lost keepsakes out of their rooms. */
export function settleRewards(user: UserData, tokens = 0, label = 'Rewards checked') {
  const { earned, lost } = rewardChanges(user);
  revokeKeepsakes(user, lost);
  const reward = grant(user, { tokens, ...earned, label });
  return { reward, lost };
}

/** Take keepsakes out of a player's own data: inventory, collection, wardrobe and finishes.
 *  An avatar wearing a lost garment goes back to that slot's default; a lost finish comes off.
 *  Placed furniture is removed separately, by `stripKeepsakes` on their apartment. */
export function revokeKeepsakes(user: UserData, lost: LostKeepsakes) {
  for (const id of lost.items) delete user.inventory[id];
  user.collection = user.collection.filter(id => !lost.items.includes(id));
  user.wardrobe = (user.wardrobe ?? []).filter(id => !lost.garments.includes(id));
  user.finishes = (user.finishes ?? []).filter(id => !lost.finishes.includes(id));
  const look = user.avatar;
  if (look.hat && lost.garments.includes(look.hat)) delete look.hat;
  // A lost umbrella goes back to the Everyday Brolly.
  if (look.umbrella && lost.garments.includes(look.umbrella)) delete look.umbrella;
  for (const slot of GARMENT_FINISH_SLOTS) {
    const worn = look[slot];
    if (worn && lost.garments.includes(worn)) {
      if (slot === 'top') {
        look.top = DEFAULT_OUTFIT.top;
        delete look.topReversed;
      } else if (slot === 'bottom') look.bottom = DEFAULT_OUTFIT.bottom;
      else delete look[slot];
      delete look[`${slot}Finish`];
    }
    const finish = look[`${slot}Finish`];
    if (finish && lost.finishes.includes(finish)) delete look[`${slot}Finish`];
  }
}

/** Remove lost keepsakes from a room layout: placed and wall furniture goes, lost finishes come
 *  off whatever wears them. Returns the ids of anything that was stacked on a removed piece, to
 *  go back to the owner's inventory, and whether the layout changed. */
export function stripKeepsakes(layout: RoomLayout, lost: LostKeepsakes) {
  const gone = new Set(layout.items.filter(i => lost.items.includes(i.def)).map(i => i.uid));
  const returned = layout.items.filter(i => !gone.has(i.uid) && i.parent && gone.has(i.parent));
  const before = layout.items.length + layout.wallItems.length;
  layout.items = layout.items.filter(i => !gone.has(i.uid) && !returned.includes(i));
  layout.wallItems = layout.wallItems.filter(w => !lost.items.includes(w.def));
  let changed = layout.items.length + layout.wallItems.length !== before;
  for (const it of [...layout.items, ...layout.wallItems]) {
    if (it.finish && lost.finishes.includes(it.finish)) { delete it.finish; changed = true; }
  }
  return { returned: returned.map(i => i.def), changed };
}

/** Score a personality quiz (or read a star sign). The first take pays pebbles. Each take
 *  gives the keepsake for the new result and takes back any from earlier results, which the
 *  caller also clears out of the player's apartment. A quiz can be retaken once a week. */
export function submitPersona(user: UserData, quizId: string, answers?: number[], month?: number, day?: number, now = Date.now()) {
  const quiz = PERSONA_BY_ID[quizId];
  if (!quiz) throw new Error('Unknown quiz');
  const opensAt = personaRetakeAt(user.personaTakenAt?.[quizId]);
  if (now < opensAt) {
    const days = daysUntil(opensAt, now);
    throw new Error(`You can retake ${quiz.title} in ${days} day${days === 1 ? '' : 's'}.`);
  }
  const result = quiz.kind === 'birthday'
    ? { outcome: starSign(Number(month), Number(day)), scores: {} }
    : scorePersona(quiz, (answers ?? []).map(Number));
  user.traits ??= {};
  const first = !(quizId in user.traits);
  user.traits[quizId] = result.outcome;
  (user.personaTakenAt ??= {})[quizId] = now;
  const { reward, lost } = settleRewards(user, first ? PERSONA_FIRST_REWARD : 0, first ? 'Result added to your player card' : 'Result updated');
  return { ...result, reward, lost };
}

export function previewPersona(user: UserData, quizId: string, answers?: number[], month?: number, day?: number, now = Date.now()) {
  return submitPersona(structuredClone(user), quizId, answers, month, day, now);
}

// Minigames (Tide Pool Pairs, Wind Chimes) live in server/minigames/, one module per game.

// ================================================================ play menu attention

/** Every card the Play menu can show: personality quizzes, knowledge quizzes and minigames. */
export const PLAY_IDS: readonly string[] = [...Object.keys(PERSONA_BY_ID), ...QUIZZES.map(q => q.id), ...MINIGAMES.map(g => g.id)];

/** A player's first connection marks everything that exists today as seen, so only cards
 *  added later show as new. Returns whether anything changed. */
export function seedPlaySeen(user: UserData, now = Date.now()) {
  if (user.playSeen) return false;
  user.playSeen = Object.fromEntries(PLAY_IDS.map(id => [id, now]));
  return true;
}

/** Mark Play cards as seen now. Unknown ids are ignored. */
export function markPlaySeen(user: UserData, ids: unknown, now = Date.now()) {
  if (!Array.isArray(ids)) throw new Error('Expected a list of ids');
  const seen = (user.playSeen ??= {});
  for (const id of ids) if (typeof id === 'string' && PLAY_IDS.includes(id)) seen[id] = now;
}
