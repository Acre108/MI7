import * as THREE from 'three';
import type { WeatherFx } from '../../../shared/weather';
import { dotTexture } from './textures';
import { rainSlant, WIND_DIR } from './weather';

const REACH = 24;
const RAIN = 3600;
const SNOW = 1500;

function positions(count: number) {
  const geometry = new THREE.BufferGeometry();
  const attribute = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', attribute);
  geometry.setDrawRange(0, 0);
  return { geometry, attribute };
}

/** Light precipitation across the scenery, behind the room's sharper weather and edges. */
export class BackdropWeather {
  readonly group = new THREE.Group();
  private rain = positions(RAIN * 2);
  private snow = positions(SNOW);
  private snowMaterial = new THREE.PointsMaterial({ color: '#fff9f1', size: 2, sizeAttenuation: false, transparent: true, opacity: 0.76, depthWrite: false });
  private seeds = Float32Array.from({ length: RAIN * 4 }, () => Math.random());
  private reducedMotion = typeof matchMedia === 'undefined' ? undefined : matchMedia('(prefers-reduced-motion: reduce)');

  constructor() {
    const rain = new THREE.LineSegments(this.rain.geometry, new THREE.LineBasicMaterial({ color: '#dce9f4', transparent: true, opacity: 0.58, depthWrite: false }));
    const snow = new THREE.Points(this.snow.geometry, this.snowMaterial);
    rain.frustumCulled = snow.frustumCulled = false;
    this.group.add(rain, snow);
  }

  update(t: number, fx: WeatherFx, detail: 'full' | 'light' | 'off', width: number, depth: number, street: number): boolean {
    this.group.visible = detail !== 'off' && (fx.rain > 0 || fx.snow > 0);
    if (!this.group.visible) return false;
    const density = detail === 'light' || this.reducedMotion?.matches ? 0.45 : 1;
    const rainCount = Math.round(Math.min(1, fx.rain) * RAIN * density);
    const snowCount = Math.round(Math.min(1, fx.snow) * SNOW * density);
    const span = 9 - street;
    const slant = rainSlant(fx);
    const length = 0.28 + 0.32 * fx.rain;
    const inRoom = (x: number, y: number, z: number) => y >= 0 && x >= 0 && x <= width && z >= 0 && z <= depth;
    let vertices = 0;
    for (let i = 0; i < rainCount; i++) {
      const j = i * 4;
      const speed = 7 + this.seeds[j + 3] * 5;
      const above = THREE.MathUtils.euclideanModulo(this.seeds[j + 2] * span - t * speed, span);
      const y = street + above;
      const x = this.seeds[j] * (width + 2 * REACH) - REACH - WIND_DIR.x * above * slant;
      const z = this.seeds[j + 1] * (depth + 2 * REACH) - REACH - WIND_DIR.y * above * slant;
      if (inRoom(x, y, z)) continue;
      this.rain.attribute.setXYZ(vertices++, x, y, z);
      this.rain.attribute.setXYZ(vertices++, x - WIND_DIR.x * slant * length, y + length, z - WIND_DIR.y * slant * length);
    }
    this.rain.geometry.setDrawRange(0, vertices);
    if (vertices) this.rain.attribute.needsUpdate = true;

    if (snowCount && !this.snowMaterial.map) { this.snowMaterial.map = dotTexture(); this.snowMaterial.needsUpdate = true; }
    let flakes = 0;
    for (let i = 0; i < snowCount; i++) {
      const j = i * 4;
      const phase = this.seeds[j + 3] * Math.PI * 2;
      const above = THREE.MathUtils.euclideanModulo(this.seeds[j + 2] * span - t * (0.6 + this.seeds[j + 3] * 0.4), span);
      const y = street + above;
      const x = this.seeds[j] * (width + 2 * REACH) - REACH - WIND_DIR.x * above * fx.wind + Math.sin(t + phase) * 0.5;
      const z = this.seeds[j + 1] * (depth + 2 * REACH) - REACH - WIND_DIR.y * above * fx.wind + Math.cos(t + phase) * 0.5;
      if (!inRoom(x, y, z)) this.snow.attribute.setXYZ(flakes++, x, y, z);
    }
    this.snow.geometry.setDrawRange(0, flakes);
    if (flakes) this.snow.attribute.needsUpdate = true;
    return vertices > 0 || flakes > 0;
  }
}
