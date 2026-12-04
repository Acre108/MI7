import { FURNITURE } from '../../../shared/catalogue';
import { FINISH_LIST, fitsFurniture, type FinishDef } from '../../../shared/finishes';
import type { FurnitureDef, PartRole } from '../../../shared/types';
import { paletteTone } from '../render/style';
import { partTexture } from '../render/textures';
import { h } from './dom';

const swatches = new WeakMap<HTMLCanvasElement, Map<string, string>>();

const surfaceNames: Record<PartRole, string> = {
  fabric: 'fabric', wood: 'wood', metal: 'metal', hard: 'hard surfaces', glass: 'glass', natural: 'natural materials',
};

export function furnitureFinishRoles(item: FurnitureDef) {
  const roles = new Set(item.parts.flatMap(part => part.role ? [part.role] : []));
  return [...roles].filter(role => FINISH_LIST.some(finish => finish.roles.includes(role)));
}

export function finishSurfaces(roles: readonly PartRole[]) {
  return roles.map(role => surfaceNames[role]).join(', ');
}

export function finishUses(finish: FinishDef) {
  const furniture = `Works on ${finishSurfaces(finish.roles)} on furniture.`;
  return finish.roles.includes('fabric') ? `${furniture} You can also use it on clothing in Your look.` : furniture;
}

export function ownedFinishExample(finish: FinishDef, collection: readonly string[]) {
  return collection.map(id => FURNITURE[id]).find(item => item && fitsFurniture(finish, item));
}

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
export function finishPicker(label: string, choices: FinishDef[], current: string | undefined, choose: (id: string | null) => void, surfaces: readonly PartRole[]) {
  const option = (name: string, id: string | null, finish?: FinishDef) => h('button', {
    type: 'button', class: 'chip-btn', 'aria-pressed': String((current ?? null) === id),
    onclick: () => choose(id),
  }, finish ? finishSwatch(finish, 'finish-sample') : null, name,
  finish ? h('small', { class: 'finish-surface' }, finishSurfaces(surfaces.filter(role => finish.roles.includes(role)))) : null);
  return h('details', { class: 'finish-picker' },
    h('summary', { class: 'btn small' }, label),
    h('div', { class: 'finish-options' },
      h('small', { class: 'finish-help' }, surfaces.length ? `Takes finishes for ${finishSurfaces(surfaces)}.` : 'This item has no surfaces you can refinish.'),
      surfaces.length && !choices.length ? h('small', { class: 'finish-help' }, 'Earn matching finishes from personality quizzes.') : null,
      current || choices.length ? option('Original', null) : null,
      ...choices.map(f => option(f.name, f.id, f))));
}
