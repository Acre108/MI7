// The map of the Commons: how players get about, and where they choose (or change) home.
// In the game it opens over everything from the dock (Visit: the shared spaces and homes in
// each place; Move house: choosing a new settlement).
// New players see it after signing up; players with no settlement see it on their
// next sign-in. Resident caps are checked again on the server when they move in.

import {
  isFull, REGION_NAME, SETTLEMENT, SETTLEMENT_TIERS, SETTLEMENTS,
  type SettlementCounts, type SettlementDef, type SettlementTier,
} from '../../../shared/settlements';
import type { DirectoryEntry, UserProfile } from '../../../shared/types';
import { PUBLIC_BLURB } from '../../../shared/rooms';
import { app } from '../app';
import { net } from '../net';
import { RegionMap } from '../render/regionMap';
import { dayLook } from '../render/daylight';
import { state } from '../state';
import { btn, confirmBox, h, icon, toast } from './dom';
import { openPanel } from './panels';

const fmt = (n: number) => n.toLocaleString('en-GB');
const free = (p: SettlementDef, counts: SettlementCounts) => Math.max(0, p.max - (counts[p.id] ?? 0));

/** Where a new arrival picks up their keys. */
function keysAt(p: SettlementDef) {
  if (p.tier === 'city') return 'at the harbour office';
  if (p.tier === 'town') return 'at the town square';
  return p.kind === 'Farm' ? 'by the farmhouse door' : 'at the post office';
}

export interface SettleOptions {
  /** The player's settlement, or null for a new player choosing their first home. */
  current: string | null;
  /** After moving in (or, on the map, after moving house): the updated profile. */
  onDone: (profile: UserProfile) => void;
  turns?: number;
  /** Open over the game as the map (a close button, Escape), rather than as the whole page. */
  overlay?: boolean;
  /** 'visit' shows where to go in each place; 'move' is choosing a home. */
  mode?: 'visit' | 'move';
}

export function showSettle(root: HTMLElement, opts: SettleOptions) {
  let counts: SettlementCounts = {};
  let tier: SettlementTier = 'town';
  let selected = opts.current ?? 'fernhollow';
  let movedTo: string | null = null;
  let busy = false;
  // New players can only choose a home; settled players open on where to go.
  let mode: 'visit' | 'move' = opts.current ? opts.mode ?? 'visit' : 'move';
  let entries: DirectoryEntry[] = [];
  if (opts.current) tier = SETTLEMENT[opts.current]?.tier ?? tier;

  const stage = h('div', { class: 'settle-stage' });
  const labels = h('div', { class: 'settle-labels' });
  const tiersBox = h('div', { class: 'settle-tiers', role: 'radiogroup', 'aria-label': 'How much bustle do you want?' });
  const listTitle = h('h2');
  const listSum = h('span', { class: 'muted-text' });
  const list = h('div', { class: 'settle-list' });
  const detail = h('section', { class: 'settle-detail', 'aria-live': 'polite' });
  /** Set when a choice makes the detail's button the next step: on a short screen it can sit
   *  below the fold, so the panel scrolls it into view once drawn. */
  let revealAction = false;

  const map = new RegionMap(stage);
  // In the game the map shows the block's live season, weather and time (so the debug menu's
  // overrides apply too); a new player's map shows the real season and time.
  if (app.world?.weather) {
    const w = app.world.weather;
    map.conditions = () => ({ mix: w.mix, fx: w.fx, ground: w.ground, season: w.season, ...dayLook(Date.now() + app.serverOffset) });
  }
  for (let i = 0; i < (opts.turns ?? 0); i++) map.rotate(1);
  const pins = new Map<string, HTMLButtonElement>();
  for (const p of SETTLEMENTS) {
    const pin = h('button', { class: `settle-pin ${p.tier}`, type: 'button', onclick: () => pick(p.id) },
      icon('hex', 14), h('b', null, p.name), h('small')) as HTMLButtonElement;
    pins.set(p.id, pin);
    labels.append(pin);
  }
  map.onFrame = () => {
    for (const [id, pin] of pins) {
      const { x, y } = map.toScreen(id);
      pin.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  };

  // ---------------------------------------------------------------- map input
  const pointers = new Map<number, { x: number; y: number }>();
  let dragged = 0, pinchFrom = 0;
  const canvas = map.renderer.domElement;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragged = 0;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchFrom = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) {
      const r = canvas.getBoundingClientRect();
      canvas.style.cursor = map.pick(e.clientX - r.left, e.clientY - r.top) ? 'pointer' : 'grab';
      return;
    }
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragged += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchFrom) map.zoomBy(d / pinchFrom);
      pinchFrom = d;
    } else map.panBy(dx, dy);
  });
  const release = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchFrom = 0;
    if (dragged < 6 && e.type === 'pointerup') {
      const r = canvas.getBoundingClientRect();
      const id = map.pick(e.clientX - r.left, e.clientY - r.top);
      if (id) pick(id);
    }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); map.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.closest('input, textarea')) return;
    // Over the game, the map's keys are the map's: the room behind doesn't turn too.
    if (opts.overlay && ['q', 'Q', 'e', 'E', 'Escape'].includes(e.key)) e.stopPropagation();
    if (e.key === 'q' || e.key === 'Q') map.rotate(-1);
    if (e.key === 'e' || e.key === 'E') map.rotate(1);
    if (e.key === 'Escape' && opts.overlay) close();
  };
  window.addEventListener('keydown', onKey, true);

  const tools = h('div', { class: 'settle-tools' },
    btn(icon('rotL', 20), () => map.rotate(-1), 'icon-btn ghost', { title: 'Turn (Q)', 'aria-label': 'Turn the map left' }),
    btn(icon('rotR', 20), () => map.rotate(1), 'icon-btn ghost', { title: 'Turn (E)', 'aria-label': 'Turn the map right' }),
    btn(icon('plus', 20), () => map.zoomBy(1.3), 'icon-btn ghost', { title: 'Zoom in', 'aria-label': 'Zoom in' }),
    btn(icon('minus', 20), () => map.zoomBy(1 / 1.3), 'icon-btn ghost', { title: 'Zoom out', 'aria-label': 'Zoom out' }));

  // ---------------------------------------------------------------- panel
  function chooseTier(id: SettlementTier, focus = false) {
    tier = id;
    const places = SETTLEMENTS.filter((p) => p.tier === id);
    if (!places.some((p) => p.id === selected)) selected = (places.find((p) => !isFull(p, counts)) ?? places[0]).id;
    // With only one place to choose, its button is the next step, so bring it into view.
    revealAction = places.length === 1;
    render();
    if (focus) (tiersBox.querySelector(`[data-tier="${id}"]`) as HTMLElement | null)?.focus();
  }

  function pick(id: string) {
    selected = id;
    revealAction = true;
    tier = SETTLEMENT[id].tier;
    render();
  }

  function drawTiers() {
    tiersBox.replaceChildren(...SETTLEMENT_TIERS.map((t, i) => {
      const places = SETTLEMENTS.filter((p) => p.tier === t.id);
      const homes = places.reduce((s, p) => s + free(p, counts), 0);
      const on = t.id === tier;
      return h('button', {
        class: `settle-tier ${t.id}${on ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on), tabindex: on ? 0 : -1,
        dataset: { tier: t.id },
        onclick: () => chooseTier(t.id),
        onkeydown: (e: KeyboardEvent) => {
          const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          chooseTier(SETTLEMENT_TIERS[(i + step + SETTLEMENT_TIERS.length) % SETTLEMENT_TIERS.length].id, true);
        },
      },
      h('span', { class: 'settle-tier-ico', 'aria-hidden': 'true' }),
      h('span', { class: 'grow' }, h('strong', null, t.name), h('small', null, t.blurb)),
      h('span', { class: 'settle-tier-room' }, h('b', null, fmt(homes)), homes === 1 ? 'home free' : 'homes free'));
    }));
  }

  function drawList() {
    const places = SETTLEMENTS.filter((p) => p.tier === tier);
    listTitle.textContent = tier === 'city' ? 'The city' : tier === 'town' ? `${places.length} towns` : `${places.length} villages & farms`;
    listSum.textContent = `room for ${fmt(places.reduce((s, p) => s + p.max, 0))}`;
    list.replaceChildren(...places.map((p) => {
      const n = counts[p.id] ?? 0, full = isFull(p, counts);
      return h('button', { class: `settle-place${full ? ' full' : ''}`, type: 'button', 'aria-pressed': String(p.id === selected), onclick: () => pick(p.id) },
        h('span', null, h('b', null, p.name), ' ', h('small', null, p.kind), opts.current === p.id ? h('small', { class: 'settle-home' }, ' · your home') : null),
        h('span', { class: 'settle-count' }, full ? 'Full' : `${fmt(n)} / ${fmt(p.max)}`),
        h('span', { class: 'settle-bar', 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.min(100, (n / p.max) * 100)}%` } })));
    }));
  }

  function drawDetail() {
    const p = SETTLEMENT[selected];
    const n = counts[p.id] ?? 0, full = isFull(p, counts), left = free(p, counts);
    let action: HTMLElement;
    if (movedTo === p.id) {
      action = h('div', { class: 'stack tight' },
        h('div', { class: 'settle-confirm' },
          h('span', { class: 'settle-key', 'aria-hidden': 'true' }),
          h('p', null, h('b', null, `Welcome to ${p.name}!`), h('br'), `Your ${p.home.toLowerCase()} keys are waiting ${keysAt(p)}.`)),
        btn('Head home', () => finish(), 'primary big'));
    } else if (opts.current === p.id) {
      action = h('p', { class: 'muted-text' }, 'You live here now.');
    } else if (full) {
      action = btn(`Full · ${fmt(p.max)} of ${fmt(p.max)} residents`, () => {}, 'big', { disabled: true });
    } else if (opts.current) {
      action = h('div', { class: 'stack tight' },
        // Moving takes everything off display, so a settled player confirms first.
        btn(`Move to ${p.name}`, () => confirmBox(`Move to ${p.name}? Everything in your home goes back into your inventory, ready to unpack in your new ${p.home.toLowerCase()}.`, 'Move house', () => choose(p.id)), 'primary big', { disabled: busy }),
        h('p', { class: 'muted-text' }, 'Moving packs everything in your home into your inventory, ready to unpack in the new place.'));
    } else {
      action = btn(`Move in to ${p.name}`, () => choose(p.id), 'primary big', { disabled: busy });
    }
    detail.className = `settle-detail${full ? ' full' : ''}`;
    detail.replaceChildren(
      h('div', null, h('p', { class: 'settle-eyebrow' }, p.kind), h('h2', null, p.name)),
      h('p', null, p.blurb),
      h('div', { class: 'settle-facts' },
        h('div', null, h('span', null, 'Home'), h('b', null, p.home)),
        h('div', null, h('span', null, 'Max residents'), h('b', null, fmt(p.max))),
        h('div', null, h('span', null, 'Known for'), h('b', null, p.knownFor))),
      h('div', { class: 'stack tight' },
        h('div', { class: 'row between settle-resi' }, h('span', null, `${fmt(n)} ${n === 1 ? 'resident' : 'residents'}`),
          h('span', { class: 'settle-left' }, full ? 'No homes free' : `${fmt(left)} ${left === 1 ? 'home' : 'homes'} free`)),
        h('div', { class: 'settle-bar tall', role: 'meter', 'aria-label': 'Residents', 'aria-valuemin': '0', 'aria-valuemax': String(p.max), 'aria-valuenow': String(n) },
          h('i', { style: { width: `${Math.min(100, (n / p.max) * 100)}%` } }))),
      action);
    if (revealAction) {
      revealAction = false;
      requestAnimationFrame(() => action.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    }
  }

  function drawPins() {
    for (const [id, pin] of pins) {
      const p = SETTLEMENT[id], full = isFull(p, counts);
      if (mode === 'visit') {
        // On the map, pins say who's about and which is home.
        const n = hereNow(id);
        pin.classList.remove('dim', 'full');
        pin.classList.toggle('on', id === selected);
        pin.querySelector('small')!.textContent = opts.current === id ? (n ? `Home · ${fmt(n)} here` : 'Home') : n ? `${fmt(n)} here` : p.kind;
        pin.setAttribute('aria-label', `${p.name}, ${p.kind}, ${n} people out and about`);
        continue;
      }
      pin.classList.toggle('dim', p.tier !== tier);
      pin.classList.toggle('on', id === selected);
      pin.classList.toggle('full', full);
      pin.querySelector('small')!.textContent = full ? `Full · ${fmt(p.max)}` : `${fmt(counts[id] ?? 0)} / ${fmt(p.max)}`;
      pin.setAttribute('aria-label', `${p.name}, ${p.kind}, ${counts[id] ?? 0} of ${p.max} residents`);
    }
  }

  // ---------------------------------------------------------------- visit mode
  // Where to go: the shared spaces in the chosen place and the homes of the people who live
  // there. The map replaces the old list of rooms.
  const hereNow = (id: string) => entries.filter((e) => e.settlement === id).reduce((n, e) => n + e.occupants, 0);

  async function go(roomId: string) {
    if (await app.goTo(roomId)) close();
  }

  function drawVisitList() {
    listTitle.textContent = 'Places';
    listSum.textContent = `${fmt(entries.reduce((n, e) => n + e.occupants, 0))} out and about`;
    list.replaceChildren(...SETTLEMENTS.map((p) => {
      const n = hereNow(p.id);
      return h('button', { class: 'settle-place', type: 'button', 'aria-pressed': String(p.id === selected), onclick: () => pick(p.id) },
        h('span', null, h('b', null, p.name), ' ', h('small', null, p.kind), opts.current === p.id ? h('small', { class: 'settle-home' }, ' · your home') : null),
        h('span', { class: 'settle-count' }, n ? `${fmt(n)} here` : 'Quiet'));
    }));
  }

  function drawVisitDetail() {
    const p = SETTLEMENT[selected];
    const inPlace = entries.filter((e) => e.settlement === p.id);
    const shared = inPlace.filter((e) => !e.ownerId);
    const homes = inPlace.filter((e) => e.ownerId)
      .sort((a, b) => Number(b.ownerId === state.you) - Number(a.ownerId === state.you) || Number(b.isFriend) - Number(a.isFriend)
        || b.occupants - a.occupants || Number(b.ownerOnline) - Number(a.ownerOnline) || a.ownerName.localeCompare(b.ownerName));
    const row = (e: DirectoryEntry) => {
      const here = state.room?.id === e.roomId, mine = e.ownerId === state.you;
      return h('div', { class: 'list-row' },
        h('div', { class: 'grow' },
          h('div', { class: 'row tight' }, h('b', null, e.name), e.isFriend ? h('span', { class: 'chip small friend' }, 'Friend') : null),
          h('small', { class: 'muted-text' }, e.ownerId
            ? `${mine ? 'Your home' : `${e.ownerName}${e.ownerOnline ? ' · home' : ''}`} · ${e.access === 'open' ? 'Open' : e.access === 'friends' ? 'Friends only' : 'Locked'}`
            : PUBLIC_BLURB[e.roomId] ?? 'A shared space · everyone welcome')),
        h('span', { class: `occ ${e.occupants ? 'busy' : ''}`, title: 'People inside' }, icon('users', 16), String(e.occupants)),
        here ? h('span', { class: 'chip small' }, 'Here')
          : btn(e.ownerId ? 'Visit' : 'Go', () => go(e.roomId), 'small primary', { disabled: e.access === 'locked' && !mine }));
    };
    const myHome = opts.current === p.id && state.profile ? state.profile.apartmentId : null;
    detail.className = 'settle-detail';
    const parts: HTMLElement[] = [h('div', null, h('p', { class: 'settle-eyebrow' }, p.kind), h('h2', null, p.name))];
    const gathering = entries.filter((e) => !e.ownerId && e.occupants > Number(e.roomId === state.room?.id))
      .sort((a, b) => b.occupants - a.occupants || Number(b.settlement === p.id) - Number(a.settlement === p.id))[0];
    const canLeaveNote = (e: DirectoryEntry) => e.ownerId && e.ownerId !== state.you && !state.blocked.has(e.ownerId) && e.canVisit !== false
      && (e.access === 'open' || e.access === 'friends' && e.isFriend);
    const neighbour = [...homes, ...entries].find(canLeaveNote);
    if (gathering) {
      const here = state.room?.id === gathering.roomId;
      parts.push(h('div', { class: 'stack tight' }, h('h3', null, 'Where people are'),
        h('p', null, `${gathering.occupants} ${gathering.occupants === 1 ? 'person' : 'people'} in ${gathering.name}${gathering.settlement ? ` · ${SETTLEMENT[gathering.settlement]?.name ?? ''}` : ''}`),
        here ? h('small', { class: 'muted-text' }, 'You’re here') : btn(`Go to ${gathering.name}`, () => go(gathering.roomId), 'primary')));
    } else if (neighbour) {
      parts.push(h('div', { class: 'stack tight' }, h('p', { class: 'muted-text' }, 'It’s quiet in the shared spaces. Leave a hello for a neighbour.'),
        btn(`Leave ${neighbour.ownerName} a note`, async () => {
          if (state.room?.id !== neighbour.roomId && !(await app.goTo(neighbour.roomId))) return;
          if (closed) return;
          close();
          openPanel('guestbook');
        }, 'ghost')));
    }
    if (myHome && state.room?.id !== myHome) parts.push(btn([icon('home', 18), 'Go home'], () => go(myHome), 'primary'));
    if (shared.length) parts.push(h('div', { class: 'stack tight' }, h('h3', null, 'Places to go'), ...shared.map(row)));
    parts.push(h('div', { class: 'stack tight' }, h('h3', null, `Homes (${homes.length})`),
      ...(homes.length ? homes.slice(0, 40).map(row) : [h('p', { class: 'muted-text' }, 'Nobody has moved in yet.')]),
      homes.length > 40 ? h('p', { class: 'muted-text' }, `And ${homes.length - 40} more.`) : null));
    if (opts.current !== p.id) parts.push(btn(`Move house to ${p.name}…`, () => { mode = 'move'; render(); }, 'ghost'));
    detail.replaceChildren(...parts);
  }

  const modeTabs = h('div', { class: 'tabs big settle-modes' });
  function drawModes() {
    modeTabs.style.display = opts.current ? '' : 'none';
    modeTabs.replaceChildren(...(['visit', 'move'] as const).map((m) => h('button', {
      class: `tab ${mode === m ? 'on' : ''}`, type: 'button', onclick: () => { mode = m; render(); },
    }, m === 'visit' ? 'Visit' : 'Move house')));
    heading.textContent = mode === 'visit' ? 'Where to?' : opts.current ? 'Move somewhere new?' : 'Where will you put down roots?';
    tiersBox.style.display = mode === 'move' ? '' : 'none';
    tagline.style.display = mode === 'move' ? '' : 'none';
    // Visiting, the chosen place's spaces and homes come first; moving, the list of places does.
    if (mode === 'visit') placesSection.before(detail); else placesSection.after(detail);
  }

  function render() {
    drawModes();
    if (mode === 'visit') { drawVisitList(); drawVisitDetail(); } else { drawTiers(); drawList(); drawDetail(); }
    drawPins();
    map.select(selected);
  }

  // ---------------------------------------------------------------- server
  async function refresh() {
    try {
      counts = await net.request('settle.list', {});
      // Settled players also get where everyone is, for the map's places to go.
      if (opts.current) entries = await net.request('room.directory', {});
      if (!closed) render();
    } catch { /* keep the last numbers */ }
  }

  async function choose(id: string) {
    if (busy) return;
    busy = true; drawDetail();
    try {
      const res = await net.request('settle.choose', { id });
      counts = res.counts;
      state.setProfile(res.profile);
      movedTo = id;
      revealAction = true;
    } catch (e) {
      toast((e as Error).message, 'warn');
      await refresh();
    } finally {
      busy = false;
      render();
    }
  }

  /** Tear the page down: the map, the timer and the keys. */
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    window.removeEventListener('keydown', onKey, true);
    map.dispose();
    if (opts.overlay) screen.remove();
  }

  function finish() {
    close();
    opts.onDone(state.profile!);
  }

  const timer = setInterval(refresh, 15000);

  const heading = h('h1');
  const placesSection = h('section', { class: 'settle-places' }, h('div', { class: 'row between' }, listTitle, listSum), list);
  const tagline = h('p', { class: 'tagline' }, `${REGION_NAME} has one busy harbour city, two towns and a scatter of villages and farms. Every place has room for a set number of residents.`);
  const screen = h('div', { class: `settle${opts.overlay ? ' settle-overlay' : ''}`, role: opts.overlay ? 'dialog' : undefined, 'aria-label': opts.overlay ? 'Map' : undefined },
    h('div', { class: 'settle-map' }, stage, labels,
      h('div', { class: 'settle-chip' }, h('b', null, REGION_NAME), h('small', null, 'Drag to look around · Q and E turn the map')),
      tools),
    h('aside', { class: 'settle-panel card' },
      h('div', { class: 'row between' },
        h('div', { class: 'logo' }, h('span', { class: 'logo-pebble' }), h('span', { class: 'muted-text' }, 'Pebble Court')),
        opts.overlay ? btn(icon('close', 18), () => close(), 'icon-btn ghost', { 'aria-label': 'Close the map', title: 'Close (Esc)' }) : null),
      heading,
      modeTabs,
      tagline,
      tiersBox,
      placesSection,
      detail));
  // In the game the map opens over everything; for a new player it is the whole page.
  if (opts.overlay) root.append(screen); else root.replaceChildren(screen);
  render();
  refresh();
}
