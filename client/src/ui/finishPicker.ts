import type { FinishDef } from '../../../shared/finishes';
import { paletteTone } from '../render/style';
import { partTexture } from '../render/textures';
import { h } from './dom';

const swatches = new WeakMap<HTMLCanvasElement, Map<string, string>>();

export function finishSwatch(finish: FinishDef, className: string) {
  // Drawn in the current palette, as the finish is on the avatar.
  const color = paletteTone(finish.colors[0]);
  const accent = finish.colors[1] && paletteTone(finish.colors[1]);
  const texture = partTexture(finish.pattern, color, accent);
  if (!texture) return h('span', { class: className, 'aria-hidden': 'true', style: { backgroundColor: color } });
  const canvas: HTMLCanvasElement = texture.map.image;
  let urls = swatches.get(canvas);
  if (!urls) swatches.set(canvas, urls = new Map());
  const key = texture.tinted ? color : '';
  let src = urls.get(key);
  if (!src) {
    const image = texture.tinted ? tintSwatch(canvas, color) : canvas;
    src = image.toDataURL();
    urls.set(key, src);
  }
  return h('img', { class: className, src, alt: '' });
}

function tintSwatch(source: HTMLCanvasElement, color: string) {
  const image = document.createElement('canvas');
  image.width = source.width; image.height = source.height;
  const ctx = image.getContext('2d')!;
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, image.width, image.height);
  return image;
}
export function finishPicker(label: string, choices: FinishDef[], current: string | undefined, choose: (id: string | null) => void) {
  if (!choices.length) return null;
  const option = (name: string, id: string | null, finish?: FinishDef) => h('button', {
    type: 'button', class: 'chip-btn', 'aria-pressed': String((current ?? null) === id),
    onclick: () => choose(id),
  }, finish ? finishSwatch(finish, 'finish-sample') : null, name);
  return h('details', { class: 'finish-picker' },
    h('summary', { class: 'btn small' }, label),
    h('div', { class: 'finish-options' }, option('Original', null), ...choices.map(f => option(f.name, f.id, f))));
}
