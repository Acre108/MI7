// Walking through a door to the next room: out from a home onto its balcony or into its
// corridor, and back in. Where each door leads comes with the room (state.links).
//
// 1. Walk to the tile in front of the door, if not there already.
// 2. The door swings open and you step into the doorway.
// 3. The room you're leaving is frozen in place as a picture laid over the stage.
// 4. The next room loads underneath, with the camera close on the door you've come through.
// 5. A doorway-shaped opening grows out of that door, cutting the old picture away to show
//    the room beyond, while the camera draws back. Going out, the old room brightens a
//    little as it goes, like stepping into daylight.

import { PANEL, type Link } from '../../../shared/links';
import { WALK_SPEED } from '../../../shared/protocol';
import type { Doorway } from '../../../shared/types';
import { app } from '../app';
import { sfx } from '../audio';
import { net } from '../net';
import { state } from '../state';
import { toast } from './dom';
import { openMap } from './hud';
import { openWhereTo } from './whereTo';

const REVEAL_MS = 1100;
let busy = false;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => boolean, ms: number): Promise<boolean> {
  for (const end = performance.now() + ms; performance.now() < end;) {
    if (ok()) return true;
    await wait(50);
  }
  return ok();
}

/** The door in this room that leads to `to`, if walking through one is how you get there. */
export function doorTo(to: string): Doorway | null {
  return state.links.find((l) => l.to === to && to !== PANEL)?.door ?? null;
}

/** The link through the door at `wall`/`u` in this room, if it leads anywhere. */
export function doorAt(wall: string, u: number): Link | null {
  return state.links.find((l) => l.door?.wall === wall && l.door.u === u) ?? null;
}

export function buildingEntrance(item: string): Link | undefined {
  return state.links.find(link => link.door?.facade?.item === item);
}

/** Use a door: walk through it to its room, or up to it to open the "where to?" panel. A
 *  locked door stays shut. */
export async function useLink(link: Link) {
  if (link.locked) { toast(`${link.label} is locked`, 'warn'); return; }
  if (link.to !== PANEL) return walkThrough(link.to);
  if (busy || !app.world || !link.door) return;
  busy = true;
  try {
    const door = link.door;
    const from = state.room?.id;
    if (!(await approach(door)) || state.room?.id !== from) return;
    if (door.threshold) {
      openWhereTo('out', openMap);
      return;
    }
    // The lift's doors open while you choose, and close again if you stay.
    sfx.door();
    app.world.openDoor(door);
    openWhereTo(link.kind === 'lift' ? 'lift' : 'out', openMap, () => app.world?.openDoor(door, false));
  } finally {
    busy = false;
  }
}

/** Walk to the tile in front of a door, if not there already. False if we never got there. */
async function approach(door: Doorway): Promise<boolean> {
  const world = app.world!;
  const me = state.you;
  const room = state.room?.id;
  const tile: [number, number] = [door.x, door.z];
  if (world.avatarAt(me, tile)) return true;
  try { await net.request('move', { x: door.x, z: door.z, sit: false }); }
  catch (e) { toast((e as Error).message, 'warn'); return false; }
  // The way there might be long, or someone might send us elsewhere: give up if so.
  const shape = state.shape;
  const timeout = shape?.followPlayer ? Math.max(15000, (shape.width + shape.depth) * 1000 / WALK_SPEED + 1000) : 15000;
  await until(() => state.room?.id !== room || world.avatarAt(me, tile), timeout);
  return state.room?.id === room && world.avatarAt(me, tile);
}

/** Walk through this room's door to `to`. Falls back to plain going there if there's no door. */
export async function walkThrough(to: string) {
  const world = app.world;
  const door = doorTo(to);
  if (!world || !door) { await app.goTo(to); return; }
  if (busy) return;
  busy = true;
  try {
    const me = state.you;
    const from = state.room?.id;
    if (!from || !(await approach(door)) || state.room?.id !== from) return;
    const current = doorAt(door.wall, door.u);
    if (current?.kind === 'flat' && current.locked) { toast(`${current.label} is locked`, 'warn'); return; }
    sfx.door();
    world.openDoor(door);
    world.stepThrough(me, door);
    await wait(380);

    const leaving = state.shape?.outdoor ? 'in' : 'out';
    if (state.room?.id !== from) return;
    const cover = freeze(world.renderer.domElement.parentElement!, world.snapshot());
    if (!(await app.goTo(to, { from, wall: door.wall, u: door.u }))) {
      cover.remove();
      if (state.room?.id === from) {
        world.openDoor(door, false);
        world.stepBack(me, door);
      }
      return;
    }
    // In the new room: the door we came through is its way back.
    const back = state.links.find((l) => l.to === from)?.door ?? null;
    if (back) {
      world.arriveThrough(back);
      world.openDoor(back);
      setTimeout(() => world.openDoor(back, false), REVEAL_MS + 300);
    }
    await reveal(cover, () => (back ? world.doorScreen(back) : null), leaving === 'out');
  } finally {
    busy = false;
  }
}

/** Lay a still of the room being left over the stage, with its sky behind it. */
function freeze(stage: HTMLElement, still: HTMLCanvasElement): HTMLElement {
  const rect = stage.getBoundingClientRect();
  const cover = document.createElement('div');
  cover.className = 'door-cover';
  const sky = getComputedStyle(stage);
  const page = getComputedStyle(document.body);
  const plain = sky.backgroundImage === 'none' && /rgba\(0, 0, 0, 0\)|transparent/.test(sky.backgroundColor);
  cover.style.background = plain ? page.background : sky.background;
  Object.assign(cover.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  still.style.width = '100%'; still.style.height = '100%';
  cover.append(still);
  stage.after(cover); // under the HUD, over the room
  return cover;
}

/** Grow a doorway-shaped opening out of the door, cutting the still away, then remove it. */
function reveal(cover: HTMLElement, door: () => { x: number; y: number } | null, outside: boolean): Promise<void> {
  const rect = cover.getBoundingClientRect();
  const reach = Math.hypot(rect.width, rect.height) * 1.25;
  const start = performance.now();
  return new Promise((done) => {
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / REVEAL_MS);
      // Slow to open at first, so the doorway reads before it sweeps away the old room.
      const k = t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2;
      const at = door() ?? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      const x = at.x - rect.left, y = at.y - rect.top;
      // Taller than wide, like a doorway, rounding out as it grows.
      const ry = 18 + reach * k, rx = ry * (0.55 + 0.45 * k);
      const mask = `radial-gradient(ellipse ${rx}px ${ry}px at ${x}px ${y}px, transparent 82%, #000 100%)`;
      cover.style.maskImage = mask;
      cover.style.webkitMaskImage = mask;
      if (outside) cover.style.filter = `brightness(${1 + 0.35 * k})`;
      if (t < 1) requestAnimationFrame(step);
      else { cover.remove(); done(); }
    };
    requestAnimationFrame(step);
  });
}
