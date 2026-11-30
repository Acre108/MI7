// A pinboard up close: the letters and postcards its owner has pinned (shared/post.ts).
// Anyone in the room can read them; the owner can take them down, and a visitor can report
// a note a player wrote. Notes from someone you've blocked stay hidden.

import { letterLines, PIN_LIMIT, PINBOARD, type PinnedNote } from '../../../shared/post';
import type { PlacedWallItem } from '../../../shared/types';
import { net } from '../net';
import { drawPostcard } from '../render/pinboard';
import { state } from '../state';
import { btn, h, icon, modal, toast } from './dom';

const localTime = (at: number) => new Date(at).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });

/** A postcard's picture as an element, for the post and the board. */
export function postcardPicture(note: Pick<PinnedNote, 'card'>, cls = 'postcard') {
  const canvas = h('canvas', { class: cls, 'aria-hidden': 'true' });
  if (note.card) drawPostcard(canvas, note.card);
  return canvas;
}

/** The pinboards in the room you're in, if it's yours. */
export function myPinboards(): PlacedWallItem[] {
  if (!state.isOwner || !state.room) return [];
  return state.room.layout.wallItems.filter(item => item.def === PINBOARD);
}

export function openPinboard(uid: string) {
  const body = h('div', { class: 'pin-panel stack' });
  const m = modal('Pinboard', body, { wide: true, onClose: () => off() });
  const board = () => state.room?.layout.wallItems.find(item => item.uid === uid);
  let reading: string | null = null;

  const render = () => {
    const item = board();
    if (!item) { m.close(); return; }
    const notes = (item.pins ?? []).filter(note => !note.senderId || !state.blocked.has(note.senderId));
    const note = notes.find(n => n.id === reading);
    if (note) { read(note); return; }
    if (!notes.length) {
      body.replaceChildren(h('p', { class: 'muted' }, state.isOwner
        ? `Nothing pinned yet. Open a letter or postcard in your post and choose “Pin to your pinboard”. It holds ${PIN_LIMIT}.`
        : 'Nothing pinned up yet.'));
      return;
    }
    body.replaceChildren(
      h('p', { class: 'muted' }, state.isOwner ? `${notes.length} of ${PIN_LIMIT} pinned. Visitors can read these.` : `Pinned up by ${state.room?.ownerName ?? 'the owner'}.`),
      h('ul', { class: 'pin-grid' }, notes.map(n => h('li', null,
        h('button', { class: 'pin-note', type: 'button', onclick: () => { reading = n.id; render(); } },
          n.card ? postcardPicture(n, 'postcard small') : h('span', { class: 'pin-letter', 'aria-hidden': 'true' }, icon('envelope', 26)),
          h('span', { class: 'post-subject' }, n.subject),
          h('span', { class: 'post-meta' }, `From ${n.from}`))))),
    );
  };

  const read = (note: PinnedNote) => {
    body.replaceChildren(h('article', { class: 'letter' },
      note.card ? postcardPicture(note) : null,
      h('p', { class: 'post-meta' }, `From ${note.from} · ${new Date(note.sentAt).toLocaleDateString()}`),
      h('h3', null, note.subject),
      ...letterLines(note, localTime).map(line => h('p', null, line)),
      h('div', { class: 'row wrap' },
        btn('Back to the board', () => { reading = null; render(); }),
        state.isOwner ? btn('Take it down', async () => {
          try { await net.request('post.unpin', { id: note.id, uid }); reading = null; toast('Taken down. The letter is still in your post if you kept it.'); }
          catch (e) { toast((e as Error).message, 'warn'); }
        }, 'ghost') : null,
        note.senderId && note.senderId !== state.you ? btn([icon('flag', 16), 'Report'], async () => {
          const { openReport } = await import('./hud');
          openReport(note.senderId!, note.from, { id: note.id.slice(0, 20), userId: note.senderId!, name: note.from, text: `${note.subject}: ${note.lines.join(' ')}`.slice(0, 280), ts: note.sentAt });
        }, 'ghost small') : null,
      )));
  };

  const off = state.on('layout', render);
  render();
}
