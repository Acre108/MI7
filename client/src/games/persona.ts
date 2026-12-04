// Personality quiz runner. Questions are public data; the server does the scoring
// so results and rewards can't be invented on the client.

import { outcomeLabel, PERSONA_RETAKE_DAYS, scoreRange, type PersonaQuiz } from '../../../shared/personality';
import type { Reward } from '../../../shared/types';
import { FURNITURE, MATERIALS } from '../../../shared/catalogue';
import { FINISHES } from '../../../shared/finishes';
import { GARMENTS } from '../../../shared/clothing';
import { sfx } from '../audio';
import { net } from '../net';
import { state } from '../state';
import { app } from '../app';
import type { Result } from '../../../shared/protocol';
import { btn, h, icon, modal, toast } from '../ui/dom';
import { finishUses, ownedFinishExample } from '../ui/finishPicker';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function openPersona(quiz: PersonaQuiz, onDone?: () => void) {
  const body = h('div', { class: 'quiz persona', style: { '--theme': quiz.colour } as any });
  let closed = false;
  const m = modal(quiz.title, body, { onClose: () => { closed = true; onDone?.(); } });
  const answers: number[] = [];
  // One shuffle per question for this run, so Back shows the same order again. Answers are sent as original indices.
  const orders = quiz.questions.map(q => {
    const order = q.options.map((_, k) => k);
    if (q.ordered) return order;
    for (let k = order.length - 1; k > 0; k--) {
      const j = Math.floor(Math.random() * (k + 1));
      [order[k], order[j]] = [order[j], order[k]];
    }
    return order;
  });

  const submit = async (p: { answers?: number[]; month?: number; day?: number }, expected?: string) => {
    body.replaceChildren(h('p', { class: 'muted-text', style: { textAlign: 'center' } }, 'Working you out…'));
    try {
      const attempt = { quizId: quiz.id, ...p };
      if (expected === undefined && state.profile?.traits?.[quiz.id]) {
        const preview = await net.request('persona.preview', attempt);
        if (!closed) showPreview(preview, () => submit(p, JSON.stringify(preview)));
      } else {
        const res = await net.request('persona.submit', { ...attempt, expected });
        if (!closed) showResult(res.outcome, res.scores, res.reward, res.lost);
      }
    } catch (e) { toast((e as Error).message, 'warn'); m.close(); }
  };

  const keepsakeNames = (changes: { items: string[]; materials?: string[]; garments?: string[]; finishes?: string[] }) => [
    ...changes.items.map(id => FURNITURE[id]?.name ?? id),
    ...(changes.materials ?? []).map(id => MATERIALS[id]?.name ?? id),
    ...GARMENTS.filter(g => changes.garments?.includes(g.id)).map(g => g.name),
    ...(changes.finishes ?? []).map(id => FINISHES.get(id)?.name ?? id),
  ];

  const showPreview = ({ outcome, scores, reward, lost }: Result<'persona.preview'>, adopt: () => void) => {
    const added = keepsakeNames({ ...reward, items: [...reward.items, ...reward.bonusItems] });
    const removed = keepsakeNames(lost);
    body.replaceChildren(h('div', { class: 'persona-result gilded' },
      h('small', { class: 'muted-text' }, 'Your new result'),
      h('h3', { class: 'persona-name' }, outcomeLabel(quiz.id, outcome)),
      h('p', null, quiz.outcomes[outcome]?.blurb ?? ''),
      quiz.showBars || quiz.kind === 'axes' ? drawBars(quiz, scores) : null,
      added.length ? h('p', null, `You’ll gain ${added.join(', ')}.`) : null,
      removed.length ? h('p', null, `You’ll give back ${removed.join(', ')}. Any of these pieces on display will come out of your rooms.`) : null,
      !added.length && !removed.length ? h('p', null, 'You’ll keep your current keepsakes.') : null,
      h('div', { class: 'row end wrap' }, btn('Keep current result', () => m.close(), 'ghost'), btn('Adopt result', adopt, 'primary'))));
  };

  const showResult = (outcome: string, scores: Record<string, number>, reward: Reward, lost: Result<'persona.submit'>['lost']) => {
    const lostNames = keepsakeNames(lost);
    const pieces = [...reward.items, ...reward.bonusItems];
    const piece = pieces.length === 1 ? FURNITURE[pieces[0]] : undefined;
    const { tokens, label, garments = [], finishes = [] } = reward;
    sfx.chime();
    const o = quiz.outcomes[outcome];
    const bars = quiz.showBars || quiz.kind === 'axes' ? drawBars(quiz, scores) : null;
    body.replaceChildren(
      h('div', { class: 'persona-result gilded' },
        h('div', { class: 'confetti' }, ...Array.from({ length: 14 }, (_, i) => h('i', { style: { '--i': String(i) } as any }))),
        h('small', { class: 'muted-text' }, quiz.resultIntro ?? 'You are…'),
        h('h3', { class: 'persona-name' }, outcomeLabel(quiz.id, outcome)),
        h('p', null, o?.blurb ?? ''),
        bars,
        ...reward.items.map(id => h('p', null, FURNITURE[id].name + ' added to Decorate.')),
        ...reward.materials.map(id => h('p', null, `${MATERIALS[id].name} added to your room materials.`)),
        ...finishes.map(id => {
          const finish = FINISHES.get(id)!;
          const example = ownedFinishExample(finish, state.profile?.collection ?? []);
          const apply = example ? ` In Decorate, try it on your ${example.name}.` : ' Select a matching piece in Decorate to apply it.';
          return h('p', null, `${finish.name} unlocked. ${finishUses(finish)}${apply}`);
        }),
        ...GARMENTS.filter(g => garments.includes(g.id)).map(g => h('p', null, `${g.name} added to your wardrobe. Equip it in Your look.`)),
        lostNames.length ? h('p', { class: 'muted-text' }, `${lostNames.join(', ')} went with your old result.`) : null,
        tokens > 0
          ? h('div', { class: 'row tight persona-reward' }, icon('pebble', 20), h('b', null, `+${tokens}`), h('small', { class: 'muted-text' }, label))
          : h('small', { class: 'muted-text' }, `${label}. Pebbles come with the first take only.`),
        h('small', { class: 'muted-text' }, `You can retake this quiz in ${PERSONA_RETAKE_DAYS} days.`),
        h('small', { class: 'muted-text' }, quiz.basedOn, '. Just for fun, not a diagnosis.')),
      h('div', { class: 'row end' }, piece ? btn(`Place ${piece.name}`, () => { m.close(); void app.decorate(piece); }, 'ghost') : null,
        btn('Lovely', () => m.close(), 'primary')));
  };

  const ask = (i: number) => {
    const q = quiz.questions[i];
    const dots = h('div', { class: 'quiz-dots' }, ...quiz.questions.map((_, k) => h('span', { class: `qdot ${k < i ? 'right' : k === i ? 'now' : ''}` })));
    body.replaceChildren(
      dots,
      h('div', { class: 'quiz-count' }, `${i + 1} of ${quiz.questions.length}`,
        i > 0 ? h('button', { class: 'link', type: 'button', onclick: () => { answers.pop(); ask(i - 1); } }, 'Back') : h('span')),
      h('p', { class: 'quiz-q' }, q.q),
      h('div', { class: 'persona-options' }, ...orders[i].map(k => btn(q.options[k].text, () => {
        answers[i] = k;
        if (i + 1 < quiz.questions.length) ask(i + 1); else submit({ answers: answers.slice() });
      }, 'quiz-option'))));
  };

  const askBirthday = () => {
    const month = h('select', { 'aria-label': 'Month' }, ...MONTHS.map((name, k) => h('option', { value: String(k + 1) }, name))) as HTMLSelectElement;
    const day = h('select', { 'aria-label': 'Day' }) as HTMLSelectElement;
    const fillDays = () => {
      const keep = Number(day.value) || 1;
      day.replaceChildren(...Array.from({ length: DAYS_IN[Number(month.value) - 1] }, (_, k) => h('option', { value: String(k + 1) }, String(k + 1))));
      day.value = String(Math.min(keep, day.options.length));
    };
    month.addEventListener('change', fillDays);
    fillDays();
    body.replaceChildren(
      h('p', null, 'When’s your birthday? Month and day are all the stars need.'),
      h('div', { class: 'row' }, h('label', { class: 'field grow' }, h('span', null, 'Month'), month), h('label', { class: 'field' }, h('span', null, 'Day'), day)),
      h('small', { class: 'muted-text' }, 'We only keep your sign. Your birthday isn’t saved anywhere.'),
      h('div', { class: 'row end' }, btn([icon('star', 18), 'Read my stars'], () => submit({ month: Number(month.value), day: Number(day.value) }), 'primary')));
  };

  if (quiz.kind === 'birthday') askBirthday(); else ask(0);
}

function drawBars(quiz: PersonaQuiz, scores: Record<string, number>) {
  const range = scoreRange(quiz);
  const pct = (k: string) => {
    const [lo, hi] = range[k];
    return hi > lo ? Math.round(((scores[k] - lo) / (hi - lo)) * 100) : 0;
  };
  if (quiz.kind === 'axes') {
    // One bar per axis, leaning towards whichever letter won.
    return h('div', { class: 'persona-bars' }, ...quiz.axes!.map(([a, b]) => {
      const total = (scores[a] ?? 0) + (scores[b] ?? 0) || 1;
      const share = Math.round(((scores[a] ?? 0) / total) * 100);
      return h('div', { class: 'axis-row' }, h('b', null, a), h('div', { class: 'bar axis' }, h('span', { style: { width: `${share}%` } })), h('b', null, b));
    }));
  }
  return h('div', { class: 'persona-bars' }, ...Object.keys(quiz.outcomes).map((k) =>
    h('div', { class: 'trait-row' }, h('small', null, quiz.outcomes[k].name.split(' · ')[0]), h('div', { class: 'bar' }, h('span', { style: { width: `${pct(k)}%` } })))));
}
