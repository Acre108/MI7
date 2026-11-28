// Backdrops on screen: the rest of the building around a balcony, the street two storeys
// below and the town beyond, drawn out of focus (see shared/backdrops.ts for the table and
// docs/plan-backdrops.md for the plan).
//
// How it's drawn. The backdrop has its own scene, lit to match the room. Each frame it
// needs redrawing, it renders at half resolution into a target with a depth texture. Two
// blur passes (across, then down) soften it, more the further each pixel is from the room,
// worked out from the depth. The result is laid on the screen first, and the room is
// drawn over it as usual, so the diorama stays sharp. When nothing moves, the blurred
// image is reused.
//
// Seen from all four sides: anything above the balcony's floor that could stand between
// the camera and the balcony is in a cut group, and drops down when its side faces the
// camera, as walls do. Everything else is kept low enough (or far enough) never to get in
// the way, which `safeTop` checks as the scenery is built.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BACKDROP_GROUND_HALF, BAY_START, BAY_WIDTH, BALCONY_STOREY, STOREY_HEIGHT, STREET_LEVEL, floorOf,
  buildingSeed, buildingStoreys, buildingTint, sideStreetAfter, streetLife,
  type Address, type BackdropDef,
} from '../../../shared/backdrops';
import { ELEVATION } from '../../../shared/camera';
import { GROUND, type GroundKind } from '../../../shared/ground';
import type { WeatherFx } from '../../../shared/weather';
import { facadeTexture, groundTexture } from './textures';
import { outdoorMaterial } from './weather';
import { illustrativeMaterial, illustrativeShader } from './illustrative';
import { styleKey } from './style';
import { AvatarModel } from './avatar';
import { randomLook } from '../../../shared/avatar';
import { settings } from '../audio';

/** Debug menu: draw the backdrop blurred (as players see it), sharp (to check the geometry) or not at all. */
export const backdropDebug = { mode: 'blurred' as 'blurred' | 'sharp' | 'off' };
/** How finely the backdrop is drawn for each weather-detail setting: it's out of focus, so a
 *  lower resolution mostly shows as a softer blur. With detail off the street stays empty. */
const SCALE = { full: 0.5, light: 0.34, off: 0.34 } as const;

const S = STOREY_HEIGHT;
const BW = BAY_WIDTH;
/** The front of the home's building: the outside face of the balcony's wall. */
const FZ = -0.22;
/** How far along the street the scenery is built, each way. */
const LATERAL = 90;
/** Slope of the camera's line of sight across the ground in the diagonal views: something
 *  `d` tiles away (in x or z) can stand this many times `d` above the balcony's floor
 *  without hiding any of it. */
const SIGHT = Math.tan(ELEVATION) * Math.SQRT2;
/** How tall a dropped building's walls stay, round its section. */
const STUB = 0.14;
/** The flat roof of the storeys under the terraces, just below the terrace slabs. */
const PODIUM_TOP = -0.45;
/** The street's height below the room's floor for the backdrop being built: two storeys down
 *  for a balcony (STREET_LEVEL), level for a garden (BackdropDef.level). */
let STREET = STREET_LEVEL;
/** Your row is drawn on this layer as well, for the depth pass (Backdrop.occlude). */
const OCCLUDE_LAYER = 1;
/** Most people out walking at once, and how far along the street they go each way. */
const WALKERS = 16;
const WALK_SPAN = 34;

/** A group that drops when its side faces the camera, down to `pivot`. Walls go in `body`
 *  (they squash to a stub), roofs in `roof` (they hide), and the section caps that show
 *  once it's down in `caps`. */
interface CutKit { side: 'n' | 's'; pivot: number; body: Kit; roof: Kit; caps: Kit }

// ---------------------------------------------------------------- helpers

function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Geo = THREE.BufferGeometry;
/** Texture coordinates in world units: `w` across, `h` up (from `oy`), `ox` along x. Faces
 *  looking up or down map x and z. */
interface UV { w: number; h: number; ox: number; oy: number }
const PLAIN: UV = { w: 1, h: 1, ox: 0, oy: 0 };

function worldUV(g: Geo, uv: UV) {
  const p = g.attributes.position, n = g.attributes.normal;
  const out = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    if (ny > 0.6) { out[i * 2] = x / uv.w; out[i * 2 + 1] = z / uv.w; }
    else if (nz >= nx) { out[i * 2] = (x - uv.ox) / uv.w; out[i * 2 + 1] = (y - uv.oy) / uv.h; }
    else { out[i * 2] = z / uv.w; out[i * 2 + 1] = (y - uv.oy) / uv.h; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(out, 2));
}

function boxGeo(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Geo {
  const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)).toNonIndexed();
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

/** A pitched roof with its ridge along x: eaves at height `y`, front at `zf`, back at `zb`. */
function gableGeo(x0: number, x1: number, y: number, zf: number, zb: number, h: number): Geo {
  const zm = (zf + zb) / 2, top = y + h;
  const P = (x: number, yy: number, z: number) => [x, yy, z];
  const tri = (a: number[], b: number[], c: number[]) => [...a, ...b, ...c];
  const f0 = P(x0, y, zf), f1 = P(x1, y, zf), b0 = P(x0, y, zb), b1 = P(x1, y, zb), r0 = P(x0, top, zm), r1 = P(x1, top, zm);
  const s = zf > zb ? 1 : -1; // keep faces wound outwards whichever way the roof faces
  const pos = s > 0
    ? [...tri(f0, f1, r1), ...tri(f0, r1, r0), ...tri(b1, b0, r0), ...tri(b1, r0, r1), ...tri(b0, f0, r0), ...tri(f1, b1, r1)]
    : [...tri(f1, f0, r0), ...tri(f1, r0, r1), ...tri(b0, b1, r1), ...tri(b0, r1, r0), ...tri(f0, b0, r0), ...tri(b1, f1, r1)];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Geometry gathered by material, merged into one mesh per material at the end. */
class Kit {
  private parts = new Map<THREE.Material, Geo[]>();
  add(m: THREE.Material, g: Geo, uv: UV = PLAIN) {
    const geo = g.index ? g.toNonIndexed() : g;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    worldUV(geo, uv);
    for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') geo.deleteAttribute(name);
    let list = this.parts.get(m);
    if (!list) this.parts.set(m, list = []);
    list.push(geo);
  }
  box(m: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, uv?: UV) {
    this.add(m, boxGeo(x0, y0, z0, x1, y1, z1), uv);
  }
  build(offsetY = 0): THREE.Group {
    const g = new THREE.Group();
    for (const [m, list] of this.parts) {
      const merged = mergeGeometries(list);
      for (const geo of list) geo.dispose();
      if (!merged) continue;
      if (offsetY) merged.translate(0, -offsetY, 0);
      g.add(new THREE.Mesh(merged, m));
    }
    g.position.y = offsetY;
    this.parts.clear();
    return g;
  }
}

// ---------------------------------------------------------------- materials
// Made once and kept: rebuilding a backdrop for every room shouldn't grow the shader cache.

const GLOW = { uLit: { value: 0 }, uGlow: { value: 0 } };
const matCache = new Map<string, THREE.Material>();
function mat(key: string, make: () => THREE.Material): THREE.Material {
  // Per style, so the backdrop takes the room's painted light (render/illustrative.ts) when it has it.
  key = `${key}|${styleKey()}`;
  let m = matCache.get(key);
  if (!m) matCache.set(key, m = make());
  return m;
}
const plain = (c: string, rough = 0.85, metal = 0) => mat(`plain|${c}|${rough}|${metal}`, () =>
  outdoorMaterial(illustrativeMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal }))));
const leafy = (c: string, foliage: 'deciduous' | 'evergreen' = 'deciduous') => mat(`leaf|${c}|${foliage}`, () =>
  outdoorMaterial(illustrativeMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 })), false, foliage));
const groundMat = (k: GroundKind) => mat(`ground|${k}`, () => {
  if (GROUND[k].water) return new THREE.MeshStandardMaterial({ color: '#5f93a8', roughness: 0.18, metalness: 0.05 });
  const t = groundTexture(k).clone();
  t.needsUpdate = true;
  return outdoorMaterial(illustrativeMaterial(new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 })), false, GROUND[k].grows ? 'grass' : undefined);
});
/** A lamp head: glows warm after dark (GLOW.uGlow). */
const lampHead = () => mat('lamp-head', () => {
  const m = new THREE.MeshStandardMaterial({ color: '#fff4dc', emissive: '#ffd58a', roughness: 0.4 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = GLOW.uGlow;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 0.15 + 2.6 * uGlow;');
  };
  m.customProgramCacheKey = () => 'backdrop-lamp';
  return m;
});

// Facade cells: one window (half a bay wide, a storey tall), a ground floor bay with its
// door, a shopfront, or blank wall. Each is painted onto a canvas in the building's colour,
// with a glow mask for the glass that lights some windows after dark.
type Cell = 'window' | 'door' | 'shop' | 'blank';
const texCache = new Map<string, { map: THREE.Texture; glow: THREE.Texture }>();
function plasterCanvas(x: CanvasRenderingContext2D, w: number, h: number, tint: string, seed: number) {
  x.fillStyle = tint; x.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < w * h / 40; i++) {
    x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.05)';
    x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}
function cellTextures(kind: 'brick' | 'render', cell: Cell, tint: string, trim: string, door: string, accent: string) {
  const key = `${kind}|${cell}|${tint}|${trim}|${door}|${accent}|${styleKey()}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const widthUnits = cell === 'door' || cell === 'shop' ? BW : BW / 2;
  const U = 36; // pixels per world unit
  const W = Math.round(widthUnits * U), H = Math.round(S * U);
  const [c, x] = canvas2d(W, H), [g, gx] = canvas2d(W, H);
  gx.fillStyle = '#000'; gx.fillRect(0, 0, W, H);
  if (kind === 'brick') {
    const img = facadeTexture().image as CanvasImageSource;
    for (let yy = 0; yy < H; yy += U) for (let xx = 0; xx < W; xx += U) x.drawImage(img, xx, yy, U, U);
    x.globalCompositeOperation = 'multiply'; x.fillStyle = tint; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'source-over';
  } else plasterCanvas(x, W, H, tint, key.length * 131);
  // y is measured up from the floor of the storey, in world units.
  const rect = (ctx: CanvasRenderingContext2D, col: string, ux: number, uy: number, uw: number, uh: number) => {
    ctx.fillStyle = col; ctx.fillRect(Math.round(ux * U), Math.round(H - (uy + uh) * U), Math.round(uw * U), Math.round(uh * U));
  };
  const glass = (ux: number, uy: number, uw: number, uh: number, bars = true) => {
    rect(x, trim, ux - 0.1, uy - 0.1, uw + 0.2, uh + 0.2);
    const gr = x.createLinearGradient(0, H - (uy + uh) * U, 0, H - uy * U);
    gr.addColorStop(0, '#6f8597'); gr.addColorStop(1, '#2c3845');
    x.fillStyle = gr; x.fillRect(ux * U, H - (uy + uh) * U, uw * U, uh * U);
    if (bars) { rect(x, trim, ux + uw / 2 - 0.035, uy, 0.07, uh); rect(x, trim, ux, uy + uh * 0.55, uw, 0.06); }
    rect(gx, '#fff', ux, uy, uw, uh);
    if (bars) { rect(gx, '#000', ux + uw / 2 - 0.035, uy, 0.07, uh); rect(gx, '#000', ux, uy + uh * 0.55, uw, 0.06); }
  };
  const lintel = (ux: number, uy: number, uw: number) => {
    if (kind === 'brick') rect(x, 'rgba(70,30,20,0.35)', ux - 0.15, uy, uw + 0.3, 0.22);
    else rect(x, 'rgba(255,255,255,0.5)', ux - 0.15, uy, uw + 0.3, 0.14);
  };
  if (cell === 'window') {
    const w = 1.3, h = 1.75, sx = (widthUnits - w) / 2;
    glass(sx, 0.95, w, h);
    lintel(sx, 0.95 + h + 0.1, w);
    rect(x, trim, sx - 0.2, 0.75, w + 0.4, 0.12); // sill
  } else if (cell === 'door') {
    // A front door with a fanlight and a step on the left, a window on the right.
    rect(x, trim, 1.0, 0, 1.5, 2.65);
    rect(x, door, 1.15, 0.12, 1.2, 2.1);
    rect(x, 'rgba(255,255,255,0.18)', 1.3, 0.3, 0.38, 0.75); rect(x, 'rgba(255,255,255,0.18)', 1.82, 0.3, 0.38, 0.75);
    rect(x, 'rgba(255,255,255,0.18)', 1.3, 1.25, 0.38, 0.75); rect(x, 'rgba(255,255,255,0.18)', 1.82, 1.25, 0.38, 0.75);
    glass(1.2, 2.28, 1.1, 0.3, false);
    rect(x, '#b9b2a6', 0.85, 0, 1.8, 0.12);
    glass(5.0, 0.8, 1.9, 1.75);
    lintel(5.0, 2.65, 1.9);
  } else if (cell === 'shop') {
    rect(x, accent, 0, 2.35, BW, 0.6); // fascia
    rect(x, 'rgba(255,255,255,0.75)', 1.4, 2.53, BW - 2.8, 0.24); // its lettering, blurred to a stripe
    rect(x, trim, 0.25, 0, BW - 0.5, 2.3);
    glass(0.5, 0.45, 5.2, 1.75);
    rect(x, door, 6.3, 0.05, 1.2, 2.15);
    glass(6.45, 1.35, 0.9, 0.7, false);
  }
  const t = { map: new THREE.CanvasTexture(c), glow: new THREE.CanvasTexture(g) };
  for (const tex of [t.map, t.glow]) { tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4; }
  texCache.set(key, t);
  return t;
}
function canvas2d(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

/** Facade material: the painted cells, with some windows lit after dark. Which ones is a
 *  hash of the cell and the wall it's on, so the pattern is fixed but not regular. */
function facadeMat(kind: 'brick' | 'render', cell: Cell, tint: string, trim: string, door = '#3b3b3b', accent = '#2f5d50') {
  return mat(`facade|${kind}|${cell}|${tint}|${trim}|${door}|${accent}`, () => {
    const t = cellTextures(kind, cell, tint, trim, door, accent);
    const m = new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.glow, emissive: '#ffc982', roughness: 0.92 });
    const across = cell === 'door' || cell === 'shop' ? 2 : 1;
    m.onBeforeCompile = (sh) => {
      illustrativeShader(sh);
      sh.uniforms.uLit = GLOW.uLit;
      sh.uniforms.uGlow = GLOW.uGlow;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBdWorld;\nvarying vec3 vBdNormal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBdWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvBdNormal = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uLit;\nuniform float uGlow;\nvarying vec3 vBdWorld;\nvarying vec3 vBdNormal;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec3 bdCell = vec3(floor(vEmissiveMapUv * vec2(${across}.0, 1.0)), floor(dot(vBdWorld, vBdNormal) * 2.0 + 0.5));
          float bdH = fract(sin(dot(bdCell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          totalEmissiveRadiance *= step(bdH, uLit) * (0.55 + 0.45 * fract(bdH * 17.31)) * uGlow;`);
    };
    m.customProgramCacheKey = () => `backdrop-facade-${across}-${styleKey()}`;
    return m;
  });
}

/** A soft round pool of lamplight on the ground, faded in after dark. */
let poolTex: THREE.Texture | null = null;
const poolMat = () => mat('pool', () => {
  if (!poolTex) {
    const [c, x] = canvas2d(64, 64);
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,214,150,0.9)'); g.addColorStop(1, 'rgba(255,214,150,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    poolTex = new THREE.CanvasTexture(c);
  }
  return new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false });
}) as THREE.MeshBasicMaterial;

/** What a dropped building shows on top: a floor plan, one bay per repeat, with the walls
 *  between flats and rooms drawn in, like a doll's house with its upper floors lifted off. */
const sectionMat = () => mat('section', () => {
  const [c, x] = canvas2d(128, 128);
  x.fillStyle = '#e6dac6'; x.fillRect(0, 0, 128, 128);
  x.fillStyle = 'rgba(150,120,90,0.12)';
  for (let i = 0; i < 128; i += 9) x.fillRect(0, i, 128, 1); // floorboards
  x.fillStyle = '#8f7e6b';
  x.fillRect(0, 0, 6, 128); // the wall between two flats
  x.fillRect(0, 0, 128, 5); // the spine wall, front rooms from back
  x.fillRect(64, 0, 4, 46); x.fillRect(64, 70, 4, 58); // a room wall, with its doorway
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
});

// ---------------------------------------------------------------- blur passes

const QUAD_VERT = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
/** One direction of the blur. Each pixel's radius grows with its distance from the room
 *  (rebuilt in world space from the depth), so near walls stay crisper than the far street. */
const BLUR_FRAG = /* glsl */`
  uniform sampler2D tColor; uniform sampler2D tDepth;
  uniform vec2 uStep; uniform mat4 uInvViewProj;
  uniform vec3 uBoxMin; uniform vec3 uBoxMax;
  uniform float uBase; uniform float uPerUnit; uniform float uMaxPx; uniform float uPxPerUnit;
  varying vec2 vUv;
  float radius(vec2 uv) {
    float d = texture2D(tDepth, uv).r;
    if (d >= 0.9999) return uMaxPx; // open sky: as soft as anything
    vec4 w = uInvViewProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    vec3 p = w.xyz / w.w;
    vec3 q = max(max(uBoxMin - p, p - uBoxMax), 0.0);
    return min(uMaxPx, (uBase + length(q) * uPerUnit) * uPxPerUnit);
  }
  void main() {
    float r = radius(vUv);
    vec4 sum = vec4(0.0); float wsum = 0.0;
    for (int i = -6; i <= 6; i++) {
      float f = float(i) / 6.0;
      float wt = exp(-f * f * 2.2);
      sum += texture2D(tColor, vUv + uStep * f * r) * wt;
      wsum += wt;
    }
    gl_FragColor = sum / wsum;
  }`;
/** Lay the blurred backdrop on the screen. The target holds light-linear, premultiplied
 *  colour; tone mapping and the output colour space are applied here, as the room's own
 *  materials get them. */
const COMPOSITE_FRAG = /* glsl */`
  uniform sampler2D tColor; varying vec2 vUv;
  void main() {
    vec4 c = texture2D(tColor, vUv);
    if (c.a < 0.003) discard;
    gl_FragColor = vec4(c.rgb / c.a, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * c.a, c.a);
  }`;

// ---------------------------------------------------------------- street life

interface Mover { obj: THREE.Object3D; x: number; z: number; dir: number; speed: number; wait: number; span: number; lanes: number[] }

// ---------------------------------------------------------------- the backdrop

interface Building { b: number; x0: number; x1: number; storeys: number; tint: string; door: string }

export class Backdrop {
  /** True while the current room has a backdrop. */
  active = false;
  private scene = new THREE.Scene();
  private root = new THREE.Group();
  private hemi = new THREE.HemisphereLight();
  private sun = new THREE.DirectionalLight();
  private fog = new THREE.Fog('#ffffff', 60, 200);
  /** Pieces that drop on the camera's side: north (your building above the balcony) and
   *  south (the row across the way, above its ground floor). */
  private cuts: { side: 'n' | 's'; body: THREE.Group; roof: THREE.Group; stub: number; cut: number }[] = [];
  private roomMin = new THREE.Vector3();
  private roomMax = new THREE.Vector3();
  /** The terrace slab under the room, and the room's size: the neighbours' terraces copy them. */
  private base = new THREE.Box3();
  private room = { width: 6, depth: 4, height: 3 };
  /** Where the storeys under the terraces end and the street begins. */
  private front = 4.9;
  private depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });

  // street life
  private walkers: { model: AvatarModel; x: number; z: number; dir: number; speed: number }[] = [];
  /** The walkers' models, kept out of `root` so clearing it doesn't dispose their shared parts. */
  private walkerGroup = new THREE.Group();
  private walkerLanes: [number, number][] = [];
  private movers: Mover[] = [];
  private def: BackdropDef | null = null;
  private dummy = new THREE.Object3D();

  // drawing
  private rt: THREE.WebGLRenderTarget;
  private blurA: THREE.WebGLRenderTarget;
  private blurB: THREE.WebGLRenderTarget;
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private quadScene = new THREE.Scene();
  private blurMat: THREE.ShaderMaterial;
  private compositeMat: THREE.ShaderMaterial;
  private lastCam = new Float32Array(32);
  private lastDraw = -Infinity;
  private moving = true;
  private lastMode = backdropDebug.mode;
  private size = new THREE.Vector2();

  constructor() {
    this.scene.add(this.hemi, this.sun, this.sun.target, this.root, this.walkerGroup);
    this.scene.fog = this.fog;
    const opts = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4) });
    this.blurA = new THREE.WebGLRenderTarget(4, 4, opts);
    this.blurB = new THREE.WebGLRenderTarget(4, 4, opts);
    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: null }, tDepth: { value: this.rt.depthTexture }, uStep: { value: new THREE.Vector2() },
        uInvViewProj: { value: new THREE.Matrix4() }, uBoxMin: { value: this.roomMin }, uBoxMax: { value: this.roomMax },
        uBase: { value: 0.03 }, uPerUnit: { value: 0.011 }, uMaxPx: { value: 9 }, uPxPerUnit: { value: 30 },
      },
    });
    this.compositeMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT, fragmentShader: COMPOSITE_FRAG, depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: this.blurB.texture } },
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compositeMat);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  // ------------------------------------------------------------ building
  clear() {
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    this.root.clear();
    this.cuts = [];
    this.walkers = []; this.walkerGroup.clear();
    this.walkerLanes = []; this.movers = [];
    this.def = null;
    this.active = false;
  }

  /** Build the scenery for a room `width` × `depth` with walls `height` tall. */
  /** Build the scenery for a room `width` × `depth` with walls `height` tall, whose terrace
   *  slab (the diorama's base) is `base`. The storeys below it step forward to the slab's
   *  front edge, so the terrace is their roof, and the neighbours' terraces match it exactly. */
  build(def: BackdropDef, address: Address, room: { width: number; depth: number; height: number; base: THREE.Box3 }) {
    this.clear();
    this.def = def;
    this.active = true;
    this.moving = true;
    this.base.copy(room.base);
    this.room = room;
    this.front = room.base.max.z;
    this.roomMin.set(room.base.min.x, room.base.min.y, room.base.min.z);
    this.roomMax.set(room.base.max.x, room.height, room.base.max.z);
    const fixed = new Kit();
    // Your row: everything that stands right round the terrace, so it also goes into the
    // room's depth (see `occlude`) and the room tucks in behind it where it should.
    const near = new Kit();
    const cutKits: CutKit[] = [];
    const cutKit = (side: 'n' | 's', pivot: number, caps = fixed) => {
      let k = cutKits.find((c) => c.side === side && c.pivot === pivot);
      if (!k) cutKits.push(k = { side, pivot, body: new Kit(), roof: new Kit(), caps });
      return k;
    };
    // At ground level the room is a garden behind its house: the whole house drops when the
    // camera is north, down to its floor plan, and the neighbours have gardens, not terraces.
    const ground = def.level === 'ground';
    // A flat's floor sets how far down the street is.
    STREET = ground ? 0 : -floorOf(address) * S;
    const north = cutKit('n', ground ? 0 : PODIUM_TOP, near);
    const r = rng(buildingSeed(address.place, address.building) * 7 + address.bay + 1);

    // Ground: the bands from the front of the lower storeys outwards, and a wide base beyond.
    let z = this.front;
    const bandAt: { z0: number; z1: number; use: string; ground: GroundKind }[] = [];
    for (const band of def.bands) { bandAt.push({ z0: z, z1: z + band.depth, use: band.use, ground: band.ground }); z += band.depth; }
    const across = z;
    const baseKind: GroundKind = def.bands.some((b) => b.use === 'sea') ? 'w' : def.bands.some((b) => b.use === 'field') ? 'g' : 'p';
    const groundY = (use: string) => STREET + (use === 'pavement' ? 0.12 : use === 'beach' ? -0.45 : use === 'sea' ? -0.85 : 0);
    fixed.box(groundMat(baseKind), -BACKDROP_GROUND_HALF, STREET - 1.2, -BACKDROP_GROUND_HALF, BACKDROP_GROUND_HALF, groundY(baseKind === 'w' ? 'sea' : 'road') - 0.01, BACKDROP_GROUND_HALF, { w: 2, h: 2, ox: 0, oy: 0 });
    for (const b of bandAt) {
      const z1 = b.use === 'sea' ? BACKDROP_GROUND_HALF : b.z1;
      fixed.box(groundMat(b.ground), -BACKDROP_GROUND_HALF, STREET - 1, b.z0, BACKDROP_GROUND_HALF, groundY(b.use), z1, { w: 2, h: 2, ox: 0, oy: 0 });
    }
    // Kerbs where a pavement meets the road.
    const kerb = plain('#c9c2b6', 0.8);
    for (let i = 0; i < bandAt.length - 1; i++) {
      const a = bandAt[i], b = bandAt[i + 1];
      if ((a.use === 'pavement') !== (b.use === 'pavement') && (a.use === 'road' || b.use === 'road')) {
        fixed.box(kerb, -BACKDROP_GROUND_HALF, STREET - 0.2, a.z1 - 0.12, BACKDROP_GROUND_HALF, STREET + 0.14, a.z1 + 0.12);
      }
    }
    // The ground behind the building, under the far rows: as the base.
    fixed.box(groundMat(baseKind === 'w' ? 'p' : baseKind), -BACKDROP_GROUND_HALF, STREET - 1, -BACKDROP_GROUND_HALF, BACKDROP_GROUND_HALF, STREET + 0.005, this.front, { w: 2, h: 2, ox: 0, oy: 0 });

    // Your building and its neighbours along the street, each bay with a terrace on the roof
    // of the storeys below.
    const row = this.row(def, address);
    for (const bd of row) {
      if (ground) this.building(north.body, north, def, bd, address, -1, FZ, false, undefined, 0);
      else this.building(near, north, def, bd, address, -1, FZ, false, this.front);
    }
    for (const bd of row) for (let bay = 0; bay < def.baysPerBuilding; bay++) {
      if (bd.b === address.building && bay === address.bay) continue; // that one is yours: the room itself
      const shift = bd.x0 + bay * BW - BAY_START, r2 = rng(buildingSeed(address.place, bd.b) + bay * 977);
      if (ground) this.neighbourGarden(near, north.body, shift, r2);
      else this.neighbourTerrace(near, north.body, shift, r2);
    }
    const groundTop = STREET + S;
    let southCut = false;

    // Across the way.
    if (def.opposite.kind === 'shops' || def.opposite.kind === 'terrace') {
      const opp = row.map((bd, i) => ({ ...bd, b: 1000 + bd.b, tint: def.opposite.tints[(buildingSeed(address.place, bd.b + 500) + i) % def.opposite.tints.length],
        storeys: def.storeys + (buildingSeed(address.place, bd.b * 3 + 11) % (def.storeysVary + 1)) }));
      // Only what could hide the balcony needs to drop: work it out from the gap.
      const room = this.roomMax.z;
      for (const bd of opp) {
        const top = STREET + bd.storeys * S + (def.facade.roof === 'flat' ? 0.6 : def.depth * 0.38);
        const cut = top > SIGHT * (across - room) - 0.5;
        southCut ||= cut;
        this.building(fixed, cut ? cutKit('s', groundTop) : null, def, bd, address, 1, across, def.opposite.kind === 'shops');
      }
    }
    // Rows further off, behind your building and behind the far side, just to fill the view.
    // From the north everything in front drops, so your building's cut isn't left alone; the
    // far side drops only where it has to.
    if (def.bands.every((b) => b.use !== 'field')) {
      const behind = FZ - def.depth - 5.5;
      const back = cutKit('n', groundTop);
      this.farRow(fixed, back, def, address, row, behind, -1, 0);
      this.farRow(fixed, back, def, address, row, behind - def.depth - 6, -1, 1);
      if (def.opposite.kind !== 'none') this.farRow(fixed, southCut ? cutKit('s', groundTop) : null, def, address, row, across + def.depth + 5, 1, 2);
    }

    this.streetThings(fixed, def, address, bandAt, row, r);

    this.root.add(fixed.build());
    const occluders = [near.build()];
    this.root.add(occluders[0]);
    for (const k of cutKits) {
      const body = k.body.build(k.pivot), roof = k.roof.build(k.pivot);
      const box = new THREE.Box3().setFromObject(body);
      const height = Math.max(0.5, box.max.y - k.pivot);
      this.root.add(body, roof);
      this.cuts.push({ side: k.side, body, roof, stub: STUB / height, cut: 1 });
      if (k === north) occluders.push(body, roof);
    }
    for (const g of occluders) g.traverse((o) => o.layers.enable(OCCLUDE_LAYER));
    this.buildLife(def, bandAt, address);
  }

  /** The buildings of your row, left to right, with a gap at each side street. */
  private row(def: BackdropDef, a: Address): Building[] {
    const width = def.baysPerBuilding * BW;
    const gap = def.buildingsPerBlock === 1 ? 6 : 8;
    const make = (b: number, x0: number): Building => ({
      b, x0, x1: x0 + width, storeys: buildingStoreys(def, a.place, b, a.building),
      tint: buildingTint(def, a.place, b), door: def.facade.doors[buildingSeed(a.place, b * 5 + 1) % def.facade.doors.length],
    });
    const out = [make(a.building, BAY_START - a.bay * BW)];
    for (let b = a.building + 1, x = out[0].x1; x < LATERAL; b++) {
      x += sideStreetAfter(def, b - 1) ? gap : 0;
      const bd = make(b, x); out.push(bd); x = bd.x1;
    }
    for (let b = a.building - 1, x = out[0].x0; x > -LATERAL; b--) {
      x -= sideStreetAfter(def, b) ? gap : 0;
      const bd = make(b, x - width); out.unshift(bd); x = bd.x0;
    }
    return out;
  }

  /** One building. `face` is the way its front looks: -1 for your row (its front faces the
   *  street at +z), 1 for the row across the way (front at `front`, facing back at you).
   *  With `podium`, the storeys below the terraces step forward to it and carry the
   *  terraces on their roof; the storeys above stand back at `front`. */
  private building(lower: Kit, cut: CutKit | null, def: BackdropDef, bd: Building, a: Address, face: -1 | 1, front = FZ, shops = false, podium?: number, splitAt?: number) {
    const upper = cut?.body ?? lower;
    const { x0, x1 } = bd;
    const zf = front, zb = face < 0 ? front - def.depth : front + def.depth;
    const [zA, zB] = face < 0 ? [zb, zf] : [zf, zb];
    // The lower storeys reach out to the podium's front, when there is one.
    const lowF = podium ?? zf;
    const [lA, lB] = face < 0 ? [zb, lowF] : [lowF, zb];
    const top = STREET + bd.storeys * S;
    const kind = def.facade.kind;
    const trim = def.facade.trim;
    const cellUV: UV = { w: BW / 2, h: S, ox: x0, oy: STREET };
    const bayUV: UV = { w: BW, h: S, ox: x0, oy: STREET };
    const accent = def.opposite.awnings.length ? def.opposite.awnings[(bd.b * 7) % def.opposite.awnings.length] : bd.door;
    const ground = facadeMat(kind, shops ? 'shop' : 'door', bd.tint, trim, bd.door, accent);
    const windows = facadeMat(kind, 'window', bd.tint, trim);
    const groundTop = STREET + S;
    // Your row is cut at the podium's roof (behind a garden, at the ground); the far side's at
    // the top of its ground floor.
    const split = splitAt ?? (podium !== undefined ? PODIUM_TOP : groundTop);
    // On the first floor the terraces' roof is lower than the top of the ground floor: the
    // ground floor stops under it.
    const podiumLow = podium !== undefined && split < groundTop;
    lower.box(ground, x0, STREET, lA, x1, podiumLow ? split : groundTop, lB, bayUV);
    if (split > groundTop) lower.box(windows, x0, groundTop, lA, x1, split, lB, cellUV);
    upper.box(windows, x0, podiumLow ? split : Math.max(split, groundTop), zA, x1, top, zB, cellUV);
    if (podium !== undefined) {
      // The podium's flat roof, between and under the terraces, with a coping along its edge.
      lower.box(plain('#a39d94', 0.9), x0, PODIUM_TOP, zf, x1, this.base.min.y, lowF);
      lower.box(plain(trim, 0.85), x0, PODIUM_TOP - 0.12, lowF - 0.02, x1, PODIUM_TOP + 0.02, lowF + 0.08);
    }
    if (cut) cut.caps.box(sectionMat(), x0 + 0.03, split + STUB, zA + 0.03, x1 - 0.03, split + STUB + 0.02, zB - 0.03, { w: BW, h: 1, ox: 0, oy: 0 });
    // String courses at each floor, and a cornice at the top: ledges that catch the snow.
    const ledge = plain(trim, 0.8);
    const out = (d: number) => (face < 0 ? zf + d : zf - d);
    const outLow = (d: number) => (face < 0 ? lowF + d : lowF - d);
    for (let k = 1; k < bd.storeys; k++) {
      const y = STREET + k * S;
      if (Math.abs(y - split) < 0.6) continue; // the podium's coping, or under the terraces
      const below = y < split;
      (below ? lower : upper).box(ledge, x0, y - 0.07, below ? lowF : zf, x1, y + 0.07, below ? outLow(0.1) : out(0.1));
    }
    if (shops) {
      // Striped awnings over the shopfronts, one per bay.
      for (let i = 0; i < def.baysPerBuilding; i++) {
        const c = def.opposite.awnings[(bd.b + i * 3) % def.opposite.awnings.length];
        const g = new THREE.BoxGeometry(BW - 1.2, 0.06, 1.5);
        g.rotateX(face < 0 ? 0.35 : -0.35);
        g.translate(x0 + i * BW + BW / 2, groundTop - 0.75, out(0.7));
        lower.add(plain(c, 0.9), g);
      }
    }
    // The roof.
    const roofKit = cut?.roof ?? lower;
    if (def.facade.roof === 'flat') {
      roofKit.box(plain('#8d8781', 0.9), x0 + 0.02, top, zA + 0.02, x1 - 0.02, top + 0.12, zB - 0.02);
      roofKit.box(ledge, x0, top, zf, x1, top + 0.6, out(0.35)); // parapet and coping along the front
      roofKit.box(plain(trim, 0.85), x0, top + 0.6, zf, x1, top + 0.72, out(0.4));
    } else {
      const h = def.depth * 0.38;
      const c = def.facade.roof === 'slate' ? '#5f6872' : '#a85f43';
      roofKit.add(plain(c, 0.8), gableGeo(x0 - 0.08, x1 + 0.08, top, out(0.35), face < 0 ? zb - 0.35 : zb + 0.35, h));
    }
    if (def.facade.chimneys) {
      // A stack on each party wall, set back from the front.
      const ridge = def.facade.roof === 'flat' ? top + 0.1 : top + def.depth * 0.38;
      const zc = (zf + zb) / 2 + (face < 0 ? -0.5 : 0.5);
      const brick = facadeMat(kind === 'brick' ? 'brick' : 'render', 'blank', bd.tint, trim);
      roofKit.box(brick, x0 - 0.55, ridge - 1.2, zc - 0.45, x0 + 0.55, ridge + 1.3, zc + 0.45, cellUV);
      roofKit.box(ledge, x0 - 0.62, ridge + 1.3, zc - 0.52, x0 + 0.62, ridge + 1.42, zc + 0.52);
      for (const dx of [-0.3, 0, 0.3]) {
        const pot = new THREE.CylinderGeometry(0.1, 0.12, 0.42, 7);
        pot.translate(x0 + dx, ridge + 1.63, zc);
        roofKit.add(plain('#b8674a', 0.8), pot);
      }
    }
  }

  /** A neighbour's terrace: the same slab and railings as yours (World.buildRailings), moved
   *  `shift` along the row, with a few of their things. */
  private neighbourTerrace(fixed: Kit, north: Kit, shift: number, r: () => number) {
    const b = this.base, W = this.room.width, D = this.room.depth;
    fixed.box(plain('#cbc3b8', 0.85), b.min.x + shift, b.min.y, b.min.z, b.max.x + shift, 0, b.max.z);
    const metal = plain('#5f6b66', 0.5, 0.4), cap = plain('#e9e1d2', 0.8);
    const H = 0.78;
    // Railings along the front and both sides, where yours run.
    const xw = -0.27 + shift, xe = W + 0.27 + shift, zr = D + 0.27, z0 = FZ + 0.1;
    for (let i = 0; i <= Math.round(xe - xw); i++) { const x = xw + (i * (xe - xw)) / Math.round(xe - xw); north.box(metal, x - 0.035, 0, zr - 0.035, x + 0.035, H, zr + 0.035); }
    for (const x of [xw, xe]) for (let zz = z0; zz < zr; zz += 1) north.box(metal, x - 0.035, 0, zz - 0.035, x + 0.035, H, zz + 0.035);
    north.box(cap, xw - 0.035, H - 0.035, zr - 0.035, xe + 0.035, H + 0.035, zr + 0.035);
    north.box(metal, xw, H * 0.5 - 0.018, zr - 0.018, xe, H * 0.5 + 0.018, zr + 0.018);
    for (const x of [xw, xe]) {
      north.box(cap, x - 0.035, H - 0.035, z0, x + 0.035, H + 0.035, zr);
      north.box(metal, x - 0.018, H * 0.5 - 0.018, z0, x + 0.018, H * 0.5 + 0.018, zr);
    }
    const x0 = xw + 0.2, x1 = xe - 0.2;
    // Their things: low, so nothing of theirs ever stands in front of yours.
    const pots = Math.floor(r() * 4);
    for (let i = 0; i < pots; i++) {
      const px = x0 + 0.5 + r() * (x1 - x0 - 1), pz = FZ + 0.5 + r() * 1.2;
      const pot = new THREE.CylinderGeometry(0.22, 0.17, 0.4, 8); pot.translate(px, 0.2, pz);
      north.add(plain('#b9673f', 0.85), pot);
      const leaf = new THREE.IcosahedronGeometry(0.34 + r() * 0.2, 1); leaf.translate(px, 0.62, pz);
      north.add(leafy(['#5e8a4c', '#6f9a58', '#7da35d'][Math.floor(r() * 3)], 'evergreen'), leaf);
    }
    if (r() < 0.45) { // a little table and two chairs
      const tx = x0 + 1.5 + r() * 3, tz = FZ + 2 + r();
      const wood = plain(['#d9c3a0', '#7b8d7a', '#c96f4d'][Math.floor(r() * 3)], 0.8);
      north.box(wood, tx - 0.4, 0.68, tz - 0.4, tx + 0.4, 0.74, tz + 0.4);
      north.box(wood, tx - 0.05, 0, tz - 0.05, tx + 0.05, 0.7, tz + 0.05);
      for (const d of [-0.75, 0.75]) north.box(wood, tx + d - 0.22, 0, tz - 0.22, tx + d + 0.22, 0.85, tz + 0.22);
    } else if (r() < 0.5) { // washing on a rack
      const wx = x0 + 1 + r() * 3, wz = FZ + 1.5;
      north.box(metal, wx, 0, wz, wx + 1.6, 0.05, wz + 0.05);
      for (let i = 0; i < 4; i++) {
        const c = ['#f2f0ea', '#9ec5df', '#f2b8a8', '#e8d27a', '#b9d4a7'][Math.floor(r() * 5)];
        north.box(plain(c, 0.95), wx + i * 0.4, 0.55, wz - 0.02, wx + i * 0.4 + 0.32, 1.05, wz + 0.04);
      }
      north.box(metal, wx, 1.05, wz, wx + 1.6, 1.08, wz + 0.04);
    }
  }

  /** A neighbour's garden, behind their house as yours is behind yours: the same lawn and
   *  base, moved `shift` along the row, with a fence along each side and the bottom, and a
   *  shrub or a shed. All of it low, so nothing of theirs stands in front of yours. */
  private neighbourGarden(fixed: Kit, north: Kit, shift: number, r: () => number) {
    const b = this.base, W = this.room.width, D = this.room.depth;
    fixed.box(plain('#9c7d5a', 0.95), b.min.x + shift, b.min.y, b.min.z, b.max.x + shift, -0.02, b.max.z);
    fixed.box(groundMat('g'), b.min.x + shift + 0.05, -0.02, FZ + 0.05, b.max.x + shift - 0.05, 0, b.max.z - 0.05, { w: 2, h: 2, ox: 0, oy: 0 });
    const wood = plain(['#a8865f', '#8c6d4f', '#b59a76'][Math.floor(r() * 3)], 0.9);
    const H = 0.9;
    const xw = -0.27 + shift, xe = W + 0.27 + shift, zr = D + 0.27, z0 = FZ + 0.1;
    // Boards along the bottom and both sides, with a rail on top.
    for (let x = xw; x < xe; x += 0.16) north.box(wood, x, 0, zr - 0.04, x + 0.13, H, zr + 0.04);
    for (const x of [xw, xe]) for (let z = z0; z < zr; z += 0.16) north.box(wood, x - 0.04, 0, z, x + 0.04, H, z + 0.13);
    const x0 = xw + 0.4, x1 = xe - 0.4;
    // A shrub or two, low and round.
    const shrubs = 1 + Math.floor(r() * 3);
    for (let i = 0; i < shrubs; i++) {
      const sx = x0 + r() * (x1 - x0), sz = FZ + 1 + r() * (D - 1.5);
      const leaf = new THREE.IcosahedronGeometry(0.35 + r() * 0.25, 1); leaf.scale(1, 0.8, 1); leaf.translate(sx, 0.35, sz);
      north.add(leafy(['#5e8a4c', '#6f9a58', '#7da35d'][Math.floor(r() * 3)], 'deciduous'), leaf);
    }
    if (r() < 0.4) { // a little shed against the fence
      const sx = r() < 0.5 ? x0 + 0.1 : x1 - 1.3, sz = FZ + D - 1.8;
      north.box(wood, sx, 0, sz, sx + 1.2, 0.95, sz + 1.1);
      north.box(plain('#5f6872', 0.8), sx - 0.08, 0.95, sz - 0.08, sx + 1.28, 1.05, sz + 1.18);
    } else if (r() < 0.6) { // washing on a line
      const wx = x0 + 0.5 + r() * 2, wz = FZ + 2;
      north.box(plain('#756d6f', 0.6), wx, 0, wz, wx + 0.05, 1.0, wz + 0.05);
      north.box(plain('#756d6f', 0.6), wx + 2.2, 0, wz, wx + 2.25, 1.0, wz + 0.05);
      for (let i = 0; i < 4; i++) {
        const c = ['#f2f0ea', '#9ec5df', '#f2b8a8', '#e8d27a', '#b9d4a7'][Math.floor(r() * 5)];
        north.box(plain(c, 0.95), wx + 0.2 + i * 0.5, 0.6, wz - 0.02, wx + 0.55 + i * 0.5, 0.98, wz + 0.04);
      }
    }
  }

  /** A plain row of buildings further off. Height is capped so it can't rise into the view of
   *  the balcony from the side it's on. With `cut`, everything above the ground floor drops. */
  private farRow(kit: Kit, cut: CutKit | null, def: BackdropDef, a: Address, row: Building[], zFront: number, face: -1 | 1, tag: number) {
    const groundTop = STREET + S;
    const gap = face < 0 ? -zFront : zFront - this.roomMax.z;
    const maxTop = SIGHT * gap - 1.5;
    for (const bd of row) {
      const seed = buildingSeed(a.place, bd.b * 13 + tag * 101);
      const tint = def.facade.tints[seed % def.facade.tints.length];
      let storeys = def.storeys + (seed % 3) - 1;
      const roofH = def.facade.roof === 'flat' ? 0.7 : (def.depth - 1) * 0.38;
      while (storeys > 2 && STREET + storeys * S + roofH > maxTop) storeys--;
      const top = STREET + storeys * S;
      const zA = face < 0 ? zFront - def.depth + 1 : zFront, zB = face < 0 ? zFront : zFront + def.depth - 1;
      const walls = facadeMat(def.facade.kind, 'window', tint, def.facade.trim);
      const uv = { w: BW / 2, h: S, ox: bd.x0, oy: STREET };
      const body = cut?.body ?? kit, roofs = cut?.roof ?? kit;
      kit.box(walls, bd.x0, STREET, zA, bd.x1, groundTop, zB, uv);
      body.box(walls, bd.x0, groundTop, zA, bd.x1, top, zB, uv);
      if (cut) cut.caps.box(sectionMat(), bd.x0 + 0.03, groundTop + STUB, zA + 0.03, bd.x1 - 0.03, groundTop + STUB + 0.02, zB - 0.03, { w: BW, h: 1, ox: 0, oy: 0 });
      if (def.facade.roof === 'flat') roofs.box(plain('#8d8781', 0.9), bd.x0, top, zA, bd.x1, top + 0.7, zB);
      else roofs.add(plain(def.facade.roof === 'slate' ? '#5f6872' : '#a85f43', 0.8), gableGeo(bd.x0, bd.x1, top, face < 0 ? zB + 0.3 : zA - 0.3, face < 0 ? zA - 0.3 : zB + 0.3, roofH));
    }
  }

  /** Lamps, trees, rails, fences, huts and hedges: whatever this kind of place has. */
  private streetThings(kit: Kit, def: BackdropDef, a: Address, bands: { z0: number; z1: number; use: string; ground: GroundKind }[], row: Building[], r: () => number) {
    const metal = plain('#3d4448', 0.55, 0.3);
    const trunk = plain('#6b5442', 0.95);
    const pools: THREE.Mesh[] = [];
    const lamp = (x: number, z: number, y = STREET + 0.12) => {
      const post = new THREE.CylinderGeometry(0.07, 0.1, 4.2, 7); post.translate(x, y + 2.1, z);
      kit.add(metal, post);
      kit.box(metal, x - 0.06, y + 4.1, z - 0.5, x + 0.06, y + 4.2, z + 0.05);
      const head = new THREE.SphereGeometry(0.24, 10, 8); head.translate(x, y + 3.95, z - 0.45);
      kit.add(lampHead(), head);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), poolMat());
      pool.rotation.x = -Math.PI / 2; pool.position.set(x, y + 0.03, z - 0.4);
      pools.push(pool);
    };
    const tree = (x: number, z: number, y: number, size: number, c = '#6f9a58') => {
      const t = new THREE.CylinderGeometry(0.12 * size, 0.18 * size, 2.4 * size, 7); t.translate(x, y + 1.2 * size, z);
      kit.add(trunk, t);
      const leaves = leafy(c);
      for (const [dx, dy, dz, rad] of [[0, 3.1, 0, 1.35], [0.6, 2.6, 0.3, 0.95], [-0.55, 2.7, -0.2, 1]]) {
        const s = new THREE.IcosahedronGeometry(rad * size, 1); s.translate(x + dx * size, y + dy * size, z + dz * size);
        kit.add(leaves, s);
      }
    };
    const band = (use: string, nth = 0) => bands.filter((b) => b.use === use)[nth];

    if (def.lamps) {
      const p = band('pavement');
      if (p) for (let x = -LATERAL + ((a.building * 5) % 14); x < LATERAL; x += 14) lamp(x, p.z1 - 0.6);
    }
    if (def.tram) {
      const road = band('road');
      if (road) {
        const mid = (road.z0 + road.z1) / 2;
        for (const dz of [-1.6, -0.9, 0.9, 1.6]) kit.box(plain('#6d6a66', 0.6), -BACKDROP_GROUND_HALF, STREET, mid + dz - 0.05, BACKDROP_GROUND_HALF, STREET + 0.03, mid + dz + 0.05);
      }
    }
    if (def.trees === 'street') {
      const far = band('pavement', 1);
      if (far) for (let x = -LATERAL + 4 + ((a.building * 3) % 10); x < LATERAL; x += 10) tree(x + (r() - 0.5) * 2, (far.z0 + far.z1) / 2, STREET + 0.12, 0.9 + r() * 0.25);
    }
    if (def.id === 'back-gardens') {
      // Fenced gardens, yours and the far terrace's, each with a shed, a tree or a washing line.
      const fence = plain('#b39472', 0.95);
      for (const g of bands.filter((b) => b.use === 'garden')) {
        for (const bd of row) {
          kit.box(fence, bd.x0 - 0.05, STREET, g.z0, bd.x0 + 0.05, STREET + 1.05, g.z1);
          const rr = rng(buildingSeed(a.place, bd.b * 17 + Math.round(g.z0)));
          const pick = rr();
          const cx = bd.x0 + 2 + rr() * (bd.x1 - bd.x0 - 4), cz = g.z0 + 1.5 + rr() * (g.z1 - g.z0 - 3);
          if (pick < 0.35) {
            kit.box(plain(['#7f9a6a', '#b88c5a', '#6f8fa6'][Math.floor(rr() * 3)], 0.9), cx - 1, STREET, cz - 0.8, cx + 1, STREET + 1.9, cz + 0.8);
            kit.add(plain('#5e6064', 0.9), gableGeo(cx - 1.1, cx + 1.1, STREET + 1.9, cz + 0.9, cz - 0.9, 0.6));
          } else if (pick < 0.7) tree(cx, cz, STREET, 0.8 + rr() * 0.3, rr() < 0.5 ? '#6f9a58' : '#86a95e');
          else {
            for (const dx of [-2, 2]) kit.box(metal, cx + dx - 0.04, STREET, cz - 0.04, cx + dx + 0.04, STREET + 2, cz + 0.04);
            for (let i = 0; i < 5; i++) {
              const c = ['#f2f0ea', '#9ec5df', '#f2b8a8', '#e8d27a', '#b9d4a7'][Math.floor(rr() * 5)];
              kit.box(plain(c, 0.95), cx - 1.8 + i * 0.75, STREET + 1.3, cz - 0.02, cx - 1.25 + i * 0.75, STREET + 1.95, cz + 0.03);
            }
          }
        }
        kit.box(fence, -LATERAL, STREET, g.z1 - 0.06, LATERAL, STREET + 1.05, g.z1 + 0.06);
        kit.box(fence, -LATERAL, STREET, g.z0 - 0.06, LATERAL, STREET + 1.05, g.z0 + 0.06);
      }
    }
    if (def.id === 'seafront') {
      // A sea wall and railing along the promenade, beach huts on the sand.
      const prom = band('pavement'), beach = band('beach');
      if (prom && beach) {
        kit.box(plain('#c8bfae', 0.9), -BACKDROP_GROUND_HALF, STREET - 0.6, prom.z1 - 0.3, BACKDROP_GROUND_HALF, STREET + 0.12, prom.z1);
        const rail = plain('#e9eef0', 0.6, 0.2);
        for (let x = -LATERAL; x < LATERAL; x += 1.2) kit.box(rail, x - 0.04, STREET + 0.12, prom.z1 - 0.2, x + 0.04, STREET + 1.1, prom.z1 - 0.12);
        kit.box(rail, -LATERAL, STREET + 1.05, prom.z1 - 0.22, LATERAL, STREET + 1.12, prom.z1 - 0.1);
        for (let x = -LATERAL + 3; x < LATERAL; x += 14) lamp(x, prom.z1 - 0.7);
        const huts = ['#e86a5c', '#5aa0c8', '#f2c94c', '#7cc39a', '#f4f1ea', '#c98bd6'];
        const by = STREET - 0.45;
        for (let x = -LATERAL + ((a.building * 7) % 11); x < LATERAL; x += 2.6) {
          if (r() < 0.25) continue;
          const c = huts[Math.floor(r() * huts.length)];
          kit.box(plain(c, 0.85), x, by, beach.z0 + 0.6, x + 1.9, by + 1.7, beach.z0 + 2.4);
          kit.add(plain('#f4f1ea', 0.8), gableGeo(x - 0.1, x + 2.0, by + 1.7, beach.z0 + 2.55, beach.z0 + 0.45, 0.55));
        }
      }
    }
    if (def.id === 'lane-fields') {
      // Picket fences round your gardens, a hedgerow with trees along the lane, hedged fields,
      // a few cottages off in the fields and the hills beyond.
      const garden = band('garden'), lane = band('lane');
      const picket = plain('#f4f1ea', 0.85);
      if (garden) {
        kit.box(picket, -LATERAL, STREET, garden.z1 - 0.2, LATERAL, STREET + 0.9, garden.z1 - 0.12);
        for (const bd of row) {
          kit.box(picket, bd.x0 - 0.04, STREET, garden.z0, bd.x0 + 0.04, STREET + 0.9, garden.z1);
          kit.box(picket, bd.x1 - 0.04, STREET, garden.z0, bd.x1 + 0.04, STREET + 0.9, garden.z1);
          const rr = rng(buildingSeed(a.place, bd.b * 29));
          for (let i = 0; i < 22; i++) {
            const f = new THREE.IcosahedronGeometry(0.1 + rr() * 0.08, 0);
            f.translate(bd.x0 + 0.6 + rr() * (bd.x1 - bd.x0 - 1.2), STREET + 0.25, garden.z0 + 0.5 + rr() * 1.4);
            kit.add(leafy(['#e58fa8', '#f2d06b', '#b39ddb', '#f4f1ea', '#e8775a'][Math.floor(rr() * 5)], 'evergreen'), f);
          }
        }
      }
      if (lane) {
        const hedge = leafy('#5f8a4a', 'evergreen');
        kit.box(hedge, -BACKDROP_GROUND_HALF, STREET, lane.z1, BACKDROP_GROUND_HALF, STREET + 1.3, lane.z1 + 1);
        for (let x = -LATERAL + 5; x < LATERAL; x += 9 + r() * 8) tree(x, lane.z1 + 0.5, STREET, 1.2 + r() * 0.5, r() < 0.5 ? '#6a9450' : '#7aa257');
      }
      for (const f of bands.filter((b) => b.use === 'field')) {
        const hedge = leafy('#5f8a4a', 'evergreen');
        kit.box(hedge, -BACKDROP_GROUND_HALF, STREET, f.z1 - 0.5, BACKDROP_GROUND_HALF, STREET + 1.2, f.z1 + 0.5);
        for (let x = -LATERAL + ((a.building * 11) % 23); x < LATERAL; x += 26 + r() * 10) kit.box(hedge, x - 0.5, STREET, f.z0, x + 0.5, STREET + 1.2, f.z1);
      }
      // Cottages in the fields beyond.
      const last = bands[bands.length - 1];
      const cottage = (x: number, z: number) => {
        const tint = def.opposite.tints[Math.floor(r() * def.opposite.tints.length)];
        kit.box(facadeMat('render', 'window', tint, def.facade.trim), x, STREET, z, x + BW, STREET + 2 * S, z + 6, { w: BW / 2, h: S, ox: x, oy: STREET });
        kit.add(plain('#a85f43', 0.8), gableGeo(x - 0.2, x + BW + 0.2, STREET + 2 * S, z - 0.3, z + 6.3, 2.4));
        kit.box(plain(tint, 0.9), x + BW - 1.4, STREET + 2 * S, z + 2.6, x + BW - 0.6, STREET + 2 * S + 3.4, z + 3.4);
      };
      for (let x = -LATERAL + 10 + r() * 20; x < LATERAL; x += 30 + r() * 25) cottage(x, last.z1 + 4 + r() * 10);
      // The hills: big soft mounds far off.
      for (let x = -BACKDROP_GROUND_HALF; x < BACKDROP_GROUND_HALF; x += 28 + r() * 16) {
        const hill = new THREE.SphereGeometry(1, 16, 10);
        hill.scale(22 + r() * 12, 7 + r() * 6, 14 + r() * 6);
        hill.translate(x, STREET - 1, last.z1 + 30 + r() * 25);
        kit.add(plain(['#7fa462', '#8aae6a', '#71985a'][Math.floor(r() * 3)], 0.95), hill);
      }
    }
    for (const p of pools) this.root.add(p);
  }

  /** Walkers on the pavements and lanes, and whatever drives (or sails) past. */
  private buildLife(def: BackdropDef, bands: { z0: number; z1: number; use: string; ground: GroundKind }[], a: Address) {
    const r = rng(buildingSeed(a.place, a.building) + 4242);
    this.walkerLanes = bands.filter((b) => b.use === 'pavement' || b.use === 'lane').map((b) => [b.z0 + 0.6, b.z1 - 0.6]);
    const count = Math.min(WALKERS, Math.round(def.life.walkers * 12));
    if (count && this.walkerLanes.length) {
      // The same people as in the rooms: avatars in random looks, walking with the walk cycle,
      // umbrellas and all. Kept to the stretch of street the camera can see.
      for (let i = 0; i < count; i++) {
        const lane = this.walkerLanes[i % this.walkerLanes.length];
        const model = new AvatarModel(randomLook(r()));
        model.walking = true;
        this.walkerGroup.add(model.root);
        this.walkers.push({ model, x: (r() * 2 - 1) * WALK_SPAN, z: lane[0] + r() * (lane[1] - lane[0]), dir: r() < 0.5 ? -1 : 1, speed: 0.75 + r() * 0.3 });
      }
    }
    const lanesOf = (use: string) => bands.filter((b) => b.use === use);
    const add = (obj: THREE.Object3D, lanes: number[], speed: number, span: number, y: number) => {
      obj.position.y = y;
      this.root.add(obj);
      this.movers.push({ obj, x: (r() * 2 - 1) * LATERAL, z: lanes[0], dir: r() < 0.5 ? -1 : 1, speed, wait: r() * 20, span, lanes });
    };
    const boxMesh = (w: number, h: number, d: number, c: string, y = 0, emissive = false) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), emissive ? lampHead() : plain(c, 0.6));
      m.position.y = y + h / 2;
      return m;
    };
    if (def.life.vehicle === 'tram') {
      const road = lanesOf('road')[0];
      if (road) {
        const mid = (road.z0 + road.z1) / 2;
        for (let k = 0; k < 2; k++) {
          const tram = new THREE.Group();
          for (const dx of [-5, 5]) {
            const car = boxMesh(9.6, 2.5, 2.3, '#e8dcc0', 0.25); car.position.x = dx; tram.add(car);
            const band = boxMesh(9.62, 0.6, 2.32, '#2f6f5e', 0.25); band.position.x = dx; tram.add(band);
            const win = boxMesh(8.6, 0.8, 2.34, '#ffffff', 1.35, true); win.position.x = dx; tram.add(win);
            const roof = boxMesh(9.2, 0.25, 2.0, '#8d8781', 2.75); roof.position.x = dx; tram.add(roof);
          }
          add(tram, [mid - 1.25, mid + 1.25], 6.5, 21, STREET);
        }
      }
    }
    if (def.life.vehicle === 'boat') {
      const sea = lanesOf('sea')[0];
      if (sea) for (let k = 0; k < 4; k++) {
        const boat = new THREE.Group();
        boat.add(boxMesh(3, 0.6, 1.2, ['#c0533f', '#2c5f8a', '#f4f1ea'][k % 3]));
        const sail = new THREE.Mesh(gableGeo(-0.05, 0.05, 0.6, 0.0, -1.4, 2.6), plain('#fbfaf5', 0.9));
        sail.rotation.y = Math.PI / 2; sail.position.x = 0.2;
        boat.add(sail);
        const z = sea.z0 + 6 + k * 7 + r() * 4;
        add(boat, [z], 1.2 + r() * 0.8, 6, STREET - 0.85);
      }
    }
    if (def.life.vehicle === 'tractor') {
      const lane = lanesOf('lane')[0];
      if (lane) {
        const t = new THREE.Group();
        t.add(boxMesh(2.2, 1.0, 1.4, '#c0392b', 0.5));
        t.add(boxMesh(1.0, 1.0, 1.2, '#2f2f35', 1.5));
        add(t, [(lane.z0 + lane.z1) / 2], 2.2, 4, STREET);
      }
    }
    if (def.life.sheep) {
      const field = lanesOf('field')[1] ?? lanesOf('field')[0];
      if (field) {
        const flock = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.55, 1), plain('#f1eee6', 0.95), 26);
        for (let i = 0; i < 26; i++) {
          this.dummy.position.set((r() * 2 - 1) * 50, STREET + 0.5, field.z0 + 1.5 + r() * (field.z1 - field.z0 - 3));
          this.dummy.scale.set(1.3, 0.85, 0.9);
          this.dummy.updateMatrix();
          flock.setMatrixAt(i, this.dummy.matrix);
        }
        this.root.add(flock);
      }
    }
  }

  // ------------------------------------------------------------ per frame
  /** Ease the cut groups, move the street life, and match the room's light and weather. */
  update(dt: number, t: number, az: number, light: { hemi: THREE.HemisphereLight; sun: THREE.DirectionalLight; haze: THREE.Color; day: number; minute: number }, fx: WeatherFx) {
    if (!this.active || !this.def) return;
    // Cuts: the same test the walls use (World.updateWallVisibility), by side.
    const dz = Math.cos(az);
    let cutsMoving = false;
    for (const c of this.cuts) {
      const want = (c.side === 'n' ? dz < -0.05 : dz > 0.05) ? 0 : 1;
      const next = c.cut + (want - c.cut) * Math.min(1, dt * 10);
      if (Math.abs(next - c.cut) > 0.0005) cutsMoving = true;
      c.cut = Math.abs(next - want) < 0.002 ? want : next;
      // Walls squash to a low stub round the section cap; roofs go altogether.
      c.body.scale.y = c.roof.scale.y = Math.max(c.stub, c.cut);
      c.roof.visible = c.cut > 0.35;
    }
    // Light: copy the room's, pointing the same way.
    this.hemi.color.copy(light.hemi.color); this.hemi.groundColor.copy(light.hemi.groundColor); this.hemi.intensity = light.hemi.intensity;
    this.sun.color.copy(light.sun.color); this.sun.intensity = light.sun.intensity;
    this.sun.position.copy(light.sun.position).sub(light.sun.target.position);
    this.sun.target.position.set(0, 0, 0);
    // Haze: the sky's colour, thicker in fog.
    this.fog.color.copy(light.haze);
    this.fog.near = 64 - 6 * fx.fog;
    this.fog.far = 64 + 120 * (1 - Math.min(1, fx.fog)) ** 2 + 22;
    // Windows: lit after dark (fewer in the small hours), a few on a dark day.
    const night = 1 - light.day;
    const smallHours = light.minute > 60 && light.minute < 330;
    GLOW.uGlow.value = THREE.MathUtils.smoothstep(night, 0.15, 0.75) + 0.2 * fx.cloud * light.day;
    GLOW.uLit.value = night > 0.15 ? (smallHours ? 0.18 : 0.55) : 0.25 * fx.cloud;
    poolMat().opacity = 0.55 * night;

    // Walkers stroll, fewer at night and in the rain; umbrellas up in rain and snow.
    // With weather detail off the street stays empty, and the backdrop is redrawn only when the view moves.
    const quiet = settings.detail === 'off';
    const life = quiet ? { walkers: 0, traffic: 0 } : streetLife(light.day, fx);
    if (this.walkers.length) {
      const shown = Math.round(this.walkers.length * life.walkers);
      const brolly = fx.rain > 0.15 || fx.snow > 0.3;
      this.walkers.forEach((w, i) => {
        w.model.root.visible = i < shown;
        if (i >= shown) return;
        w.x += w.dir * w.speed * dt;
        if (w.x > WALK_SPAN) w.x = -WALK_SPAN; else if (w.x < -WALK_SPAN) w.x = WALK_SPAN;
        w.model.root.position.set(w.x, STREET + 0.12, w.z);
        w.model.root.rotation.y = Math.atan2(w.dir, 0);
        w.model.umbrellaWanted = brolly;
        w.model.update(dt, t);
      });
    }
    this.movers.forEach((m, i) => {
      m.obj.visible = i < Math.ceil(this.movers.length * life.traffic) && m.wait <= 0;
      if (m.wait > 0) { m.wait -= dt; return; }
      m.x += m.dir * m.speed * dt;
      if (Math.abs(m.x) > LATERAL + m.span) {
        // Off the end: wait a while, then come back the other way, in the other lane.
        m.dir = -m.dir as 1 | -1;
        m.x = -m.dir * (LATERAL + m.span);
        m.wait = 8 + Math.random() * 25;
        m.z = m.lanes[m.dir > 0 ? 0 : m.lanes.length - 1];
      }
      m.obj.position.x = m.x;
      m.obj.position.z = m.z;
    });
    this.moving = cutsMoving || (!quiet && (this.walkers.length > 0 || this.movers.some((m) => m.obj.visible)));
  }

  /** Draw the backdrop into its targets and blur it, unless nothing has changed since last time. */
  render(renderer: THREE.WebGLRenderer, camera: THREE.OrthographicCamera) {
    if (!this.active || backdropDebug.mode === 'off') return;
    const scale = SCALE[settings.detail];
    renderer.getDrawingBufferSize(this.size);
    const w = Math.max(4, Math.round(this.size.x * scale)), h = Math.max(4, Math.round(this.size.y * scale));
    let resized = false;
    if (this.rt.width !== w || this.rt.height !== h) {
      for (const t of [this.rt, this.blurA, this.blurB]) t.setSize(w, h);
      resized = true;
    }
    // Skip the redraw when the camera hasn't moved and nothing on screen is moving, but
    // refresh now and then for the light and weather.
    const now = performance.now();
    const m = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
    let same = !resized && this.lastMode === backdropDebug.mode;
    this.lastMode = backdropDebug.mode;
    for (let i = 0; i < 16 && same; i++) same = this.lastCam[i] === m[i] && this.lastCam[16 + i] === p[i];
    if (same && now - this.lastDraw < (this.moving ? 60 : 400)) return;
    this.lastCam.set(m, 0); this.lastCam.set(p, 16);
    this.lastDraw = now;

    const prevTarget = renderer.getRenderTarget();
    const prevClear = renderer.getClearAlpha();
    const prevColour = renderer.getClearColor(new THREE.Color());
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(this.scene, camera);

    const u = this.blurMat.uniforms;
    u.uInvViewProj.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    const blur = backdropDebug.mode === 'sharp' ? 0 : 1;
    u.uPxPerUnit.value = blur * h / (camera.top - camera.bottom);
    u.uMaxPx.value = blur * 6 * (h / 540);
    this.quad.material = this.blurMat;
    u.tColor.value = this.rt.texture; u.uStep.value.set(1 / w, 0);
    renderer.setRenderTarget(this.blurA); renderer.clear(); renderer.render(this.quadScene, this.quadCam);
    u.tColor.value = this.blurA.texture; u.uStep.value.set(0, 1 / h);
    renderer.setRenderTarget(this.blurB); renderer.clear(); renderer.render(this.quadScene, this.quadCam);
    this.quad.material = this.compositeMat;
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevColour, prevClear);
  }

  /** Lay the blurred backdrop on the current target (the screen), under the room. */
  composite(renderer: THREE.WebGLRenderer) {
    if (backdropDebug.mode === 'off') return;
    if (!this.active) return;
    this.quad.material = this.compositeMat;
    renderer.render(this.quadScene, this.quadCam);
  }

  /** Write your row's depth (sharp, full size) into the screen's depth buffer, after the
   *  blurred colour and before the room. The room then tucks in behind whatever of the
   *  building stands in front of it, such as a neighbour's railing, instead of being pasted
   *  over the top. */
  occlude(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    if (!this.active || backdropDebug.mode === 'off') return;
    const mask = camera.layers.mask;
    camera.layers.set(OCCLUDE_LAYER);
    this.scene.overrideMaterial = this.depthMat;
    const fog = this.scene.fog;
    this.scene.fog = null;
    renderer.render(this.scene, camera);
    this.scene.fog = fog;
    this.scene.overrideMaterial = null;
    camera.layers.mask = mask;
  }

  /** How the home's own facade looks, so the balcony's wall matches the building. */
  static facadeLook(def: BackdropDef, a: Address): { kind: 'brick' | 'render'; tint: string } {
    return { kind: def.facade.kind, tint: buildingTint(def, a.place, a.building) };
  }
}

/** A smooth painted render for the balcony's wall on a rendered building, tinted by its material. */
let renderTex: THREE.Texture | null = null;
export function renderTexture(): THREE.Texture {
  if (renderTex) return renderTex;
  const [c, x] = canvas2d(128, 128);
  plasterCanvas(x, 128, 128, '#ffffff', 77);
  renderTex = new THREE.CanvasTexture(c);
  renderTex.colorSpace = THREE.SRGBColorSpace;
  renderTex.wrapS = renderTex.wrapT = THREE.RepeatWrapping;
  return renderTex;
}

/** Balconies sit this far up the building (exported for the renderer's base slab). */
export const BALCONY_HEIGHT = BALCONY_STOREY * S;
