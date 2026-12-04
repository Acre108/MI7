import type { ChatMessage } from '../../../shared/types';
import { net } from '../net';
import { btn, h, modal, toast } from './dom';

export function openReport(userId: string, name: string, message?: ChatMessage) {
  const reasons = ['Rude or hurtful', 'Spam', 'Inappropriate name or content', 'Something else'];
  let reason = reasons[0];
  const details = h('textarea', { maxLength: 300, rows: 3, placeholder: 'Anything else we should know? (optional)' });
  const body = h('div', { class: 'stack' },
    message ? h('blockquote', { class: 'quote' }, `“${message.text}”`) : null,
    h('div', { class: 'row wrap' }, ...reasons.map(r => h('button', {
      class: `chip-btn ${r === reason ? 'on' : ''}`,
      onclick: () => {
        reason = r;
        body.querySelectorAll('.chip-btn').forEach(chip => chip.classList.toggle('on', chip.textContent === r));
      },
    }, r))),
    details,
  );
  const m = modal(`Report ${name}`, body);
  body.append(h('div', { class: 'row end' }, btn('Cancel', () => m.close(), 'ghost'), btn('Send report', async () => {
    try {
      await net.request('safety.report', { userId, reason, messageId: message?.id, text: [message?.text, details.value].filter(Boolean).join(' | ') });
      m.close();
      toast('Thanks — your report has been sent. You can also mute or block them.', 'good');
    } catch (e) { toast((e as Error).message, 'warn'); }
  }, 'primary')));
}
