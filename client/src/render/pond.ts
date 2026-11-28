import * as THREE from 'three';
import { groundAtTile } from '../../../shared/ground';
import type { RoomShape } from '../../../shared/types';
import type { WeatherFx } from '../../../shared/weather';

type Point = [number, number];
interface Edge { start: Point; end: Point; direction: number }
const steps: Point[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const key = ([x, z]: Point) => `${x},${z}`;

/** Trace water tile boundaries, then round the outline for rendering. The tile
 * grid still determines which ground a player can walk on. */
function shoreGeometry(shape: RoomShape) {
  const water = (x: number, z: number) => !!groundAtTile(shape, x, z)?.water;
  const edges = new Set<Edge>();
  const starts = new Map<string, Edge[]>();
  const add = (x: number, z: number, direction: number) => {
    const [dx, dz] = steps[direction];
    const edge: Edge = { start: [x, z], end: [x + dx, z + dz], direction };
    const k = key(edge.start);
    if (!starts.has(k)) starts.set(k, []);
    starts.get(k)!.push(edge);
    edges.add(edge);
  };
  for (let z = 0; z < shape.depth; z++) for (let x = 0; x < shape.width; x++) {
    if (!water(x, z)) continue;
    if (!water(x, z - 1)) add(x, z, 0);
    if (!water(x + 1, z)) add(x + 1, z, 1);
    if (!water(x, z + 1)) add(x + 1, z + 1, 2);
    if (!water(x - 1, z)) add(x, z + 1, 3);
  }

  const path = new THREE.ShapePath();
  for (const first of edges) {
    const loop = [first];
    edges.delete(first);
    let edge = first;
    while (key(edge.end) !== key(first.start)) {
      const exits = starts.get(key(edge.end))?.filter(next => edges.has(next)) ?? [];
      // At a diagonal touch, follow the corner of the current pond.
      const next = exits.find(exit => exit.direction === (edge.direction + 1) % 4) ?? exits[0];
      if (!next) break;
      loop.push(next);
      edges.delete(next);
      edge = next;
    }

    const middles = loop.map(({ start: [x, z], direction }) => {
      const [dx, dz] = steps[direction];
      // Shoreline irregularities are fixed in world space.
      const inset = 0.11 + 0.09 * Math.sin(x * 9.37 + z * 6.73 + direction);
      return [x + 0.5 * dx - dz * inset, z + 0.5 * dz + dx * inset] as const;
    });
    const [startX, startZ] = middles[middles.length - 1];
    path.moveTo(startX, -startZ);
    loop.forEach(({ start: [x, z], direction }, i) => {
      const [dx, dz] = steps[direction];
      const [px, pz] = steps[loop[(i + loop.length - 1) % loop.length].direction];
      const inset = 0.055 + 0.04 * Math.sin(x * 5.81 + z * 4.23);
      path.quadraticCurveTo(x - (dz + pz) * inset, -z - (dx + px) * inset, middles[i][0], -middles[i][1]);
    });
  }
  const geometry = new THREE.ShapeGeometry(path.toShapes(false), 6);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / 2, position.getY(i) / 2);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

const ripples = /* glsl */ `
uniform float pondTime;
uniform float pondTravel;
uniform float pondWind;
uniform float pondRain;
uniform float pondIce;
uniform float pondSnow;

float pondHash(vec2 cell) {
  return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
}

float pondDrop(vec2 p, float t, float seed) {
  vec2 cell = floor(p);
  float clock = t * 0.64 + pondHash(cell + seed) * 9.0;
  float age = fract(clock);
  vec2 event = cell + floor(clock) * 13.0 + seed;
  vec2 centre = 0.5 + 0.19 * vec2(pondHash(event), pondHash(event + 31.0)) - 0.095;
  float radius = length(fract(p) - centre);
  float ring = 1.0 - smoothstep(0.012, 0.035, abs(radius - (0.028 + age * 0.35)));
  float fade = smoothstep(0.0, 0.13, age) * (1.0 - smoothstep(0.25, 1.0, age));
  return ring * fade * step(pondHash(event + 73.0), pondRain);
}
`;

export class Pond {
  readonly mesh: THREE.Mesh<THREE.ShapeGeometry, THREE.MeshStandardMaterial>;
  private readonly time = { value: 0 };
  private readonly travel = { value: 0 };
  private readonly wind = { value: 0 };
  private readonly rain = { value: 0 };
  private readonly ice = { value: 0 };
  private readonly snow = { value: 0 };
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(shape: RoomShape, texture: THREE.Texture) {
    const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.46 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { pondTime: this.time, pondTravel: this.travel, pondWind: this.wind, pondRain: this.rain, pondIce: this.ice, pondSnow: this.snow });
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + ripples)
        .replace('#include <map_fragment>', /* glsl */ `
          vec2 p = vMapUv * 2.0;
          vec2 direction = vec2(0.912, -0.410);
          vec2 across = vec2(0.410, 0.912);
          vec2 drift = direction * pondTravel;
          float crest = sin(dot(p, direction) * 9.3 + sin(dot(p, across) * 4.7) - pondTravel * 48.0);
          float fine = sin(dot(p, direction) * 15.2 + dot(p, across) * 2.1 - pondTime * 1.6);
          vec2 warp = direction * (crest * 0.011 + fine * 0.004) * (0.5 + pondWind);
          diffuseColor *= texture2D(map, vMapUv - drift + warp);
          diffuseColor.rgb += smoothstep(0.62, 1.0, crest) * (0.008 + 0.032 * pondWind) * vec3(0.5, 0.88, 0.92);
          if (pondRain > 0.0) {
            float drops = pondDrop(p * 1.7, pondTime, 0.0) + 0.7 * pondDrop(p * 2.1 + 0.43, pondTime, 19.0);
            diffuseColor.rgb += drops * 0.13 * vec3(0.60, 0.88, 0.92);
          }
          if (pondIce > 0.0) {
            // Ice: pale and milky with faint cracks, fixed in place; snow settles on it.
            float iceN = sin(p.x * 13.0 + sin(p.y * 7.0) * 2.0) * sin(p.y * 11.0 + sin(p.x * 5.0) * 2.0);
            float crack = 1.0 - smoothstep(0.0, 0.05, abs(iceN));
            vec3 ice = mix(vec3(0.74, 0.86, 0.92), vec3(0.90, 0.95, 0.98), smoothstep(-1.0, 1.0, iceN)) - crack * 0.1;
            diffuseColor.rgb = mix(diffuseColor.rgb, ice, pondIce * 0.92);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.97, 1.0), pondSnow * smoothstep(0.4, 0.9, pondIce));
          }
        `);
    };
    this.mesh = new THREE.Mesh(shoreGeometry(shape), material);
    this.mesh.name = 'pond-surface';
    this.mesh.position.y = 0.008;
    this.mesh.receiveShadow = true;
  }

  /** `ice` (0–1) freezes the surface: ripples and rain rings stop as it sets, and `snow`
   *  (0–1) settles on it once it's solid. Both come from the shared ground state. */
  update(dt: number, weather: WeatherFx, ice = 0, snow = 0) {
    const reduce = this.reducedMotion.matches;
    const open = 1 - ice;
    this.ice.value = ice;
    this.snow.value = snow;
    this.mesh.material.roughness = 0.46 - 0.24 * ice;
    this.wind.value = THREE.MathUtils.lerp(this.wind.value, reduce ? 0 : weather.wind * open, 1 - Math.exp(-dt * 2));
    this.rain.value = reduce ? 0 : weather.rain * open;
    if (!reduce) {
      this.time.value += dt * open;
      this.travel.value += dt * (0.013 + 0.047 * this.wind.value) * open;
    }
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
