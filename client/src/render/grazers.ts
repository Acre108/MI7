import type { Object3D } from 'three';
import type { MapBox } from '../../../shared/placeMaps';

export interface Grazer {
  obj: Object3D;
  field: MapBox;
  bounds: MapBox;
  x: number;
  z: number;
  tx: number;
  tz: number;
  heading: number;
  speed: number;
  wait: number;
}

export function makeGrazer(obj: Object3D, field: MapBox, length: number, speed: number): Grazer {
  const { x, z } = obj.position;
  // Give the animal room to turn without crossing the edge of the field.
  const margin = length / 2 + 0.1;
  const bounds = { x0: field.x0 + margin, x1: field.x1 - margin, z0: field.z0 + margin, z1: field.z1 - margin };
  return { obj, field, bounds, x, z, tx: x, tz: z, heading: obj.rotation.y, speed, wait: 2 + Math.random() * 10 };
}

/** Graze a while, then turn and amble to another spot in the same field. */
export function updateGrazers(grazers: readonly Grazer[], dt: number, resting: boolean, random = Math.random) {
  for (const grazer of grazers) {
    if (grazer.wait > 0) { grazer.wait -= dt; continue; }
    if (resting) continue;
    const dx = grazer.tx - grazer.x, dz = grazer.tz - grazer.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.05) {
      grazer.wait = 4 + random() * 12;
      grazer.tx = grazer.x;
      grazer.tz = grazer.z;
      const { x0, x1, z0, z1 } = grazer.bounds;
      for (let attempt = 0; attempt < 6; attempt++) {
        const x = x1 > x0 ? Math.min(x1, Math.max(x0, grazer.x + (random() * 2 - 1) * 4)) : (x0 + x1) / 2;
        const z = z1 > z0 ? Math.min(z1, Math.max(z0, grazer.z + (random() * 2 - 1) * 4)) : (z0 + z1) / 2;
        const crowded = grazers.some(other => other !== grazer && other.field === grazer.field
          && (Math.hypot(other.x - x, other.z - z) < 2.2 || Math.hypot(other.tx - x, other.tz - z) < 2.2));
        if (crowded) continue;
        grazer.tx = x;
        grazer.tz = z;
        break;
      }
      continue;
    }
    const wanted = Math.atan2(-dz, dx);
    const turn = Math.atan2(Math.sin(wanted - grazer.heading), Math.cos(wanted - grazer.heading));
    grazer.heading += turn * Math.min(1, dt * 2.5);
    if (Math.abs(turn) < 0.6) {
      const step = Math.min(distance, grazer.speed * dt);
      grazer.x += dx / distance * step;
      grazer.z += dz / distance * step;
    }
    grazer.obj.position.set(grazer.x, 0, grazer.z);
    grazer.obj.rotation.y = grazer.heading;
  }
}
