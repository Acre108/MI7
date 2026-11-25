// The clock in the top-right corner: a small face whose hands follow the block's time of
// day, the time in words, and the part of the day. Click it to switch between 12 and 24
// hour time (remembered in this browser). Hover for when the sun next rises or sets.

import { DAY_PART_LABEL, dayPart, daylight, DUSK, formatClock, msUntil, SUNRISE, SUNSET, DAWN } from '../../../shared/daytime';
import { app } from '../app';
import { gameMinute } from '../render/daylight';
import { h, icon } from './dom';

const KEY = 'pc.clock24';
const SVG = 'http://www.w3.org/2000/svg';

const svg = (tag: string, attrs: Record<string, string | number>) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

const realMinutes = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60000));
  return m === 1 ? 'a minute' : `${m} minutes`;
};

export function buildClock(): HTMLElement {
  let h24 = false;
  try { h24 = localStorage.getItem(KEY) === '1'; } catch { /* private mode */ }

  // The face: twelve ticks, an hour hand and a minute hand.
  const face = svg('svg', { viewBox: '0 0 40 40', width: 34, height: 34, class: 'clock-face', 'aria-hidden': 'true' });
  face.append(svg('circle', { cx: 20, cy: 20, r: 18, class: 'clock-rim' }));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, r0 = i % 3 === 0 ? 12.5 : 14;
    face.append(svg('line', { x1: 20 + Math.sin(a) * r0, y1: 20 - Math.cos(a) * r0, x2: 20 + Math.sin(a) * 15.5, y2: 20 - Math.cos(a) * 15.5, class: 'clock-tick' }));
  }
  const hourHand = svg('line', { x1: 20, y1: 21.5, x2: 20, y2: 11, class: 'clock-hand hour' });
  const minuteHand = svg('line', { x1: 20, y1: 22, x2: 20, y2: 6.5, class: 'clock-hand minute' });
  face.append(hourHand, minuteHand, svg('circle', { cx: 20, cy: 20, r: 1.8, class: 'clock-pin' }));

  const time = h('span', { class: 'clock-time' });
  const part = h('span', { class: 'clock-part' });
  const partIcon = h('span', { class: 'clock-icon' });
  const card = h('button', {
    class: 'card clock-card', type: 'button',
    onclick: () => {
      h24 = !h24;
      try { localStorage.setItem(KEY, h24 ? '1' : '0'); } catch { /* private mode */ }
      refresh();
    },
  }, face, h('span', { class: 'clock-text' }, time, h('span', { class: 'clock-sub' }, partIcon, part)));

  let lastIcon = '';
  const refresh = () => {
    const now = Date.now() + app.serverOffset;
    const minute = gameMinute(now);
    hourHand.setAttribute('transform', `rotate(${((minute / 60) % 12) * 30} 20 20)`);
    minuteHand.setAttribute('transform', `rotate(${(minute % 60) * 6} 20 20)`);
    const label = formatClock(minute, h24);
    if (time.textContent !== label) time.textContent = label;
    const p = dayPart(minute);
    if (part.textContent !== DAY_PART_LABEL[p]) part.textContent = DAY_PART_LABEL[p];
    const night = daylight(minute) < 0.5;
    card.classList.toggle('night', night);
    const ic = night ? 'moon' : 'sun';
    if (ic !== lastIcon) { partIcon.replaceChildren(icon(ic, 12)); lastIcon = ic; }
    // The next change of light, in real minutes, since that's what a player waits through.
    const next = p === 'night' ? ['Dawn', DAWN] : p === 'dawn' ? ['Sunrise', SUNRISE] : p === 'evening' ? ['Nightfall', DUSK] : ['Sunset', SUNSET];
    card.title = `${next[0]} in ${realMinutes(msUntil(next[1] as number, minute))} · click for ${h24 ? '12' : '24'}-hour time`;
    card.setAttribute('aria-label', `Time on the block: ${label}, ${DAY_PART_LABEL[p].toLowerCase()}`);
  };
  refresh();
  // A game minute lasts a couple of real seconds, so once a second keeps the hands smooth enough.
  setInterval(refresh, 1000);
  return card;
}
