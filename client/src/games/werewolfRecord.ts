import {
  NOBODY, sideName, voteOutcomeLine, werewolfRoleCard,
  type PublicWerewolfRules, type RoleId, type WerewolfView,
} from '../../../shared/werewolf';
import type { NightTrace } from '../../../shared/werewolfNight';
import { FURNITURE } from '../../../shared/catalogue';
import { interactionExplanation } from '../../../shared/werewolfInteractions';
import { btn, h } from '../ui/dom';

type Name = (id: string) => string;
const dateTime = (at: number) => new Date(at).toLocaleString(undefined, {
  weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
});

export function rulesCard(rules: PublicWerewolfRules, seats?: number, deadline?: number | null) {
  const selected = rules.decks?.find(deck => deck.seats === seats);
  const decks = selected ? [selected] : rules.decks ?? [];
  return h('div', { class: 'stack' },
    h('strong', null, `${rules.name} · ${rules.minimum}–${rules.maximum} players`),
    deadline != null ? h('p', null, `Next dusk is ${dateTime(deadline)} in your time zone.`) : null,
    h('ul', null, rules.lines.map(line => h('li', null, line))),
    ...decks.map(deck => h('div', null, h('strong', null, `The deck with ${deck.seats} players`),
      h('ul', null, deck.roles.map(role => h('li', null, `${role.count} × ${role.name}. ${role.card}`))))),
  );
}

function tallyLine(tally: Record<string, number>, name: Name) {
  return Object.entries(tally).sort((a, b) => b[1] - a[1])
    .map(([target, count]) => `${name(target)} (${count})`).join(' · ') || 'No votes';
}

export function voteRecord(v: WerewolfView, nameOf: Name, day: number | null, selectDay: (day: number | null) => void) {
  const name = (id: string) => id === NOBODY ? 'Nobody' : nameOf(id);
  const days = [...new Set([...v.closedVotes.map(vote => vote.day), ...v.voteHistory.map(change => change.day)])].reverse();
  const voting = v.phase === 'day';
  const current = days.filter(value => !voting || value !== v.day).map(value => ({ value, label: `Day ${value}` }));
  if (voting) current.unshift({ value: v.day, label: `Day ${v.day} · current` });
  const selected = day !== null && current.some(entry => entry.value === day) ? day : current[0]?.value;
  if (selected === undefined) return h('p', null, 'Vote history will appear here as the game progresses.');
  const selector = h('select', { 'aria-label': 'Vote history day' },
    current.map(entry => h('option', { value: String(entry.value), selected: selected === entry.value }, entry.label)));
  selector.onchange = () => selectDay(Number(selector.value) === current[0].value ? null : Number(selector.value));
  const closed = v.closedVotes.find(vote => vote.day === selected);
  const changes = v.voteHistory.filter(change => change.day === selected).reverse();
  return h('div', { class: 'stack' },
    voting ? h('p', null, `Day ${v.day} tally. ${tallyLine(v.currentTally, name)}`) : null,
    h('label', { class: 'row tight' }, 'Vote history for ', selector),
    closed ? h('p', null, `Closing tally. ${tallyLine(closed.counts, name)}. ${voteOutcomeLine(closed, name)}`) : null,
    changes.length ? h('ol', { class: 'ww-vote-changes', 'aria-label': 'Vote changes, newest first' }, changes.map(change =>
      h('li', null, change.at === undefined ? null : h('time', { dateTime: new Date(change.at).toISOString() }, `${dateTime(change.at)} · `),
        change.previous === null ? `${name(change.voter)} voted for ${name(change.target)}.`
          : `${name(change.voter)} moved their vote from ${name(change.previous)} to ${name(change.target)}.`)))
      : h('p', { class: 'muted' }, 'No vote changes recorded for this day.'),
  );
}

const ACTION: Record<NightTrace['kind'], string> = {
  swap: 'Swap', protect: 'Protection', kill: 'Attack', investigate: 'Investigation', recruit: 'Recruitment',
  block: 'Roleblock', track: 'Tracking', watch: 'Watching', rolecop: 'Role check', frame: 'Frame',
  janitor: 'Concealment', mafia: 'Mafia kill', bomb: 'Bomb', paranoid: 'Paranoid Gun Owner',
};

const OUTCOME: Record<NightTrace['outcome'], string> = {
  resolved: 'Resolved.', 'actor-gone': 'Fizzled. The player who gave the order had left.',
  'target-gone': 'Fizzled. A target had already left.', invalid: 'Fizzled. The redirected target was ineligible.',
  paradox: 'Fizzled. The orders conflicted.', blocked: 'Fizzled. The player was roleblocked.',
  protected: 'Protection stopped the attack.', shielded: 'A Bulletproof shield absorbed the attack.',
  killed: 'The attack landed.', 'already-killed': 'The target had already been killed that night.',
  recruited: 'The target joined the Cult.', 'recruitment-lost': 'Fizzled. Both players needed to survive the night.',
  concealed: 'The target’s role was concealed.', 'no-mafia-kill': 'Fizzled. The Mafia kill did not land on this target.',
  'no-nomination': 'Fizzled. No target was nominated.', 'no-consensus': 'The Mafia vote had no single leading target.',
  'not-selected': 'Another nomination carried the faction order.',
};

function actionLine(action: NightTrace, name: Name) {
  const submitted = action.submitted.map(name).join(' and ');
  const effective = action.effective?.map(name).join(' and ');
  return `${name(action.actor)} · ${ACTION[action.kind]}${submitted ? ` aimed at ${submitted}` : ''}${effective && effective !== submitted ? `, redirected to ${effective}` : ''}. ${OUTCOME[action.outcome]}`;
}

export function postgameRecord(v: WerewolfView, name: Name) {
  const result = v.result;
  if (!result) return null;
  const days = [...new Set([...(v.history ?? []).map(night => night.day), ...v.closedVotes.map(vote => vote.day)])].sort((a, b) => a - b);
  const voteName = (id: string) => id === NOBODY ? 'Nobody' : name(id);
  return h('div', { class: 'stack' },
    h('p', null, result.winners.length ? `Winners · ${result.winners.map(name).join(', ')}.` : 'Nobody won.'),
    v.interactionAwards?.length ? h('section', null, h('h4', null, 'Keepsakes you earned'),
      h('ul', null, v.interactionAwards.map(award => h('li', null,
        h('strong', null, FURNITURE[award.prize].name), ` · ${interactionExplanation(award)}`)))) : null,
    h('ul', null, v.players.map(p => {
      const change = result.recruits.find(recruit => recruit.id === p.id);
      const allegiance = change ? `${sideName(change.from)} → ${sideName(change.to)} on ${dateTime(change.at)}`
        : p.faction ? sideName(p.faction) : '';
      return h('li', null, [p.name, p.role ? werewolfRoleCard(p.role, v.setup).name : null, allegiance,
        ...(p.bomb ? ['Bomb'] : []), ...(p.modifiers ?? [])].filter(Boolean).join(' · '));
    })),
    ...days.map(day => {
      const vote = v.closedVotes.find(record => record.day === day);
      const lines = (v.history ?? []).filter(night => night.day === day).flatMap(night => {
        if (night.resolution) {
          const traced = new Set(night.resolution.map(order => order.actor));
          return [...night.resolution.map(order => actionLine(order, name)),
            ...Object.entries(night.orders).filter(([actor]) => !traced.has(actor))
              .map(([actor, target]) => `${name(actor)} nominated ${name(target)}.`)];
        }
        return [
          ...Object.entries(night.orders).map(([actor, target]) => `${name(actor)} chose ${name(target)}${night.secondTargets?.[actor] ? ` and ${name(night.secondTargets[actor])}` : ''}.`),
          ...Object.entries(night.mafiaTargets ?? {}).map(([actor, target]) => `${name(actor)} nominated ${name(target)} for the Mafia kill.`),
        ];
      });
      return h('details', null,
        h('summary', null, day ? `Day ${day}` : 'First night'),
        vote ? h('p', null, `Closing tally. ${tallyLine(vote.counts, voteName)}. ${voteOutcomeLine(vote, name)}`) : null,
        lines.length ? h('ul', null, lines.map(line => h('li', null, line))) : h('p', null, 'No night orders recorded.'));
    }),
  );
}

export function roleBets(v: WerewolfView, name: Name, draft: { target: string; role: RoleId | '' },
  submit: (target: string, role: RoleId | null) => Promise<void>) {
  const yard = v.graveyard;
  if (!yard) return null;
  const label = (role: RoleId) => werewolfRoleCard(role, v.setup).name;
  const bets = Object.entries(yard.bets);
  const saved = bets.length ? h('ul', null, bets.map(([target, guess]) => {
    const actual = v.players.find(p => p.id === target)?.role;
    const status = yard.scores && actual ? (guess === actual ? 'correct' : `was ${label(actual)}`)
      : yard.targets.includes(target) ? '' : 'locked';
    return h('li', null, `${name(target)} · ${label(guess)}${status ? ` · ${status}` : ''}`);
  })) : null;
  if (v.phase === 'over') return h('section', { class: 'stack' },
    h('h4', null, 'Role bets'),
    yard.scores ? h('p', null, yard.scores.length ? 'Graveyard scores' : 'Nobody made a role bet.') : h('p', null, 'Bets were closed without scores.'),
    yard.scores?.length ? h('ol', null, yard.scores.map(score =>
      h('li', null, `${name(score.id)} · ${score.correct} of ${score.total} correct`))) : null,
    saved ? h('h5', null, 'Your bets') : null, saved);

  const target = h('select', { 'aria-label': 'Player to bet on' },
    h('option', { value: '' }, 'Choose a player'),
    yard.targets.map(id => h('option', { value: id }, name(id))));
  const role = h('select', { 'aria-label': 'Predicted role' },
    h('option', { value: '' }, 'Choose a role'),
    yard.roles.map(id => h('option', { value: id }, label(id))));
  const save = btn('Save bet', () => submit(target.value, role.value as RoleId), 'small');
  const withdraw = btn('Withdraw bet', () => submit(target.value, null), 'small ghost');
  const update = () => {
    save.disabled = !target.value || !role.value || yard.bets[target.value] === role.value;
    withdraw.hidden = !yard.bets[target.value];
  };
  target.value = yard.targets.includes(draft.target) ? draft.target : '';
  role.value = target.value ? draft.role || yard.bets[target.value] || '' : '';
  target.onchange = () => {
    draft.target = target.value;
    draft.role = yard.bets[target.value] ?? '';
    role.value = draft.role;
    update();
  };
  role.onchange = () => { draft.role = role.value as RoleId | ''; update(); };
  update();
  return h('section', { class: 'stack ww-role-bets' },
    h('h4', null, 'Role bets'),
    h('p', null, 'Guess a player’s starting role. Each correct bet earns a point. Your picks are private and you can change them while the role stays hidden.'),
    yard.targets.length ? h('div', { class: 'row wrap' }, target, role, save, withdraw)
      : h('p', null, 'There are no hidden roles left for you to bet on.'),
    saved ? h('h5', null, 'Your bets') : null, saved);
}
