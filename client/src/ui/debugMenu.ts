// Debug menu for the team: previews of every house, the region map and the showroom, plus
// this browser's time of day, season, weather and temperature.
// It shows on the Vite dev server, or anywhere with ?debug in the URL (remembered in this
// browser until ?debug=off). Open it with the Debug button or the ` key, in the game or on
// a house preview; ?debug=menu opens it straight away.
// Previews run without the server. Acre can also open the in-game location editor.

import { HOUSES } from '../../../shared/houses';
import { SETTLEMENTS } from '../../../shared/settlements';
import { placeMap } from '../../../shared/placeMaps';
import { app } from '../app';
import { net } from '../net';
import { h, NO_AUTOFILL, toast } from './dom';
import { formatClock, minuteOfDay } from '../../../shared/daytime';
import { setTimeOverride, timeOverride } from '../render/daylight';
import { live, weatherDebug } from '../render/weatherDebug';
import { backdropDebug } from '../render/backdrop';
import { SEASON_LABEL, SEASONS } from '../../../shared/seasons';
import { viewLink } from './viewLink';
import { FREEZE, seasonAt, WEATHER_KINDS, WEATHER_LABEL, type GroundState, type Season } from '../../../shared/weather';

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
export function toggleDebugMenu(root: HTMLElement, inGame = false) {
  if (panel) { panel.remove(); panel = null; return; }
  panel = h('aside', { class: 'card debug-panel', role: 'dialog', 'aria-label': 'Debug' },
    h('div', { class: 'row between' }, h('h2', null, 'Debug'),
      h('button', { class: 'btn icon-btn ghost', type: 'button', 'aria-label': 'Close', onclick: () => toggleDebugMenu(root, inGame) }, '✕')),
    menuBody(inGame ? locationEditor(() => toggleDebugMenu(root, inGame)) : null));
  root.append(panel);
}

function locationEditor(close: () => void) {
  const section = h('section', { class: 'debug-house stack', hidden: true });
  void net.request('debug.locations', {}).then(locations => {
    if (!locations) return;
    const search = h('input', { ...NO_AUTOFILL, type: 'search', placeholder: 'Find a location', 'aria-label': 'Find a location' });
    const list = h('div', { class: 'stack debug-locations' });
    const draw = () => {
      const query = search.value.trim().toLowerCase();
      const matches = locations.filter(room => `${room.name} ${room.place}`.toLowerCase().includes(query))
        .sort((a, b) => a.place.localeCompare(b.place) || a.name.localeCompare(b.name));
      list.replaceChildren(...matches.map(room => h('button', { class: 'debug-chip', type: 'button', onclick: async () => {
        if (await app.goTo(room.id, undefined, true) && section.isConnected) close();
      } }, room.name, room.place ? ` · ${room.place}` : '')));
      if (!matches.length) list.textContent = 'No matching locations';
    };
    search.addEventListener('input', draw);
    draw();
    section.append(h('h3', null, 'Edit a location'), search, list);
    section.hidden = false;
  }).catch(error => {
    if (section.isConnected) toast((error as Error).message, 'warn');
  });
  return section;
}

function menuBody(editor: HTMLElement | null) {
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
  // A button for each place that has a map (shared/placeMaps.ts), to walk round it.
  const mapped = SETTLEMENTS.filter((s) => placeMap(s.id));
  return h('div', { class: 'stack debug-menu' },
    editor,
    thisView(),
    mapped.length ? h('div', { class: 'row tight wrap' },
      ...mapped.map((s) => link(mapped.length > 1 ? `Show map · ${s.name}` : 'Show map', `/?showroom&map=${s.id}`, 'btn small'))) : null,
    h('p', { class: 'muted-text' }, 'Previews open in a new tab and don’t need the server. Q/E turns them; add &turn=1 to 3 to the address to start turned.'),
    timeOfDay(),
    seasonSection(),
    weatherSection(),
    temperatureSection(),
    backdropSection(),
    h('h3', null, 'Houses'),
    ...houses,
    h('h3', null, 'Other previews'),
    h('div', { class: 'row tight wrap' },
      link('Region map', '/?settle'),
      link('Starter flat', '/?showroom&house=starter'),
      link('Furniture showroom', '/?showroom'),
      link('Low-poly region map', '/?settle&style=lowpoly')));
}

/** Copy a link that opens what's on screen in the showroom: this room as it's set out, from
 *  this side, at this hour, season and weather. Paste it with a bug report. */
function thisView() {
  const copy = h('button', { class: 'btn small', type: 'button', onclick: async () => {
    const url = viewLink();
    if (!url) { toast('There’s no room on screen to link to.'); return; }
    try { await navigator.clipboard.writeText(url); toast('Link copied. It opens this view in the showroom.'); }
    catch { window.prompt('Copy this link:', url); }
  } }, 'Copy a link to this view');
  return h('section', { class: 'stack' }, h('h3', null, 'This view'),
    h('p', { class: 'muted-text' }, 'For a bug report: the link opens this room, set out as it is, from this side, at this time and in this weather.'), copy);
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

// ---------------------------------------------------------------- season, weather, temperature
// Like the time of day, these change only this browser's view; the server's calendar and
// forecast carry on underneath. Each section shows what's on screen now, refreshed twice
// a second while the menu is open.

const chip = (label: string, on: boolean, onclick: () => void) =>
  h('button', { class: `debug-chip${on ? ' on' : ''}`, type: 'button', onclick }, label);

/** Refresh `fn` twice a second until `el` leaves the page. */
function keepFresh(el: HTMLElement, fn: () => void) {
  fn();
  const timer = setInterval(() => { if (!el.isConnected) clearInterval(timer); else fn(); }, 500);
}

const MID_SEASON: Record<Season, [number, number]> = { spring: [3, 15], summer: [6, 15], autumn: [9, 15], winter: [0, 15] };

/** Pin the season to any day (its look, and how cold it runs), or follow the calendar. */
function seasonSection() {
  const readout = h('b', null);
  const chips = h('div', { class: 'row tight wrap' });
  const date = h('input', { type: 'date', 'aria-label': 'Preview a date' }) as HTMLInputElement;
  const pin = (ms: number | null) => { weatherDebug.seasonDate = ms; draw(); };
  date.addEventListener('change', () => { if (date.value) pin(Date.parse(`${date.value}T12:00:00Z`)); });
  const draw = () => {
    const year = new Date().getUTCFullYear();
    const pinned = weatherDebug.seasonDate;
    chips.replaceChildren(
      chip('Follow the calendar', pinned === null, () => pin(null)),
      ...SEASONS.map((s) => chip(SEASON_LABEL[s], pinned !== null && seasonAt(pinned) === s, () => pin(Date.UTC(year, MID_SEASON[s][0], MID_SEASON[s][1], 12)))));
    if (pinned !== null) date.value = new Date(pinned).toISOString().slice(0, 10);
  };
  draw();
  const section = h('section', { class: 'stack' }, h('h3', null, 'Season'), h('div', { class: 'row between' }, readout, date), chips);
  keepFresh(section, () => {
    const parts = (Object.entries(live.season) as [Season, number][]).sort((a, b) => b[1] - a[1])
      .map(([s, w]) => (w > 0.995 ? SEASON_LABEL[s] : `${SEASON_LABEL[s]} ${Math.round(w * 100)}%`));
    readout.textContent = `${parts.join(' · ') || '…'}${weatherDebug.seasonDate === null ? '' : ' (pinned)'}`;
  });
  return section;
}

/** Show any weather on this screen, or follow the forecast. */
function weatherSection() {
  const readout = h('b', null);
  const chips = h('div', { class: 'row tight wrap' });
  const draw = () => chips.replaceChildren(
    chip('Follow the forecast', weatherDebug.kind === null, () => { weatherDebug.kind = null; draw(); }),
    ...WEATHER_KINDS.map((k) => chip(WEATHER_LABEL[k], weatherDebug.kind === k, () => { weatherDebug.kind = k; draw(); })));
  draw();
  const section = h('section', { class: 'stack' }, h('h3', null, 'Weather'), readout, chips);
  keepFresh(section, () => { readout.textContent = `${WEATHER_LABEL[live.kind]}${weatherDebug.kind ? ' (pinned)' : ''}`; });
  return section;
}

/** How cold it is (0 mild – 1 bitter), with a slider to pin it, and buttons that push the
 *  ground straight to frost, ice or snow rather than waiting for it to build. */
function temperatureSection() {
  const readout = h('b', null);
  const ground = h('small', { class: 'muted-text' });
  const slider = h('input', { type: 'range', min: 0, max: 1, step: 0.01, 'aria-label': 'How cold' }) as HTMLInputElement;
  slider.addEventListener('input', () => { weatherDebug.cold = Number(slider.value); });
  const word = (c: number) => c >= FREEZE.ice.forms ? 'Freezing: ponds ice over' : c >= FREEZE.frost.forms ? 'Frosty' : c > 0.42 ? 'Chilly' : c > 0 ? 'Cool' : 'Mild';
  // Presses add up until the next frame applies them, so two quick presses both count.
  const set = (g: Partial<GroundState>) => { weatherDebug.ground = { ...weatherDebug.ground, ...g }; };
  const section = h('section', { class: 'stack' },
    h('h3', null, 'Temperature'),
    h('div', { class: 'row between' }, readout,
      h('button', { class: 'debug-chip', type: 'button', onclick: () => { weatherDebug.cold = null; } }, 'Work it out')),
    slider, ground,
    h('div', { class: 'row tight wrap' },
      chip('Frost now', false, () => set({ frost: 1 })),
      chip('Freeze ponds', false, () => set({ ice: 1 })),
      chip('Settle snow', false, () => set({ snow: 1 })),
      chip('Soak', false, () => set({ wet: 1 })),
      chip('Clear ground', false, () => set({ wet: 0, snow: 0, frost: 0, ice: 0 }))));
  keepFresh(section, () => {
    readout.textContent = `${live.cold.toFixed(2)} · ${word(live.cold)}${weatherDebug.cold === null ? '' : ' (pinned)'}`;
    if (weatherDebug.cold === null && document.activeElement !== slider) slider.value = String(live.cold);
    const g = live.ground, pct = (v: number) => `${Math.round(v * 100)}%`;
    ground.textContent = `Ground: wet ${pct(g.wet)} · snow ${pct(g.snow)} · frost ${pct(g.frost)} · ice ${pct(g.ice)}. Ground changes build up over minutes; the buttons skip ahead.`;
  });
  return section;
}

/** Adds the Debug button and the ` shortcut. Does nothing unless debugging is on. */
export function installDebugMenu(root: HTMLElement, inGame = false) {
  if (!debugEnabled()) return;
  root.append(h('button', { class: 'debug-fab', type: 'button', title: 'Debug menu (`)', onclick: () => toggleDebugMenu(root, inGame) }, 'Debug'));
  // ?debug=menu opens it straight away, so a link can go right to it.
  if (new URLSearchParams(location.search).get('debug') === 'menu') toggleDebugMenu(root, inGame);
  window.addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement)?.closest('input, textarea')) return;
    if (e.key === '`') { e.preventDefault(); toggleDebugMenu(root, inGame); }
    else if (e.key === 'Escape' && panel) toggleDebugMenu(root, inGame);
  });
}

/** The scenery round a balcony: blurred as players see it, sharp to check its geometry, or
 *  off. Links open balconies in each place, at two addresses each. */
function backdropSection() {
  const chips = h('div', { class: 'row tight wrap' });
  const modes: [typeof backdropDebug.mode, string][] = [['blurred', 'Blurred'], ['sharp', 'Sharp'], ['off', 'Off']];
  const draw = () => chips.replaceChildren(...modes.map(([m, label]) => chip(label, backdropDebug.mode === m, () => { backdropDebug.mode = m; draw(); })));
  draw();
  const links = h('div', { class: 'row tight wrap' }, ...SETTLEMENTS.flatMap((s) => [
    link(`${s.name}`, `/?showroom&house=balcony&place=${s.id}`),
    link(`${s.name}, another address`, `/?showroom&house=balcony&place=${s.id}&building=3&bay=0`),
  ]));
  return h('section', { class: 'stack' }, h('h3', null, 'Backdrop'), chips, links);
}
