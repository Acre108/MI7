// Your post: the letters on your doormat, readable from anywhere through the envelope on the
// HUD (shared/post.ts). Opening a letter marks it read; throwing it away deletes it.

import { letterLines, type Letter } from '../../../shared/post';
import { app } from '../app';
import { net } from '../net';
import { state } from '../state';
import { btn, h, modal, timeAgo, toast } from './dom';

let open = false;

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

export async function openPost() {
  if (open) return;
  let letters: Letter[];
  try { letters = await net.request('post.list', {}); } catch (e) { toast((e as Error).message, 'warn'); return; }
  open = true;
  const body = h('div', { class: 'post' });
  const m = modal('Your post', body, { wide: true, onClose: () => { open = false; } });

  const list = () => {
    if (!letters.length) {
      body.replaceChildren(h('p', { class: 'muted' }, 'Nothing on the mat. Letters about your slow games of Werewolf arrive here.'));
      return;
    }
    body.replaceChildren(h('ul', { class: 'post-list' }, letters.map(letter => h('li', null,
      h('button', { class: `post-row ${letter.readAt ? '' : 'unread'}`, type: 'button', onclick: () => read(letter) },
        h('span', { class: 'post-subject' }, letter.subject),
        h('span', { class: 'post-meta' }, `${letter.from} · ${timeAgo(letter.sentAt)}`))))));
  };

  const read = async (letter: Letter) => {
    if (!letter.readAt) {
      letter.readAt = Date.now();
      try { state.setPostUnread((await net.request('post.read', { id: letter.id })).unread); } catch { /* still readable */ }
    }
    const about = letter.about;
    body.replaceChildren(h('article', { class: 'letter' },
      h('p', { class: 'post-meta' }, `From ${letter.from} · ${new Date(letter.sentAt).toLocaleString()}`),
      h('h3', null, letter.subject),
      ...letterLines(letter, localTime).map(line => h('p', null, line)),
      h('div', { class: 'row' },
        btn('Back to your post', list),
        about?.kind === 'werewolf' ? btn('Open the game', async () => {
          m.close();
          const { openWerewolf } = await import('../games/werewolf');
          void openWerewolf(about.id);
        }, 'primary') : null,
        btn('Throw away', async () => {
          try {
            state.setPostUnread((await net.request('post.discard', { id: letter.id })).unread);
            letters = letters.filter(l => l.id !== letter.id);
            list();
          } catch (e) { toast((e as Error).message, 'warn'); }
        }, 'ghost'))));
  };
  list();
  void m;
}
