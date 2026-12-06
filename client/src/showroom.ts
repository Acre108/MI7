// Dev showroom: open /?showroom to see every catalogue item laid out in one
// room, with no server or account needed. Handy when authoring new furniture.

import * as THREE from 'three';
import { Backdrop, backdropDebug } from './render/backdrop';
import { HOUSE_SIZES, placeMap } from '../../shared/placeMaps';
import { block, BLOCK_BAYS, BLOCK_STOREYS, onCityMap, PORT_BLOCKS, PORT_PLACE, portBlock, portIndex } from '../../shared/blockMap';
import { ELEVATION, VIEW_HEIGHT } from '../../shared/camera';
import { FURNITURE_LIST } from '../../shared/catalogue';
import { blockedTiles, checkFloor, checkWall, dims } from '../../shared/placement';
import { findPath } from '../../shared/pathfinding';
import type { PlacedItem, PlacedWallItem, RoomLayout, RoomShape, Rot } from '../../shared/types';
import { randomLook } from '../../shared/avatar';
import { DEFAULT_OUTFIT } from '../../shared/clothing';
import { starSignGarments } from '../../shared/starSignClothing';
import { starSignFurniture } from '../../shared/furniture/starSign';
import { World } from './render/world';
import { h } from './ui/dom';
import { homeDesign, HOUSES, PLOT_GARDENS } from '../../shared/houses';
import { SETTLEMENT, SETTLEMENTS } from '../../shared/settlements';
import { courtLayout, isFloorTile, PUBLIC_ADDRESS, PUBLIC_LAYOUTS, SHAPES } from '../../shared/rooms';
import { VILLAGE_STREETS } from '../../shared/village';
import { RAMP_MS, seasonAt } from '../../shared/weather';
import { BALCONY_SHAPE_ID, balconyLayout, windowsSeenFrom } from '../../shared/balcony';
import { ROOFTOP_ID } from '../../shared/rooftop';
import { backdropFor, floorOf, outlook, overlooksCourt, placeBackdrop, STARTER_PLACE, STOREY_HEIGHT, type CourtFigure } from '../../shared/backdrops';
import { CORRIDOR_SHAPE_ID, corridorLayout } from '../../shared/corridor';
import { COMMON_ROOM_SHAPE_ID, commonRoomLayout } from '../../shared/commonRoom';

function sampleBalcony(): RoomLayout {
  const it = (uid: string, def: string, x: number, z: number) => ({ uid, def, x, z, rot: 0 as const });
  return { ...balconyLayout(), items: [it('p', 'balcony-parasol', 1, 2), it('c', 'wicker-chair', 3, 2), it('f', 'monstera', 5, 0), it('s', 'potting-bench', 4, 3), it('l', 'lemon-tree', 0, 0)] };
}
import { installDebugMenu } from './ui/debugMenu';
import { unpackLayout } from '../../shared/layoutLink';

/** /?showroom&house=marrowgate (a settlement id, or a house id such as cottage): that home as a
 *  new resident finds it. &turn=1 to 3 starts the view turned, for checking each side. A
 *  balcony looks out from &place=<settlement id>&building=<n>&bay=<n> (shared/backdrops.ts). */
function showHouse(root: HTMLElement, key: string, params: URLSearchParams) {
  // &backdrop=sharp (or off) to review the scenery's geometry, as the debug menu's Backdrop does.
  const mode = params.get('backdrop');
  if (mode === 'sharp' || mode === 'off') backdropDebug.mode = mode;
  // 'starter' is the flat a new player starts in, in Pebble Court's block.
  const starter = key === 'starter';
  // A balcony previews with a few garden pieces, as an owner might set it out.
  // So do a corridor and a back-of-the-block flat (&house=home-flat-back).
  const city = SETTLEMENT.marrowgate;
  const previews: Record<string, () => RoomLayout> = { ...PUBLIC_LAYOUTS, [BALCONY_SHAPE_ID]: sampleBalcony, [CORRIDOR_SHAPE_ID]: corridorLayout,
    [HOUSES.flat.back!.shape.id]: () => ({ ...HOUSES.flat.back!.layout(), floor: city.floor, wall: city.wall }),
    // &house=common-room&place=<settlement id> shows that place's own touches.
    [COMMON_ROOM_SHAPE_ID]: () => commonRoomLayout(SETTLEMENT[new URLSearchParams(location.search).get('place') ?? '']),
    // A house's upstairs (&house=upstairs-cottage) and its garden (&house=garden-cottage&place=thistle-end).
    ...Object.fromEntries(Object.values(HOUSES).flatMap((hd) => {
      const at = SETTLEMENTS.find((p) => p.house === hd.id)!;
      return [
        ...(hd.upstairs ? [[hd.upstairs.shape.id, () => ({ ...hd.upstairs!.layout(), floor: at.floor, wall: at.wall })]] : []),
        ...(hd.garden ? [[hd.garden.id, sampleBalcony]] : []),
      ];
    })),
    // A garden filling its plot on a place's map (&house=garden-plot-townhouse&place=fernhollow).
    ...Object.fromEntries(Object.values(PLOT_GARDENS).map((s) => [s.id, sampleBalcony])) };
  // A link copied from the debug menu (ui/viewLink.ts) brings the room's own layout.
  const shared = params.get('layout') && SHAPES[key] ? unpackLayout(params.get('layout')!) : null;
  const publicLayout = shared ? () => shared : Object.hasOwn(previews, key) ? previews[key] : undefined;
  const place = starter || publicLayout ? null : SETTLEMENT[key] ?? SETTLEMENTS.find((s) => s.house === key) ?? SETTLEMENTS[0];
  const shape = place ? HOUSES[place.house].shape : publicLayout ? SHAPES[key] : HOUSES.flat.shape;
  const layout: RoomLayout = publicLayout ? publicLayout()
    : { ...HOUSES[place?.house ?? 'flat'].layout(), floor: (place ?? city).floor, wall: (place ?? city).wall };
  root.replaceChildren();
  const stage = h('div', { id: 'stage' });
  // A bar for hopping between homes and turning the view, like the debug menu's list.
  const go = (house: string) => { const p = new URLSearchParams(location.search); p.set('house', house); p.delete('turn'); location.search = p.toString(); };
  const chip = (label: string, id: string) => h('button', { class: `debug-chip${id === key || (place && id === place.id) ? ' on' : ''}`, type: 'button', onclick: () => go(id) }, label);
  const street = VILLAGE_STREETS.find(street => street.id === key ||
    street.frontages.some(building => building.id === key || shape.door.target === building.id));
  const shopFloorLink = [shape.door, ...(shape.doors ?? [])].find(door => door.to === 'upstairs' || door.to === 'downstairs');
  root.append(stage,
    h('div', { class: 'card', style: { position: 'fixed', top: '14px', left: '14px', padding: '10px 14px' } },
      h('b', null, place ? `${place.home} · ${place.name}` : publicLayout ? shape.name : 'Starter flat'),
      h('div', { class: 'muted-text' }, `${shape.name} · ${shape.width}×${shape.depth} · Q/E rotate · scroll to zoom`)),
    h('div', { class: 'card debug-switcher' },
      chip('Starter flat', 'starter'),
      chip('Courtyard', 'court'),
      chip('Roof', ROOFTOP_ID),
      chip('Balcony', BALCONY_SHAPE_ID),
      ...VILLAGE_STREETS.map(({ shape }) => chip(shape.name, shape.id)),
      shopFloorLink?.target && chip(shopFloorLink.to === 'upstairs' ? 'Upstairs' : 'Downstairs', shopFloorLink.target),
      ...(street ? street.frontages.map(building => chip(building.name, building.id)) : SETTLEMENTS.map((s) => chip(s.name, s.id)))));
  const world = new World(stage);
  // A balcony looks out from an address: &place=<settlement id>&building=<n>&bay=<n>.
  const from = params.get('place') ?? PUBLIC_ADDRESS[key]?.place ?? STARTER_PLACE;
  const bays = placeBackdrop(from).baysPerBuilding;
  // &side=back for a flat (or its balcony) on the back of the block.
  const side = params.get('side') === 'back' || key === HOUSES.flat.back!.shape.id ? { side: 'back' as const } : {};
  const floor = Number.parseInt(params.get('floor') ?? '', 10);
  const address = { place: key === HOUSES.flat.back!.shape.id ? 'marrowgate' : place?.id ?? from, building: Number.parseInt(params.get('building') ?? '0', 10) || 0, bay: (Number.parseInt(params.get('bay') ?? '1', 10) || 0) % bays, ...side, ...(floor > 0 ? { floor } : {}) };
  // A corridor's doors carry made-up names.
  const labels = shape.id === CORRIDOR_SHAPE_ID ? Object.fromEntries((shape.doors ?? []).map((d, i) => [`${d.wall}:${d.u}`, `${['Ada', 'Bo', 'Cy', 'Di', 'Ed', 'Flo', 'Gus', 'Hal'][i % 8]}'s flat`])) : {};
  // The Court's wings show a few made-up neighbours' balconies, as residents might set them out.
  const view = backdropFor(shape, { address });
  const courtRing = view?.def.enclosed || key === ROOFTOP_ID ? [[0, 1, 2], [0, 3, 3], [3, 0, 1], [1, 2, 2], [2, 1, 4], [2, 2, 2], [2, 0, 1]].map(([building, bay, floor]) => ({ building, side: 'back' as const, bay, floor, items: sampleBalcony().items })) : [];
  // &neighbours: next door either side lives there, one bay with the sample pieces and one bare,
  // as the server sends a balcony or garden in a place drawn from a row.
  const along = address.building * bays + address.bay;
  const nextDoor = (n: number, items: RoomLayout['items']) => ({ building: Math.floor(n / bays), side: address.side ?? 'street' as const, bay: ((n % bays) + bays) % bays, floor: floorOf(address), items });
  const neighbours = params.has('neighbours') && !courtRing.length && !onCityMap(address.place) ? [nextDoor(along + 1, sampleBalcony().items), nextDoor(along - 1, [])] : courtRing;
  // A back balcony over the Court (&side=back, in the starter block) looks down on it as it's
  // laid out, with a few people about: walking, standing, and one on a bench.
  const people: CourtFigure[] = [[6, 5, 0.4], [10, 3, 2.2], [12, 10, -1], [5, 9, 1.4], [9, 12, 3]]
    .map(([x, z, facing], i) => ({ id: `p${i}`, avatar: randomLook(i / 5 + 0.07), x, z, facing }));
  people.push({ id: 'sitter', avatar: randomLook(0.93), x: 5, z: 1, facing: 0, sitY: 0.42 });
  const court = view && (overlooksCourt(address) || key === ROOFTOP_ID) ? { items: courtLayout().items, people } : undefined;
  world.setRoom(shape, layout, 'a', view && { ...view, neighbours, court }, outlook(shape, address), labels);
  if (params.has('werewolf')) world.setWerewolfNotice(true);
  // The windows of the home behind, as a new resident of that place has them.
  // Pebble Court isn't a settlement: its homes are flats, on the side of the block the address says.
  const house = shape.id !== BALCONY_SHAPE_ID ? null : from === STARTER_PLACE ? HOUSES.flat : SETTLEMENT[from] && HOUSES[SETTLEMENT[from].house];
  if (house) world.setSeenWindows(windowsSeenFrom(homeDesign(house, address.side).shape));
  const turns = (Number.parseInt(params.get('turn') ?? '', 10) || 0) % 4;
  for (let i = 0; i < turns; i++) world.rotateView(1, true);
  // &zoom=0.5 to step back and see more of what's round the room.
  const zoom = Number(params.get('zoom'));
  if (zoom > 0) world.zoomBy(zoom);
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
      rainbowUntil: 0, season: seasonAt(now), hemisphere: 'north', ground: { wet: kind === 'rain' ? 1 : 0, snow: kind === 'snow' ? 1 : 0, frost: Number(params.get('frost') ?? 0), ice: Number(params.get('ice') ?? 0) }, at: now });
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

function showStarSign(root: HTMLElement, sign: string) {
  const shape: RoomShape = {
    id: 'showroom', name: 'Star Sign', width: 5, depth: 4, wallRows: 5, capacity: 1,
    walls: [{ id: 'n', x: 0, z: 0, axis: 'x', length: 5 }, { id: 'w', x: 0, z: 0, axis: 'z', length: 4 }],
    door: { wall: 'n', u: 4, x: 4, z: 0 },
  };
  const stage = h('div', { id: 'stage' });
  const select = h('select', { 'aria-label': 'Star sign' });
  const pieces = h('select', { 'aria-label': 'Wear', onchange: () => world.setLook('a', outfit()) },
    h('option', { value: 'all' }, 'Full outfit'),
    h('option', { value: 'top' }, 'Top only'),
    h('option', { value: 'hat' }, 'Hat only'),
    h('option', { value: 'bottom' }, 'Bottoms only'));
  const furniture = (outcome: string) => starSignFurniture.find(f => f.source?.type === 'persona' && f.source.outcome === outcome)!;
  for (const def of starSignFurniture) {
    if (def.source?.type !== 'persona') continue;
    const key = def.source.outcome;
    select.append(h('option', { value: key }, key[0].toUpperCase() + key.slice(1)));
  }
  select.value = Array.from(select.options).some(option => option.value === sign) ? sign : 'aries';
  const name = h('b');
  const rotate = (delta: 1 | -1) => world.rotateView(delta);
  root.replaceChildren(stage, h('div', { class: 'card stack', style: { position: 'fixed', top: '14px', left: '14px', padding: '10px 14px' } },
    name, h('div', { class: 'row tight' }, select, pieces),
    h('div', { class: 'row tight' },
      h('button', { type: 'button', onclick: () => rotate(-1) }, 'Rotate left'),
      h('button', { type: 'button', onclick: () => rotate(1) }, 'Rotate right'))));
  const world = new World(stage);
  const base = { ...randomLook(.3), ...DEFAULT_OUTFIT };
  const outfit = () => Object.assign({ ...base }, Object.fromEntries(starSignGarments
    .filter(g => g.availability.outcome === select.value && (pieces.value === 'all' || g.slot === pieces.value))
    .map(g => [g.slot, g.id])));
  const show = () => {
    const def = furniture(select.value);
    name.textContent = def.name;
    world.setRoom(shape, { floor: 'oak-planks', wall: 'buttermilk-plaster', wallItems: [],
      items: [{ uid: 'prize', def: def.id, x: 1, z: 1, rot: 0 }] });
    world.addAvatar({ userId: 'a', name: 'Model', avatar: outfit(), x: 3, z: 2, path: [], pathStart: 0, facing: 0, state: 'stand' }, 0);
  };
  select.addEventListener('change', show);
  show();
  window.addEventListener('keydown', (e) => {
    if (e.key === 'q') rotate(-1);
    if (e.key === 'e') rotate(1);
  });
  stage.addEventListener('wheel', (e) => world.zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1));
}

/** /?showroom&map=<place>: walk round a place's whole map (shared/placeMaps.ts), sharp and
 *  uncut, to review it. Drag or WASD/arrows to move, the wheel to zoom, Q/E to turn. Each house
 *  has its number over it; open its balcony or garden from the card. */
function showMap(root: HTMLElement, place: string) {
  if (onCityMap(place)) return showBlock(root, place);
  const map = placeMap(place);
  root.replaceChildren();
  if (!map) {
    root.append(h('div', { class: 'card', style: { margin: '20px', padding: '14px' } }, `${SETTLEMENT[place]?.name ?? place} doesn’t have a map yet.`));
    return;
  }
  const backdrop = new Backdrop();
  const scene = backdrop.buildWholeMap(placeBackdrop(place), map);
  const counts = Object.keys(HOUSE_SIZES).map((s) => `${map.houses.filter((hs) => hs.size === s).length} ${s}s`).join(', ');
  // House numbers over the roofs: the address index, which the balcony and garden links take.
  const tags = map.houses.map((hs) => ({ text: String(hs.index), at: new THREE.Vector3((hs.x0 + hs.x1) / 2, hs.storeys * STOREY_HEIGHT + 2.6, hs.front - (hs.facing * hs.depth) / 2) }));
  const bays = placeBackdrop(place).baysPerBuilding;
  const input = h('input', { type: 'number', min: '0', max: String(map.houses.length - 1), value: '0', style: { width: '64px' } }) as HTMLInputElement;
  const open = (room: string) => {
    const i = Math.max(0, Number(input.value) || 0);
    location.search = `?showroom&house=${room}&place=${place}&building=${Math.floor(i / bays)}&bay=${i % bays}`;
  };
  const card = h('div', { class: 'card', style: { position: 'fixed', top: '14px', left: '14px', padding: '10px 14px', maxWidth: '320px' } },
    h('b', null, `${SETTLEMENT[place]?.name ?? place} · map`),
    h('div', { class: 'muted-text' }, `${map.houses.length} houses: ${counts}`),
    h('div', { class: 'muted-text' }, 'Drag or WASD to move · wheel to zoom · Q/E to turn'),
    h('div', { style: { display: 'flex', gap: '6px', alignItems: 'center', marginTop: '8px' } }, 'House', input,
      h('button', { class: 'debug-chip', type: 'button', onclick: () => open(BALCONY_SHAPE_ID) }, 'Balcony'),
      h('button', { class: 'debug-chip', type: 'button', onclick: () => open(PLOT_GARDENS[map.houses[Math.max(0, Number(input.value) || 0)]?.size ?? 'terrace'].id) }, 'Garden')));
  // Start over the high street, in the middle of town, or where `&x=&z=&zoom=` say.
  const start = map.street ? { x: map.street.x + 24, z: map.street.z + 9 } : { x: (map.bounds.x0 + map.bounds.x1) / 2, z: (map.bounds.z0 + map.bounds.z1) / 2 };
  explore(root, backdrop, scene, start, tags, card, [input]);
}

/** /?showroom&map=pebble-court: walk round Pebble Court's block map (shared/blockMap.ts): both
 *  rows of blocks either side of the tram street, the Court as it's set out, the quay and the
 *  harbour. Each wing has its building number over it; open any flat's balcony, the Court or the
 *  Roof Terrace from the card. */
function showBlock(root: HTMLElement, place = STARTER_PLACE) {
  root.replaceChildren();
  const port = place === PORT_PLACE;
  const def = placeBackdrop(STARTER_PLACE);
  const backdrop = new Backdrop();
  const scene = backdrop.buildWholeBlock(def, { place: STARTER_PLACE, building: 0, bay: 0 }, { items: courtLayout().items, people: [] });
  const tags = [];
  // Pebble Court's buildings by their numbers; Port Schelling's, west of the Court, by theirs
  // (P0, P1…); the rest of the city with a dot.
  for (let k = -2 * Math.ceil(PORT_BLOCKS / 2) - 2; k < 12; k++) for (const w of block(k).wings) {
    const j = portIndex(k), text = k >= 0 ? String(w.building) : j < PORT_BLOCKS ? `P${4 * j + (((w.building % 4) + 4) % 4)}` : '·';
    tags.push({ text, at: new THREE.Vector3((w.x0 + w.x1) / 2, BLOCK_STOREYS * STOREY_HEIGHT + 2.6, (w.z0 + w.z1) / 2) });
  }
  const field = (value: string, max: number) => h('input', { type: 'number', min: '0', max: String(max), value, style: { width: '64px' } }) as HTMLInputElement;
  const building = field('0', 999), bay = field('1', BLOCK_BAYS - 1), floor = field('2', BLOCK_STOREYS - 1);
  const side = h('select', null, h('option', { value: 'street' }, 'street'), h('option', { value: 'back' }, 'back')) as HTMLSelectElement;
  const go = (query: string) => { location.search = `?showroom&${query}`; };
  const card = h('div', { class: 'card', style: { position: 'fixed', top: '14px', left: '14px', padding: '10px 14px', maxWidth: '360px' } },
    h('b', null, port ? 'Port Schelling · block map' : 'Pebble Court · block map'),
    h('div', { class: 'muted-text' }, port ? 'The city west of Pebble Court: buildings P0 onwards' : 'Two rows of blocks either side of the tram street; the Court is block 0’s yard'),
    h('div', { class: 'muted-text' }, 'Drag or WASD to move · wheel to zoom · Q/E to turn'),
    h('div', { style: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', marginTop: '8px' } },
      'Building', building, 'bay', bay, 'floor', floor, side,
      h('button', { class: 'debug-chip', type: 'button', onclick: () => go(`house=${BALCONY_SHAPE_ID}&place=${place}&building=${building.value}&bay=${bay.value}&floor=${floor.value}${side.value === 'back' ? '&side=back' : ''}`) }, 'Balcony')),
    h('div', { style: { display: 'flex', gap: '6px', marginTop: '6px' } },
      h('button', { class: 'debug-chip', type: 'button', onclick: () => go('house=court') }, 'The Court'),
      h('button', { class: 'debug-chip', type: 'button', onclick: () => go(`house=${ROOFTOP_ID}&building=2`) }, 'The Roof Terrace')));
  const yard = block(port ? portBlock(0) : 0).yard;
  explore(root, backdrop, scene, { x: (yard.x0 + yard.x1) / 2, z: (yard.z0 + yard.z1) / 2 }, tags, card, [building, bay, floor]);
}

/** Look round a whole map's scene from above: drag or WASD/arrows to move, the wheel to zoom,
 *  Q/E to turn, starting at `start` or where `&x=&z=&zoom=` say. Each tag is a label kept over
 *  its point. Keys typed into the card's `inputs` don't move the view. */
function explore(root: HTMLElement, backdrop: Backdrop, scene: THREE.Scene, start: { x: number; z: number }, tagList: { text: string; at: THREE.Vector3 }[], card: HTMLElement, inputs: HTMLElement[]) {
  const stage = h('div', { id: 'stage' });
  root.append(stage);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  stage.append(renderer.domElement);
  scene.background = new THREE.Color('#cfe0e6');
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2000);
  const at = new URLSearchParams(location.search), num = (k: string) => (at.has(k) && Number.isFinite(Number(at.get(k))) ? Number(at.get(k)) : null);
  const view = { x: num('x') ?? start.x, z: num('z') ?? start.z, zoom: Math.min(3, Math.max(0.08, num('zoom') ?? 0.3)), turn: 0 };
  const labels = h('div', { style: { position: 'fixed', inset: '0', pointerEvents: 'none' } });
  const tags = tagList.map(({ text, at: point }) => {
    const tag = h('div', { class: 'debug-chip', style: { position: 'fixed', transform: 'translate(-50%, -50%)', fontSize: '11px', padding: '1px 6px' } }, text);
    labels.append(tag);
    return { tag, at: point };
  });
  root.append(labels, card);
  const resize = () => renderer.setSize(innerWidth, innerHeight);
  addEventListener('resize', resize);
  resize();
  // Moving follows the screen, whichever way the view is turned.
  const az = () => Math.PI / 4 + view.turn * (Math.PI / 2);
  const move = (right: number, up: number) => {
    const a = az(), s = 1 / view.zoom;
    view.x += (Math.cos(a) * right - (Math.sin(a) * up) / Math.sin(ELEVATION)) * s;
    view.z += (-Math.sin(a) * right - (Math.cos(a) * up) / Math.sin(ELEVATION)) * s;
  };
  let drag: { x: number; y: number } | null = null;
  stage.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    const k = VIEW_HEIGHT / innerHeight;
    move(-(e.clientX - drag.x) * k, (e.clientY - drag.y) * k);
    drag = { x: e.clientX, y: e.clientY };
  });
  stage.addEventListener('wheel', (e) => { view.zoom = Math.min(3, Math.max(0.08, view.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); }, { passive: true });
  const held = new Set<string>();
  addEventListener('keydown', (e) => {
    if (inputs.includes(e.target as HTMLElement)) return;
    if (e.key === 'q' || e.key === 'Q') view.turn = (view.turn + 3) % 4;
    else if (e.key === 'e' || e.key === 'E') view.turn = (view.turn + 1) % 4;
    else held.add(e.key.toLowerCase());
  });
  addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
  const key = (k: string) => (held.has(k) ? 1 : 0);
  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const speed = 14 * dt * view.zoom;
    move((key('d') + key('arrowright') - key('a') - key('arrowleft')) * speed, (key('w') + key('arrowup') - key('s') - key('arrowdown')) * speed);
    const a = az(), aspect = innerWidth / innerHeight, half = VIEW_HEIGHT / view.zoom / 2;
    Object.assign(camera, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
    camera.updateProjectionMatrix();
    camera.position.set(view.x + Math.sin(a) * Math.cos(ELEVATION) * 500, Math.sin(ELEVATION) * 500, view.z + Math.cos(a) * Math.cos(ELEVATION) * 500);
    camera.lookAt(view.x, 0, view.z);
    backdrop.graze(dt);
    renderer.render(scene, camera);
    const show = view.zoom > 0.22;
    for (const { tag, at: point } of tags) {
      const p = point.clone().project(camera);
      const on = show && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
      tag.style.display = on ? '' : 'none';
      if (on) Object.assign(tag.style, { left: `${((p.x + 1) / 2) * innerWidth}px`, top: `${((1 - p.y) / 2) * innerHeight}px` });
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

export function startShowroom(root: HTMLElement) {
  const params = new URLSearchParams(location.search);
  const sign = params.get('sign');
  if (sign !== null) return showStarSign(root, sign);
  const home = params.get('house');
  if (home) return showHouse(root, home, params);
  const mapped = params.get('map');
  if (mapped !== null) return showMap(root, mapped || 'fernhollow');
  const theme = params.get('theme');
  const quiz = params.get('quiz');
  // &items=id,id picks pieces by id (for close review, with &zoom=1.6 and Q/E).
  const picked = params.get('items')?.split(',');
  const defs = FURNITURE_LIST.filter(d => (!theme || d.theme === theme)
    && (!picked || picked.includes(d.id))
    && (!quiz || ((d.source?.type === 'persona' || d.source?.type === 'quiz') && d.source.id === quiz)));
  const size = (quiz || picked) && defs.length <= 9 ? 8 : 14;
  const shape: RoomShape = {
    id: 'showroom', name: 'Showroom', width: size, depth: size, wallRows: 6, capacity: 1,
    walls: [{ id: 'n', x: 0, z: 0, axis: 'x', length: size }, { id: 'w', x: 0, z: 0, axis: 'z', length: size }],
    door: { wall: 'n', u: size - 2, x: size - 2, z: 0 },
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
    while (!ok && u < size) {
      const cand = { def: def.id, wall: wallId, u, v: 2 };
      ok = checkWall(shape, layout, cand).ok;
      if (ok) layout.wallItems.push({ uid: `w${n++}`, ...cand } as PlacedWallItem);
      u += ok ? def.size[0] + 1 : 1;
      if (u >= size - 1 && wallId === 'w') { wallId = 'n'; u = 0; }
    }
  }
  root.replaceChildren();
  const stage = h('div', { id: 'stage' });
  root.append(stage, h('div', { class: 'card', style: { position: 'fixed', top: '14px', left: '14px', padding: '10px 14px' } },
    h('b', null, 'Showroom'), h('div', { class: 'muted-text' }, `${layout.items.length + layout.wallItems.length} items · Q/E rotate · scroll to zoom`)));
  const world = new World(stage);
  world.setRoom(shape, layout);
  const turns = (Number.parseInt(params.get('turn') ?? '', 10) || 0) % 4;
  for (let i = 0; i < turns; i++) world.rotateView(1, true);
  if (size === 14) world.zoomBy(0.8);
  const zoom = Number(params.get('zoom'));
  if (zoom > 0) world.zoomBy(zoom);
  const chair = quiz === 'court-set' ? layout.items.find(it => FURNITURE_LIST.some(def => def.id === it.def && def.rocking)) : undefined;
  world.addAvatar({ userId: 'a', name: 'Model', avatar: randomLook(0.3), x: chair?.x ?? size / 2 - 1, z: chair?.z ?? size - 2,
    path: [], pathStart: 0, facing: chair ? 0 : 0.6, state: chair ? 'sit' : 'stand',
    sitY: chair && FURNITURE_LIST.find(def => def.id === chair.def)?.seat }, 0);
  world.addAvatar({ userId: 'b', name: 'Model', avatar: randomLook(0.71), x: size / 2 + 1, z: size - 2, path: [], pathStart: 0, facing: -0.4, state: 'dance' }, 0);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'q') world.rotateView(-1);
    if (e.key === 'e') world.rotateView(1);
  });
  stage.addEventListener('wheel', (e) => world.zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1));
  (window as any).pebble = { world };
}
