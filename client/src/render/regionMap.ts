// The region map players see when they choose where to live: the Commons as a
// little diorama on a wooden plinth. Terrain is a height field with hills, a carved
// river and an eastern coast. Settlements are built from the game's own parts (the
// Willow Lane houses, the Court's trees and bandstand) plus a few map-only pieces,
// shrunk to map scale. Static pieces are baked into vertex-coloured meshes, one per
// settlement and one for the scenery, so the whole map is a handful of draw calls.
//
// Like rooms, the map turns in 90° steps, so every settlement is modelled on all
// four sides.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FURNITURE } from '../../../shared/catalogue';
import { B, C, K, PAL, S, T } from '../../../shared/furniture/parts';
import { REGION_SIZE, SETTLEMENTS, type SettlementDef } from '../../../shared/settlements';
import type { Part } from '../../../shared/types';
import { facet } from './lowpoly';
import { buildPart } from './models';
import { lightBalance, lowPoly, tone } from './style';
import { skyColours } from './weather';
import { dayLook, sunOffset } from './daylight';
import { previewGround, weatherDebug } from './weatherDebug';
import { seasonLookAt, type SeasonLook } from '../../../shared/seasons';
import { blendFx, NO_GROUND, type GroundState, type WeatherFx, type WeatherKind } from '../../../shared/weather';

const [W, D] = REGION_SIZE;
const LAND = 0.6;       // flat ground height
const WATER = 0.22;     // sea and river surface
const SEABED = -0.9;
const BASE = -1.45;     // bottom of the earth cross-section
const ELEVATION = THREE.MathUtils.degToRad(33);
const HOUSE = 0.17;     // Willow Lane houses (5 tiles wide) shrunk to map scale

type V2 = [number, number];

// ---------------------------------------------------------------- geography

const HILLS: [number, number, number, number][] = [ // x, z, radius, height
  [5, 3.5, 3, 2.4], [9.5, 2.3, 3.2, 3], [14, 1.8, 2.4, 1.8], [2.4, 8.6, 2.4, 1.5],
  [12.6, 6, 2, 1.1], [3, 24.5, 3, 0.7], [17.5, 26.5, 3, 0.6],
];
const RIVER: V2[] = [[10, -1], [13, 3], [16.5, 6], [18, 9.5], [21.5, 11.5], [25, 12.4], [28, 13], [33, 13.8]];
const ROADS: V2[][] = [
  [[26.5, 16], [22, 15.2], [18.5, 14], [15, 13.5]],
  [[26.5, 16], [26.9, 19.5], [26.5, 23.5]],
  [[15, 13.5], [12, 11.4], [9, 9.4], [7, 8]],
  [[15, 13.5], [17.5, 10.5], [20, 7]],
  [[15, 13.5], [13.2, 17.4], [10.7, 20], [9.5, 21.5]],
  [[15, 13.5], [10, 15], [6.6, 16], [4.5, 16.5]],
  [[26.5, 23.5], [23.5, 22.8], [20.5, 21.5]],
  // The road that walks out: from Quokka Farm straight off the edge of the map, to nowhere.
  [[9.5, 21.5], [9.3, 24.6], [8.7, 28.6]],
];
/** The worn track up Upper Jhana's hill, ending at the boulder. */
const TRAIL: V2[] = [[7, 8], [7.5, 6.9], [8.1, 5.8], [8.6, 4.7]];
const BOULDER: V2 = [8.75, 4.4];
/** Terraces stepping up the hill along the track: the jhanas, one stage above the next. */
const TERRACES = { at: [7.9, 5.9] as V2, r: 2.1, step: 0.32 };
/** The camp clearing near Metis. */
const CAMP = { at: [2.7, 14.3] as V2, r: 1.25 };
/** Where the mine is cut into the south face of the base. */
const MINE = { shaftX: 15.6, endX: 18.4, floorY: -0.78, height: 0.36 };
const WOODS: [number, number, number, number][] = [ // x, z, radius, trees
  [11.3, 16.8, 2.7, 26], [8.6, 12.6, 1.6, 8], [23.5, 18.5, 1.8, 9], [2.6, 12.6, 1.6, 7],
  [21.5, 3.6, 2.2, 12], [26.5, 6.8, 2, 10], [16, 24.8, 1.6, 7], [6.5, 26.2, 1.4, 5],
];
interface Field { at: V2; size: V2; rot: number; kind: 'wheat' | 'plough' | 'meadow' }
const FIELDS: Field[] = [
  { at: [2.8, 19.2], size: [2.6, 2], rot: 10, kind: 'wheat' },
  { at: [6.6, 19.4], size: [2.2, 1.8], rot: -6, kind: 'wheat' },
  { at: [12.2, 23.8], size: [3, 2.2], rot: 8, kind: 'meadow' },
  { at: [6.8, 24], size: [2.4, 1.8], rot: -8, kind: 'plough' },
  { at: [17.4, 23.6], size: [2.6, 2], rot: 6, kind: 'wheat' },
  { at: [23.2, 20], size: [2, 1.5], rot: -10, kind: 'plough' },
  { at: [9.8, 10.3], size: [1.8, 1.4], rot: 15, kind: 'plough' },
];
const PAD: Record<SettlementDef['tier'], number> = { city: 3, town: 2, rural: 1.3 };

const coastX = (z: number) => 31 + 1.6 * Math.sin(z * 0.45 + 1) + 0.8 * Math.sin(z * 1.3) - 2 * Math.exp(-(((z - 16) / 3) ** 2));
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

function segDist(p: V2, a: V2, b: V2) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}
function lineDist(p: V2, line: V2[]) {
  let d = Infinity;
  for (let i = 1; i < line.length; i++) d = Math.min(d, segDist(p, line[i - 1], line[i]));
  return d;
}
const roadDist = (p: V2) => Math.min(...ROADS.map((r) => lineDist(p, r)));

function inField(x: number, z: number): { f: Field; u: number } | null {
  for (const f of FIELDS) {
    const a = THREE.MathUtils.degToRad(f.rot), dx = x - f.at[0], dz = z - f.at[1];
    const u = dx * Math.cos(a) + dz * Math.sin(a), v = -dx * Math.sin(a) + dz * Math.cos(a);
    if (Math.abs(u) < f.size[0] / 2 && Math.abs(v) < f.size[1] / 2) return { f, u };
  }
  return null;
}

/** Ground height at a map point. */
export function groundHeight(x: number, z: number) {
  let h = LAND + 0.06 * Math.sin(x * 0.7) * Math.cos(z * 0.6);
  for (const [hx, hz, r, hh] of HILLS) h += hh * Math.exp(-((x - hx) ** 2 + (z - hz) ** 2) / (r * r));
  // Terraces: snap the slope to steps, each with a short riser.
  const td = Math.hypot(x - TERRACES.at[0], z - TERRACES.at[1]);
  if (td < TERRACES.r && h > LAND + 0.1) {
    const t = (h - LAND) / TERRACES.step, f = Math.floor(t);
    const stepped = LAND + (f + smooth(0.78, 1, t - f)) * TERRACES.step;
    h = THREE.MathUtils.lerp(stepped, h, smooth(TERRACES.r * 0.6, TERRACES.r, td));
  }
  // Settlements and the camp stand on level ground.
  for (const s of SETTLEMENTS) {
    const d = Math.hypot(x - s.at[0], z - s.at[1]), r = PAD[s.tier];
    h = THREE.MathUtils.lerp(LAND, h, smooth(r, r + 1.4, d));
  }
  h = THREE.MathUtils.lerp(LAND, h, smooth(CAMP.r, CAMP.r + 1, Math.hypot(x - CAMP.at[0], z - CAMP.at[1])));
  const rd = lineDist([x, z], RIVER);
  h = THREE.MathUtils.lerp(-0.25, h, smooth(0.45, 1.1, rd));
  const cx = coastX(z);
  return THREE.MathUtils.lerp(h, SEABED, smooth(cx - 0.8, cx + 1.8, x));
}

// ---------------------------------------------------------------- baking

// The map follows the block's season, weather and time of day like the outdoor rooms do. It
// has its own uniforms (not the rooms' shared ones, which go quiet indoors), and each baked
// vertex carries a `fol` tag saying what it is, since everything is merged into a few meshes.
/** Values of the per-vertex `fol` attribute. */
const FOL = { none: 0, deciduous: 1, evergreen: 2, grass: 3, window: 4 } as const;
const MAP_U = {
  uSnow: { value: 0 }, uFrost: { value: 0 }, uWet: { value: 0 }, uNight: { value: 0 },
  uDecidA: { value: new THREE.Color() }, uDecidB: { value: new THREE.Color() }, uDecidK: { value: 0 },
  uEverA: { value: new THREE.Color() }, uEverB: { value: new THREE.Color() }, uEverK: { value: 0 },
  uGrassA: { value: new THREE.Color() }, uGrassB: { value: new THREE.Color() }, uGrassK: { value: 0 },
};

const bakedMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
bakedMaterial.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, MAP_U);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float fol;\nvarying float vFol;\nvarying vec3 vMapPos;\nvarying float vMapUp;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFol = fol;\nvMapPos = (modelMatrix * vec4(position, 1.0)).xyz;\nvMapUp = normalize(mat3(modelMatrix) * normal).y;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform float uSnow; uniform float uFrost; uniform float uWet; uniform float uNight;
      uniform vec3 uDecidA; uniform vec3 uDecidB; uniform float uDecidK;
      uniform vec3 uEverA; uniform vec3 uEverB; uniform float uEverK;
      uniform vec3 uGrassA; uniform vec3 uGrassB; uniform float uGrassK;
      varying float vFol; varying vec3 vMapPos; varying float vMapUp;
      float mapHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float mapNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mapHash(i), mapHash(i + vec2(1, 0)), f.x), mix(mapHash(i + vec2(0, 1)), mapHash(i + vec2(1, 1)), f.x), f.y);
      }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      // The season: trees that drop their leaves turn most, evergreens a little, fields fade.
      float folN = mapNoise(vMapPos.xz * 1.3 + vMapPos.y * 2.0);
      vec3 tintA = uGrassA, tintB = uGrassB; float tintK = 0.0;
      if (vFol > 0.5 && vFol < 1.5) { tintA = uDecidA; tintB = uDecidB; tintK = uDecidK; }
      else if (vFol > 1.5 && vFol < 2.5) { tintA = uEverA; tintB = uEverB; tintK = uEverK; }
      else if (vFol > 2.5 && vFol < 3.5) { tintK = uGrassK; }
      vec3 tint = mix(tintA, tintB, folN);
      float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      diffuseColor.rgb = mix(diffuseColor.rgb, tint * (lum / max(0.05, dot(tint, vec3(0.299, 0.587, 0.114)))), tintK);
      // Weather on everything that faces up: wet darkening, snow, then frost.
      float up = clamp(vMapUp, 0.0, 1.0);
      diffuseColor.rgb *= 1.0 - 0.25 * uWet * up;
      float sn = mapNoise(vMapPos.xz * 3.0) * 0.6 + mapNoise(vMapPos.xz * 9.0) * 0.4;
      float snow = smoothstep(0.45, 0.85, up) * smoothstep(sn - 0.15, sn + 0.15, uSnow * 1.3 - 0.15);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.97, 1.0), snow);
      float frost = uFrost * (0.3 + 0.7 * up) * (1.0 - snow) * (0.45 + 0.4 * mapHash(floor(vMapPos.xz * 60.0)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.94, 1.0), frost);`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      // Windows light up after dark.
      if (vFol > 3.5) totalEmissiveRadiance += vec3(1.0, 0.82, 0.5) * 0.9 * uNight;`);
};
bakedMaterial.customProgramCacheKey = () => 'region-map-weather';

/** Everything that turns with the seasons: leaves of trees that drop them (FurnitureDef
 *  `deciduous`) go deciduous; other leafy parts are evergreen; lit glass becomes a window. */
const DECIDUOUS_PARTS = new Set(Object.values(FURNITURE).filter((d) => d.deciduous).flatMap((d) => d.parts));
/** The window glass of the Willow Lane houses and the map's own towers (painted, not lit). */
const WINDOW_GLASS = '#8cb5ba';
function folOf(p: Part): number {
  if (p.t === 'glow' || p.c === WINDOW_GLASS) return FOL.window;
  if (p.t !== 'leaf') return FOL.none;
  return DECIDUOUS_PARTS.has(p) ? FOL.deciduous : FOL.evergreen;
}

/** Collects parts at map positions and merges them into one vertex-coloured mesh. */
class Baker {
  private geos: THREE.BufferGeometry[] = [];

  add(parts: Part[], matrix: THREE.Matrix4) {
    for (const p of parts) {
      const mesh = buildPart(p, bakedMaterial);
      mesh.updateMatrix();
      let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(matrix.clone().multiply(mesh.matrix));
      const color = new THREE.Color(tone(p.c, p.t));
      const colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      g.setAttribute('fol', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(folOf(p)), 1));
      this.geos.push(g);
    }
  }

  /** Place parts at map point (x, z) on the ground, turned `yaw` degrees and scaled. */
  put(parts: Part[], x: number, z: number, yaw = 0, scale = 1, y = groundHeight(x, z)) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(yaw)),
      new THREE.Vector3(scale, scale, scale));
    this.add(parts, m);
  }

  mesh() {
    const merged = this.geos.length ? mergeGeometries(this.geos)! : new THREE.BufferGeometry();
    for (const g of this.geos) g.dispose();
    this.geos = [];
    const mesh = new THREE.Mesh(merged, bakedMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

// ---------------------------------------------------------------- map-only pieces
// Units are tiles before scaling, like catalogue models, so they share the catalogue's
// proportions. Every piece is finished on all four sides.

const catalogue = (id: string) => FURNITURE[id]?.parts ?? [];
/** A catalogue model with one colour swapped (the house plaster, mostly). */
const recolour = (id: string, from: string, to: string) => catalogue(id).map((p) => (p.c === from ? { ...p, c: to } : p));

function tower(h: number, plaster: string, roof: string): Part[] {
  const glass = '#8cb5ba', w = 4.2;
  const parts: Part[] = [
    B([w, h, w], [0, 0, 0], plaster, { r: 0.08 }),
    B([w + 0.3, 0.3, w + 0.3], [0, h, 0], roof, { r: 0.06 }),
    B([1.3, 0.9, 1.3], [0.6, h + 0.3, -0.5], roof, { r: 0.05 }),
  ];
  for (let y = 1.1; y < h - 0.6; y += 1.25) {
    for (const yaw of [0, 90, 180, 270]) {
      const a = THREE.MathUtils.degToRad(yaw), r = w / 2 + 0.02;
      for (const off of [-1.05, 1.05]) {
        parts.push(B([1.1, 0.75, 0.08], [Math.sin(a) * r + Math.cos(a) * off, y, Math.cos(a) * r - Math.sin(a) * off], glass, { r: 0, rot: [0, yaw, 0] }));
      }
    }
  }
  return parts;
}

function barn(): Part[] {
  return [
    B([4.4, 2.6, 3.2], [0, 0, 0], '#c76a55', { r: 0.06 }),
    { s: 'gable', size: [4.7, 1.5, 3.5], at: [0, 2.6, 0], c: '#6f5049' },
    B([1.6, 1.9, 0.1], [0, 0, 1.62], '#f2e2c4', { r: 0 }),
    B([1.6, 1.9, 0.1], [0, 0, -1.62], '#f2e2c4', { r: 0 }),
    B([0.1, 0.8, 0.8], [2.22, 1.4, 0], '#f2e2c4', { r: 0 }),
    B([0.1, 0.8, 0.8], [-2.22, 1.4, 0], '#f2e2c4', { r: 0 }),
  ];
}

const silo = (): Part[] => [C([1.6, 3.6, 1.6], [0, 0, 0], '#d8d2c6'), S([1.62, 1.2, 1.62], [0, 3.0, 0], '#7c8e94')];

function chapel(): Part[] {
  return [
    B([2.4, 2.2, 4.2], [0, 0, 0.4], '#ddd5c9', { r: 0.06 }),
    { s: 'gable', size: [2.7, 1.3, 4.5], at: [0, 2.2, 0.4], c: '#56656d', rot: [0, 90, 0] },
    B([1.5, 3.8, 1.5], [0, 0, -2.2], '#d3cabd', { r: 0.06 }),
    K([1.9, 2.2, 1.9], [0, 3.8, -2.2], '#56656d', { seg: 4, rot: [0, 45, 0] }),
    B([0.9, 1.4, 0.1], [0, 0, 2.52], '#8a6248', { r: 0 }),
  ];
}

function mill(): Part[] {
  return [
    B([3, 2.8, 3], [0, 0, 0], '#e9dcc0', { r: 0.06 }),
    { s: 'gable', size: [3.3, 1.4, 3.3], at: [0, 2.8, 0], c: '#8b604e' },
    C([2.8, 0.5, 2.8], [1.78, 0.4, 0], '#8a6248', { rot: [0, 0, 90], seg: 12 }),
    C([0.5, 0.7, 0.5], [1.78, 0.4 + 1.15, 0], '#6d4d38', { rot: [0, 0, 90] }),
  ];
}

const hut = (c: string): Part[] => [
  B([1.6, 1.1, 2.4], [0, 0.3, 0], c, { r: 0.08 }),
  C([1.6, 2.4, 1.6], [0, 1.4 - 1.2, 0], '#5f6d64', { rot: [90, 0, 0], seg: 10 }),
  ...[-0.6, 0.6].flatMap((x) => [-0.9, 0.9].map((z) => C([0.18, 0.4, 0.18], [x, 0, z], '#4e3c34'))),
];

const beachHut = (c: string): Part[] => [
  B([1.2, 1.5, 1.2], [0, 0, 0], c, { r: 0.04 }),
  { s: 'gable', size: [1.4, 0.6, 1.4], at: [0, 1.5, 0], c: '#fbf7f1' },
  B([0.6, 1.0, 0.06], [0, 0, 0.62], '#fbf7f1', { r: 0 }),
];

/** A covered promenade along local z, `length` long: back wall, a row of columns, a tiled roof. */
function stoa(length: number): Part[] {
  const parts: Part[] = [
    B([2.1, 0.2, length + 0.6], [0, 0, 0], '#ddd5c9', { r: 0.05 }),
    B([0.28, 2.4, length], [-0.8, 0.2, 0], '#f7ecd9', { r: 0.04 }),
    B([2.4, 0.22, length + 0.8], [0, 2.45, 0], '#f7ecd9', { r: 0.04 }),
    B([2.2, 0.32, length + 0.6], [0, 2.67, 0], '#d98b67', { r: 0.08 }),
  ];
  for (let z = -length / 2 + 0.6; z <= length / 2 - 0.5; z += 1.5) parts.push(C([0.34, 2.25, 0.34], [0.72, 0.2, z], '#fbf7f1'));
  return parts;
}

const boat = (c: string): Part[] => [
  B([1.2, 0.55, 3.2], [0, 0, 0], c, { r: 0.25 }),
  B([1.0, 0.1, 2.8], [0, 0.5, 0], '#c68a55', { r: 0.03 }),
  B([0.8, 0.7, 0.9], [0, 0.55, -0.4], '#fbf7f1', { r: 0.08 }),
  C([0.1, 2.4, 0.1], [0, 0.55, 0.6], '#8a6248'),
];

const sheep = (): Part[] => [
  S([1.0, 0.75, 1.4], [0, 0.35, 0], '#fbf7f1', { role: 'natural' }),
  S([0.45, 0.45, 0.5], [0, 0.6, 0.75], '#4f4448', { role: 'natural' }),
];
const cow = (): Part[] => [
  B([1.0, 0.8, 1.9], [0, 0.45, 0], '#fbf7f1', { r: 0.25, role: 'natural' }),
  B([0.6, 0.55, 0.7], [0, 0.75, 1.1], '#4f4448', { r: 0.2, role: 'natural' }),
  B([0.5, 0.5, 0.6], [0.3, 0.75, -0.3], '#4f4448', { r: 0.2, role: 'natural' }),
];
const haystack = (): Part[] => [C([1.3, 1.0, 1.3], [0, 0, 0], '#e6c46e', { rot: [0, 0, 90], role: 'natural' })];

// ---------------------------------------------------------------- landmarks

/** Upright, round and smiling. Front is +z. */
const quokka = (): Part[] => [
  S([0.8, 1.0, 0.85], [0, 0, 0], '#a47d5a', { role: 'natural' }),
  S([0.5, 0.65, 0.3], [0, 0.15, 0.3], '#d6b893', { role: 'natural' }),
  S([0.62, 0.56, 0.6], [0, 0.82, 0.16], '#a47d5a', { role: 'natural' }),
  S([0.2, 0.24, 0.12], [-0.2, 1.28, 0.1], '#8e6a4b', { role: 'natural' }),
  S([0.2, 0.24, 0.12], [0.2, 1.28, 0.1], '#8e6a4b', { role: 'natural' }),
  S([0.13, 0.1, 0.1], [0, 1.04, 0.46], '#3d2f2b', { role: 'natural' }),
  C([0.18, 0.6, 0.18], [0, 0.05, -0.4], '#8e6a4b', { rot: [70, 0, 0], role: 'natural' }),
];

const tent = (c: string): Part[] => [
  { s: 'gable', size: [2.0, 1.3, 1.6], at: [0, 0, 0], c },
  B([0.04, 0.75, 0.5], [1.0, 0, 0], '#5b4a44', { r: 0 }),
  B([0.04, 0.75, 0.5], [-1.0, 0, 0], c, { r: 0 }),
];

/** A geodesic dome: few-sided on purpose, so it reads as triangles even in the classic look. */
const dome = (): Part[] => [
  S([2.6, 2.6, 2.6], [0, -1.3, 0], '#f7ecd9', { seg: 7 }),
  B([0.6, 0.85, 0.12], [0, 0, 1.24], '#d98b67', { r: 0.04 }),
];

const campfire = (): Part[] => [
  T([1.3, 0.24, 1.3], [0, 0, 0], '#a59d93', { role: 'natural' }),
  C([0.16, 1.0, 0.16], [0, 0.12, 0], '#7d5a3e', { rot: [0, 30, 80], role: 'natural' }),
  C([0.16, 1.0, 0.16], [0, 0.12, 0], '#7d5a3e', { rot: [0, -50, 80], role: 'natural' }),
  K([0.55, 0.85, 0.55], [0, 0.12, 0], '#ff9f45'),
  K([0.32, 0.6, 0.32], [0, 0.14, 0], '#ffe08a'),
];

/** Two poles and a line of little flags between them, along local x. */
function bunting(length: number): Part[] {
  const colours = [PAL.coral, PAL.butter, PAL.sky, PAL.sage, PAL.lilac];
  const parts: Part[] = [
    C([0.12, 2.1, 0.12], [-length / 2, 0, 0], '#8a6248'),
    C([0.12, 2.1, 0.12], [length / 2, 0, 0], '#8a6248'),
    B([length, 0.04, 0.04], [0, 1.95, 0], '#f7ecd9', { r: 0 }),
  ];
  for (let x = -length / 2 + 0.5, i = 0; x < length / 2 - 0.3; x += 0.55, i++) {
    parts.push(K([0.36, 0.45, 0.06], [x, 1.5, 0], colours[i % colours.length], { seg: 3, rot: [180, 0, 0] }));
  }
  return parts;
}

/** A signpost with blank arms. The top one points down the road. */
const signpost = (): Part[] => [
  C([0.2, 2.3, 0.2], [0, 0, 0], '#8a6248'),
  B([1.5, 0.34, 0.09], [0.6, 1.75, 0], '#e9dcc0', { r: 0.03 }),
  K([0.34, 0.3, 0.09], [1.43, 1.75, 0], '#e9dcc0', { seg: 3, rot: [0, 0, -90] }),
  B([1.1, 0.3, 0.09], [-0.35, 1.25, 0], '#d6c6a8', { r: 0.03, rot: [0, 35, 0] }),
];

const boulder = (): Part[] => [
  S([1.35, 1.2, 1.3], [0, -0.1, 0], '#a39a8f', { role: 'natural' }),
  S([0.5, 0.4, 0.5], [0.55, -0.1, 0.45], '#968d82', { role: 'natural' }),
];

/** The winding gear over the mine shaft. */
const headframe = (): Part[] => [
  ...[-0.55, 0.55].flatMap((x) => [-0.55, 0.55].map((z) => B([0.14, 2.4, 0.14], [x * 0.75, 0, z], '#8a6248', { r: 0.02, rot: [z > 0 ? -10 : 10, 0, x > 0 ? 10 : -10] }))),
  B([0.9, 0.14, 1.2], [0, 2.3, 0], '#7d5a3e', { r: 0.02 }),
  T([0.9, 0.14, 0.9], [0, 2.0, 0], '#625a5e', { rot: [90, 0, 0] }),
  C([0.04, 1.6, 0.04], [0, 0.5, 0], '#4e3c34'),
];

/** The mine in the cross-section of the base's south face. Built in map units, flat
 *  against the face. The tunnel stops one block short of the gems. */
function mine(): Part[] {
  const { shaftX, endX, floorY, height } = MINE;
  const face = D + 0.016, front = D + 0.036, dark = '#33251f', wood = '#b98a5a';
  const top = groundHeight(shaftX, D) + 0.01;
  const start = shaftX - 0.17, length = endX - start;
  const parts: Part[] = [
    B([0.34, top - floorY, 0.03], [shaftX, floorY, face], dark, { r: 0 }),
    B([length, height, 0.03], [start + length / 2, floorY, face], dark, { r: 0 }),
    B([length - 0.1, 0.03, 0.04], [start + length / 2 + 0.05, floorY + 0.01, front], '#8f8a86', { r: 0 }),
  ];
  for (let y = floorY + 0.4; y < top - 0.05; y += 0.16) parts.push(B([0.26, 0.03, 0.04], [shaftX, y, front], wood, { r: 0 }));
  for (let x = shaftX + 0.5; x < endX - 0.1; x += 0.6) {
    parts.push(B([0.05, height, 0.04], [x, floorY, front], wood, { r: 0 }), B([0.24, 0.05, 0.04], [x, floorY + height - 0.05, front], wood, { r: 0 }));
  }
  // A cart by the shaft, a lamp, and a pickaxe left at the face.
  parts.push(
    B([0.3, 0.15, 0.07], [shaftX + 0.35, floorY + 0.05, front], '#7c8e94', { r: 0.02 }),
    ...[shaftX + 0.26, shaftX + 0.44].map((x) => C([0.07, 0.04, 0.07], [x, floorY + 0.02, front + 0.03], '#4e3c34', { rot: [90, 0, 0] })),
    S([0.07, 0.07, 0.07], [shaftX + 1.4, floorY + height - 0.12, front], '#ffe08a'),
    B([0.03, 0.27, 0.04], [endX - 0.14, floorY, front], '#8a6248', { r: 0, rot: [0, 0, -22] }),
    B([0.2, 0.04, 0.04], [endX - 0.08, floorY + 0.24, front], '#625a5e', { r: 0, rot: [0, 0, -22] }),
  );
  // The gems, one block past the end of the tunnel.
  const gems: [number, number, string][] = [[endX + 0.42, floorY + 0.2, '#7fe3ef'], [endX + 0.62, floorY + 0.08, '#b5f0ff'], [endX + 0.6, floorY + 0.32, '#9fd8f5']];
  for (const [x, y, c] of gems) {
    parts.push(K([0.16, 0.11, 0.16], [x, y, D], c, { seg: 4, rot: [0, 45, 0] }), K([0.16, 0.13, 0.16], [x, y - 0.13, D], c, { seg: 4, rot: [180, 45, 0] }));
  }
  return parts;
}

const roundTree = (): Part[] => catalogue('court-tree');
const pine = (): Part[] => [
  C([0.3, 0.8, 0.3], [0, 0, 0], PAL.bark, { role: 'natural' }),
  K([1.9, 1.6, 1.9], [0, 0.6, 0], PAL.fern, { t: 'leaf', role: 'natural' }),
  K([1.5, 1.4, 1.5], [0, 1.4, 0], '#5d8f52', { t: 'leaf', role: 'natural' }),
  K([1.0, 1.1, 1.0], [0, 2.1, 0], PAL.fern, { t: 'leaf', role: 'natural' }),
];
const bush = (c: string): Part[] => [S([1.4, 0.9, 1.4], [0, 0, 0], c, { t: 'leaf', role: 'natural' })];

const bridge = (): Part[] => [
  B([1.6, 0.3, 4.2], [0, 0, 0], '#c9b9a0', { r: 0.1 }),
  B([0.2, 0.5, 4.2], [-0.75, 0.3, 0], '#b3a28a', { r: 0.06 }),
  B([0.2, 0.5, 4.2], [0.75, 0.3, 0], '#b3a28a', { r: 0.06 }),
];

// ---------------------------------------------------------------- settlements

/** Lays out one settlement's buildings around its centre (cx, cz). */
function buildSettlement(s: SettlementDef, b: Baker, boats: Baker) {
  const [cx, cz] = s.at;
  const at = (dx: number, dz: number, parts: Part[], yaw = 0, scale = HOUSE, y?: number) => b.put(parts, cx + dx, cz + dz, yaw, scale, y);
  /** Houses in a ring, fronts facing the middle. */
  const ring = (ids: Part[][], r: number, start = 0) => ids.forEach((parts, i) => {
    const a = start + (i / ids.length) * Math.PI * 2;
    at(Math.sin(a) * r, Math.cos(a) * r, parts, THREE.MathUtils.radToDeg(a) + 180);
  });

  switch (s.id) {
    case 'marrowgate': {
      at(0, 0, catalogue('lane-clockhouse'), 0, 0.22);
      const towers: [number, number, number, string][] = [
        [-1.9, -1.1, 11, '#e9d3b4'], [1.3, -1.9, 9, '#cfdcd6'], [-2.2, 0.6, 8, '#ecc2b0'], [2.1, 1.0, 10, '#dccfe4'], [0, 2.2, 7, '#f0dfb6'],
      ];
      for (const [dx, dz, h, c] of towers) at(dx, dz, tower(h, c, '#6c7781'), 0, HOUSE);
      ring([catalogue('lane-bakery'), catalogue('lane-books'), catalogue('lane-pottery'), catalogue('lane-florist')], 1.25, Math.PI / 4);
      at(-0.3, -2.1, catalogue('lane-stall'), 0, 0.2);
      // Pier out into the bay, with the ferry tied up at the end.
      const deckY = 0.55, x0 = coastX(cz) - 0.7, x1 = coastX(cz) + 2.4;
      b.put([B([x1 - x0, 0.1, 0.5], [0, 0, 0], '#b08a64', { r: 0.02 })], (x0 + x1) / 2, cz + 0.2, 0, 1, deckY);
      for (let x = x0 + 0.3; x < x1; x += 0.7) for (const dz of [-0.03, 0.43]) b.put([C([0.09, 1.4, 0.09], [0, 0, 0], '#7d5a3e')], x, cz + dz, 0, 1, deckY - 1.3);
      boats.put(boat('#6884a3'), x1 - 0.4, cz + 0.85, 90, 0.4, WATER - 0.12);
      boats.put(boat('#ec9a86'), x1 - 1.6, cz - 0.55, 80, 0.28, WATER - 0.12);
      break;
    }
    case 'fernhollow':
      at(0, 0, catalogue('gazebo'), 0, 0.22);
      ring([catalogue('lane-cottage'), catalogue('lane-bakery'), recolour('lane-cottage', '#eeddb9', '#e9bbae'), catalogue('lane-florist'),
        catalogue('lane-books'), recolour('lane-cottage', '#eeddb9', '#cfdcbd')], 1.35, Math.PI / 6);
      at(0.75, 0.15, catalogue('lane-stall'), 90, 0.18);
      break;
    case 'saltmere': {
      const pastels = ['#f2c4b8', '#bfd8e6', '#f6dc9a', '#c9dcb9', '#e3cdea'];
      pastels.forEach((c, i) => at(-0.7, -1.7 + i * 0.85, recolour('lane-cottage', '#eeddb9', c), 90));
      at(-1.6, 0.1, catalogue('lane-pottery'), -90);
      at(0.22, 0, stoa(19), 0, HOUSE); // the promenade, facing the sea
      ['#ec9a86', '#a9d0ea', '#f6d88a', '#a8c79e'].forEach((c, i) => at(0.95, -1.1 + i * 0.6, beachHut(c), 90, 0.22));
      const sea = coastX(cz + 0.6) + 1.0;
      boats.put(boat('#ec9a86'), sea, cz - 1.0, 20, 0.3, WATER - 0.12);
      boats.put(boat('#a8c79e'), sea + 0.9, cz + 0.5, -15, 0.3, WATER - 0.12);
      boats.put(boat('#f6d88a'), sea + 0.2, cz + 1.7, 40, 0.3, WATER - 0.12);
      break;
    }
    case 'thistle-end':
      at(0, 0, chapel(), 30, HOUSE);
      ring([recolour('lane-cottage', '#eeddb9', '#ddd5c9'), recolour('lane-cottage', '#eeddb9', '#e5dccd'), recolour('lane-cottage', '#eeddb9', '#d3cabd')], 1.05, Math.PI * 0.35);
      break;
    case 'little-brook':
      at(-1.2, 0.8, mill(), 210, HOUSE);
      at(0.4, -0.5, recolour('lane-cottage', '#eeddb9', '#e9dcc0'), 200);
      at(0.7, 0.6, recolour('lane-cottage', '#eeddb9', '#cfe0dc'), 240);
      at(-0.5, -0.1, catalogue('lane-cottage'), 220);
      break;
    case 'oakmoor':
      at(0, 0, catalogue('lane-cottage'), 30, 0.15);
      at(-0.9, 0.5, barn(), 30, HOUSE);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, r = 0.5 + (i % 3) * 0.35;
        b.put(sheep(), 12.2 + Math.cos(a) * r * 1.1, 23.8 + Math.sin(a) * r * 0.8, i * 40, 0.17);
      }
      at(0.9, -0.5, haystack(), 0, 0.18); at(1.1, -0.15, haystack(), 30, 0.18);
      // A few quokkas have moved in with the sheep.
      for (const [qx, qz, yaw] of [[11.2, 23.4, 200], [12.9, 24.3, 120], [13.3, 23.2, 250], [11.7, 24.5, 160]]) b.put(quokka(), qx, qz, yaw, 0.15);
      break;
    case 'gorse-hill':
      at(-0.4, 0, barn(), 0, HOUSE);
      at(0.5, -0.5, silo(), 0, HOUSE);
      at(0.6, 0.6, recolour('lane-cottage', '#eeddb9', '#efe2cc'), -60, 0.14);
      for (let i = 0; i < 4; i++) at(-0.8 + i * 0.45, 1.1 + (i % 2) * 0.25, cow(), i * 70, 0.15);
      break;
    case 'wrenfield':
      at(0, 0, catalogue('lane-cottage'), -20, 0.14);
      ['#a8c79e', '#ec9a86', '#a9d0ea'].forEach((c, i) => at(-0.9 + i * 0.7, 0.85, hut(c), 10, HOUSE));
      at(0.8, -0.4, haystack(), 0, 0.16);
      break;
  }
}

// ---------------------------------------------------------------- terrain

const GROUND = {
  grass: '#a8c79e', grass2: '#9bbf8d', hill: '#b4c88c', top: '#c9cf96', sand: '#ecd5aa', seabed: '#c9b48a',
  road: '#e2c99c', wheat: ['#ecd385', '#d8bc68'], plough: ['#bb8c63', '#a57650'], meadow: ['#b9d69c', '#acc98f'],
} as const;

function groundColour(x: number, z: number, h: number): string {
  if (h < WATER - 0.05) return GROUND.seabed;
  if (h < WATER + 0.14) return GROUND.sand;
  if (roadDist([x, z]) < 0.26 || lineDist([x, z], TRAIL) < 0.15) return GROUND.road;
  if (Math.hypot(x - CAMP.at[0], z - CAMP.at[1]) < CAMP.r + 0.2) return GROUND.meadow[0];
  // Terraces: alternating bands on the flats, a darker bank on each riser.
  if (Math.hypot(x - TERRACES.at[0], z - TERRACES.at[1]) < TERRACES.r * 0.75 && h > LAND + 0.15) {
    const t = (h - LAND) / TERRACES.step, frac = t - Math.floor(t);
    if (frac > 0.1 && frac < 0.9) return '#8fa86a';
    return Math.round(t) % 2 ? '#bfd596' : '#a9c682';
  }
  const f = inField(x, z);
  if (f) return GROUND[f.f.kind][Math.floor((f.u + 10) * 2.6) % 2];
  if (h > LAND + 1.4) return GROUND.top;
  if (h > LAND + 0.55) return GROUND.hill;
  return Math.sin(x * 1.7 + z * 0.9) + Math.cos(z * 2.3 - x) > 0.6 ? GROUND.grass2 : GROUND.grass;
}

function terrain(): THREE.Mesh {
  const step = 4; // vertices per map unit
  const geo = new THREE.PlaneGeometry(W, D, W * step, D * step);
  geo.rotateX(-Math.PI / 2);
  geo.translate(W / 2, 0, D / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const fol = new Float32Array(pos.count);
  const c = new THREE.Color();
  // Grass, hills and meadows turn with the seasons; sand, roads and fields keep their colour.
  const growing = new Set<string>([GROUND.grass, GROUND.grass2, GROUND.hill, GROUND.top, ...GROUND.meadow]);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = groundHeight(x, z);
    pos.setY(i, h);
    const colour = groundColour(x, z, h);
    c.set(tone(colour)).toArray(colors, i * 3);
    fol[i] = growing.has(colour) ? FOL.grass : FOL.none;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('fol', new THREE.BufferAttribute(fol, 1));
  geo.deleteAttribute('uv');
  const out = lowPoly() ? facet(geo) : (geo.computeVertexNormals(), geo);
  const mesh = new THREE.Mesh(out, bakedMaterial);
  mesh.receiveShadow = true;
  return mesh;
}

/** The earth cross-section round the edge, from the ground down to the plinth. */
function skirt(): THREE.Mesh {
  const verts: number[] = [], colors: number[] = [];
  const top = new THREE.Color(tone('#a77b58')), low = new THREE.Color(tone('#8a6248'));
  // The material is double-sided, so the winding doesn't matter.
  const edge = (pts: V2[]) => {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const ha = groundHeight(...a), hb = groundHeight(...b);
      const quad = [[a, ha], [b, hb], [b, BASE], [a, ha], [b, BASE], [a, BASE]] as const;
      for (const [[x, z], y] of quad) {
        verts.push(x, y, z);
        (y === BASE ? low : top).toArray(colors, colors.length);
      }
    }
  };
  const n = 120, along = (f: (t: number) => V2) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  edge(along((t) => [t * W, D]));
  edge(along((t) => [W - t * W, 0]));
  edge(along((t) => [0, D - t * D]));
  edge(along((t) => [W, t * D]));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
}

function water(): THREE.Mesh {
  const depth = WATER - SEABED + 0.02;
  const geo = new THREE.BoxGeometry(W - 0.04, depth, D - 0.04);
  geo.translate(W / 2, WATER - depth / 2, D / 2);
  const mat = new THREE.MeshStandardMaterial({ color: tone(PAL.sea), transparent: true, opacity: 0.78, roughness: 0.25, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function plinth(): THREE.Mesh {
  const geo = new RoundedBoxGeometry(W + 0.9, 0.55, D + 0.9, 3, 0.18);
  geo.translate(W / 2, BASE - 0.22, D / 2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: tone(PAL.oak), roughness: 0.75 }));
  mesh.receiveShadow = true;
  return mesh;
}

// ---------------------------------------------------------------- scenery

function scenery(): Baker {
  const b = new Baker();
  let seed = 11;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const clear = (x: number, z: number) => {
    if (x < 0.6 || z < 0.6 || x > W - 0.6 || z > D - 0.6) return false;
    if (groundHeight(x, z) < WATER + 0.25) return false;
    if (roadDist([x, z]) < 0.6 || lineDist([x, z], RIVER) < 1.2 || inField(x, z)) return false;
    if (lineDist([x, z], TRAIL) < 0.5 || Math.hypot(x - CAMP.at[0], z - CAMP.at[1]) < CAMP.r + 0.4) return false;
    return SETTLEMENTS.every((s) => Math.hypot(x - s.at[0], z - s.at[1]) > PAD[s.tier] + 0.5);
  };
  const tree = (x: number, z: number) => {
    const kind = rnd();
    const parts = kind < 0.55 ? roundTree() : kind < 0.85 ? pine() : bush(rnd() < 0.5 ? PAL.moss : PAL.leaf);
    b.put(parts, x, z, rnd() * 360, 0.26 + rnd() * 0.1);
  };
  for (const [wx, wz, r, n] of WOODS) {
    for (let i = 0, placed = 0; i < n * 4 && placed < n; i++) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r, x = wx + Math.cos(a) * d, z = wz + Math.sin(a) * d;
      if (clear(x, z)) { tree(x, z); placed++; }
    }
  }
  // Loose trees and gorse across the open country.
  for (let i = 0; i < 90; i++) {
    const x = rnd() * W, z = rnd() * D;
    if (!clear(x, z)) continue;
    if (groundHeight(x, z) > LAND + 0.7) b.put(bush('#c7b24f'), x, z, rnd() * 360, 0.3);
    else if (rnd() < 0.5) tree(x, z);
  }
  // Hedges along the fields.
  for (const f of FIELDS) {
    const a = THREE.MathUtils.degToRad(f.rot);
    for (const side of [-1, 1]) {
      const ox = -Math.sin(a) * (f.size[1] / 2 + 0.12) * side, oz = Math.cos(a) * (f.size[1] / 2 + 0.12) * side;
      b.put([B([f.size[0] / 0.25, 1.0, 1.1], [0, 0, 0], PAL.fern, { r: 0.4, t: 'leaf', role: 'natural' })], f.at[0] + ox, f.at[1] + oz, -f.rot, 0.25);
    }
  }
  // Landmarks.
  b.put(boulder(), BOULDER[0], BOULDER[1], 20, 0.4, groundHeight(...BOULDER) - 0.06);
  b.put(signpost(), 9.55, 26.6, -98, 0.24);
  b.put(headframe(), MINE.shaftX, D - 0.18, 0, 0.22, groundHeight(MINE.shaftX, D - 0.18) - 0.02);
  b.add(mine(), new THREE.Matrix4());
  const [kx, kz] = CAMP.at;
  b.put(dome(), kx - 0.5, kz - 0.35, 0, 0.22);
  b.put(tent(PAL.coral), kx + 0.6, kz - 0.45, 20, 0.22);
  b.put(tent(PAL.sky), kx + 0.7, kz + 0.45, -30, 0.22);
  b.put(tent(PAL.butter), kx - 0.55, kz + 0.6, 65, 0.22);
  b.put(campfire(), kx + 0.05, kz + 0.1, 0, 0.22);
  b.put(haystack(), kx - 0.25, kz + 0.15, 90, 0.16);
  b.put(haystack(), kx + 0.3, kz + 0.2, 20, 0.16);
  b.put(bunting(8), kx + 0.05, kz - 1.0, 8, 0.22);
  // Bridges wherever a road crosses the river.
  for (const road of ROADS) for (let i = 1; i < road.length; i++) for (let j = 1; j < RIVER.length; j++) {
    const hit = crossing(road[i - 1], road[i], RIVER[j - 1], RIVER[j]);
    if (!hit) continue;
    const yaw = THREE.MathUtils.radToDeg(Math.atan2(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]));
    b.put(bridge(), hit[0], hit[1], yaw, 0.55, LAND - 0.05);
  }
  return b;
}

function crossing(a: V2, b: V2, c: V2, d: V2): V2 | null {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * r[0], a[1] + t * r[1]] : null;
}

// ---------------------------------------------------------------- the view

/** The block's conditions as the map shows them (the same values the outdoor rooms use). */
export interface MapConditions {
  mix: Partial<Record<WeatherKind, number>>;
  fx: WeatherFx;
  ground: GroundState;
  season: SeasonLook;
  /** Daylight 0–1, how golden the light is 0–1, and the game minute (for the sun's path). */
  day: number;
  gold: number;
  minute: number;
}

const MAP_NIGHT = { sky: new THREE.Color('#7b88c9'), ground: new THREE.Color('#3e3b5c'), moon: new THREE.Color('#9fb2ff') };
const MAP_GOLD = new THREE.Color('#ffc9a0');
const MAP_SNOW = new THREE.Color('#eef2f6');

/** No live weather (a new player choosing a home before the game starts): the real season
 *  (or the debug menu's), this time of day, a clear sky (or the debug menu's weather) and bare
 *  ground (or the `?snow=` and `?frost=` preview settings). */
function defaultConditions(): MapConditions {
  const look = dayLook(Date.now());
  const kind = weatherDebug.kind ?? 'clear';
  return {
    mix: { [kind]: 1 }, fx: blendFx({ [kind]: 1 }), ground: previewGround(),
    season: seasonLookAt(weatherDebug.seasonDate ?? Date.now()), ...look,
  };
}

export class RegionMap {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
  private scene = new THREE.Scene();
  private picks: THREE.Object3D[] = [];
  private boats: THREE.Mesh;
  private ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private az = Math.PI / 4;
  private azTarget = Math.PI / 4;
  private zoom = 1;
  private zoomTarget = 1;
  private target = new THREE.Vector3(W / 2, 0, D / 2);
  private targetGoal = this.target.clone();
  private selectedAt: THREE.Vector3 | null = null;
  private raf = 0;
  private last = performance.now();
  private ray = new THREE.Raycaster();
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private resizeObserver: ResizeObserver;
  private conditionsTimer?: ReturnType<typeof setInterval>;
  /** Runs after each frame, so labels can follow the map. */
  onFrame: (() => void) | null = null;
  /** The block's season, weather and time of day. Whoever opens the map
   *  sets it (in the game, from the live weather view); without it the map shows the real
   *  season and time under a clear sky. */
  conditions: (() => MapConditions) | null = null;
  private hemi!: THREE.HemisphereLight;
  private sun!: THREE.DirectionalLight;
  private sky = { top: new THREE.Color(), bottom: new THREE.Color(), css: '' };

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    const balance = lightBalance('map');
    this.renderer.toneMappingExposure = balance.exposure;
    this.hemi = new THREE.HemisphereLight(balance.sky, balance.ground, 1.9 * balance.hemi);
    this.scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(balance.sunColor, 2.1 * balance.sun);
    sun.position.set(W / 2 - 14, 22, D / 2 + 10);
    sun.target.position.set(W / 2, 0, D / 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 24, bottom: -24, near: 1, far: 70 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun, sun.target);

    this.scene.add(plinth(), skirt(), terrain(), water(), scenery().mesh());
    const boats = new Baker();
    for (const s of SETTLEMENTS) {
      const b = new Baker();
      buildSettlement(s, b, boats);
      const mesh = b.mesh();
      mesh.userData.settlement = s.id;
      this.picks.push(mesh);
      this.scene.add(mesh);
    }
    this.boats = boats.mesh();
    this.scene.add(this.boats);

    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.85, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 2;
    this.ring.visible = false;
    this.scene.add(this.ring);

    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
      this.requestDraw();
    });
    this.resizeObserver.observe(container);
    if (this.still) {
      // Keep live lighting and weather current without drawing at display refresh rate.
      this.conditionsTimer = setInterval(this.requestDraw, 1000);
    }
    document.addEventListener('visibilitychange', this.requestDraw);
    this.resize();
    this.requestDraw();
  }

  /** Map point → position in the container, in CSS pixels. */
  toScreen(id: string): { x: number; y: number } {
    const s = SETTLEMENTS.find((p) => p.id === id)!;
    const v = new THREE.Vector3(s.at[0], LAND + (s.tier === 'city' ? 2.3 : s.tier === 'town' ? 1.3 : 1.0), s.at[1]).project(this.camera);
    return { x: (v.x + 1) / 2 * this.container.clientWidth, y: (1 - v.y) / 2 * this.container.clientHeight };
  }

  /** Settlement under a container point, if any. */
  pick(x: number, y: number): string | null {
    const ndc = new THREE.Vector2(x / this.container.clientWidth * 2 - 1, -(y / this.container.clientHeight) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    return this.ray.intersectObjects(this.picks, false)[0]?.object.userData.settlement ?? null;
  }

  select(id: string | null) {
    this.requestDraw();
    const s = id ? SETTLEMENTS.find((p) => p.id === id) : null;
    this.ring.visible = !!s;
    if (!s) { this.selectedAt = null; return; }
    const r = PAD[s.tier] + 0.3;
    this.selectedAt = new THREE.Vector3(s.at[0], LAND + 0.04, s.at[1]);
    this.ring.position.copy(this.selectedAt);
    this.ring.scale.setScalar(r);
    // When zoomed in, glide towards the chosen place.
    if (this.zoomTarget > 1.05) this.targetGoal.set(s.at[0], 0, s.at[1]);
  }

  rotate(dir: 1 | -1) {
    this.azTarget += (dir * Math.PI) / 2;
    this.requestDraw();
  }

  zoomBy(f: number) {
    this.zoomTarget = THREE.MathUtils.clamp(this.zoomTarget * f, 1, 2.8);
    if (this.zoomTarget <= 1.001) this.targetGoal.set(W / 2, 0, D / 2);
    else if (this.selectedAt && f > 1 && this.zoom < 1.05) this.targetGoal.set(this.selectedAt.x, 0, this.selectedAt.z);
    this.requestDraw();
  }

  /** Pan by a screen-space drag, in CSS pixels. */
  panBy(dx: number, dy: number) {
    if (this.zoomTarget <= 1.001) return;
    const perPx = (this.camera.top - this.camera.bottom) / this.container.clientHeight;
    const right = new THREE.Vector3(Math.cos(this.az), 0, -Math.sin(this.az));
    const fwd = new THREE.Vector3(-Math.sin(this.az), 0, -Math.cos(this.az));
    this.targetGoal.addScaledVector(right, -dx * perPx).addScaledVector(fwd, dy * perPx / Math.sin(ELEVATION));
    this.targetGoal.x = THREE.MathUtils.clamp(this.targetGoal.x, 0, W);
    this.targetGoal.z = THREE.MathUtils.clamp(this.targetGoal.z, 0, D);
    this.requestDraw();
  }

  private resize() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
  }

  /** Fit the whole plinth in view for the current turn, then apply the zoom. */
  private updateCamera() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1, aspect = w / h;
    const dist = 80;
    const dir = new THREE.Vector3(Math.sin(this.az) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(this.az) * Math.cos(ELEVATION));
    this.camera.position.copy(this.target).addScaledVector(dir, dist);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
    // Extents of the plinth's corners as seen from the map's centre.
    const centre = new THREE.Vector3(W / 2, 0, D / 2);
    const view = this.camera.matrixWorldInverse;
    const origin = centre.clone().applyMatrix4(view);
    let hx = 0, hy = 0;
    for (const x of [-0.5, W + 0.5]) for (const y of [BASE - 0.5, LAND + 2.4]) for (const z of [-0.5, D + 0.5]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(view);
      hx = Math.max(hx, Math.abs(p.x - origin.x)); hy = Math.max(hy, Math.abs(p.y - origin.y));
    }
    const margin = 1.0;
    const half = Math.max(hy, hx / aspect) * margin / this.zoom;
    this.camera.left = -half * aspect; this.camera.right = half * aspect;
    this.camera.top = half; this.camera.bottom = -half;
    this.camera.updateProjectionMatrix();
  }

  private requestDraw = () => {
    if (!this.raf && !document.hidden) this.raf = requestAnimationFrame(this.loop);
  };

  private loop = () => {
    this.raf = 0;
    if (!this.still) this.raf = requestAnimationFrame(this.loop);
    if (document.hidden) return;
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const k = this.still ? 1 : Math.min(1, dt * 8);
    this.az += (this.azTarget - this.az) * k;
    this.zoom += (this.zoomTarget - this.zoom) * k;
    this.target.lerp(this.targetGoal, k);
    if (!this.still) {
      const t = now / 1000;
      this.boats.position.y = Math.sin(t * 1.4) * 0.025;
      this.ring.material.opacity = 0.6 + Math.sin(t * 3) * 0.25;
    }
    this.updateCamera();
    this.applyConditions();
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();
  };

  /** Season, weather and time of day on the map: foliage and fields, snow, frost and wet,
   *  the sun's path and strength, lit windows after dark, and the sky behind the diorama. */
  private applyConditions() {
    const c = this.conditions?.() ?? defaultConditions();
    const set = (prefix: 'uDecid' | 'uEver' | 'uGrass', tint: SeasonLook['grass']) => {
      MAP_U[`${prefix}A`].value.set(tint.a); MAP_U[`${prefix}B`].value.set(tint.b); MAP_U[`${prefix}K`].value = tint.amount;
    };
    set('uDecid', c.season.deciduous); set('uEver', c.season.evergreen); set('uGrass', c.season.grass);
    MAP_U.uSnow.value = c.ground.snow; MAP_U.uFrost.value = c.ground.frost; MAP_U.uWet.value = c.ground.wet;
    const night = 1 - c.day;
    MAP_U.uNight.value = THREE.MathUtils.smoothstep(night, 0.25, 0.85);
    // Light: dimmer under cloud, blue and low at night, golden at dawn and dusk; never black.
    const balance = lightBalance('map'), lerp = THREE.MathUtils.lerp, cloud = c.fx.cloud;
    this.hemi.intensity = 1.9 * balance.hemi * (1 - 0.12 * cloud) * lerp(0.55, 1, c.day);
    this.hemi.color.set(balance.sky).lerp(MAP_NIGHT.sky, night * 0.8).lerp(MAP_GOLD, c.gold * 0.35 * (1 - cloud * 0.6));
    this.hemi.groundColor.set(balance.ground).lerp(MAP_NIGHT.ground, night * 0.7).lerp(MAP_SNOW, c.ground.snow * 0.6);
    this.sun.intensity = 2.1 * balance.sun * (1 - 0.75 * cloud) * (1 - 0.5 * c.fx.fog) * lerp(0.25, 1, c.day);
    this.sun.color.set(balance.sunColor).lerp(MAP_GOLD, c.gold * 0.6).lerp(MAP_NIGHT.moon, night);
    this.sun.position.copy(this.sun.target.position).add(sunOffset(c.minute, this.sunTmp).multiplyScalar(1.6));
    // The sky behind the map, the same colours as over the Court.
    skyColours(c.mix, c.fx, c, this.sky.top, this.sky.bottom);
    const css = `linear-gradient(180deg, #${this.sky.top.getHexString()} 0%, #${this.sky.bottom.getHexString()} 90%)`;
    if (css !== this.sky.css) { this.container.style.background = css; this.sky.css = css; }
  }
  private sunTmp = new THREE.Vector3();

  dispose() {
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    clearInterval(this.conditionsTimer);
    document.removeEventListener('visibilitychange', this.requestDraw);
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
