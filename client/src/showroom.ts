// Dev showroom: open /?showroom to see every catalogue item laid out in one
// room, with no server or account needed. Handy when authoring new furniture.

import { FURNITURE_LIST } from '../../shared/catalogue';
import { blockedTiles, checkFloor, checkWall, dims } from '../../shared/placement';
import { findPath } from '../../shared/pathfinding';
import type { PlacedItem, PlacedWallItem, RoomLayout, RoomShape, Rot } from '../../shared/types';
import { randomLook } from '../../shared/avatar';
import { World } from './render/world';
import { h } from './ui/dom';
import { HOUSES } from '../../shared/houses';
import { SETTLEMENT, SETTLEMENTS } from '../../shared/settlements';
import { defaultApartmentLayout, isFloorTile, PUBLIC_LAYOUTS, SHAPES } from '../../shared/rooms';
import { RAMP_MS, seasonAt } from '../../shared/weather';
import { BALCONY_SHAPE_ID, balconyLayout } from '../../shared/balcony';
import { ROOFTOP_ID } from '../../shared/rooftop';

function sampleBalcony(): RoomLayout {
  const it = (uid: string, def: string, x: number, z: number) => ({ uid, def, x, z, rot: 0 as const });
  return { ...balconyLayout(), items: [it('p', 'balcony-parasol', 1, 2), it('c', 'wicker-chair', 3, 2), it('f', 'monstera', 5, 0), it('s', 'potting-bench', 4, 3), it('l', 'lemon-tree', 0, 0)] };
}
import { installDebugMenu } from './ui/debugMenu';

/** /?showroom&house=marrowgate (a settlement id, or a house id such as cottage): that home as a
 *  new resident finds it. &turn=1 to 3 starts the view turned, for checking each side. */
function showHouse(root: HTMLElement, key: string, params: URLSearchParams) {
  // 'apartment' is the studio everyone starts in before they pick a settlement.
  const starter = key === 'apartment';
  // A balcony previews with a few garden pieces, as an owner might set it out.
  const previews: Record<string, () => RoomLayout> = { ...PUBLIC_LAYOUTS, [BALCONY_SHAPE_ID]: sampleBalcony };
  const publicLayout = Object.hasOwn(previews, key) ? previews[key] : undefined;
  const place = starter || publicLayout ? null : SETTLEMENT[key] ?? SETTLEMENTS.find((s) => s.house === key) ?? SETTLEMENTS[0];
  const shape = place ? HOUSES[place.house].shape : SHAPES[publicLayout ? key : 'apartment'];
  const layout: RoomLayout = publicLayout ? publicLayout()
    : place ? { ...HOUSES[place.house].layout(), floor: place.floor, wall: place.wall } : defaultApartmentLayout();
  root.replaceChildren();
  const stage = h('div', { id: 'stage' });
  // A bar for hopping between homes and turning the view, like the debug menu's list.
  const go = (house: string) => { const p = new URLSearchParams(location.search); p.set('house', house); p.delete('turn'); location.search = p.toString(); };
  const chip = (label: string, id: string) => h('button', { class: `debug-chip${id === key || (place && id === place.id) ? ' on' : ''}`, type: 'button', onclick: () => go(id) }, label);
  root.append(stage,
    h('div', { class: 'card', style: { position: 'fixed', top: '14px', left: '14px', padding: '10px 14px' } },
      h('b', null, place ? `${place.home} · ${place.name}` : publicLayout ? shape.name : 'Starter studio flat'),
      h('div', { class: 'muted-text' }, `${shape.name} · ${shape.width}×${shape.depth} · Q/E rotate · scroll to zoom`)),
    h('div', { class: 'card debug-switcher' },
      chip('Starter studio', 'apartment'),
      chip('Courtyard', 'court'),
      chip('Roof', ROOFTOP_ID),
      chip('Balcony', BALCONY_SHAPE_ID),
      ...SETTLEMENTS.map((s) => chip(s.name, s.id))));
  const world = new World(stage);
  world.setRoom(shape, layout, 'a');
  const turns = (Number.parseInt(params.get('turn') ?? '', 10) || 0) % 4;
  for (let i = 0; i < turns; i++) world.rotateView(1, true);
  const [x, z] = previewSpot(shape, layout, params.get('spot'), key === 'court');
  world.addAvatar({ userId: 'a', name: 'Model', avatar: randomLook(0.3), x, z, path: [], pathStart: 0, facing: 0.6, state: 'stand' }, 0);
  if (shape.outdoor) {
    const blocked = blockedTiles(shape, layout);
    stage.addEventListener('click', (event) => {
      const from = world.avatarTile('a');
      const { tile } = world.pick(event.clientX, event.clientY);
      if (!from || !tile) return;
      const path = findPath(shape, blocked, from, tile);
      if (path?.length) world.moveAvatar('a', from, path, 0);
    });
  }
  const kind = params.get('weather');
  if (kind === 'clear' || kind === 'breezy' || kind === 'rain' || kind === 'snow') {
    const now = Date.now();
    world.weather.setWeather({ kind, prev: kind, next: kind, since: now - RAMP_MS, until: now + RAMP_MS,
      rainbowUntil: 0, season: seasonAt(now), hemisphere: 'north', ground: { wet: kind === 'rain' ? 1 : 0, snow: kind === 'snow' ? 1 : 0 }, at: now });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'q') world.rotateView(-1);
    if (e.key === 'e') world.rotateView(1);
  });
  stage.addEventListener('wheel', (e) => world.zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1));
  (window as any).pebble = { world };
  installDebugMenu(root);
}

function previewSpot(shape: RoomShape, layout: RoomLayout, spot: string | null, court: boolean): [number, number] {
  const door: [number, number] = [shape.door.x, shape.door.z];
  if (spot === 'door') return door;
  const target = spot === 'middle' ? [shape.width / 2 - 0.5, shape.depth / 2 - 0.5]
    : court ? [6, 2] : [Math.floor(shape.width / 2), shape.depth - 2];
  const blocked = blockedTiles(shape, layout);
  let best = door, distance = Infinity;
  for (let z = 0; z < shape.depth; z++) for (let x = 0; x < shape.width; x++) {
    if (!isFloorTile(shape, x, z) || blocked.has(`${x},${z}`)) continue;
    const score = (x - target[0]) ** 2 + (z - target[1]) ** 2;
    if (score < distance) { best = [x, z]; distance = score; }
  }
  return best;
}

export function startShowroom(root: HTMLElement) {
  const params = new URLSearchParams(location.search);
  const home = params.get('house');
  if (home) return showHouse(root, home, params);
  const theme = params.get('theme');
  const defs = FURNITURE_LIST.filter((d) => !theme || d.theme === theme);
  const shape: RoomShape = {
    id: 'showroom', name: 'Showroom', width: 14, depth: 14, wallRows: 6, capacity: 1,
    walls: [{ id: 'n', x: 0, z: 0, axis: 'x', length: 14 }, { id: 'w', x: 0, z: 0, axis: 'z', length: 14 }],
    door: { wall: 'n', u: 12, x: 12, z: 0 },
  };
  const layout: RoomLayout = {
    floor: params.get('floor') ?? 'oak-planks', wall: params.get('wall') ?? 'buttermilk-plaster', items: [], wallItems: [],
  };
  // Greedy packing: walk the grid and drop each floor item in the first spot that fits.
  let n = 0;
  for (const def of defs.filter((d) => d.kind === 'floor')) {
    const rot: Rot = 0;
    const [w, d] = dims(def, rot);
    let placed = false;
    for (let z = 1; z + d <= shape.depth && !placed; z += 1) {
      for (let x = 1; x + w <= shape.width && !placed; x += 1) {
        const cand = { def: def.id, x, z, rot };
        // leave a one-tile gap around everything so models are easy to read
        const ring = { ...layout, items: layout.items.map((i) => ({ ...i })) };
        if (!checkFloor(shape, ring, cand).ok) continue;
        const clear = [-1, 0, 1].every((dx) => [-1, 0, 1].every((dz) => checkFloor(shape, ring, { ...cand, x: x + dx, z: z + dz }).ok || (dx === 0 && dz === 0)));
        if (!clear && !def.rug) continue;
        layout.items.push({ uid: `s${n++}`, ...cand } as PlacedItem);
        placed = true;
      }
    }
  }
  let u = 0, wallId = 'w';
  for (const def of defs.filter((d) => d.kind === 'wall')) {
    let ok = false;
    while (!ok && u < 14) {
      const cand = { def: def.id, wall: wallId, u, v: 2 };
      ok = checkWall(shape, layout, cand).ok;
      if (ok) layout.wallItems.push({ uid: `w${n++}`, ...cand } as PlacedWallItem);
      u += ok ? def.size[0] + 1 : 1;
      if (u >= 13 && wallId === 'w') { wallId = 'n'; u = 0; }
    }
  }
  root.replaceChildren();
  const stage = h('div', { id: 'stage' });
  root.append(stage, h('div', { class: 'card', style: { position: 'fixed', top: '14px', left: '14px', padding: '10px 14px' } },
    h('b', null, 'Showroom'), h('div', { class: 'muted-text' }, `${layout.items.length + layout.wallItems.length} items · Q/E rotate · scroll to zoom`)));
  const world = new World(stage);
  world.setRoom(shape, layout);
  world.zoomBy(0.8);
  world.addAvatar({ userId: 'a', name: 'Model', avatar: randomLook(0.3), x: 6, z: 12, path: [], pathStart: 0, facing: 0.6, state: 'stand' }, 0);
  world.addAvatar({ userId: 'b', name: 'Model', avatar: randomLook(0.71), x: 8, z: 12, path: [], pathStart: 0, facing: -0.4, state: 'dance' }, 0);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'q') world.rotateView(-1);
    if (e.key === 'e') world.rotateView(1);
  });
  stage.addEventListener('wheel', (e) => world.zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1));
  (window as any).pebble = { world };
}
