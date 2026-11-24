import type { FinishDef } from '../../../shared/finishes';
import { h } from './dom';

export function finishPicker(label: string, choices: FinishDef[], current: string | undefined, choose: (id: string | null) => void) {
  if (!choices.length) return null;
  const option = (name: string, id: string | null, colors?: [string, string]) => h('button', {
    type: 'button', class: 'chip-btn', 'aria-pressed': String((current ?? null) === id),
    onclick: () => choose(id),
  }, colors ? h('span', { class: 'finish-sample', style: { background: `linear-gradient(150deg, ${colors[0]}, ${colors[1]})` } }) : null, name);
  return h('details', { class: 'finish-picker' },
    h('summary', { class: 'btn small' }, label),
    h('div', { class: 'finish-options' }, option('Original', null), ...choices.map(f => option(f.name, f.id, f.colors))));
}
