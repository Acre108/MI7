import type { RoleId, Side } from './werewolf';
import type { NightTrace, resolveWerewolfNight } from './werewolfNight';

const explanations = {
  'crossed-routes': 'Your swap shared a stop with a different route.',
  'return-to-sender': 'Your swap sent a Roleblocker’s order back to them.',
  'bus-crash': 'Your swap sent the Mafia’s kill to one of their own.',
  'double-cover': 'Your protection stopped at least two attacks on another player.',
  'red-signal': 'Your block stopped the Mafia’s chosen carrier.',
  'the-long-way-round': 'Your tracking report caught a visit redirected by a swap.',
  'two-at-the-window': 'You watched the Mafia carrier and a Village visitor call at the same address.',
  'false-portrait': 'Your frame made a Village player appear to be Mafia to the Seer.',
  'blank-nameplate': 'Your order concealed the role of someone taken by the Mafia.',
  'last-orders': 'The Serial Killer and the Mafia carrier took each other out at the same time.',
  'one-dent': 'Your shield absorbed an attack and you survived the night.',
  'second-address': 'After the vote sent you packing, your Bomb took out the player at the swapped address.',
  'mind-the-step': 'Your retaliation took out an investigator who visited you.',
  'unclaimed-invitation': 'Your attack took out the Cult’s intended recruit.',
  'old-habits': 'You received a report from your original ability after joining the Cult.',
};

export type InteractionPrize = keyof typeof explanations;
export interface InteractionCandidate { player: string; prize: InteractionPrize }
export interface InteractionAward { prize: InteractionPrize; day: number }

export function interactionExplanation({ prize, day }: InteractionAward) {
  return `${day ? `Dusk ${day}` : 'First night'} · ${explanations[prize]}`;
}

export function interactionCandidates(
  night: ReturnType<typeof resolveWerewolfNight>,
  context: {
    votedOut: string | null;
    revealRoles: boolean;
    faction: (id: string) => Side | null;
    role: (id: string) => RoleId | null;
    unframedReading: (id: string) => Side | null;
  },
): InteractionCandidate[] {
  const candidates: InteractionCandidate[] = [];
  const add = (player: string, prize: InteractionPrize) => {
    if (!candidates.some(c => c.player === player && c.prize === prize)) candidates.push({ player, prize });
  };
  const { resolution, deaths, visits, visitLog, spentShields } = night;
  const mafia = resolution.find(trace => trace.kind === 'mafia');
  const killed = resolution.filter(trace => trace.outcome === 'killed');
  const swaps = resolution.filter(trace => trace.kind === 'swap' && trace.outcome === 'resolved');
  const redirected = (trace: NightTrace) => trace.effective && trace.submitted[0] !== trace.effective[0];
  const creditSwap = (trace: NightTrace, prize: InteractionPrize) => {
    if (redirected(trace)) for (const swap of swaps) {
      if (swap.submitted.includes(trace.submitted[0]) && swap.submitted.includes(trace.effective![0])) add(swap.actor, prize);
    }
  };

  for (const trace of resolution) {
    const { kind, actor, outcome } = trace;
    const target = trace.effective?.[0];
    if (kind === 'swap' && outcome === 'paradox') add(actor, 'crossed-routes');
    if (kind === 'block' && outcome === 'paradox' && target === actor) creditSwap(trace, 'return-to-sender');
    if (kind === 'bomb' && actor === context.votedOut && outcome === 'killed' && redirected(trace)) add(actor, 'second-address');
    if (kind === 'paranoid' && outcome === 'killed' &&
        trace.visitKinds?.some(ability => ability === 'investigate' || ability === 'rolecop' || ability === 'track' || ability === 'watch')) {
      add(actor, 'mind-the-step');
    }
  }
  for (const id of spentShields) if (!deaths.has(id)) add(id, 'one-dent');

  if (mafia?.outcome === 'blocked') for (const id of mafia.blockedBy ?? []) add(id, 'red-signal');
  if (mafia?.outcome === 'killed') {
    const target = mafia.effective![0];
    if (context.faction(target) === 'wolves') creditSwap(mafia, 'bus-crash');
    const counterattack = killed.find(trace => trace.kind === 'kill' && trace.actor === target &&
      trace.effective?.[0] === mafia.actor && trace.attackBatch === mafia.attackBatch);
    if (counterattack && context.role(target) === 'serial-killer') {
      add(target, 'last-orders');
      add(mafia.actor, 'last-orders');
    }
  }

  for (const { actor, target, kind } of visits) {
    if (kind === 'protect' && actor !== target &&
        resolution.filter(trace => trace.outcome === 'protected' && trace.effective?.[0] === target).length >= 2) add(actor, 'double-cover');
    if (kind === 'track' && night.redirectedVisitors.has(target)) add(actor, 'the-long-way-round');
    if (kind === 'watch' && mafia?.effective?.[0] === target &&
        visits.some(visit => visit.mafia && visit.target === target) &&
        visitLog.some(visit => visit.target === target && visit.actor !== actor &&
          visit.actor !== mafia.actor && context.faction(visit.actor) === 'village')) {
      add(actor, 'two-at-the-window');
    }
    if (kind === 'frame' && context.faction(target) === 'village' && context.unframedReading(target) === 'village' &&
        visits.some(visit => visit.kind === 'investigate' && visit.target === target)) add(actor, 'false-portrait');
    if (kind === 'janitor' && context.revealRoles && night.mafiaDeaths.has(target)) add(actor, 'blank-nameplate');
    if (kind === 'recruit' && !deaths.has(actor)) {
      for (const attack of killed) if (attack.effective?.[0] === target) add(attack.actor, 'unclaimed-invitation');
    }
    if ((kind === 'investigate' || kind === 'track') && context.faction(actor) === 'cult') add(actor, 'old-habits');
  }
  return candidates;
}
