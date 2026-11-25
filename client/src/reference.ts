// Dev reference room for the low-poly style (docs/plan-low-poly-style.md, stage 1).
// Open /?reference. No server or account needed. It shows the starter apartment exactly
// as a new player gets it, with one avatar standing by the door and the same avatar
// sitting on the sofa, so the classic and low-poly looks compare like for like.
//
//   L  classic ↔ low-poly          P  sample palette on/off
//   [ ]  surface pattern strength   B  body: human → alien → robot
//   Q/E  rotate   scroll  zoom     0  back to play zoom
//   W  walk, turn and sit          R  reset the avatars
//   C  save this view              A  save all four views in both styles
//
// The URL keeps the choices (?reference&style=lowpoly&body=alien&palette=0&grain=1.25),
// so a capture can be reproduced exactly.

import { BODY_KINDS, BODY_SKINS } from '../../shared/avatar';
import type { AvatarLook, BodyKind, Occupant } from '../../shared/types';
import { defaultApartmentLayout, SHAPES } from '../../shared/rooms';
import { SAMPLE_PALETTE, style } from './render/style';
import { World } from './render/world';
import { h } from './ui/dom';

/** One fixed look, echoing the reference: warm skin, an auburn bob, a rose hoodie.
 *  B swaps the body (human, alien, robot) and keeps the outfit, to check proportions. */
const BASE_LOOK: AvatarLook = {
  skin: '#f6c9a5', hair: 'bob', hairColor: '#c45f4a',
  top: 'hoodie', topColor: '#f2bcc4', bottom: 'trousers', bottomColor: '#6884a3',
};
const lookFor = (body: BodyKind): AvatarLook =>
  body === 'human' ? BASE_LOOK : { ...BASE_LOOK, body, skin: BODY_SKINS[body][body === 'alien' ? 0 : 1] };
const PLUM = '#5b4462';
const DOOR_TILE: [number, number] = [2, 1];
const SOFA_TILE: [number, number] = [4, 2];
const SOFA_SEAT = 0.5;
const WALK: [number, number][] = [[2, 2], [3, 3], [4, 3], [4, 2]];

export function startReference(root: HTMLElement) {
  const params = new URLSearchParams(location.search);
  let palette = params.get('palette') !== '0';
  let body: BodyKind = BODY_KINDS.find(b => b === params.get('body')) ?? 'human';
  style.grain = Number(params.get('grain') ?? 1) || 1;

  const shape = SHAPES.apartment;
  root.replaceChildren();
  const stage = h('div', { id: 'stage' });
  const status = h('div', { class: 'muted-text' });
  const stats = h('div', { class: 'muted-text' });
  root.append(stage, h('div', { class: 'card', style: { position: 'fixed', top: '14px', left: '14px', padding: '10px 14px', maxWidth: '340px' } },
    h('b', null, 'Low-poly reference room'), status, stats,
    h('div', { class: 'muted-text', style: { marginTop: '6px' } },
      'L style · B body · P palette · [ ] pattern · Q/E rotate · 0 play zoom · W walk & sit · R reset · C save view · A save all')));

  const world = new World(stage);

  const occupants = (): Occupant[] => [
    { userId: 'door', name: 'By the door', avatar: lookFor(body), x: DOOR_TILE[0], z: DOOR_TILE[1], path: [], pathStart: 0, facing: 0.5, state: 'stand' },
    { userId: 'sofa', name: 'On the sofa', avatar: lookFor(body), x: SOFA_TILE[0], z: SOFA_TILE[1], path: [], pathStart: 0, facing: 0, state: 'sit', sitY: SOFA_SEAT },
  ];

  /** Rebuild the scene in the current style. The camera's rotation and zoom carry over. */
  function rebuild() {
    const low = style.mode === 'lowpoly';
    style.recolor = low && palette ? SAMPLE_PALETTE : {};
    const layout = defaultApartmentLayout();
    if (low && palette) layout.wall = 'sage-limewash';
    world.clearAvatars();
    world.setRoom(shape, layout);
    // The stage is also the weather's sky, which setRoom clears indoors, so set it after.
    stage.style.background = low && palette ? PLUM : '';
    for (const o of occupants()) world.addAvatar(o, 0);
    status.textContent = `${body} · ${low ? 'Low-poly' : 'Classic'}${low ? ` · palette ${palette ? 'on' : 'off'} · pattern ×${style.grain}` : ''} · view ${world.viewStep + 1}/4`;
    const q = new URLSearchParams({ style: style.mode, body, palette: palette ? '1' : '0', grain: String(style.grain) });
    if (params.get('zoom')) q.set('zoom', params.get('zoom')!);
    history.replaceState(null, '', `?reference&${q}`);
  }

  // Draw calls and triangles for the release check, refreshed twice a second.
  let acc = 0, frames = 0;
  world.onFrame.push((dt) => {
    acc += dt; frames++;
    if (acc < 0.5) return;
    const info = world.renderer.info.render;
    stats.textContent = `${Math.round(frames / acc)} fps · ${info.calls} draw calls · ${info.triangles.toLocaleString()} triangles`;
    acc = 0; frames = 0;
  });

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  /** The canvas is transparent, so composite it over the page's backdrop before saving. */
  function snapshot(name: string) {
    world.renderer.render(world.scene, world.camera);
    const src = world.renderer.domElement;
    const out = document.createElement('canvas');
    out.width = src.width; out.height = src.height;
    const x = out.getContext('2d')!;
    if (stage.style.background) x.fillStyle = stage.style.background;
    else {
      const css = getComputedStyle(document.documentElement);
      const g = x.createLinearGradient(0, 0, 0, out.height);
      g.addColorStop(0, css.getPropertyValue('--bg-top').trim() || '#fbe9d3');
      g.addColorStop(1, css.getPropertyValue('--bg-bottom').trim() || '#f3d6bd');
      x.fillStyle = g;
    }
    x.fillRect(0, 0, out.width, out.height);
    x.drawImage(src, 0, 0);
    const a = document.createElement('a');
    a.download = `${name}.png`;
    a.href = out.toDataURL('image/png');
    a.click();
  }
  const viewName = () => `reference-${body}-${style.mode}-view${world.viewStep + 1}`;

  let busy = false;
  async function captureAll() {
    if (busy) return;
    busy = true;
    const was = style.mode;
    for (const mode of ['classic', 'lowpoly'] as const) {
      style.mode = mode;
      rebuild();
      for (let i = 0; i < 4; i++) {
        await wait(1100); // let the rotation, wall cutaway and pop-in settle
        snapshot(viewName());
        world.rotateView(1);
      }
    }
    style.mode = was;
    rebuild();
    busy = false;
  }

  window.addEventListener('keydown', (e) => {
    if (busy) return;
    const k = e.key.toLowerCase();
    if (k === 'q') world.rotateView(-1);
    else if (k === 'e') world.rotateView(1);
    else if (k === 'l') { style.mode = style.mode === 'classic' ? 'lowpoly' : 'classic'; rebuild(); }
    else if (k === 'b') { body = BODY_KINDS[(BODY_KINDS.indexOf(body) + 1) % BODY_KINDS.length]; rebuild(); }
    else if (k === 'p') { palette = !palette; rebuild(); }
    else if (k === '[' || k === ']') { style.grain = Math.max(0, Math.min(2, style.grain + (k === ']' ? 0.25 : -0.25))); rebuild(); }
    else if (k === '0') world.zoomBy(1 / world.zoom);
    else if (k === 'r') rebuild();
    else if (k === 'w') {
      world.removeAvatar('sofa');
      world.moveAvatar('door', DOOR_TILE, WALK, 0, { y: SOFA_SEAT, facing: 0 });
    }
    else if (k === 'c') snapshot(viewName());
    else if (k === 'a') captureAll();
    if (k === 'q' || k === 'e') setTimeout(rebuildStatus, 0);
  });
  const rebuildStatus = () => { status.textContent = status.textContent!.replace(/view \d\/4/, `view ${world.viewStep + 1}/4`); };
  stage.addEventListener('wheel', (e) => world.zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1));
  rebuild();
  // ?zoom=2 for close inspection; captures for the review stay at play zoom (1).
  const zoom = Number(params.get('zoom'));
  if (zoom > 0) world.zoomBy(zoom);
  // ?view=1..4 starts from that rotation, so each capture can be reproduced from its URL.
  for (let i = 1; i < Number(params.get('view') ?? 1); i++) world.rotateView(1);
  rebuildStatus();
  (window as any).pebble = { world, style, rebuild };
}
