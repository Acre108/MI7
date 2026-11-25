// What the Play menu should draw attention to: quizzes and games a player hasn't seen yet,
// and personality quizzes whose weekly retake has opened since they last looked.
//
// `seen` maps each Play card's id (personality quiz, knowledge quiz or minigame) to when
// the player last saw it in the menu. The server seeds it with every current id on a
// player's first connection, so only content added later counts as new.

import { PERSONA_QUIZZES, personaRetakeAt } from './personality';

export type PlaySeen = Record<string, number>;
export type PersonaStatus = 'new' | 'untaken' | 'ready' | 'locked';

/** A card is new until the player has seen it. With no record at all, nothing is new. */
export const isNewCard = (seen: PlaySeen | undefined, id: string) => !!seen && !(id in seen);

/** A retake that opened since the player last looked at that quiz. */
export function retakeReopened(id: string, takenAt: Record<string, number>, seen: PlaySeen | undefined, now: number) {
  const opens = personaRetakeAt(takenAt[id]);
  return takenAt[id] !== undefined && opens <= now && (seen?.[id] ?? 0) < opens;
}

export function personaStatus(id: string, traits: Record<string, string>, takenAt: Record<string, number>, seen: PlaySeen | undefined, now: number): PersonaStatus {
  if (isNewCard(seen, id)) return 'new';
  if (!(id in traits)) return 'untaken';
  return personaRetakeAt(takenAt[id]) <= now ? 'ready' : 'locked';
}

const ORDER: Record<PersonaStatus, number> = { new: 0, untaken: 1, ready: 2, locked: 3 };

/** Personality quiz ids in menu order: new, then untaken, then retakes ready, then locked.
 *  Ties keep the catalogue order. */
export function sortPersonaIds(ids: string[], traits: Record<string, string>, takenAt: Record<string, number>, seen: PlaySeen | undefined, now: number) {
  return ids.map((id, i) => ({ id, i, k: ORDER[personaStatus(id, traits, takenAt, seen, now)] }))
    .sort((a, b) => a.k - b.k || a.i - b.i).map(x => x.id);
}

/** Everything worth a badge, per tab: new personality quizzes plus reopened retakes, and
 *  new games and knowledge quizzes. */
export function playAlerts(
  p: { traits?: Record<string, string>; traitsTakenAt?: Record<string, number>; playSeen?: PlaySeen },
  gameIds: string[], now: number,
) {
  const takenAt = p.traitsTakenAt ?? {};
  const personality = PERSONA_QUIZZES.map(q => q.id)
    .filter(id => isNewCard(p.playSeen, id) || retakeReopened(id, takenAt, p.playSeen, now));
  const games = gameIds.filter(id => isNewCard(p.playSeen, id));
  return { personality, games, total: personality.length + games.length };
}
