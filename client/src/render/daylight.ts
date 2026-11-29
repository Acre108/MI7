// Time of day on screen. The clock itself is shared (shared/daytime.ts); this adds a
// debug override, so the team can preview any hour, and the sun's path across the sky.

import * as THREE from 'three';
import { daylight, minuteOfDay, twilight } from '../../../shared/daytime';

/** `?time=21:30` in the address pins the clock, for checking a room at any hour. */
function timeFromUrl(): number | null {
  if (typeof location === 'undefined') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(new URLSearchParams(location.search).get('time') ?? '');
  return m ? (Number(m[1]) % 24) * 60 + Math.min(59, Number(m[2])) : null;
}

let override: number | null = timeFromUrl();

/** Pin the clock to a game minute (debug only), or null to follow the server clock. */
export function setTimeOverride(minute: number | null) { override = minute; }
export function timeOverride() { return override; }

/** Werewolf: night falls in the room for an evening game's night, whatever the clock says. */
let gameNight = false;
export function setGameNight(on: boolean) { gameNight = on; }

/** The game minute everyone on the block sees, unless the debug menu has pinned it. */
export function gameMinute(serverNow: number): number {
  return override ?? (gameNight ? 23 * 60 : minuteOfDay(serverNow));
}

/** How bright and how golden the light is right now. */
export function dayLook(serverNow: number) {
  const minute = gameMinute(serverNow);
  return { minute, day: daylight(minute), gold: twilight(minute) };
}

// The noon sun keeps the angle the game has always used, so daytime rooms look as before.
const NOON = new THREE.Vector3(7, 14, 10);
const NOON_AZ = Math.atan2(NOON.x, NOON.z);
const DIST = NOON.length();

/** Where the light comes from, relative to the room's centre. It makes one full turn a day,
 *  so the moon at midnight sits opposite the noon sun and the shadows never jump. It stays
 *  between 35° and 55° up, so shadows stay short enough to read from all four views. */
export function sunOffset(minute: number, out = new THREE.Vector3()) {
  const angle = (minute / (24 * 60)) * Math.PI * 2; // π at noon
  const az = NOON_AZ + angle - Math.PI;
  const el = THREE.MathUtils.degToRad(35 + 20 * Math.abs(Math.cos(angle)));
  return out.set(Math.sin(az) * Math.cos(el) * DIST, Math.sin(el) * DIST, Math.cos(az) * Math.cos(el) * DIST);
}
