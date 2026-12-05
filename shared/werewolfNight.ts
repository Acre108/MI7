// Resolve the orders together. The caller has already validated the nominations against
// the setup and picked a carrier for any faction kill.

type TargetedAbility = 'protect' | 'kill' | 'investigate' | 'recruit' | 'block' | 'track' | 'watch' | 'rolecop' | 'frame' | 'janitor';
type TargetedOrder = { actor: string; kind: TargetedAbility; target: string; mafia?: true };
export type NightOrder = TargetedOrder | { actor: string; kind: 'swap'; targets: readonly [string, string] };

export interface NightTrace {
  actor: string;
  kind: NightOrder['kind'] | 'mafia' | 'bomb' | 'paranoid';
  submitted: readonly string[];
  effective?: readonly string[];
  blockedBy?: string[];
  attackBatch?: number;
  visitKinds?: NightOrder['kind'][];
  outcome: 'resolved' | 'actor-gone' | 'target-gone' | 'invalid' | 'paradox' | 'blocked' | 'protected' |
    'shielded' | 'killed' | 'already-killed' | 'recruited' | 'recruitment-lost' | 'concealed' |
    'no-mafia-kill' | 'no-nomination' | 'no-consensus' | 'not-selected';
}

interface NightInput {
  alive: ReadonlySet<string>;
  orders: readonly NightOrder[];
  /** The vote eliminates this player before ordinary night orders resolve. */
  votedOut?: string | null;
  /** A Bomb's nomination for this day, including a Bomb eliminated in the vote. */
  bombs?: ReadonlyMap<string, string>;
  bombOwners?: ReadonlySet<string>;
  bulletproof?: ReadonlySet<string>;
  paranoid?: ReadonlySet<string>;
  /** Rules that apply to the effective destination after redirection. */
  canTarget?: (order: TargetedOrder) => boolean;
}

export function resolveWerewolfNight({ alive, orders, votedOut, bombs, bombOwners, bulletproof, paranoid, canTarget }: NightInput) {
  const eligible = (id: string) => alive.has(id) && id !== votedOut;
  const resolution: NightTrace[] = [];
  const traces = new Map<TargetedOrder, NightTrace>();
  const partners = new Map<string, Set<string>>();
  for (const order of orders) {
    if (order.kind !== 'swap' || !eligible(order.actor)) continue;
    const [a, b] = order.targets;
    if (a === b || !eligible(a) || !eligible(b)) continue;
    for (const [from, to] of [[a, b], [b, a]]) {
      const choices = partners.get(from) ?? new Set<string>();
      choices.add(to);
      partners.set(from, choices);
    }
  }
  const swaps = new Map<string, string>();
  for (const [from, choices] of partners) {
    if (choices.size !== 1) continue;
    const [to] = choices;
    // If either endpoint has competing partners, this swap is a paradox.
    if (partners.get(to)?.size === 1) swaps.set(from, to);
  }

  const attempts: TargetedOrder[] = [];
  for (const order of orders) {
    const submitted = order.kind === 'swap' ? order.targets : [order.target];
    const trace: NightTrace = { actor: order.actor, kind: order.kind !== 'swap' && order.mafia ? 'mafia' : order.kind,
      submitted, outcome: 'resolved' };
    resolution.push(trace);
    if (!eligible(order.actor)) { trace.outcome = 'actor-gone'; continue; }
    if (!submitted.every(eligible)) { trace.outcome = 'target-gone'; continue; }
    if (order.kind === 'swap') {
      if (order.targets[0] === order.targets[1]) { trace.outcome = 'invalid'; continue; }
      if (swaps.get(order.targets[0]) === order.targets[1]) trace.effective = submitted;
      else trace.outcome = 'paradox';
      continue;
    }
    const redirected = { ...order, target: swaps.get(order.target) ?? order.target };
    trace.effective = [redirected.target];
    if (canTarget && !canTarget(redirected)) { trace.outcome = 'invalid'; continue; }
    traces.set(redirected, trace);
    attempts.push(redirected);
  }
  const blocks = attempts.filter(order => order.kind === 'block');
  const outgoing = new Map<string, string[]>();
  for (const { actor, target } of blocks) {
    const targets = outgoing.get(actor) ?? [];
    targets.push(target);
    outgoing.set(actor, targets);
  }
  const reaches = (from: string, to: string, visited: Set<string>): boolean => {
    if (from === to) return true;
    if (visited.has(from)) return false;
    visited.add(from);
    return (outgoing.get(from) ?? []).some(next => reaches(next, to, visited));
  };
  const paradoxes = new Set(blocks.filter(({ actor, target }) => reaches(target, actor, new Set())));
  const incoming = new Map<string, string[]>();
  for (const block of blocks) {
    if (paradoxes.has(block)) continue;
    const sources = incoming.get(block.target) ?? [];
    sources.push(block.actor);
    incoming.set(block.target, sources);
  }
  // The remaining blocking graph is acyclic. A blocked block cannot cancel another order.
  const blocked = new Map<string, boolean>();
  const isBlocked = (id: string): boolean => {
    const known = blocked.get(id);
    if (known !== undefined) return known;
    const stopped = (incoming.get(id) ?? []).some(source => !isBlocked(source));
    blocked.set(id, stopped);
    return stopped;
  };
  const visits = attempts.filter(order => {
    const trace = traces.get(order)!;
    if (paradoxes.has(order)) trace.outcome = 'paradox';
    else if (isBlocked(order.actor)) {
      trace.outcome = 'blocked';
      trace.blockedBy = incoming.get(order.actor)?.filter(source => !isBlocked(source));
    }
    return trace.outcome === 'resolved';
  });
  const redirectedVisitors = new Set(visits.filter(order => traces.get(order)!.submitted[0] !== order.target).map(order => order.actor));
  const visitingOrders: { actor: string; target: string; kind: NightOrder['kind'] }[] = [...visits];
  for (const order of orders) {
    if (order.kind !== 'swap' || !eligible(order.actor)) continue;
    const [a, b] = order.targets;
    if (swaps.get(a) === b) visitingOrders.push({ actor: order.actor, target: a, kind: 'swap' },
      { actor: order.actor, target: b, kind: 'swap' });
  }
  const visitLog = visitingOrders.map(({ actor, target }) => ({ actor, target }));
  const protectedIds = new Set(visits.filter(order => order.kind === 'protect').map(order => order.target));
  let attacks = visits.filter(order => order.kind === 'kill');
  const deaths = new Set<string>();
  const stoppedAttacks = new Set<string>();
  const spentShields = new Set<string>();
  const mafiaDeaths = new Set<string>();
  const reaction = (kind: 'paranoid' | 'bomb', actor: string, submitted: string[], target?: string) => {
    const trace: NightTrace = { actor, kind, submitted, outcome: 'resolved' };
    resolution.push(trace);
    if (!target) { trace.outcome = submitted.length ? 'target-gone' : 'no-nomination'; return; }
    trace.effective = [target];
    const attack: TargetedOrder = { actor, kind: 'kill', target };
    traces.set(attack, trace);
    return attack;
  };
  const retaliations = new Map<string, NightTrace>();
  for (const { actor, target, kind } of visitingOrders) {
    const pair = JSON.stringify([target, actor]);
    if (actor === target || !paranoid?.has(target)) continue;
    let trace = retaliations.get(pair);
    if (!trace) {
      const attack = reaction('paranoid', target, [actor], actor)!;
      attacks.push(attack);
      trace = traces.get(attack)!;
      retaliations.set(pair, trace);
    }
    (trace.visitKinds ??= []).push(kind);
  }
  const attackFromBomb = (actor: string, next: TargetedOrder[]) => {
    const chosen = bombs?.get(actor);
    if (!chosen && !bombOwners?.has(actor)) return;
    const attack = reaction('bomb', actor, chosen ? [chosen] : [], chosen && eligible(chosen) ? swaps.get(chosen) ?? chosen : undefined);
    if (attack) next.push(attack);
  };
  if (votedOut) attackFromBomb(votedOut, attacks);
  for (let attackBatch = 0; attacks.length; attackBatch++) {
    const batch = new Map<string, TargetedOrder[]>();
    for (const attack of attacks) {
      const onTarget = batch.get(attack.target) ?? [];
      onTarget.push(attack);
      batch.set(attack.target, onTarget);
    }
    const next: TargetedOrder[] = [];
    for (const [target, onTarget] of batch) {
      const mark = (outcome: NightTrace['outcome']) => {
        for (const attack of onTarget) {
          const trace = traces.get(attack)!;
          trace.outcome = outcome;
          trace.attackBatch = attackBatch;
        }
      };
      if (protectedIds.has(target)) { stoppedAttacks.add(target); mark('protected'); continue; }
      if (deaths.has(target)) { mark('already-killed'); continue; }
      if (bulletproof?.has(target) && !spentShields.has(target)) {
        spentShields.add(target);
        if (onTarget.length === 1) { mark('shielded'); continue; }
      }
      mark('killed');
      deaths.add(target);
      if (onTarget.some(attack => attack.mafia)) mafiaDeaths.add(target);
      attackFromBomb(target, next);
    }
    attacks = next;
  }
  const recruitment = visits.filter(order => {
    if (order.kind !== 'recruit') return false;
    const survives = !deaths.has(order.target) && !deaths.has(order.actor);
    traces.get(order)!.outcome = survives ? 'recruited' : 'recruitment-lost';
    return survives;
  });
  for (const order of visits) if (order.kind === 'janitor') {
    traces.get(order)!.outcome = mafiaDeaths.has(order.target) ? 'concealed' : 'no-mafia-kill';
  }

  return { swaps, visits, visitLog, redirectedVisitors, deaths, protectedIds, stoppedAttacks, recruitment, spentShields, mafiaDeaths, resolution };
}
