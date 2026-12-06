import { findPath } from '../pathfinding';
import { deskTile, flatAt, flats, obstacles, officers, people, residentTile, safeTile, site, visitTile, type Tile } from './site';

export type Walker = { x: number; z: number; path: Tile[] };
type Officer = Walker & { target: number; escort: number | null };
type Resident = Walker & { safe: boolean };
export type Shift = {
  version: 1; phase: 'briefing' | 'field' | 'contained' | 'relief'; elapsed: number;
  crew: Officer[]; residents: Resident[]; water: number[]; peak: number; log: string[];
};
const at = ([x, z]: Tile): Walker => ({ x, z, path: [] });
export function newShift(): Shift {
  return {
    version: 1, phase: 'briefing', elapsed: 0, peak: 0.36, water: [0.36, 0.2], log: [],
    crew: officers.map((_, i) => ({ ...at(deskTile(i)), target: -1, escort: null })),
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
// Reverse to the nearest tile centre before taking a new route mid-step.
function route(w: Walker, to: Tile) {
  const start: Tile = [Math.round(w.x), Math.round(w.z)];
  const path = findPath(site, obstacles, start, to);
  if (!path) throw new Error('Unreachable duty station');
  w.path = w.x === start[0] && w.z === start[1] ? path : [start, ...path];
}
export function dispatch(s: Shift, id: number, target: number) {
  const officer = s.crew[id];
  if (s.phase !== 'field' || !officer || officer.escort !== null || officer.target === target ||
      !Number.isInteger(target) || target < -1 || target >= flats.length) return;
  route(officer, target < 0 ? deskTile(id) : visitTile(target));
  officer.target = target;
  note(s, officers[id] + (target < 0 ? ' recalled to the desk.' : ' dispatched to ' + flats[target] + '.'));
}
export function canEscort(s: Shift, id: number) {
  const officer = s.crew[id], r = s.residents[officer.target];
  return s.phase === 'field' && !!r && !r.safe && !officer.path.length && officer.escort === null &&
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
export function advance(s: Shift, dt: number) {
  if (s.phase !== 'field' || dt <= 0) return;
  s.elapsed += dt;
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
    const occupancy = [...s.crew, ...s.residents].filter(p => flatAt(p.x, p.z) === i).length;
    // Duty Officer's Grey Water rises around one occupant and drains in paired or empty rooms.
    s.water[i] = Math.max(0, Math.min(1.7, s.water[i] + dt / 8 * (occupancy === 1 ? 0.15 : -0.13)));
    s.peak = Math.max(s.peak, s.water[i]);
  }
  if (s.water.some(w => w >= 1.7)) handover(s);
  else if (s.residents.every(r => r.safe) && s.water.every(w => w <= 0.25)) {
    s.phase = 'contained'; note(s, 'Both residents accounted for. Floor released to housing.');
  }
}
export function handover(s: Shift) {
  if (s.phase !== 'field') return;
  s.phase = 'relief'; note(s, 'Relief team took over the outstanding welfare checks.');
}
