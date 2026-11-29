// The Werewolf panel: host a game, join one, and play it (shared/werewolf.ts). Everything the
// room shows is here too, so the game can be played without the 3D view.

import { FURNITURE } from '../../../shared/catalogue';
import { MINIGAME_BY_ID, minigameCard } from '../../../shared/minigames';
import {
  NOBODY, ROLES, WEREWOLF_MILESTONES, WEREWOLF_MIN_PLAYERS, WEREWOLF_PRIZE, WEREWOLF_WINS, newsLine,
  type Channel, type NightAction, type WerewolfView,
} from '../../../shared/werewolf';
import type { WerewolfMessage } from '../../../shared/protocol';
import { app } from '../app';
import { net } from '../net';
import { state } from '../state';
import { btn, confirmBox, h, modal, toast } from '../ui/dom';

const ORDER_VERB: Record<NightAction, string> = { take: 'Carry off', see: 'Ask about', protect: 'Protect' };
const CHANNEL_NAME: Record<Channel, string> = { village: 'Village', wolves: 'Wolves', graveyard: 'Graveyard' };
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
  if (v.speed === 'slow' && v.phase !== 'lobby') {
    const hours = Math.floor(ms / 3_600_000), mins = Math.round((ms % 3_600_000) / 60_000);
    return `Dusk at ${clock(v.deadline)} (in ${hours ? `${hours} h ` : ''}${mins} min)`;
  }
  if (v.phase === 'lobby') return `The lobby closes ${v.speed === 'slow' ? `on ${new Date(v.deadline).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}` : `at ${clock(v.deadline)}`} if nobody starts it`;
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left`;
}

/** Your counted wins and the next keepsake, from the milestones. */
function winsLine(wins: number) {
  const next = [{ wins: WEREWOLF_WINS, prize: WEREWOLF_PRIZE }, ...WEREWOLF_MILESTONES].find(m => m.wins > wins);
  const so = wins ? `You’ve won ${wins} counted game${wins === 1 ? '' : 's'}.` : 'No counted wins yet.';
  if (!next) return `${so} You have every Werewolf keepsake.`;
  return `${so} The ${FURNITURE[next.prize]?.name ?? 'next keepsake'} comes with ${next.wins === 1 ? 'your first win' : `win number ${next.wins}`}.`;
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
  const offs: (() => void)[] = [];
  const m = modal('Werewolf', body, { wide: true, onClose: () => { showing = false; offs.forEach(off => off()); clearInterval(ticker); } });

  const act = async <T>(run: () => Promise<T>) => {
    try { return await run(); } catch (e) { toast((e as Error).message, 'warn'); return null; }
  };
  const show = async (gameId: string) => {
    const next = await act(() => net.request('werewolf.view', { id: gameId }));
    if (!next) return;
    const firstLook = view?.id !== next.id;
    view = next;
    if (firstLook || !channel || !view.channels.read.includes(channel)) channel = pickChannel(view);
    await loadMessages();
    render();
  };
  const pickChannel = (v: WerewolfView): Channel | null => {
    const readable = v.channels.read.filter(c => !(c === 'village' && v.speed === 'evening' && v.phase !== 'over' && v.phase !== 'lobby'));
    if (v.phase === 'over') return 'village';
    return readable.find(c => c === 'wolves' || c === 'graveyard') ?? readable[0] ?? null;
  };
  const loadMessages = async () => {
    messages = view && channel ? (await act(() => net.request('werewolf.messages', { id: view!.id, channel: channel! }))) ?? [] : [];
  };
  const fill = (...nodes: (Node | null)[]) => body.replaceChildren(...nodes.filter((n): n is Node => !!n));
  const apply = (next: WerewolfView | null) => { if (next) { view = next; render(); } };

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
    const speed = h('select', { 'aria-label': 'Speed' },
      h('option', { value: 'evening' }, 'An evening game: everyone here, done in about half an hour'),
      h('option', { value: 'slow' }, 'A slow game: a real day for each day, news by post'));
    const reveal = h('input', { type: 'checkbox', checked: true });
    const dusk = h('input', { type: 'time', value: '21:00', 'aria-label': 'Dusk' });
    const duskRow = h('label', { class: 'ww-check', hidden: true }, 'Dusk each day at ', dusk);
    speed.onchange = () => { duskRow.hidden = speed.value !== 'slow'; };
    fill(
      h('p', null, card.howTo),
      h('p', { class: 'muted' }, winsLine(list.wins)),
      h('h3', null, `Host a game in ${state.room?.name ?? 'this room'}`),
      h('div', { class: 'stack' }, speed, duskRow,
        h('label', { class: 'ww-check' }, reveal, 'Show each player’s role when they leave'),
        btn('Host the game', async () => {
          const hosted = await act(() => net.request('werewolf.host', {
            speed: speed.value as 'evening' | 'slow', revealRoles: reveal.checked,
            ...(speed.value === 'slow' ? { duskMinute: utcMinute(dusk.value || '21:00') } : {}),
          }));
          if (hosted) { state.setWerewolfHere(hosted.id); await show(hosted.id); }
        }, 'primary')),
      list.mine.length ? h('h3', null, 'Your games') : null,
      list.mine.length ? h('ul', { class: 'ww-games' }, list.mine.map(g => h('li', null,
        btn(`${g.speed === 'slow' ? 'Slow game' : 'Evening game'} at ${g.roomName} · ${phaseLabel(g)}`, () => void show(g.id))))) : null,
    );
  };

  // ------------------------------------------------------------ a game
  const render = () => {
    const v = view;
    if (!v) return;
    const me = v.you;
    const nameOf = (pid: string) => v.players.find(p => p.id === pid)?.name ?? 'Someone';
    const counts = new Map<string, number>();
    for (const target of Object.values(v.votes)) counts.set(target, (counts.get(target) ?? 0) + 1);
    timer.textContent = timeLeft(v);

    const head = h('div', { class: 'ww-head' },
      h('strong', null, `${v.speed === 'slow' ? 'Slow game' : 'Evening game'} at ${v.roomName}`),
      h('span', { class: 'chip' }, phaseLabel(v)), timer);

    // Your part.
    let you: HTMLElement | null = null;
    if (me?.role) {
      const role = ROLES[me.role];
      const team = Object.keys(me.team).filter(pid => pid !== state.you).map(nameOf);
      you = h('div', { class: `ww-role ww-${role.side}` },
        h('h3', null, `You’re ${/^[aeiou]/i.test(role.name) ? 'an' : 'a'} ${role.name.toLowerCase()}${me.alive ? '' : ', and you’ve left the game'}`),
        h('p', null, role.card),
        team.length ? h('p', null, `The other ${role.name.toLowerCase()}${team.length > 1 ? 's' : ''}: ${team.join(', ')}.`) : null,
        me.seen.length ? h('ul', { class: 'ww-seen' }, me.seen.map(s => h('li', null, `${s.day === 0 ? 'First night' : `Night ${s.day}`}: ${nameOf(s.target)} ${s.wolf ? 'is a wolf' : 'is not a wolf'}.`))) : null,
        me.order ? h('p', { class: 'ww-order' }, me.target
          ? `${v.speed === 'slow' ? 'Your order' : 'Tonight'}: ${ORDER_VERB[me.order].toLowerCase()} ${nameOf(me.target)}. You can change it${v.speed === 'slow' ? ' until dusk' : ''}.`
          : `${v.speed === 'slow' ? 'Give your order before dusk' : 'Choose who to ' + ORDER_VERB[me.order].toLowerCase()}: pick a name below.`) : null,
      );
    }

    // The players.
    const canVote = v.phase === 'day' && !!me?.alive;
    const rows = v.players.map(p => {
      const status = p.left ? (p.left.how === 'vote' ? 'sent packing' : p.left.how === 'night' ? 'taken in the night' : 'sent home')
        : p.away ? 'wandered off' : '';
      const votes = counts.get(p.id) ?? 0;
      const myVote = me && v.votes[state.you] === p.id;
      const teamPicks = Object.entries(me?.team ?? {}).filter(([, t]) => t === p.id).map(([w]) => nameOf(w));
      return h('li', { class: `ww-player ${p.alive ? '' : 'gone'}` },
        h('span', { class: 'ww-name' }, p.name, p.id === state.you ? ' (you)' : '', p.id === v.hostId ? ' · host' : ''),
        p.role ? h('span', { class: 'chip' }, ROLES[p.role].name) : null,
        status ? h('span', { class: 'muted' }, status) : null,
        votes ? h('span', { class: 'ww-votes', 'aria-label': `${votes} votes` }, `${votes} vote${votes > 1 ? 's' : ''}`) : null,
        teamPicks.length ? h('span', { class: 'muted' }, `picked by ${teamPicks.join(', ')}`) : null,
        h('span', { class: 'ww-actions' },
          canVote && p.alive ? btn(myVote ? 'Your vote' : 'Vote', () => act(() => net.request('werewolf.vote', { id: v.id, target: p.id })).then(apply), myVote ? 'small on' : 'small') : null,
          me?.order && p.alive && p.id !== me.barred && !(me.order === 'see' && p.id === state.you) && !(me.order === 'take' && p.role === 'wolf')
            ? btn(me.target === p.id ? 'Chosen' : ORDER_VERB[me.order], () => act(() => net.request('werewolf.order', { id: v.id, target: p.id })).then(apply), me.target === p.id ? 'small on' : 'small')
            : null));
    });
    const voteRow = canVote ? h('div', { class: 'row tight' },
      btn(v.votes[state.you] === NOBODY ? 'You voted for nobody' : 'Vote for nobody', () => act(() => net.request('werewolf.vote', { id: v.id, target: NOBODY })).then(apply), 'small'),
      h('span', { class: 'muted' }, v.speed === 'slow'
        ? 'Votes count at dusk. The most votes leaves; a tie sends nobody.'
        : `A majority ends the day. ${counts.get(NOBODY) ? `${counts.get(NOBODY)} for nobody.` : ''}`)) : null;

    // Lobby and host controls.
    const inGame = !!me;
    const controls = h('div', { class: 'row' },
      v.phase === 'lobby' && !inGame ? btn('Join the game', () => act(() => net.request('werewolf.join', { id: v.id })).then(apply), 'primary') : null,
      v.phase === 'lobby' && inGame && v.hostId === state.you ? btn(
        v.players.length < WEREWOLF_MIN_PLAYERS ? `Start (${v.players.length} of ${WEREWOLF_MIN_PLAYERS} needed)` : `Start with ${v.players.length} players`,
        () => act(() => net.request('werewolf.start', { id: v.id })).then(apply), 'primary', { disabled: v.players.length < WEREWOLF_MIN_PLAYERS }) : null,
      inGame && v.phase !== 'over' && (v.phase === 'lobby' || me!.alive) ? btn(v.phase === 'lobby' ? 'Leave the lobby' : 'Leave the game', () => {
        const go = () => act(() => net.request('werewolf.leave', { id: v.id })).then(apply);
        if (v.phase === 'lobby') void go();
        else confirmBox('Leave the game? You’ll be sent home and can’t come back in.', 'Leave', () => void go());
      }, 'ghost') : null,
      v.hostId === state.you && v.phase !== 'over' ? btn('End the game for everyone', () =>
        confirmBox('End this game for everyone? Nobody wins.', 'End it', () => void act(() => net.request('werewolf.end', { id: v.id })).then(apply)), 'ghost') : null,
    );

    // News, newest first, and the result.
    const news = h('ol', { class: 'ww-news', reversed: true }, [...v.news].reverse().map(n => h('li', null, newsLine(n, nameOf))));
    const history = v.history?.length ? h('details', null, h('summary', null, 'Every night’s orders'),
      h('ul', null, v.history.map(night => h('li', null, `${night.day === 0 ? 'First night' : `Day ${night.day}`}: `,
        Object.entries(night.orders).map(([a, t]) => `${nameOf(a)} chose ${nameOf(t)}`).join('; ') || 'no orders')))) : null;

    // Channels.
    const readable = v.channels.read.filter(c => !(c === 'village' && v.speed === 'evening' && v.phase !== 'over' && v.phase !== 'lobby'));
    let talk: HTMLElement | null = null;
    if (readable.length) {
      const input = h('input', { type: 'text', maxlength: 280, placeholder: channel === 'wolves' ? 'Whisper to the other wolves…' : 'Say something…', 'aria-label': 'Message' });
      const send = async () => {
        const text = input.value.trim();
        if (!text || !channel) return;
        input.value = '';
        await act(() => net.request('werewolf.say', { id: v.id, channel: channel!, text }));
      };
      input.onkeydown = (e: KeyboardEvent) => { if (e.key === 'Enter') void send(); };
      const log = h('ul', { class: 'ww-log', 'aria-live': 'polite' }, messages.map(msg => h('li', null, h('b', null, msg.name), ' ', msg.text)));
      talk = h('div', { class: 'ww-talk' },
        h('div', { class: 'tabs' }, readable.map(c => btn(CHANNEL_NAME[c], async () => { channel = c; await loadMessages(); render(); }, `tab ${c === channel ? 'on' : ''}`))),
        log,
        channel && v.channels.write.includes(channel) ? h('div', { class: 'row tight' }, input, btn('Send', () => void send(), 'primary small')) : h('p', { class: 'muted' }, 'You can read this channel, not post in it.'));
      requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
    }
    const roomNote = v.speed === 'evening' && v.phase !== 'lobby' && v.phase !== 'over'
      ? h('p', { class: 'muted' }, 'The village talks in the room’s chat by day.') : null;

    fill(head,
      v.phase === 'over' ? h('div', { class: `ww-result ${v.winner ? `ww-${v.winner}` : ''}` }, h('h3', null, newsLine({ kind: 'over', day: v.day, winner: v.winner }, nameOf))) : null,
      you, h('ul', { class: 'ww-players' }, rows), voteRow, controls, roomNote, talk,
      v.news.length ? h('h4', null, 'What’s happened') : null, v.news.length ? news : null, history);
  };

  if (id) await show(id); else await home();
}
