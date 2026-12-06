import '@fontsource/fraunces/600.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/nunito/700.css';
import './desk.css';
import { flats, officers, people } from '../../../shared/duty/site';
import { advance, canEscort, deploy, dispatch, escort, handover, newShift, shiftTime, type Shift } from '../../../shared/duty/shift';
import { h } from '../ui/dom';
import { SiteView } from './view';

const saveKey = 'mi7.braken.grey-water.1';
function load(): Shift {
  try {
    const saved = JSON.parse(localStorage.getItem(saveKey) ?? 'null') as Shift | null;
    if (saved?.version === 1 && ['briefing', 'field', 'contained', 'relief'].includes(saved.phase) &&
        saved.crew.length === 2 && saved.residents.length === 2 && saved.water.length === 2 &&
        [...saved.crew, ...saved.residents].every(p => Number.isFinite(p.x) && Number.isFinite(p.z) && Array.isArray(p.path))) return saved;
  } catch { /* A missing or unreadable shift starts at the briefing. */ }
  return newShift();
}
let shift = load(), selected = 0, paused = false, confirming = false;
const button = (text: string, action: () => void, cls = '') =>
  h('button', { class: cls, type: 'button', onclick: () => { action(); refresh(); save(); } }, text);
const small = (t: string) => h('span', { class: 'small' }, t);
const clock = h('time');
const status = h('span', { class: 'status' });
const panel = h('aside', { class: 'panel' });
const entries = h('ol', { class: 'entries', 'aria-label': 'Radio transmissions' });
const stage = h('div', { class: 'stage', 'aria-label': 'Overhead site view' });
const caption = h('strong');
const tags = flats.map((name, i) => button(name, () => order(i), 'room-tag'));
const mapTitle = h('h2');
const mapInfo = h('div', { class: 'map-info' });
const root = document.getElementById('app')!;
root.replaceChildren(
  h('header', { class: 'mast' },
    h('div', { class: 'wordmark' }, h('span', { class: 'emblem', 'aria-hidden': 'true' }, '✳'), 'Duty Officer'),
    h('div', { class: 'watch' }, status, clock)),
  h('main', null,
    h('div', { class: 'heading' }, small('Municipal incident service  /  Field operations'),
      h('h1', null, 'Braken Court'), h('p', null, 'Sheltered housing', h('span', { class: 'sep' }, '/'), 'Evening watch')),
    h('div', { class: 'workbench' }, h('section', { class: 'map-card' },
      h('div', { class: 'map-head' }, mapTitle, small('N ↑')),
      h('div', { class: 'map-wrap' }, stage, ...tags),
      h('div', { class: 'map-foot' }, caption, mapInfo)), panel),
    h('section', { class: 'radio' }, h('h2', null, 'Radio log'), entries)));
let view: SiteView | undefined;
try { view = new SiteView(stage, tags, target => { order(target); refresh(); save(); }); }
catch (error) {
  // Dispatch, readings and the radio remain available on devices without WebGL.
  console.error('Site renderer unavailable', error);
  stage.classList.add('no-render');
  stage.textContent = '3D view unavailable on this device. Use the radio desk to direct the shift.';
  tags.forEach(t => t.hidden = true);
}
let panelKey = '', lastLog = '', lastSave = 0;
function save() {
  try { localStorage.setItem(saveKey, JSON.stringify(shift)); } catch { /* Private mode can play in memory. */ }
}
function order(target: number) {
  if (!paused && !confirming && !shift.residents[target]?.safe) dispatch(shift, selected, target);
}
function crewStatus(id: number) {
  const o = shift.crew[id], where = flats[o.target] ?? 'duty desk';
  if (o.escort !== null) return 'Escorting ' + people[o.escort];
  if (o.path.length) return 'Walking to ' + where;
  return o.target < 0 ? 'At the duty desk' : 'Holding at ' + where;
}
function narrative(title: string, body: string) {
  return [h('h2', null, title), h('p', null, body)];
}
function renderPanel() {
  if (shift.phase === 'briefing') {
    panel.replaceChildren(small('Referral  /  BC–03'), ...narrative('The Grey Water',
      '“We’ve turned off the mains. Water is still coming through the walls. June isn’t answering her door.”'),
      h('div', { class: 'attribution' }, 'Housing officer, 18:12'),
      h('div', { class: 'brief-note' }, small('Field note'), h('p', null, 'Grey Water rises around a lone occupant. Send someone into each flat, then escort both residents to the duty desk.')),
      button('Take the shift', () => deploy(shift), 'primary'));
    return;
  }
  if (shift.phase !== 'field') {
    const safe = shift.residents.filter(r => r.safe).length;
    panel.replaceChildren(small('Shift report'), ...narrative(shift.phase === 'contained' ? 'Court secured' : 'Relief took over',
      shift.phase === 'contained' ? 'Both residents are at the duty desk and the water is subsiding. Housing has the floor.' :
      'The relief team has your readings and the last known positions of both residents.'),
      h('dl', { class: 'report' }, h('dt', null, 'Residents at desk'), h('dd', null, safe + ' / 2'),
        h('dt', null, 'Peak water level'), h('dd', null, Math.round(shift.peak * 1000) + ' mm')),
      button('Play another shift', () => { shift = newShift(); selected = 0; paused = false; confirming = false; }, 'primary'));
    return;
  }
  if (confirming) {
    panel.replaceChildren(small('Duty desk'), ...narrative('Call the relief team?', 'The team will take over the remaining checks and close this shift.'),
      button('Continue the shift', () => confirming = false, 'primary'), button('Hand over now', () => { confirming = false; handover(shift); }));
    return;
  }
  if (paused) {
    panel.replaceChildren(small('Duty desk'), ...narrative('Shift paused', 'Your team will continue from their present positions.'), button('Resume shift', () => paused = false, 'primary'));
    return;
  }
  const o = shift.crew[selected];
  const orders = flats.map((name, i) => {
    const b = button(name, () => order(i));
    b.disabled = o.escort !== null || o.target === i || shift.residents[i].safe;
    return b;
  });
  const recall = button('Recall to desk', () => order(-1));
  recall.disabled = o.escort !== null || o.target < 0;
  const evac = button(canEscort(shift, selected) ? 'Escort ' + people[o.target].split(' ')[0] + ' to desk' : 'Escort to desk', () => escort(shift, selected), 'primary');
  evac.disabled = !canEscort(shift, selected);
  panel.replaceChildren(small('Dispatch'), h('h2', null, 'Welfare checks'),
    h('p', null, shift.residents.every(r => r.safe) ? 'Both residents are safe. Keep the flats empty until the damp probes fall to 250 mm.' :
      'Choose an officer and a flat. Once they arrive, order an escort back to the desk.'),
    h('div', { class: 'crew' }, officers.map((name, i) => {
      const b = button('', () => selected = i, 'crew-row');
      b.setAttribute('aria-pressed', String(selected === i));
      b.append(h('span', { class: 'initials' }, name.split(' ').map(s => s[0]).join('')),
        h('span', null, h('strong', null, name), h('span', { class: 'detail' }, crewStatus(i))));
      return b;
    })), h('div', { class: 'orders' }, orders), evac, recall,
    h('div', { class: 'utilities' }, button('Pause', () => paused = true), button('Request relief', () => confirming = true)));
}
function refresh() {
  const field = shift.phase !== 'briefing';
  const active = shift.phase === 'field' && !paused && !confirming;
  clock.textContent = shiftTime(shift);
  status.textContent = !field ? 'On call' : active ? 'On duty' : shift.phase === 'field' ? 'Paused' : 'Filed';
  mapTitle.textContent = field ? 'Ground floor' : 'Courtyard';
  caption.textContent = field ? 'Damp probes' : 'Site approach';
  mapInfo.textContent = field ? flats.map((flat, i) => flat + ' · ' + Math.round(shift.water[i] * 1000) + ' mm').join('     /     ') : 'Steady rain  ·  West entrance';
  const key = JSON.stringify([shift.phase, selected, paused, confirming, shift.crew.map((o,i) => [crewStatus(i), canEscort(shift, i)]), shift.residents.map(r => r.safe)]);
  if (key !== panelKey) { renderPanel(); panelKey = key; }
  tags.forEach((tag, i) => {
    tag.disabled = !active || shift.crew[selected].escort !== null || shift.residents[i].safe;
    tag.title = 'Dispatch ' + officers[selected] + ' to ' + flats[i];
  });
  const log = shift.log.join('\n');
  if (log !== lastLog || !entries.children.length) {
    const lines = shift.log.length ? shift.log : ['18:12  Housing requested attendance at Braken Court.'];
    entries.replaceChildren(...lines.map(line => h('li', null, h('time', null, line.slice(0, 5)), line.slice(7))));
    lastLog = log;
  }
}
let previous = performance.now(), nextRefresh = 0;
function frame(now: number) {
  const dt = Math.min((now - previous) / 1000, 1);
  previous = now;
  if (!document.hidden && !paused && !confirming) {
    let left = dt;
    while (shift.phase === 'field' && left > 0) {
      const step = Math.min(left, .05);
      advance(shift, step);
      left -= step;
    }
  }
  view?.update(shift, dt, selected);
  if (now >= nextRefresh) { refresh(); nextRefresh = now + 100; }
  if (now - lastSave > 1000) { save(); lastSave = now; }
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => { previous = performance.now(); save(); });
window.addEventListener('pagehide', save);
refresh();
requestAnimationFrame(frame);
