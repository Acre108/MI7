import '@fontsource/fraunces/600.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/nunito/700.css';
import './desk.css';
import { flatAt, flats, officers, people, type Tile } from '../../../shared/duty/site';
import { advance, canEscort, deploy, dispatch, escort, handover, leadResident, nearbyResident, newShift, shiftTime,
  interview, openSideAccess, requestAmbulance, sampleWater, startCase, startingPlayer, walkPlayerTo, type Shift } from '../../../shared/duty/shift';
import { agreeLeave, fileReport, findings, newCampaign, nextWatch, type Campaign } from '../../../shared/duty/campaign';
import { h } from '../ui/dom';
import { SiteView } from './view';

const saveKey = 'mi7.braken.grey-water.1';
const campaignKey = 'mi7.duty.campaign.1';
function load(): Shift {
  try {
    const saved = JSON.parse(localStorage.getItem(saveKey) ?? 'null') as Shift | null;
    if (saved?.version === 1 && ['briefing', 'field', 'contained', 'relief'].includes(saved.phase) &&
        saved.crew.length === 2 && saved.residents.length === 2 && saved.water.length === 2) {
      saved.player ??= startingPlayer();
      if ([saved.player, ...saved.crew, ...saved.residents].every(p => Number.isFinite(p.x) && Number.isFinite(p.z) && Array.isArray(p.path))) return saved;
    }
  } catch { /* First shift or unreadable storage. */ }
  return newShift();
}
function save() {
  try { localStorage.setItem(campaignKey, JSON.stringify(campaign)); } catch { /* Private mode can play in memory. */ }
}
const button = (label: string, act: () => void, cls = '') =>
  h('button', { type: 'button', class: cls, onclick: () => { act(); refresh(); save(); } }, label);
const small = (label: string) => h('span', { class: 'eyebrow' }, label);
function loadCampaign(): Campaign {
  try {
    const saved = JSON.parse(localStorage.getItem(campaignKey) ?? 'null') as Campaign | null;
    if (saved?.version === 1 && saved.shift?.player && Array.isArray(saved.reports)) return saved;
  } catch { /* Fall back to the induction save. */ }
  const shift = load();
  if (shift.phase === 'briefing' && shift.elapsed === 0) startCase(shift);
  return newCampaign(shift);
}
let campaign = loadCampaign();
let shift = campaign.shift;
let radio: number | null = null;
let menu: 'closed' | 'pause' | 'relief' = 'closed';
const keys = new Set<string>();
const playing = () => shift.phase === 'field' && menu === 'closed' && !document.hidden;
const stage = h('div', { class: 'stage', 'aria-label': 'Braken Court game view' });
const clock = h('time');
const locationName = h('span');
const objective = h('p', { class: 'objective' });
const panel = h('section', { class: 'card' });
const crew = h('nav', { class: 'crew', 'aria-label': 'Team radio' });
const orders = h('section', { class: 'orders', 'aria-label': 'Radio orders' });
const local = button('', () => { if (playing()) leadResident(shift); }, 'local-action');
const sample = button('Read damp probe', () => sampleWater(shift));
const probe = button('Leave logging probe', () => sampleWater(shift, true));
const witness = button('Take statement', () => interview(shift));
const ambulance = button('Request ambulance', () => requestAmbulance(shift));
const access = button('Open ambulance access', () => openSideAccess(shift));
const fieldActions = h('div', { class: 'field-actions' }, sample, probe, witness, ambulance, access);
const transmission = h('div', { class: 'transmission', role: 'status' });
const help = h('span', { class: 'keys' }, 'WASD / arrows to walk · Click ground to move · Q / E to turn');
const assist = h('div', { class: 'assist' }, local, fieldActions, transmission, help);
const camera = h('div', { class: 'camera', 'aria-label': 'View controls' });
const pause = button('Pause', () => togglePause());
const heading = h('header', { class: 'title' }, small('Duty Officer'), h('h1', null, 'Braken Court'), h('div', {class: 'meta'}, locationName, clock), objective);
const bottom = h('footer', null, assist, h('div', {class:'command-dock'}, orders, crew));
document.getElementById('app')!.replaceChildren(stage, heading, h('div', { class: 'tools' }, camera, pause), panel, bottom);
let view: SiteView | undefined;
try {
  view = new SiteView(stage, tile => playing() && walkPlayerTo(shift, tile));
} catch (error) {
  console.error('Site renderer unavailable', error);
  stage.classList.add('unavailable');
  stage.textContent = '3D view unavailable. The team radio is available on this device.';
}
for (const [label, title, run] of [
  ['↶', 'Rotate left (Q)', () => view?.rotate(-1)], ['↷', 'Rotate right (E)', () => view?.rotate(1)],
  ['−', 'Zoom out', () => view?.zoom(.85)], ['+', 'Zoom in', () => view?.zoom(1.18)],
] as const) {
  const b = button(label, run);
  b.title = title;
  b.setAttribute('aria-label', title);
  camera.append(b);
}
function togglePause() {
  if (shift.phase !== 'field') return;
  menu = menu === 'closed' ? 'pause' : 'closed';
  keys.clear();
  radio = null;
}
function select(id: number) {
  if (playing() && id !== shift.unavailable) radio = radio === id ? null : id;
}
function crewStatus(id: number) {
  const o = shift.crew[id];
  if (o.escort !== null) return 'Escorting ' + people[o.escort].split(' ')[0];
  const where = flats[o.target] ?? 'desk';
  return (o.path.length ? 'Walking to ' : 'At ') + where;
}
const crewButtons = officers.map((name, i) => {
  const b = button('', () => select(i), 'crew-button');
  const detail = h('span', { class: 'crew-status' });
  b.append(h('kbd', null, String(i + 1)), h('span', null, h('strong', null, name.split(' ')[0]), detail));
  crew.append(b);
  return { b, detail };
});
function renderOrders() {
  orders.replaceChildren();
  if (radio === null) return;
  const id = radio, o = shift.crew[id];
  const send = (target: number) => { dispatch(shift, id, target); radio = null; };
  const destinations = flats.map((name, i) => {
    const b = button(name, () => send(i));
    b.disabled = shift.residents[i].safe || o.target === i || o.escort !== null;
    return b;
  });
  const bring = button('Escort to desk', () => { escort(shift, id); radio = null; });
  bring.disabled = !canEscort(shift, id);
  const recall = button('Recall', () => send(-1));
  recall.disabled = o.target < 0 || o.escort !== null;
  orders.append(small(officers[id] + ' · radio'), h('div', { class: 'choices' }, ...destinations, bring, recall));
}
function renderCard() {
  if (campaign.office) {
    const report = campaign.reports.at(-1)!;
    panel.replaceChildren(small('District office · 08:00'), h('h2', null, 'Morning debrief'),
      h('p', null, report.finding + '. ' + report.safe + ' residents accounted for, ' + report.transported + ' transported.'),
      ...campaign.reports.map((entry, i) => h('details', null, h('summary', null, 'Watch ' + (i + 1) + ' · ' + (entry.open ? 'Open case' : 'Case closed')),
        h('p', null, entry.finding + ' · Peak ' + entry.peak + ' mm'),
        h('ol', null, entry.observations.map(reading => h('li', null, reading.at + ' · ' + flats[reading.flat] + ' · ' + reading.mm + ' mm · ' + reading.source))),
        h('ol', null, entry.statements?.map(statement => h('li', null, statement.at + ' · ' + people[statement.resident] + ' · ' + statement.text)) ?? []),
        h('ol', null, entry.radio.map(line => h('li', null, line))))),
      h('p', null, 'Next watch rota'),
      ...officers.map((name, i) => button(name + (campaign.requestedLeave === i ? ' · Leave agreed (undo)' : ' · Agree leave'), () => agreeLeave(campaign, i))),
      button(campaign.pending ? 'Brief for Braken Court follow-up' : 'Brief for another Braken Court watch', () => {
        nextWatch(campaign, Boolean(campaign.pending)); shift = campaign.shift; radio = null; menu = 'closed'; keys.clear();
      }, 'primary'));
  } else if (shift.phase === 'briefing') {
    panel.replaceChildren(small('Housing referral · BC–03'), h('h2', null, 'The Grey Water'),
      h('p', null, 'June and Paul are alone in their flats. Water rises around a lone occupant. Bring both residents back to the duty desk.'),
      button('Take the shift', () => deploy(shift), 'primary'),
      ...(campaign.watch === 1 ? [button('Play short induction', () => { campaign = newCampaign(); shift = campaign.shift; deploy(shift); })] : []));
  } else if (shift.phase !== 'field') {
    panel.replaceChildren(small('Shift report'), h('h2', null, shift.phase === 'contained' ? 'Court secured' : 'Relief took over'),
      h('p', null, shift.residents.filter(r => r.safe).length + ' of 2 residents at the desk. Peak water level ' + Math.round(shift.peak * 1000) + ' mm.'),
      ...(shift.caseRecord ? findings.filter((_, i) => i !== 0 ? i !== 2 || shift.phase === 'contained' : Boolean(shift.caseRecord?.observations.length))
        .map(finding => button('Sign · ' + finding, () => fileReport(campaign, finding), 'primary')) :
        [button('Return to briefing', () => { campaign = newCampaign(); shift = campaign.shift; startCase(shift); radio = null; menu = 'closed'; keys.clear(); }, 'primary')]));
  } else if (menu === 'relief') {
    panel.replaceChildren(small('Duty desk'), h('h2', null, 'Call for relief?'), h('p', null, 'The relief team will take over and close this shift.'),
      button('Continue shift', () => menu = 'closed', 'primary'), button('Hand over now', () => { handover(shift); menu = 'closed'; }));
  } else if (menu === 'pause') {
    panel.replaceChildren(small('Duty desk'), h('h2', null, 'Shift paused'),
      h('p', null, 'Walk with WASD, the arrow keys, or tap the ground. Approach a resident to lead them back. Select Mara or Idris to give an order.'),
      h('details', null, h('summary', null, 'Radio log'), h('ol', null, shift.log.map(line => h('li', null, line)))),
      button('Resume shift', togglePause, 'primary'), button('Request relief', () => menu = 'relief'));
  }
}
let previousCard = '', previousOrders = '', lastNotice = '';
function refresh() {
  const field = shift.phase === 'field';
  const active = field && menu === 'closed';
  const room = flatAt(shift.player.x, shift.player.z);
  const count = shift.residents.filter(r => r.safe).length;
  clock.textContent = campaign.office ? '08:00' : shiftTime(shift);
  locationName.textContent = campaign.office ? 'District office' : shift.phase === 'briefing' ? 'West courtyard' : flats[room] ?? 'Ground floor';
  objective.hidden = !field;
  objective.textContent = shift.player.escort !== null ? 'Lead ' + people[shift.player.escort].split(' ')[0] + ' to the duty desk' :
    count === 2 ? 'Clear the flats and let the water drain' : 'Bring residents to the desk · ' + count + '/2';
  if (field && room >= 0) locationName.textContent += ' · ' + Math.round(shift.water[room] * 1000) + ' mm';
  pause.hidden = !field;
  pause.textContent = menu === 'closed' ? 'Pause' : 'Resume';
  bottom.hidden = !active;
  orders.hidden = !active || radio === null;
  panel.hidden = active;
  const card = [shift.phase, menu, campaign.office, campaign.watch, campaign.requestedLeave].join('/');
  if (card !== previousCard) { previousCard = card; renderCard(); }
  const orderState = JSON.stringify([radio, shift.crew.map(o => [o.target, o.escort, !!o.path.length]), shift.residents.map(r => r.safe), shift.player.escort]);
  if (orderState !== previousOrders) { previousOrders = orderState; renderOrders(); }
  crewButtons.forEach(({b, detail}, i) => {
    b.disabled = i === shift.unavailable;
    detail.textContent = b.disabled ? 'On leave' : crewStatus(i);
    b.setAttribute('aria-expanded', String(radio === i));
  });
  const near = nearbyResident(shift);
  const record = shift.caseRecord;
  fieldActions.hidden = !active || !record;
  sample.hidden = room < 0;
  probe.hidden = room < 0 || !!record?.probe;
  witness.hidden = near < 0 || !!record?.statements?.some(statement => statement.resident === near);
  ambulance.hidden = near < 0 || !!record?.ambulance || shift.water[near] < .25;
  access.hidden = !record?.ambulance || record.sideAccess;
  local.hidden = near < 0 || !active;
  if (near >= 0) local.textContent = 'Lead ' + people[near].split(' ')[0] + ' to desk  [F]';
  const msg = shift.log[0] ?? '';
  if (msg !== lastNotice) { lastNotice = msg; transmission.textContent = msg.slice(7); }
}
const moveKeys = ['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'];
window.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (playing() && moveKeys.includes(key)) { e.preventDefault(); keys.add(key); return; }
  if (e.repeat) return;
  if (key === 'escape' && shift.phase === 'field') {
    if (radio !== null) radio = null; else togglePause();
  } else if (playing()) {
    if (key === '1' || key === '2') select(Number(key) - 1);
    else if (key === 'f') leadResident(shift);
    else if (key === 'q' || key === 'e') view?.rotate(key === 'q' ? -1 : 1);
    else return;
  } else return;
  e.preventDefault(); refresh(); save();
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
let previous = performance.now(), nextRefresh = 0, lastSave = 0;
function frame(now: number) {
  const dt = Math.min((now - previous) / 1000, 1);
  previous = now;
  if (playing()) {
    const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
    const right = held('d','arrowright') - held('a','arrowleft'), down = held('s','arrowdown') - held('w','arrowup');
    const direction: Tile = view?.groundDirection(right, down) ?? [right, down];
    for (let left = dt; left > 0 && shift.phase === 'field'; left -= .05) advance(shift, Math.min(left, .05), direction);
  }
  view?.update(shift, dt, campaign.office);
  if (now >= nextRefresh) { refresh(); nextRefresh = now + 100; }
  if (now - lastSave > 1000) { save(); lastSave = now; }
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => { keys.clear(); previous = performance.now(); save(); });
window.addEventListener('pagehide', save);
refresh();
requestAnimationFrame(frame);
