// The Werewolf panel: host a game, join one, and play it (shared/werewolf.ts). Everything the
// room shows is here too, so the game can be played without the 3D view.

import { FURNITURE } from '../../../shared/catalogue';
import { MINIGAME_BY_ID, minigameCard } from '../../../shared/minigames';
import {
  BOMB_CARD, NOBODY, ROLES, SLOW_DAY_LENGTHS, WEREWOLF_GUESS_MILESTONES, WEREWOLF_MILESTONES, WEREWOLF_MODIFIER_CARDS,
  WEREWOLF_PRIZE, WEREWOLF_SETUPS, WEREWOLF_WINS,
  investigationLine, isPhalla, minWerewolfPlayers, newsLine, publicWerewolfRules, sideName, werewolfRoleCard,
  type Channel, type NightAction, type RoleId, type SlowDayHours, type WerewolfSetup, type WerewolfView,
} from '../../../shared/werewolf';
import type { WerewolfMessage } from '../../../shared/protocol';
import { app } from '../app';
import { net } from '../net';
import { state } from '../state';
import { btn, confirmBox, h, modal, toast } from '../ui/dom';
import { postgameRecord, roleBets, rulesCard, voteRecord } from './werewolfRecord';

const ORDER_VERB: Record<NightAction, string> = {
  take: 'Carry off', see: 'Ask about', protect: 'Protect', kill: 'Nominate attack', swap: 'Swap', bomb: 'Nominate',
  block: 'Block', track: 'Track', watch: 'Watch', rolecop: 'Check role', frame: 'Frame', janitor: 'Conceal role', recruit: 'Recruit',
};
const CHANNEL_NAME: Record<Channel, string> = { village: 'Village', wolves: 'Wolves', graveyard: 'Graveyard', masons: 'Masons', cult: 'Cult' };
let showing = false;

const clock = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const serverNow = () => Date.now() + app.serverOffset;

function phaseLabel(v: WerewolfView) {
  switch (v.phase) {
    case 'lobby': return 'Waiting to start';
    case 'night': return v.day === 0 ? 'The first night' : `Night ${v.day}`;
    case 'day': return `Day ${v.day}`;
    case 'lastWords': return 'Last words';
    case 'over': return 'Game over';
  }
}

function timeLeft(v: WerewolfView) {
  if (v.deadline === null) return '';
  const ms = Math.max(0, v.deadline - serverNow());
  if (!ms && v.phase === 'day' && (v.speed === 'slow' || isPhalla(v.setup))) return 'Voting and nominations are closed. The dusk recap is on its way.';
  if (v.speed === 'slow' && v.phase !== 'lobby') {
    const hours = Math.floor(ms / 3_600_000), mins = Math.round((ms % 3_600_000) / 60_000);
    return `Dusk at ${clock(v.deadline)} (in ${hours ? `${hours} h ` : ''}${mins} min)`;
  }
  if (v.phase === 'lobby') return `The lobby closes ${v.speed === 'slow' ? `on ${new Date(v.deadline).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}` : `at ${clock(v.deadline)}`} if nobody starts it`;
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left`;
}

function keepsakes(wins: number, guesses: number) {
  const winPrizes = [{ wins: WEREWOLF_WINS, prize: WEREWOLF_PRIZE }, ...WEREWOLF_MILESTONES];
  const row = (threshold: number, prize: string, total: number) =>
    h('li', null, `${threshold} · ${FURNITURE[prize].name}${total >= threshold ? ' · earned' : ''}`);
  return h('div', { class: 'stack' },
    h('h4', null, `Counted wins · ${wins}`),
    h('ul', null, winPrizes.map(m => row(m.wins, m.prize, wins))),
    h('h4', null, `Correct graveyard guesses · ${guesses}`),
    h('ul', null, WEREWOLF_GUESS_MILESTONES.map(m => row(m.guesses, m.prize, guesses))),
    h('p', { class: 'muted' }, 'Wins and guesses count in completed games that reach Day 2. For guess keepsakes, you must have been voted out or taken at night.'));
}

/** Local hh:mm as minutes after midnight UTC, today. */
function utcMinute(local: string) {
  const [hh, mm] = local.split(':').map(Number);
  const d = new Date();
  d.setHours(hh, mm, 0, 0);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export async function openWerewolf(id?: string) {
  if (showing) return;
  showing = true;
  const body = h('div', { class: 'werewolf' });
  let view: WerewolfView | null = null;
  let channel: Channel | null = null;
  let messages: WerewolfMessage[] = [];
  let swapDraft: { id: string; day: number; first: string; second: string } | null = null;
  let voteDay: number | null = null;
  const betDraft: { target: string; role: RoleId | '' } = { target: '', role: '' };
  const expanded = new Set(['Postgame breakdown']);
  const offs: (() => void)[] = [];
  const m = modal('Werewolf', body, { wide: true, onClose: () => { showing = false; offs.forEach(off => off()); clearInterval(ticker); } });

  const act = async <T>(run: () => Promise<T>) => {
    try { return await run(); } catch (e) { toast((e as Error).message, 'warn'); return null; }
  };
  const show = async (gameId: string) => {
    const next = await act(() => net.request('werewolf.view', { id: gameId }));
    if (!next || (view?.id === next.id && view.revision > next.revision)) return;
    accept(next);
    await loadMessages();
    render();
  };
  const pickChannel = (v: WerewolfView): Channel | null => {
    const readable = v.channels.read.filter(c => !(c === 'village' && v.speed === 'evening' && v.phase !== 'over' && v.phase !== 'lobby'));
    if (v.graveyard && readable.includes('graveyard')) return 'graveyard';
    if (v.phase === 'over') return 'village';
    return readable.find(c => c !== 'village') ?? readable[0] ?? null;
  };
  const loadMessages = async () => {
    const id = view?.id;
    const selected = channel;
    if (!id || !selected) return;
    const next = await act(() => net.request('werewolf.messages', { id, channel: selected }));
    if (view?.id === id && channel === selected) messages = next ?? [];
  };
  const fill = (...nodes: (Node | null)[]) => body.replaceChildren(...nodes.filter((n): n is Node => !!n));
  const disclosure = (label: string, content: HTMLElement) => {
    const section = h('details', { open: expanded.has(label) }, h('summary', null, label), content);
    section.ontoggle = () => {
      if (section.isConnected) {
        if (section.open) expanded.add(label);
        else expanded.delete(label);
      }
    };
    return section;
  };
  const apply = (next: WerewolfView | null) => {
    if (!next) return;
    if (next.stale) toast('The game changed. Check your choice and try again.', 'info');
    if (view?.id === next.id && view.revision > next.revision) return;
    if (accept(next)) void loadMessages().then(render);
    render();
  };
  const accept = (next: WerewolfView) => {
    const firstLook = view?.id !== next.id;
    const joinedGraveyard = !!next.graveyard && !view?.graveyard;
    if (firstLook) {
      voteDay = null;
      betDraft.target = betDraft.role = '';
    }
    view = next;
    if (firstLook || joinedGraveyard || !channel || !view.channels.read.includes(channel)) {
      channel = pickChannel(view);
      messages = [];
      return true;
    }
    return false;
  };

  offs.push(state.on('werewolf', ev => { if (view && ev.id === view.id && ev.revision !== view.revision) void show(view.id); }));
  offs.push(state.on('werewolfMessage', ev => {
    if (view && ev.id === view.id && ev.channel === channel) void loadMessages().then(render);
  }));
  const timer = h('span', { class: 'ww-timer', role: 'timer' });
  const ticker = setInterval(() => { if (view) timer.textContent = timeLeft(view); }, 1000);

  // ------------------------------------------------------------ no game open: host or pick one
  const home = async () => {
    const list = await act(() => net.request('werewolf.list', {}));
    if (!list) { m.close(); return; }
    if (list.here) { await show(list.here.id); return; }
    const card = minigameCard(MINIGAME_BY_ID.werewolf);
    const setup = h('select', { 'aria-label': 'Setup' }, Object.entries(WEREWOLF_SETUPS).map(([value, rule]) =>
      h('option', { value }, rule.name)));
    const setupNote = h('p', null, card.howTo);
    const speed = h('select', { 'aria-label': 'Speed' },
      h('option', { value: 'evening' }, 'An evening game: everyone here, done in about half an hour'),
      h('option', { value: 'slow' }, 'A slow game: play over several days, with news by post'));
    const reveal = h('input', { type: 'checkbox', checked: true });
    const dusk = h('input', { type: 'time', value: '21:00', 'aria-label': 'Dusk' });
    const dayLength = h('select', { 'aria-label': 'Day length' }, SLOW_DAY_LENGTHS.map(length =>
      h('option', { value: String(length) }, `${length} hours per day`)));
    const weekdays = h('input', { type: 'checkbox' });
    const duskRow = h('div', { class: 'stack', hidden: true },
      h('label', { class: 'ww-check' }, 'Dusk at ', dusk), dayLength,
      h('label', { class: 'ww-check' }, weekdays, 'No Saturday or Sunday deadlines (UTC)'));
    const rulePreview = h('div');
    const updateRules = () => {
      const choice = setup.value as WerewolfSetup;
      const config = WEREWOLF_SETUPS[choice];
      setupNote.textContent = config.summary || card.howTo;
      speed.disabled = !!config.slowOnly;
      if (config.slowOnly) speed.value = 'slow';
      duskRow.hidden = speed.value !== 'slow';
      rulePreview.replaceChildren(rulesCard(publicWerewolfRules({
        setup: choice, speed: speed.value as WerewolfView['speed'], revealRoles: reveal.checked,
        slowDayHours: Number(dayLength.value) as SlowDayHours, weekdaysOnly: weekdays.checked,
      })));
    };
    setup.onchange = speed.onchange = reveal.onchange = dayLength.onchange = weekdays.onchange = updateRules;
    updateRules();
    fill(
      disclosure('Keepsakes', keepsakes(list.wins, list.correctGuesses)),
      h('h3', null, `Host a game in ${state.room?.name ?? 'this room'}`),
      h('div', { class: 'stack' }, setup, setupNote, speed, duskRow,
        h('label', { class: 'ww-check' }, reveal, 'Show each player’s role when they leave'),
        disclosure('Rules', rulePreview),
        btn('Host the game', async () => {
          const hosted = await act(() => net.request('werewolf.host', {
            speed: speed.value as 'evening' | 'slow', setup: setup.value as WerewolfSetup, revealRoles: reveal.checked,
            ...(speed.value === 'slow' ? {
              duskMinute: utcMinute(dusk.value || '21:00'), slowDayHours: Number(dayLength.value) as SlowDayHours, weekdaysOnly: weekdays.checked,
            } : {}),
          }));
          if (hosted) { state.setWerewolfHere(hosted.id); await show(hosted.id); }
        }, 'primary')),
      list.mine.length ? h('h3', null, 'Your games') : null,
      list.mine.length ? h('ul', { class: 'ww-games' }, list.mine.map(g => h('li', null,
        btn(`${isPhalla(g.setup) ? WEREWOLF_SETUPS[g.setup].name : g.speed === 'slow' ? 'Slow game' : 'Evening game'} at ${g.roomName} · ${phaseLabel(g)}`, () => void show(g.id))))) : null,
    );
  };

  // ------------------------------------------------------------ a game
  const render = () => {
    const v = view;
    if (!v) return;
    const me = v.you;
    const action = { id: v.id, revision: v.revision };
    const phalla = isPhalla(v.setup);
    const minimum = minWerewolfPlayers(v.setup);
    if (swapDraft?.id !== v.id || swapDraft.day !== v.day || me?.order !== 'swap') swapDraft = null;
    const nameOf = (pid: string) => v.players.find(p => p.id === pid)?.name ?? 'Someone';
    const counts = new Map(Object.entries(v.currentTally));
    timer.textContent = timeLeft(v);

    const head = h('div', { class: 'ww-head' },
      h('strong', null, `${v.speed === 'slow' ? 'Slow' : 'Evening'} ${phalla ? WEREWOLF_SETUPS[v.setup].name : 'game'} at ${v.roomName}`),
      h('span', { class: 'chip' }, phaseLabel(v)), timer,
      btn('Keepsakes', async () => {
        const list = await act(() => net.request('werewolf.list', {}));
        if (list && showing) modal('Werewolf keepsakes', keepsakes(list.wins, list.correctGuesses));
      }, 'small ghost'));

    // Your part.
    let you: HTMLElement | null = null;
    if (me?.role) {
      const role = werewolfRoleCard(me.role, v.setup);
      const team = [...Object.keys(me.team).filter(pid => pid !== state.you), ...(me.allies ?? [])].map(nameOf);
      const own = v.players.find(p => p.id === state.you);
      let swap: HTMLElement | null = null;
      if (me.order === 'swap') {
        const draft = swapDraft ??= { id: v.id, day: v.day, first: me.target ?? '', second: me.secondTarget ?? '' };
        const choose = (key: 'first' | 'second', label: string) => {
          const select = h('select', { 'aria-label': label }, h('option', { value: '' }, label),
            v.players.filter(p => p.alive).map(p => h('option', { value: p.id }, p.name)));
          select.value = draft[key];
          select.onchange = () => { draft[key] = select.value; save.disabled = !draft.first || !draft.second || draft.first === draft.second; };
          return select;
        };
        const save = btn('Nominate swap', async () => {
          const next = await act(() => net.request('werewolf.order', { ...action, target: draft.first, secondTarget: draft.second }));
          if (next && !next.stale) swapDraft = null;
          apply(next);
        }, 'small', { disabled: !draft.first || !draft.second || draft.first === draft.second });
        swap = h('div', { class: 'row tight' }, choose('first', 'First player'), choose('second', 'Second player'), save);
      }
      you = h('div', { class: `ww-role ww-${ROLES[me.role].side}` },
        h('h3', null, `You’re ${/^[aeiou]/i.test(role.name) ? 'an' : 'a'} ${role.name.toLowerCase()}${me.alive ? '' : ', and you’ve left the game'}`),
        h('p', null, me.faction === 'cult' && ROLES[me.role].side !== 'cult' ? 'You keep your role’s night ability and now win with the Cult. Use its proboard to talk privately.' : role.card),
        own?.bomb ? h('p', null, BOMB_CARD) : null,
        me.faction ? h('p', null, `Your allegiance is ${sideName(me.faction)}.`) : null,
        ...(own?.modifiers ?? []).map(modifier => h('p', null, `${modifier}. ${WEREWOLF_MODIFIER_CARDS[modifier]}`)),
        me.personalWin ? h('p', null, 'You met your own win condition.') : null,
        team.length ? h('p', null, `Your allies are ${team.join(', ')}.`) : null,
        me.seen.length ? h('ul', { class: 'ww-seen' }, me.seen.map(s => h('li', null, `${s.day === 0 ? 'First night' : `Night ${s.day}`}: ${nameOf(s.target)} ${investigationLine(s)}.`))) : null,
        me.reports?.length ? h('ul', { class: 'ww-seen' }, me.reports.map(r => h('li', null, `Night ${r.day} · ${r.text}`))) : null,
        me.order && phalla ? h('p', { class: 'ww-order' }, me.target
          ? `Your nomination is ${nameOf(me.target)}${me.secondTarget ? ` and ${nameOf(me.secondTarget)}` : ''}. You can change it until dusk.`
          : 'Nominate before dusk.') : me.order ? h('p', { class: 'ww-order' }, me.target
          ? `${v.speed === 'slow' ? 'Your order' : 'Tonight'}: ${ORDER_VERB[me.order].toLowerCase()} ${nameOf(me.target)}. You can change it${v.speed === 'slow' ? ' until dusk' : ''}.`
          : `${v.speed === 'slow' ? 'Give your order before dusk' : 'Choose who to ' + ORDER_VERB[me.order].toLowerCase()}: pick a name below.`) : null,
        swap,
        me.mafiaTarget ? btn('Withdraw Mafia nomination', () => act(() => net.request('werewolf.mafia', { ...action, target: null })).then(apply), 'small ghost') : null,
        phalla && me.order && me.target ? btn('Withdraw nomination', async () => {
          const next = await act(() => net.request('werewolf.order', { ...action, target: null }));
          if (next && !next.stale) swapDraft = null;
          apply(next);
        }, 'small ghost') : null);
    }

    // The players.
    const canVote = v.phase === 'day' && !!me?.alive && !v.players.find(p => p.id === state.you)?.away;
    const rows = v.players.map(p => {
      const status = p.left ? (p.left.how === 'vote' ? 'sent packing' : p.left.how === 'night' ? 'taken in the night' : 'sent home')
        : p.away ? 'wandered off' : '';
      const votes = counts.get(p.id) ?? 0;
      const myVote = me && v.votes[state.you] === p.id;
      const teamPicks = Object.entries(me?.team ?? {}).filter(([, t]) => t === p.id).map(([w]) => nameOf(w));
      return h('li', { class: `ww-player ${p.alive ? '' : 'gone'}` },
        h('span', { class: 'ww-name' }, p.name, p.id === state.you ? ' (you)' : '', p.id === v.hostId ? ' · host' : ''),
        p.role ? h('span', { class: 'chip' }, werewolfRoleCard(p.role, v.setup).name) : null,
        p.bomb ? h('span', { class: 'chip' }, 'Bomb') : null,
        ...(p.modifiers ?? []).map(modifier => h('span', { class: 'chip' }, modifier)),
        phalla && p.faction && v.phase === 'over' ? h('span', { class: 'chip' }, sideName(p.faction)) : null,
        status ? h('span', { class: 'muted' }, status) : null,
        votes ? h('span', { class: 'ww-votes', 'aria-label': `${votes} votes` }, `${votes} vote${votes > 1 ? 's' : ''}`) : null,
        teamPicks.length ? h('span', { class: 'muted' }, `picked by ${teamPicks.join(', ')}`) : null,
        h('span', { class: 'ww-actions' },
          canVote && p.alive ? btn(myVote ? 'Your vote' : 'Vote', () => act(() => net.request('werewolf.vote', { ...action, target: p.id })).then(apply), myVote ? 'small on' : 'small') : null,
          me?.canNominateMafia && p.alive && !(p.id in me.team) ? btn(me.mafiaTarget === p.id ? 'Mafia nominee' : 'Nominate for Mafia', () => act(() => net.request('werewolf.mafia', { ...action, target: p.id })).then(apply), me.mafiaTarget === p.id ? 'small on' : 'small') : null,
          me?.order && me.order !== 'swap' && p.alive && p.id !== me.barred && !(['see', 'kill', 'bomb', 'block', 'rolecop', 'recruit'].includes(me.order) && p.id === state.you) && !(me.order === 'take' && p.id in me.team)
            ? btn(me.target === p.id ? 'Chosen' : ORDER_VERB[me.order], () => act(() => net.request('werewolf.order', { ...action, target: p.id })).then(apply), me.target === p.id ? 'small on' : 'small')
            : null));
    });
    const voteRow = canVote ? h('div', { class: 'row tight' },
      btn(v.votes[state.you] === NOBODY ? 'You voted for nobody' : 'Vote for nobody', () => act(() => net.request('werewolf.vote', { ...action, target: NOBODY })).then(apply), 'small'),
      h('span', { class: 'muted' }, v.speed === 'slow' || phalla
        ? 'Votes count at dusk. The most votes leaves; a tie sends nobody.'
        : `A majority ends the day. ${counts.get(NOBODY) ? `${counts.get(NOBODY)} for nobody.` : ''}`)) : null;

    // Lobby and host controls.
    const inGame = !!me;
    const controls = h('div', { class: 'row' },
      v.phase === 'lobby' && !inGame ? btn('Join the game', () => act(() => net.request('werewolf.join', action)).then(apply), 'primary') : null,
      v.phase === 'lobby' && inGame && v.hostId === state.you ? btn(
        v.players.length < minimum ? `Start (${v.players.length} of ${minimum} needed)` : `Start with ${v.players.length} players`,
        () => act(() => net.request('werewolf.start', action)).then(apply), 'primary', { disabled: v.players.length < minimum }) : null,
      inGame && v.phase !== 'over' && (v.phase === 'lobby' || me!.alive) ? btn(v.phase === 'lobby' ? 'Leave the lobby' : 'Leave the game', () => {
        const go = () => act(() => net.request('werewolf.leave', action)).then(apply);
        if (v.phase === 'lobby') void go();
        else confirmBox('Leave the game? You’ll be sent home and can’t come back in.', 'Leave', () => void go());
      }, 'ghost') : null,
      v.hostId === state.you && v.phase !== 'over' ? btn('End the game for everyone', () =>
        confirmBox('End this game for everyone? Nobody wins.', 'End it', () => void act(() => net.request('werewolf.end', action)).then(apply)), 'ghost') : null,
    );

    // News, newest first, and the result.
    const news = h('ol', { class: 'ww-news', reversed: true }, [...v.news].reverse().map(n => h('li', null, newsLine(n, nameOf, v.setup))));
    const latest = v.recaps.at(-1);
    const recap = (entry: WerewolfView['recaps'][number]) => h('div', { class: 'ww-recap' },
      h('h4', null, entry.title), ...entry.lines.map(line => h('p', null, line)));
    const result = postgameRecord(v, nameOf);
    const votes = v.day ? disclosure('Votes', voteRecord(v, nameOf, voteDay, day => {
      voteDay = day;
      render();
      body.querySelector<HTMLSelectElement>('select[aria-label="Vote history day"]')?.focus();
    })) : null;

    // Channels.
    const readable = v.channels.read.filter(c => !(c === 'village' && v.speed === 'evening' && v.phase !== 'over' && v.phase !== 'lobby'));
    let talk: HTMLElement | null = null;
    if (readable.length) {
      const input = h('input', { type: 'text', maxlength: 280, placeholder: channel === 'wolves' ? 'Whisper to the other wolves…' : 'Say something…', 'aria-label': 'Message' });
      const send = async () => {
        const text = input.value.trim();
        if (!text || !channel) return;
        input.value = '';
        const actionId = Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join('');
        await act(() => net.request('werewolf.say', { id: v.id, channel: channel!, text, actionId }));
      };
      input.onkeydown = (e: KeyboardEvent) => { if (e.key === 'Enter') void send(); };
      const log = h('ul', { class: 'ww-log', 'aria-live': 'polite' }, messages.map(msg => h('li', null, h('b', null, msg.name), ' ', msg.text)));
      talk = h('div', { class: 'ww-talk' },
        h('div', { class: 'tabs' }, readable.map(c => btn(CHANNEL_NAME[c], async () => {
          if (c === channel) return;
          channel = c;
          messages = [];
          render();
          await loadMessages();
          render();
        }, `tab ${c === channel ? 'on' : ''}`))),
        channel === 'graveyard' ? h('p', { class: 'muted' }, 'Only players who have left the game can read this chat.') : null,
        log,
        channel && v.channels.write.includes(channel) ? h('div', { class: 'row tight' }, input, btn('Send', () => void send(), 'primary small')) : h('p', { class: 'muted' }, 'You can read this channel, not post in it.'));
      requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
    }
    const roomNote = v.speed === 'evening' && v.phase !== 'lobby' && v.phase !== 'over'
      ? h('p', { class: 'muted' }, 'The village talks in the room’s chat by day.') : null;

    fill(head,
      v.phase === 'over' ? h('div', { class: `ww-result ${v.winner ? `ww-${v.winner}` : ''}` }, h('h3', null,
        v.endedBy ? `${v.hostName} ended the game early.`
          : newsLine(v.news.findLast(n => n.kind === 'over') ?? { kind: 'over', day: v.day, winner: v.winner }, nameOf))) : null,
      latest ? recap(latest) : null,
      result ? disclosure('Postgame breakdown', result) : null,
      disclosure('Rules', rulesCard(v.rules, v.day ? v.players.length : undefined, v.speed === 'slow' && v.phase === 'day' ? v.deadline : null)),
      you, h('ul', { class: 'ww-players' }, rows), voteRow, controls, votes, roomNote, talk,
      channel === 'graveyard' ? roleBets(v, nameOf, betDraft, async (target, role) => {
        const next = await act(() => net.request('werewolf.bet', { ...action, target, role }));
        if (next && !next.stale) {
          if (role === null) betDraft.role = '';
          toast(role === null ? 'Bet withdrawn.' : 'Bet saved.', 'good');
        }
        apply(next);
        if (next && !next.stale) body.querySelector<HTMLSelectElement>('.ww-role-bets select')?.focus();
      }) : null,
      v.recaps.length > 1 ? disclosure('Earlier dusk recaps', h('div', { class: 'stack' }, v.recaps.slice(0, -1).reverse().map(recap))) : null,
      v.news.length ? disclosure('Game notices', news) : null);
  };

  if (id) await show(id); else await home();
}
