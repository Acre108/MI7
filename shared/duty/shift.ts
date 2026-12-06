import { findPath } from '../pathfinding';
import { isFloorTile, wallBetween } from '../rooms';
import { deskTile, flatAt, flats, obstacles, officers, people, residentTile, safeTile, site, visitTile, type Tile } from './site';

export type Walker = { x: number; z: number; path: Tile[] };
type Officer = Walker & { target: number; escort: number | null };
type Resident = Walker & { safe: boolean };
export type Observation = { at: string; flat: number; mm: number; source: 'Handheld probe' | 'Logging probe' };
type Ambulance = { resident: number; arrives: number; assessed: boolean; departed: boolean; delayed?: boolean };
export type CaseRecord = {
  observations: Observation[];
  statements?: { at: string; resident: number; text: string }[];
  probe: { flat: number; next: number } | null;
  highWater: number[];
  sideAccess: boolean;
  ambulance: Ambulance | null;
};
type Player = Walker & { escort: number | null };
export type Shift = {
  version: 1; phase: 'briefing' | 'field' | 'contained' | 'relief'; elapsed: number;
  player: Player; crew: Officer[]; residents: Resident[]; water: number[]; peak: number; log: string[];
  caseRecord?: CaseRecord;
  unavailable?: number;
};
const at = ([x, z]: Tile): Walker => ({ x, z, path: [] });
export const startingPlayer = (): Player => ({ ...at([1, 1]), escort: null });
export function newShift(): Shift {
  return {
    version: 1, phase: 'briefing', elapsed: 0, peak: 0.36, water: [0.36, 0.2], log: [],
    player: startingPlayer(), crew: officers.map((_, i) => ({ ...at(deskTile(i)), target: -1, escort: null })),
    residents: people.map((_, i) => ({ ...at(residentTile(i)), safe: false })),
  };
}
export function shiftTime(s: Shift) {
  const m = 18 * 60 + 12 + Math.floor(s.elapsed / 3);
  return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}
function note(s: Shift, text: string) {
  s.log.unshift(shiftTime(s) + '  ' + text);
  s.log.length = Math.min(30, s.log.length);
}
export function deploy(s: Shift) {
  if (s.phase !== 'briefing') return;
  s.phase = 'field';
  note(s, 'Team at the duty desk. Both residents are still in their flats.');
}
export function startCase(s: Shift) {
  s.caseRecord = { observations: [], probe: null, highWater: [...s.water], sideAccess: false, ambulance: null };
}
function recordWater(s: Shift, flat: number, source: Observation['source']) {
  s.caseRecord?.observations.push({ at: shiftTime(s), flat, mm: Math.round(s.water[flat] * 1000), source });
}
export function sampleWater(s: Shift, placeProbe = false) {
  const flat = flatAt(s.player.x, s.player.z), record = s.caseRecord;
  if (s.phase !== 'field' || !record || flat < 0) return;
  if (placeProbe) {
    if (record.probe) return;
    record.probe = { flat, next: s.elapsed + 4 };
  }
  recordWater(s, flat, placeProbe ? 'Logging probe' : 'Handheld probe');
  note(s, flats[flat] + ' · ' + Math.round(s.water[flat] * 1000) + ' mm' + (placeProbe ? ' · Logging probe left on site.' : ' · Handheld reading.'));
}
export function interview(s: Shift) {
  const resident = nearbyResident(s), record = s.caseRecord;
  if (resident < 0 || !record) return;
  const statements = record.statements ??= [];
  if (statements.some(entry => entry.resident === resident)) return;
  const text = resident === 0 ? 'The water dropped when someone came in. I thought it was the pipes.' :
    'I heard the laundry running before I saw the damp by the door.';
  statements.push({ at: shiftTime(s), resident, text });
  note(s, people[resident] + ' · ' + text);
}
export function requestAmbulance(s: Shift) {
  const record = s.caseRecord, resident = nearbyResident(s);
  if (!record || record.ambulance || resident < 0 || s.water[resident] < .25) return;
  record.ambulance = { resident, arrives: s.elapsed + 6, assessed: false, departed: false };
  note(s, 'Ambulance requested for ' + people[resident] + ' at ' + flats[resident] + '.');
}
export function openSideAccess(s: Shift) {
  const record = s.caseRecord;
  if (s.phase !== 'field' || !record || record.sideAccess) return;
  record.sideAccess = true;
  note(s, 'Housing opened the ambulance side entrance.');
}
function updateCase(s: Shift) {
  const record = s.caseRecord;
  if (!record) return;
  s.water.forEach((water, i) => record.highWater[i] = Math.max(record.highWater[i], water));
  const probe = record.probe;
  if (probe && s.elapsed >= probe.next) {
    recordWater(s, probe.flat, 'Logging probe');
    probe.next += 4;
  }
  const ambulance = record.ambulance;
  if (!ambulance || ambulance.departed || s.elapsed < ambulance.arrives) return;
  if (!record.sideAccess) {
    if (!ambulance.delayed) note(s, 'Ambulance held at the entrance. Ask Housing to open side access.');
    ambulance.delayed = true;
    return;
  }
  const id = ambulance.resident, resident = s.residents[id];
  if (!ambulance.assessed) {
    if (!resident.safe) return;
    ambulance.assessed = true;
    ambulance.arrives = s.elapsed + 3;
    note(s, 'Ambulance crew assessed ' + people[id] + ' and accepted handover.');
  } else {
    ambulance.departed = true;
    note(s, people[id] + ' departed for further care.');
  }
}
// Reverse to the nearest tile centre before taking a new route mid-step.
function route(w: Walker, to: Tile) {
  const start: Tile = [Math.round(w.x), Math.round(w.z)];
  const path = findPath(site, obstacles, start, to);
  if (!path) return false;
  w.path = w.x === start[0] && w.z === start[1] ? path : [start, ...path];
  return true;
}
export function walkPlayerTo(s: Shift, tile: Tile) {
  return s.phase === 'field' && route(s.player, tile);
}

// Check both sides of the officer's footprint. Sliding along a blocked axis lets
// the player steer down the narrow corridor and through single-tile doorways.
function canMove(x: number, z: number, nx: number, nz: number) {
  for (const dx of [-.16, .16]) for (const dz of [-.16, .16]) {
    const tx = Math.round(nx + dx), tz = Math.round(nz + dz);
    if (!isFloorTile(site, tx, tz) || obstacles.has(tx + ',' + tz) ||
        wallBetween(site, Math.round(x + dx), Math.round(z + dz), tx, tz)) return false;
  }
  return true;
}
function movePlayer(p: Player, input: Tile, dt: number) {
  const speed = p.escort === null ? 3.4 : 2;
  const magnitude = Math.hypot(...input);
  if (!magnitude) { walk(p, dt * speed); return; }
  p.path = [];
  const x = p.x + input[0] / magnitude * dt * speed;
  const z = p.z + input[1] / magnitude * dt * speed;
  if (canMove(p.x, p.z, x, p.z)) p.x = x;
  if (canMove(p.x, p.z, p.x, z)) p.z = z;
}
export function nearbyResident(s: Shift) {
  if (s.phase !== 'field' || s.player.escort !== null) return -1;
  return s.residents.findIndex((r, i) => !r.safe && !s.crew.some(o => o.escort === i) &&
    flatAt(s.player.x, s.player.z) === i && Math.hypot(r.x - s.player.x, r.z - s.player.z) <= 1.4);
}
export function leadResident(s: Shift) {
  const id = nearbyResident(s);
  if (id < 0) return;
  s.player.escort = id;
  note(s, people[id] + ' is following you to the duty desk.');
}
function followPlayer(s: Shift, dt: number) {
  const id = s.player.escort;
  if (id === null) return;
  const resident = s.residents[id];
  const goal: Tile = [Math.round(s.player.x), Math.round(s.player.z)];
  const tail = resident.path.at(-1) ?? [Math.round(resident.x), Math.round(resident.z)];
  if (tail[0] !== goal[0] || tail[1] !== goal[1]) {
    // Replan from the next waypoint so a moving leader never pulls a follower
    // backwards to a previous tile or across a partition.
    const next = resident.path[0] ?? [Math.round(resident.x), Math.round(resident.z)];
    const rest = findPath(site, obstacles, next, goal);
    if (rest) resident.path = [next, ...rest];
  }
  if (Math.hypot(resident.x - s.player.x, resident.z - s.player.z) > .65 || resident.path.length > 1) walk(resident, dt * 2.4);
  if (flatAt(resident.x, resident.z) < 0 && flatAt(s.player.x,s.player.z) < 0 &&
      Math.hypot(s.player.x - 2, s.player.z - 1) <= 1.7 && Math.hypot(resident.x - 2, resident.z - 1) <= 2.2) {
    resident.safe = true;
    route(resident, safeTile(id));
    s.player.escort = null;
    note(s, 'You brought ' + people[id] + ' back to the duty desk.');
  }
}
export function dispatch(s: Shift, id: number, target: number) {
  const officer = s.crew[id];
  if (s.phase !== 'field' || !officer || id === s.unavailable || officer.escort !== null || officer.target === target ||
      !Number.isInteger(target) || target < -1 || target >= flats.length) return;
  route(officer, target < 0 ? deskTile(id) : visitTile(target));
  officer.target = target;
  note(s, officers[id] + (target < 0 ? ' recalled to the desk.' : ' dispatched to ' + flats[target] + '.'));
}
export function canEscort(s: Shift, id: number) {
  const officer = s.crew[id], r = s.residents[officer.target];
  return s.phase === 'field' && id !== s.unavailable && !!r && !r.safe && s.player.escort !== officer.target && !officer.path.length && officer.escort === null &&
    !s.crew.some(o => o.escort === officer.target);
}
export function escort(s: Shift, id: number) {
  if (!canEscort(s, id)) return;
  const o = s.crew[id], i = o.target;
  o.escort = i;
  o.target = -1;
  route(o, deskTile(id));
  route(s.residents[i], safeTile(i));
  note(s, officers[id] + ' is bringing ' + people[i] + ' to the duty desk.');
}
function walk(w: Walker, distance: number) {
  while (distance > 0 && w.path.length) {
    const [x, z] = w.path[0], dx = x - w.x, dz = z - w.z, length = Math.hypot(dx, dz);
    if (length > distance) {
      w.x += dx * distance / length;
      w.z += dz * distance / length;
      return;
    }
    w.x = x; w.z = z; w.path.shift(); distance -= length;
  }
}
export function advance(s: Shift, dt: number, input: Tile = [0, 0]) {
  if (s.phase !== 'field' || dt <= 0) return;
  s.elapsed += dt;
  movePlayer(s.player, input, dt);
  followPlayer(s, dt);
  for (const resident of s.residents) if (resident.safe) walk(resident, dt * 2.4);
  s.crew.forEach((o, id) => {
    const moving = o.path.length > 0;
    walk(o, dt * (o.escort === null ? 2.7 : 1.65));
    if (o.escort !== null) {
      const i = o.escort, resident = s.residents[i];
      walk(resident, dt * 1.65);
      if (!o.path.length && !resident.path.length) {
        resident.safe = true; o.escort = null;
        note(s, people[i] + ' checked in at the desk.');
      }
    } else if (moving && !o.path.length) {
      note(s, officers[id] + ' in position at ' + (flats[o.target] ?? 'the desk') + '.');
    }
  });
  for (let i = 0; i < flats.length; i++) {
    const occupancy = [s.player, ...s.crew.filter((_, id) => id !== s.unavailable), ...s.residents].filter(p => flatAt(p.x, p.z) === i).length;
    // Duty Officer's Grey Water rises around one occupant and drains in paired or empty rooms.
    s.water[i] = Math.max(0, Math.min(1.7, s.water[i] + dt / 8 * (occupancy === 1 ? 0.15 : -0.13)));
    s.peak = Math.max(s.peak, s.water[i]);
  }
  updateCase(s);
  if (s.water.some(w => w >= 1.7)) handover(s);
  else if (s.residents.every(r => r.safe) && s.water.every(w => w <= 0.25) &&
      (!s.caseRecord?.ambulance || s.caseRecord.ambulance.departed)) {
    s.phase = 'contained'; note(s, 'Both residents accounted for. Floor released to housing.');
  }
}
export function handover(s: Shift) {
  if (s.phase !== 'field') return;
  s.phase = 'relief'; note(s, 'Relief team took over the outstanding welfare checks.');
}
