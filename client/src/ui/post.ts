// Your post: the letters on your doormat, readable from anywhere through the envelope on the
// HUD (shared/post.ts). Opening a letter marks it read; throwing it away deletes it. You can
// write to any resident by name, and answer, report or block whoever wrote to you.

import {
  letterLines, PIN_LIMIT, POST_PER_DAY, POST_PER_PERSON_PER_DAY, POST_SUBJECT_MAX, POST_TEXT_MAX, POSTCARD_IDS, POSTCARD_TEXT_MAX, POSTCARDS,
  type Letter, type PostcardId,
} from '../../../shared/post';
import { app } from '../app';
import { GAME_LAUNCHERS } from '../games/registry';
import { net } from '../net';
import { state } from '../state';
import { btn, confirmBox, h, icon, modal, timeAgo, toast } from './dom';
import { myPinboards, postcardPicture } from './pinboard';
import { openReport } from './report';
import type { WerewolfEmailStatus } from '../../../shared/protocol';

let open: { close(): void; write(to?: string, subject?: string): void } | null = null;

/** Keep the stack of letters on your doormat in step with your unread post. */
export function installDoormat() {
  const update = () => {
    const home = !!state.room && state.room.id === state.profile?.apartmentId;
    app.world.setDoormat(home ? state.postUnread : 0);
  };
  state.on('post', update);
  state.on('room', update);
}

const localTime = (at: number) => new Date(at).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const reply = (subject: string) => /^re:/i.test(subject) ? subject : `Re: ${subject}`.slice(0, POST_SUBJECT_MAX);

/** Write a letter, optionally to someone already (from their player card, or a reply). */
export async function writeLetter(to = '', subject = '') {
  if (open) { open.write(to, subject); return; }
  await openPost();
  const opened = open as { write(to?: string, subject?: string): void } | null; // openPost sets it
  opened?.write(to, subject);
}

export async function openPost() {
  if (open) return;
  let letters: Letter[];
  let email: WerewolfEmailStatus | null;
  try {
    [letters, email] = await Promise.all([net.request('post.list', {}), net.request('post.email.status', {}).catch(() => null)]);
  } catch (e) { toast((e as Error).message, 'warn'); return; }
  if (open) return;
  const body = h('div', { class: 'post' });
  const m = modal('Your post', body, { wide: true, onClose: () => { open = null; } });

  const emailSettings = () => {
    if (!email) return;
    const address = h('input', { type: 'email', autocomplete: 'email', 'aria-label': 'Email address', placeholder: 'Email address' });
    const code = h('input', { type: 'text', autocomplete: 'one-time-code', 'aria-label': 'Confirmation code', placeholder: 'Confirmation code' });
    const save = async (action: () => Promise<NonNullable<typeof email>>) => {
      try { email = await action(); if (open) emailSettings(); }
      catch (error) { toast((error as Error).message, 'warn'); }
    };
    body.replaceChildren(h('div', { class: 'stack' },
      h('h3', null, 'Werewolf email alerts'),
      h('p', null, 'Get an email when Werewolf post arrives. Pebble Court stores your address and uses Resend to send alerts. The email names the game and leaves the letter itself in your post.'),
      email.enabled ? h('p', null, 'Alerts are on.') : null,
      email.available ? h('div', { class: 'row wrap' }, address,
        btn('Send a confirmation code', () => save(() => net.request('post.email.begin', { address: address.value })), 'small')) : null,
      email.available && email.pending ? h('div', { class: 'row wrap' }, code,
        btn('Confirm and turn on alerts', () => save(() => net.request('post.email.confirm', { code: code.value })), 'small primary')) : null,
      h('div', { class: 'row wrap' },
        email.enabled || email.pending ? btn('Turn off email alerts', () => save(() => net.request('post.email.disable', {})), 'ghost') : null,
        btn('Back to your post', list, 'ghost'))));
  };

  const list = () => {
    const write = btn([icon('envelope', 18), 'Write a letter'], () => compose(), 'primary');
    const alerts = email && (email.available || email.enabled || email.pending) ? btn('Email alerts', emailSettings, 'ghost') : null;
    if (!letters.length) {
      body.replaceChildren(h('p', { class: 'muted' }, 'Nothing on the mat. Write to a neighbour, and their reply will land here.'), h('div', { class: 'row' }, write, alerts));
      return;
    }
    body.replaceChildren(h('div', { class: 'row' }, write, alerts), h('ul', { class: 'post-list' }, letters.map(letter => h('li', null,
      h('button', { class: `post-row ${letter.readAt ? '' : 'unread'}`, type: 'button', onclick: () => read(letter) },
        h('span', { class: 'post-subject' }, letter.subject),
        h('span', { class: 'post-meta' }, `${letter.from} · ${timeAgo(letter.sentAt)}`))))));
  };

  const throwAway = async (letter: Letter) => {
    state.setPostUnread((await net.request('post.discard', { id: letter.id })).unread);
    letters = letters.filter(l => l.id !== letter.id);
  };

  const read = async (letter: Letter) => {
    if (!letter.readAt) {
      letter.readAt = Date.now();
      try { state.setPostUnread((await net.request('post.read', { id: letter.id })).unread); } catch { /* still readable */ }
    }
    const { about, sender } = letter;
    const lines = letterLines(letter, localTime);
    const boards = myPinboards();
    const pinned = boards.some(b => b.pins?.some(p => p.id === letter.id));
    const pin = async () => {
      if (!boards.length) {
        toast(state.isOwner ? 'Put up a pinboard in this room first. The Chapel Lane post office sells them.' : 'Go home to pin it to one of your pinboards.', 'warn');
        return;
      }
      const board = boards.find(b => (b.pins?.length ?? 0) < PIN_LIMIT);
      if (!board) { toast(`Your pinboard${boards.length > 1 ? 's are' : ' is'} full. Take something down first.`, 'warn'); return; }
      try { await net.request('post.pin', { id: letter.id, uid: board.uid }); toast('Pinned up. Visitors can read it now.', 'good'); read(letter); }
      catch (e) { toast((e as Error).message, 'warn'); }
    };
    body.replaceChildren(h('article', { class: 'letter' },
      letter.card ? postcardPicture(letter) : null,
      h('p', { class: 'post-meta' }, `From ${letter.from} · ${new Date(letter.sentAt).toLocaleString()}`),
      h('h3', null, letter.subject),
      ...lines.map(line => h('p', null, line)),
      h('div', { class: 'row wrap' },
        btn('Back to your post', list),
        sender ? btn('Reply', () => compose(sender.name, reply(letter.subject)), 'primary') : null,
        about?.kind === 'werewolf' ? btn('Open the game', () => {
          m.close();
          GAME_LAUNCHERS.werewolf(about.id);
        }, 'primary') : null,
        pinned ? h('span', { class: 'post-meta' }, 'On your pinboard') : btn([icon('pin', 16), 'Pin to your pinboard'], () => void pin()),
        btn('Throw away', async () => {
          try { await throwAway(letter); list(); } catch (e) { toast((e as Error).message, 'warn'); }
        }, 'ghost')),
      sender ? h('div', { class: 'row wrap' },
        btn([icon('flag', 16), 'Report'], () => {
          openReport(sender.id, sender.name, { id: letter.id.slice(0, 20), userId: sender.id, name: sender.name, text: `${letter.subject}: ${lines.join(' ')}`.slice(0, 280), ts: letter.sentAt });
        }, 'ghost small'),
        state.blocked.has(sender.id) ? null : btn('Block', () => confirmBox(`Block ${sender.name}? Neither of you can send the other post, see each other’s chat or visit each other’s home. This letter goes in the bin.`, 'Block', async () => {
          try {
            const r = await net.request('safety.block', { userId: sender.id });
            state.blocked = new Set(r.blocked);
            state.emit('muted', state.muted);
            await throwAway(letter);
            letters = letters.filter(l => l.sender?.id !== sender.id);
            toast(`${sender.name} is blocked`);
            list();
          } catch (e) { toast((e as Error).message, 'warn'); }
        }), 'ghost small warn-text')) : null));
  };

  const compose = async (to = '', subject = '') => {
    const friends = await net.request('friends.list', {}).then(r => r.friends.map(f => f.username)).catch(() => [] as string[]);
    const toInput = h('input', { type: 'text', value: to, list: 'post-friends', maxlength: 16, placeholder: 'Their name', 'aria-label': 'To', autocomplete: 'off' });
    const subjectInput = h('input', { type: 'text', value: subject, maxlength: POST_SUBJECT_MAX, placeholder: 'What it’s about (optional)', 'aria-label': 'Subject' });
    const text = h('textarea', { rows: 7, maxLength: POST_TEXT_MAX, placeholder: 'Dear neighbour…', 'aria-label': 'Your letter' }) as HTMLTextAreaElement;
    const counter = h('span', { class: 'post-meta' }, `0 / ${POST_TEXT_MAX}`);
    // A letter, or a postcard with a picture and room for less.
    let card: PostcardId | undefined;
    const limit = () => card ? POSTCARD_TEXT_MAX : POST_TEXT_MAX;
    const count = () => { counter.textContent = `${text.value.length} / ${limit()}`; };
    text.oninput = count;
    const kinds = h('div', { class: 'post-kinds', role: 'radiogroup', 'aria-label': 'Letter or postcard' });
    const choose = (next: PostcardId | undefined) => {
      card = next;
      text.maxLength = limit();
      if (text.value.length > limit()) text.value = text.value.slice(0, limit());
      text.rows = card ? 4 : 7;
      text.placeholder = card ? 'Wish you were here…' : 'Dear neighbour…';
      kinds.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.card === (card ?? '')));
      count();
    };
    kinds.append(
      h('button', { class: 'post-kind on', type: 'button', 'data-card': '', onclick: () => choose(undefined) }, h('span', { class: 'pin-letter' }, icon('envelope', 22)), h('span', null, 'Letter')),
      ...POSTCARD_IDS.map(id => h('button', { class: 'post-kind', type: 'button', 'data-card': id, title: POSTCARDS[id].name, onclick: () => choose(id) },
        postcardPicture({ card: id }, 'postcard tiny'), h('span', null, POSTCARDS[id].name))),
    );
    const send = btn([icon('send', 16), 'Send'], async () => {
      send.disabled = true;
      try {
        const r = await net.request('post.send', { to: toInput.value.trim(), subject: subjectInput.value, text: text.value, ...(card ? { card } : {}) });
        toast(`Your letter to ${r.to} is on its way.`, 'good');
        list();
      } catch (e) {
        toast((e as Error).message, 'warn');
        send.disabled = false;
      }
    }, 'primary');
    body.replaceChildren(h('div', { class: 'stack post-compose' },
      h('label', { class: 'post-field' }, h('span', null, 'To'), toInput),
      h('datalist', { id: 'post-friends' }, friends.map(name => h('option', { value: name }))),
      kinds,
      h('label', { class: 'post-field' }, h('span', null, 'Subject'), subjectInput),
      text,
      h('div', { class: 'row wrap' }, counter, h('span', { class: 'post-meta' },
        `Up to ${POST_PER_DAY} letters a day, and ${POST_PER_PERSON_PER_DAY} to the same person.`)),
      h('div', { class: 'row' }, btn('Cancel', list, 'ghost'), send)));
    (to ? text : toInput).focus();
  };

  open = { close: m.close, write: (to, subject) => void compose(to, subject) };
  list();
}
