// The Play button's badge and the "retake ready" toast. The rules live in shared/play.ts;
// this module only knows which game cards exist (knowledge quizzes come from the server)
// and keeps the badge current as the profile changes and retakes open.

import { MINIGAMES } from '../../../shared/minigames';
import { PERSONA_BY_ID } from '../../../shared/personality';
import { playAlerts, retakeReopened } from '../../../shared/play';
import type { QuizMeta } from '../../../shared/types';
import { GAME_LAUNCHERS } from '../games/registry';
import { net } from '../net';
import { state } from '../state';
import { toast } from './dom';

let quizzes: QuizMeta[] | null = null;
let loading: Promise<QuizMeta[]> | null = null;

/** Knowledge quizzes from the server, fetched once and shared with the Play menu. */
export function knowledgeQuizzes(): Promise<QuizMeta[]> {
  if (quizzes) return Promise.resolve(quizzes);
  return loading ??= net.request('quiz.list', {}).then((q) => (quizzes = q)).finally(() => { loading = null; });
}

/** Ids of the cards on the games tab, in the order the menu lists them before sorting. */
export function gameIds(): string[] {
  return [...MINIGAMES.filter((g) => GAME_LAUNCHERS[g.id]).map((g) => g.id), ...(quizzes ?? []).map((q) => q.id)];
}

export function currentAlerts(now = Date.now()) {
  return playAlerts(state.profile ?? {}, gameIds(), now);
}

let badge: HTMLElement | null = null;

/** Fill in the dock badge. Empty hides it (see .badge:empty). */
export function refreshPlayBadge() {
  const el = badge;
  if (!el || !state.profile) return;
  const { total } = currentAlerts();
  el.textContent = total ? String(total) : '';
  el.parentElement?.setAttribute('aria-label', total ? `Play, ${total} new` : 'Play');
}

const announced = new Set<string>();
/** Toast each retake that has opened since the player last looked, once per session. */
function announceRetakes() {
  const p = state.profile;
  if (!p) return;
  const now = Date.now();
  for (const id of Object.keys(p.traitsTakenAt ?? {})) {
    if (announced.has(id) || !retakeReopened(id, p.traitsTakenAt, p.playSeen, now)) continue;
    announced.add(id);
    toast(`You can retake ${PERSONA_BY_ID[id]?.title ?? 'a quiz'} now. Find it in Play.`, 'good');
  }
}

/** Start keeping the dock badge `el` current. Call once, when the HUD builds the dock. */
let started = false;
export function startPlayAlerts(el: HTMLElement) {
  badge = el;
  refreshPlayBadge();
  if (started) return; // a rebuilt HUD only swaps the badge element
  started = true;
  state.on('profile', () => { refreshPlayBadge(); announceRetakes(); });
  knowledgeQuizzes().then(refreshPlayBadge).catch(() => { /* the badge just leaves games out */ });
  // Retakes open with time, not with a server event, so check again each minute.
  setInterval(() => { refreshPlayBadge(); announceRetakes(); }, 60_000);
  refreshPlayBadge();
  announceRetakes();
}
