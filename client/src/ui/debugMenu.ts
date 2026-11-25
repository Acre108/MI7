// Debug menu for the team: previews of every house, the region map and the showroom.
// It shows on the Vite dev server, or anywhere with ?debug in the URL (remembered in this
// browser until ?debug=off). Open it with the Debug button or the ` key, in the game or on
// a house preview; ?debug=menu opens it straight away.
// Previews open in a new tab and run without the server, so nothing here can change the game.

import { HOUSES } from '../../../shared/houses';
import { SETTLEMENTS } from '../../../shared/settlements';
import { h } from './dom';
import { formatClock, minuteOfDay } from '../../../shared/daytime';
import { setTimeOverride, timeOverride } from '../render/daylight';

const KEY = 'pc.debug';

export function debugEnabled(): boolean {
  const flag = new URLSearchParams(location.search).get('debug');
  try {
    if (flag === 'off') localStorage.removeItem(KEY);
    else if (flag !== null) localStorage.setItem(KEY, '1');
  } catch { /* private mode */ }
  if (flag === 'off') return false;
  if (flag !== null || (import.meta as { env?: { DEV?: boolean } }).env?.DEV) return true;
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

const link = (label: string, href: string, cls = 'debug-chip') => h('a', { class: cls, href, target: '_blank', rel: 'noopener' }, label);

let panel: HTMLElement | null = null;

/** Open the menu, or close it if it's open. It's a side panel, not a modal, so the game
 *  underneath keeps working: you can walk about with it open. */
export function toggleDebugMenu(root: HTMLElement) {
  if (panel) { panel.remove(); panel = null; return; }
  panel = h('aside', { class: 'card debug-panel', role: 'dialog', 'aria-label': 'Debug' },
    h('div', { class: 'row between' }, h('h2', null, 'Debug'),
      h('button', { class: 'btn icon-btn ghost', type: 'button', 'aria-label': 'Close', onclick: () => toggleDebugMenu(root) }, '✕')),
    menuBody());
  root.append(panel);
}

function menuBody() {
  const houses = Object.values(HOUSES).map((house) => {
    const { shape } = house;
    const rooms = (shape.areas ?? []).map((a) => a.name).join(' · ');
    const places = SETTLEMENTS.filter((s) => s.house === house.id);
    return h('section', { class: 'debug-house' },
      h('div', { class: 'row between wrap' },
        h('div', null, h('b', null, shape.name), h('small', { class: 'muted-text' }, ` ${shape.width}×${shape.depth} · ${rooms}`)),
        link('Open', `/?showroom&house=${house.id}`, 'btn small')),
      h('div', { class: 'row tight wrap' }, ...places.map((s) => link(`${s.name} · ${s.home}`, `/?showroom&house=${s.id}`))));
  });
  return h('div', { class: 'stack debug-menu' },
    h('p', { class: 'muted-text' }, 'Previews open in a new tab and don’t need the server. Q/E turns them; add &turn=1 to 3 to the address to start turned.'),
    timeOfDay(),
    h('h3', null, 'Houses'),
    ...houses,
    h('h3', null, 'Other previews'),
    h('div', { class: 'row tight wrap' },
      link('Region map', '/?settle'),
      link('Starter studio flat', '/?showroom&house=apartment'),
      link('Furniture showroom', '/?showroom'),
      link('Low-poly region map', '/?settle&style=lowpoly')));
}

/** Pin the block's clock to any hour to check a room by day, at dusk and at night.
 *  Only this browser sees it; the server clock carries on underneath. */
function timeOfDay() {
  const label = h('b', null);
  const slider = h('input', { type: 'range', min: 0, max: 1439, step: 5, 'aria-label': 'Time of day' }) as HTMLInputElement;
  const show = () => {
    const pinned = timeOverride();
    label.textContent = pinned === null ? 'Following the block' : formatClock(pinned);
    if (pinned === null) slider.value = String(Math.round(minuteOfDay(Date.now())));
  };
  slider.addEventListener('input', () => { setTimeOverride(Number(slider.value)); show(); });
  const reset = h('button', { class: 'debug-chip', type: 'button', onclick: () => { setTimeOverride(null); show(); } }, 'Follow the block');
  const jump = (name: string, minute: number) => h('button', { class: 'debug-chip', type: 'button', onclick: () => { setTimeOverride(minute); slider.value = String(minute); show(); } }, name);
  show();
  return h('section', { class: 'stack' },
    h('h3', null, 'Time of day'),
    h('div', { class: 'row between' }, label, reset),
    slider,
    h('div', { class: 'row tight wrap' }, jump('Dawn', 330), jump('Noon', 720), jump('Sunset', 1230), jump('Midnight', 0)));
}

/** Adds the Debug button and the ` shortcut. Does nothing unless debugging is on. */
export function installDebugMenu(root: HTMLElement) {
  if (!debugEnabled()) return;
  root.append(h('button', { class: 'debug-fab', type: 'button', title: 'Debug menu (`)', onclick: () => toggleDebugMenu(root) }, 'Debug'));
  // ?debug=menu opens it straight away, so a link can go right to it.
  if (new URLSearchParams(location.search).get('debug') === 'menu') toggleDebugMenu(root);
  window.addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement)?.closest('input, textarea')) return;
    if (e.key === '`') { e.preventDefault(); toggleDebugMenu(root); }
    else if (e.key === 'Escape' && panel) toggleDebugMenu(root);
  });
}
