// Choosing where to live: a 3D map of the Commons beside a panel of places.
// New players see it after signing up; players with no settlement see it on their
// next sign-in. Resident caps are checked again on the server when they move in.

import {
  isFull, REGION_NAME, SETTLEMENT, SETTLEMENT_TIERS, SETTLEMENTS,
  type SettlementCounts, type SettlementDef, type SettlementTier,
} from '../../../shared/settlements';
import type { UserProfile } from '../../../shared/types';
import { net } from '../net';
import { RegionMap } from '../render/regionMap';
import { state } from '../state';
import { btn, h, icon, toast } from './dom';

const fmt = (n: number) => n.toLocaleString('en-GB');
const free = (p: SettlementDef, counts: SettlementCounts) => Math.max(0, p.max - (counts[p.id] ?? 0));

/** Where a new arrival picks up their keys. */
function keysAt(p: SettlementDef) {
  if (p.tier === 'city') return 'at the harbour office';
  if (p.tier === 'town') return 'at the town square';
  return p.kind === 'Farm' ? 'by the farmhouse door' : 'at the post office';
}

export function showSettle(root: HTMLElement, opts: { current: string | null; onDone: (profile: UserProfile) => void; turns?: number }) {
  let counts: SettlementCounts = {};
  let tier: SettlementTier = 'town';
  let selected = opts.current ?? 'fernhollow';
  let movedTo: string | null = null;
  let busy = false;
  if (opts.current) tier = SETTLEMENT[opts.current]?.tier ?? tier;

  const stage = h('div', { class: 'settle-stage' });
  const labels = h('div', { class: 'settle-labels' });
  const tiersBox = h('div', { class: 'settle-tiers', role: 'radiogroup', 'aria-label': 'How much bustle do you want?' });
  const listTitle = h('h2');
  const listSum = h('span', { class: 'muted-text' });
  const list = h('div', { class: 'settle-list' });
  const detail = h('section', { class: 'settle-detail', 'aria-live': 'polite' });

  const map = new RegionMap(stage);
  for (let i = 0; i < (opts.turns ?? 0); i++) map.rotate(1);
  const pins = new Map<string, HTMLButtonElement>();
  for (const p of SETTLEMENTS) {
    const pin = h('button', { class: `settle-pin ${p.tier}`, type: 'button', onclick: () => pick(p.id) },
      h('b', null, p.name), h('small')) as HTMLButtonElement;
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
    if (e.key === 'q' || e.key === 'Q') map.rotate(-1);
    if (e.key === 'e' || e.key === 'E') map.rotate(1);
  };
  window.addEventListener('keydown', onKey);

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
    render();
    if (focus) (tiersBox.querySelector(`[data-tier="${id}"]`) as HTMLElement | null)?.focus();
  }

  function pick(id: string) {
    selected = id;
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
        btn(`Move to ${p.name}`, () => choose(p.id), 'primary big', { disabled: busy }),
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
  }

  function drawPins() {
    for (const [id, pin] of pins) {
      const p = SETTLEMENT[id], full = isFull(p, counts);
      pin.classList.toggle('dim', p.tier !== tier);
      pin.classList.toggle('on', id === selected);
      pin.classList.toggle('full', full);
      pin.querySelector('small')!.textContent = full ? `Full · ${fmt(p.max)}` : `${fmt(counts[id] ?? 0)} / ${fmt(p.max)}`;
      pin.setAttribute('aria-label', `${p.name}, ${p.kind}, ${counts[id] ?? 0} of ${p.max} residents`);
    }
  }

  function render() {
    drawTiers(); drawList(); drawDetail(); drawPins();
    map.select(selected);
  }

  // ---------------------------------------------------------------- server
  async function refresh() {
    try { counts = await net.request('settle.list', {}); render(); } catch { /* keep the last numbers */ }
  }

  async function choose(id: string) {
    if (busy) return;
    busy = true; drawDetail();
    try {
      const res = await net.request('settle.choose', { id });
      counts = res.counts;
      state.setProfile(res.profile);
      movedTo = id;
    } catch (e) {
      toast((e as Error).message, 'warn');
      await refresh();
    } finally {
      busy = false;
      render();
    }
  }

  function finish() {
    clearInterval(timer);
    window.removeEventListener('keydown', onKey);
    map.dispose();
    opts.onDone(state.profile!);
  }

  const timer = setInterval(refresh, 15000);

  const screen = h('div', { class: 'settle' },
    h('div', { class: 'settle-map' }, stage, labels,
      h('div', { class: 'settle-chip' }, h('b', null, REGION_NAME), h('small', null, 'Drag to look around · Q and E turn the map')),
      tools),
    h('aside', { class: 'settle-panel card' },
      h('div', { class: 'logo' }, h('span', { class: 'logo-pebble' }), h('span', { class: 'muted-text' }, 'Pebble Court')),
      h('h1', null, opts.current ? 'Move somewhere new?' : 'Where will you put down roots?'),
      h('p', { class: 'tagline' }, `${REGION_NAME} has one busy harbour city, two towns and a scatter of villages and farms. Every place has room for a set number of residents.`),
      tiersBox,
      h('section', { class: 'settle-places' }, h('div', { class: 'row between' }, listTitle, listSum), list),
      detail));
  root.replaceChildren(screen);
  render();
  refresh();
}
