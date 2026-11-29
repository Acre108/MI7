import { BRASS_COST, workUrl, type Provider, type WorkLink } from '../../../shared/creative';
import { net } from '../net';
import { paintPixels } from '../render/pixelArt';
import { state } from '../state';
import { btn, confirmBox, h, icon, modal, toast } from './dom';

const PROVIDERS = { twitter: 'Twitter/X', substack: 'Substack' } as const;

/** One count in the summary: the laurel, the number, what it is, and a note under it. */
function tally(n: number, what: string, note: string) {
  return h('div', { class: 'kudos-tally' },
    icon('kudos', 26),
    h('div', null,
      h('div', null, h('strong', null, String(n)), ` ${what}`),
      h('small', null, note)));
}

/** The owner's brass upgrade: progress towards it in earned Kudos, then the unlock. */
function brassCard(brass: boolean, earned: number, onUnlock: () => void) {
  if (brass) return h('div', { class: 'brass-card done' }, h('strong', null, 'Brass stand'), h('small', null, 'Unlocked'));
  const have = Math.min(earned, BRASS_COST);
  return h('div', { class: 'brass-card' },
    h('div', { class: 'row between' }, h('strong', null, 'Brass stand'), h('small', null, `${have} / ${BRASS_COST} earned Kudos`)),
    h('div', { class: 'brass-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(BRASS_COST), 'aria-valuenow': String(have) },
      h('span', { style: `width: ${(have / BRASS_COST) * 100}%` })),
    have >= BRASS_COST ? btn('Unlock brass stand', onUnlock, 'small kudos') : null);
}

export function openWorkStand() {
  const roomId = state.room?.id;
  if (!roomId) return;
  const body = h('div', { class: 'stack creative-panel' });
  let closed = false;
  const dialog = modal('Work stand', body, { onClose: () => { closed = true; off(); offWork(); clearTimeout(reset); } });
  const off = state.on('room', () => dialog.close());
  const offWork = state.on('work', id => { if (id === roomId) void refresh(); });
  let reset: ReturnType<typeof setTimeout>;
  let busy = false;
  let giftRequest: { revision: string; id: string } | undefined;

  async function refresh(action = () => net.request('work.read', { roomId: roomId! })) {
    if (busy) return;
    busy = true;
    try {
      const stand = await action();
      if (closed) return;
      clearTimeout(reset);
      reset = setTimeout(() => void refresh(), Math.max(1000, stand.resetAt - Date.now() + 100));
      state.setKudos({ remaining: stand.remaining, resetAt: stand.resetAt });
      const earned = stand.earned ?? 0;
      body.replaceChildren(h('div', { class: 'kudos-summary' },
        tally(stand.remaining, 'to give', 'Resets on Monday'),
        stand.owner ? tally(earned, 'earned', `${stand.received} this week`) : null));
      if (stand.owner) body.append(brassCard(stand.brass, earned, () => void refresh(() => net.request('work.redeem', { roomId: roomId! }))));
      body.append(h('h3', { class: 'kudos-heading' }, stand.owner ? 'Share something you make' : `${stand.ownerName}’s work`));
      if (!stand.cards.length && !stand.owner) body.append(h('p', { class: 'muted-text' }, `${stand.ownerName} hasn’t shared work yet.`));
      for (const card of stand.cards) {
        const article = h('article', { class: 'creative-card stack' });
        if (card.id === 'art') {
          const preview = h('canvas', { class: 'pixel-sample', role: 'img', 'aria-label': card.art.title });
          paintPixels(preview, card.art, card.art.kind === 'pattern' ? 3 : 1);
          article.append(h('strong', null, card.art.title), preview);
        } else {
          article.append(h('strong', null, PROVIDERS[card.id]), h('small', null, `Shared by ${stand.ownerName}`),
            h('p', null, card.caption),
            h('a', { href: card.url, target: '_blank', rel: 'noopener noreferrer' }, card.url));
        }
        if (stand.owner && card.id === 'art') article.append(btn('Remove from stand',
          () => void refresh(() => net.request('work.feature', { roomId: roomId!, id: null })), 'small ghost'));
        if (!stand.owner) {
          article.append(h('div', { class: 'row wrap' },
            btn([icon('kudos', 18), h('span', null, stand.given ? 'Given this week' : `Give ${stand.ownerName} 1 Kudos`)], () => {
              if (giftRequest?.revision !== card.revision) giftRequest = { revision: card.revision, id: crypto.randomUUID() };
              void refresh(() => net.request('work.give', { roomId: roomId!, card: card.id, revision: card.revision, requestId: giftRequest!.id }));
            }, 'small kudos', { disabled: stand.given || !stand.remaining }),
            btn('Report this card', () => confirmBox('Report this card for review?', 'Report', () => {
              net.request('work.report', { roomId: roomId!, card: card.id, revision: card.revision })
                .then(() => toast('Card reported')).catch(error => toast(error.message, 'warn'));
            }), 'small ghost')));
        }
        if (stand.moderator) {
          const moderate = (suspend: boolean) => confirmBox(suspend ? 'Suspend posting and remove this maker’s cards?' : 'Remove this card?', 'Remove',
            () => void refresh(() => net.request('work.moderate', { roomId: roomId!, card: card.id, revision: card.revision, suspend })));
          article.append(h('div', { class: 'row wrap' }, btn('Remove card', () => moderate(false), 'small warn'), btn('Suspend posting', () => moderate(true), 'small warn')));
        }
        body.append(article);
      }
      if (stand.owner) for (const provider of Object.keys(PROVIDERS) as Provider[]) {
        const previous = stand.cards.find((card): card is WorkLink => card.id === provider);
        const input = h('input', { value: previous?.url ?? '', placeholder: provider === 'twitter' ? '@handle' : 'https://name.substack.com/' });
        const caption = h('input', { value: previous?.caption ?? '', maxLength: 160 });
        const preview = h('p', { class: 'muted-text', 'aria-live': 'polite' });
        const publish = btn('Publish', () => void refresh(() => net.request('work.link', { roomId: roomId!, provider, input: input.value, caption: caption.value })), 'small primary');
        const validate = () => {
          const url = workUrl(provider, input.value);
          publish.disabled = !url;
          preview.textContent = url ?? (input.value ? 'Enter a supported address.' : '');
        };
        input.addEventListener('input', validate);
        validate();
        body.append(h('div', { class: 'creative-card stack' },
          h('label', null, PROVIDERS[provider], input), h('label', null, 'Caption', caption), preview,
          h('div', { class: 'row wrap' }, publish,
            previous ? btn('Remove', () => void refresh(() => net.request('work.link', { roomId: roomId!, provider, input: '', caption: '' })), 'small ghost') : null)));
      }
    } catch (error) {
      toast((error as Error).message, 'warn');
      if (!body.children.length) body.append(btn('Retry', () => void refresh(), 'small'));
    } finally { busy = false; }
  }
  void refresh();
}
