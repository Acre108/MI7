// Lamps that light the room (classic and low-poly looks). Items with `light: true` already glow;
// here the nearest few also cast real light, so a lamp leaves a warm pool on the floor
// and the sofa beside it, and windows spill cool daylight a little way into the room.
//
// A fixed pool of point lights is reused and moved to the sources nearest the camera's
// focus. Keeping the count fixed avoids recompiling shaders when someone places or moves a lamp.

import * as THREE from 'three';
import { windowClearSky } from './windows';

const POOL = 6;
const RECHECK = 0.3; // seconds between re-picking the nearest sources

/** Set by buildFurniture on a light item's halo sprite. */
export interface LampTag { color: string; wall: boolean; afterDark?: boolean }

interface Source { obj: THREE.Object3D; halo: THREE.Object3D; tag: LampTag; daylight: boolean; seed: number }

const tmp = new THREE.Vector3();
const out = new THREE.Vector3();

export class LampLights {
  private lights: THREE.PointLight[] = [];
  private sources: Source[] = [];
  private outdoor = false;
  private recheck = 0;
  private assigned: (Source | null)[] = [];

  constructor(private scene: THREE.Scene) {
    for (let i = 0; i < POOL; i++) {
      const light = new THREE.PointLight('#ffbf80', 0, 5.5, 2);
      this.lights.push(light);
      scene.add(light);
    }
  }

  /** Collect the room's light sources. Call after the items are (re)built. */
  setItems(items: Iterable<THREE.Object3D>, outdoor: boolean) {
    this.outdoor = outdoor;
    this.sources = [];
    let seed = 0;
    for (const obj of items) {
      obj.traverse((child) => {
        const tag = child.userData.lamp as LampTag | undefined;
        if (!tag) return;
        const c = new THREE.Color(tag.color);
        const daylight = c.b > c.r; // a window's sky glow, not a bulb
        // Outdoors the facade windows face the street in daylight; they light nothing.
        if (daylight && outdoor) return;
        this.sources.push({ obj, halo: child, tag, daylight, seed: seed++ * 1.7 });
      });
    }
    this.recheck = 0;
  }

  /** `day` is 1 in full daylight and 0 at night (shared/daytime.ts). */
  update(focus: THREE.Vector3, dt: number, t: number, day = 1) {
    const night = 1 - day;
    // Halos show in both looks: bulbs bloom after dark, and windows lose their daylight glow.
    for (const s of this.sources) {
      const mat = (s.halo as THREE.Sprite).material as THREE.SpriteMaterial;
      const base = (s.halo.userData.baseOpacity ??= mat.opacity) as number;
      // A lived-in window seen from outside (`afterDark`) shows nothing by day.
      const dark = s.tag.afterDark ? THREE.MathUtils.smoothstep(night, 0.35, 0.8) : 1;
      mat.opacity = dark * (s.daylight ? base * (0.15 + 0.85 * day) : Math.min(1, base * (1 + (this.outdoor ? 0.6 : 0.35) * night)));
    }
    this.recheck -= dt;
    if (this.recheck <= 0) {
      this.recheck = RECHECK;
      const visible = this.sources.filter((s) => s.obj.visible);
      visible.sort((a, b) => a.halo.getWorldPosition(tmp).distanceToSquared(focus) - b.halo.getWorldPosition(out).distanceToSquared(focus));
      this.assigned = this.lights.map((_, i) => visible[i] ?? null);
    }
    this.lights.forEach((light, i) => {
      const s = this.assigned[i];
      if (!s) { light.intensity = 0; return; }
      s.halo.getWorldPosition(light.position);
      if (s.tag.wall) {
        // Push wall lights out into the room so they reach the floor in front of them.
        out.set(0, 0, 1).applyQuaternion(s.obj.getWorldQuaternion(new THREE.Quaternion()));
        light.position.addScaledVector(out, s.daylight ? 1.0 : 0.6);
      }
      if (s.daylight) {
        light.color.set('#d4e6ff');
        light.distance = 6;
        // Grey weather leaves the softer skylight (client/src/render/windows.ts).
        light.intensity = 2.0 * (0.1 + 0.9 * day) * (0.45 + 0.55 * windowClearSky());
      } else {
        // Warm the bulb's colour towards amber; flames flicker a touch.
        light.color.set(s.tag.color).lerp(new THREE.Color('#ffa65c'), 0.45);
        light.distance = 6.5;
        const flicker = 1 + Math.sin(t * 7.3 + s.seed) * 0.025 + Math.sin(t * 13.1 + s.seed * 2) * 0.015;
        // Street lamps barely show at noon and light the path after dark; indoor lamps get a lift too.
        light.intensity = (this.outdoor ? 1.5 + 3.5 * night : 5 * (1 + 0.4 * night)) * flicker
          * (s.tag.afterDark ? THREE.MathUtils.smoothstep(night, 0.35, 0.8) : 1);
      }
    });
  }
}
