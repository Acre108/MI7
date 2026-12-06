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
  BACKDROP_GROUND_HALF, BAY_START, BAY_WIDTH, BALCONY_STOREY, GARDEN_LANE_DROP, STOREY_HEIGHT, STREET_LEVEL, floorOf,
  buildingSeed, buildingStoreys, buildingTint, overlooksCourt, placeBackdrop, sideStreetAfter, streetLife, STARTER_PLACE,
  BACKDROPS, BALCONY_DRESSING_REACH, NEIGHBOUR_DRESSING_TOP, type Address, type BackdropDef, type CourtFigure, type CourtView, type NeighbourBalcony,
} from '../../../shared/backdrops';
import { balconyAt, dressingCentre, mapBuilding, onCityMap, balconyOn, BLOCK_BAYS, BLOCK_STOREYS, BLOCK_STREETS, blocksBetween, courtSpot, fromMap, onMap, roofTerraceAt, rooftopSpot, SIDE_STREET, spotBox, TRAM_STREET, upperBox, WING_DEPTH, YARD, type BlockBox, type BlockSpot } from '../../../shared/blockMap';
import { COURT_ID, SHAPES, WALL_ROW_HEIGHT } from '../../../shared/rooms';
import { rooftopLayout, rooftopShape } from '../../../shared/rooftop';
import { balconyShape, windowsSeenFrom } from '../../../shared/balcony';
import { homeDesign, HOUSES } from '../../../shared/houses';
import { windowPane } from '../../../shared/windows';
import { gardenTree, GRAZERS, HEDGEROW, HEDGEROW_HEIGHT, MAP_LANE_Y, MAP_TREES, OUTSKIRTS, placeMap, PLOT_GARDEN_SHORT, SLAB_MARGIN, SPOT_INSET, spotFor, TERRACE_DEPTH, treeHeight, type GreenThing, type GreenThingKind, type MapSpot, type MapTree, type PlaceMap } from '../../../shared/placeMaps';
import { PAL } from '../../../shared/furniture/parts';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { WALK_SPEED } from '../../../shared/protocol';
import { ELEVATION } from '../../../shared/camera';
import { GROUND, type GroundKind } from '../../../shared/ground';
import type { WeatherFx } from '../../../shared/weather';
import { facadeTexture, groundTexture } from './textures';
import { outdoorMaterial } from './weather';
import { BackdropWeather } from './backdropWeather';
import { makeGrazer, updateGrazers, type Grazer } from './grazers';
import { GROUND_TINT, paletteTone, styleKey } from './style';
import { AvatarModel } from './avatar';
import { passerbyLook } from './ambientPeople';
import { settings } from '../audio';
import { buildFurniture } from './models';
import { FURNITURE } from '../../../shared/catalogue';
import { dims, footprintCentre } from '../../../shared/placement';
import type { PlacedItem } from '../../../shared/types';
import { VILLAGE_STREETS, villageLayout, WILLOW_LANE_PAVEMENT } from '../../../shared/village';

/** Debug menu: draw the backdrop blurred (as players see it), sharp (to check the geometry) or not at all. */
export const backdropDebug = { mode: 'blurred' as 'blurred' | 'sharp' | 'off' };
/** How finely the backdrop is drawn for each weather-detail setting: it's out of focus, so a
 *  lower resolution mostly shows as a softer blur. With detail off the street stays empty. */
const SCALE = { full: 0.5, light: 0.34, off: 0.34 } as const;

const S = STOREY_HEIGHT;
const BW = BAY_WIDTH;
/** How far round the room the backdrop's sun casts shadows, and how far off it stands. */
const SHADOW_REACH = 32;
const SUN_DISTANCE = 90;
/** The front of the home's building: the outside face of the balcony's wall. */
const FZ = -0.22;
/** On the city's block map, a balcony's wall is set into its wing: the face of the wing's plain
 *  plate (FACE_PLATE proud of the wing) stands just behind the wall's inside, so the room's wall
 *  reads as part of the facade, not stuck on, and the plate never covers the room's own door or
 *  windows, which stand just in front of the wall. */
export const FACE_PLATE = 0.05;
export const BLOCK_FACE = -FACE_PLATE - 0.003;
/** What a neighbour might have out on a balcony that the server doesn't send: a seeded few. */
const BALCONY_DOODADS = ['potted-fern', 'monstera', 'wicker-chair', 'potting-bench', 'succulent', 'watering-can', 'lemon-tree', 'box-bush', 'hydrangea', 'balcony-parasol'];
/** Gardens meet the outside face of the room's playable wall, at z = 0. */
const GARDEN_FRONT = 0;
/** How far along the street the scenery is built, each way. */
const LATERAL = 90;
/** Slope of the camera's line of sight across the ground in the diagonal views: something
 *  `d` tiles away (in x or z) can stand this many times `d` above the balcony's floor
 *  without hiding any of it. */
const SIGHT = Math.tan(ELEVATION) * Math.SQRT2;
/** How tall a dropped building's walls stay, round its section. */
const STUB = 0.14;
/** The low hedge round a garden, as round the playable one (World: the room's hedge). */
const HEDGE_W = 0.42, HEDGE_H = 0.55;
/** The flat roof of the storeys under the terraces, just below the terrace slabs. */
const PODIUM_TOP = -0.45;
/** How far a balcony's railing stands out past its last row of tiles (World's railings). */
const RAIL_OUT = 0.27;
const UP = new THREE.Vector3(0, 1, 0);
/** The street's height below the room's floor for the backdrop being built. */
let STREET = STREET_LEVEL;
/** Near scenery shares the room's depth buffer so overlaps follow the camera. */
const OCCLUDE_LAYER = 1;
/** Most people out walking at once, and how far along the street they go each way. */
const WALKERS = 16;
const WALK_SPAN = 34;

/** A group that drops when its side faces the camera, down to `pivot`. Walls go in `body`
 *  (they squash to a stub), roofs in `roof` (they hide), and the section caps that show
 *  once it's down in `caps`. */
/** A group that drops when its side of the room faces the camera. North and south drop on the
 *  camera's north-south lean; east and west (the Court's side wings) on its east-west lean. */
export type CutSide = 'n' | 's' | 'e' | 'w';

/** The room's footprint, in its own frame, with a little margin. */
export interface RoomEdges { x0: number; x1: number; z0: number; z1: number }

/** Which side of the room a piece of scenery stands on, if it can stand between the camera and
 *  the room's floor, so it has to drop when the camera's that side; null if it never can.
 *  `lo` and `hi` are its footprint's corners in the room's frame, `above` how far its top is
 *  above the room's floor. Something `gap` from the room can stand up to SIGHT × gap (less a
 *  margin) before it hides the floor's edge from one of the four views. A piece ending within
 *  `edge` of the room's footprint counts as just outside it. tests/fit.test.ts checks the rule
 *  against the camera's real sight lines. */
export function cutSide(lo: { x: number; z: number }, hi: { x: number; z: number }, above: number, room: RoomEdges, edge = 0.05): CutSide | null {
  if (above <= 0.05) return null;
  let side: CutSide, gap: number;
  if (hi.z <= room.z0 + edge) { side = 'n'; gap = Math.max(0, room.z0 - hi.z); }
  else if (lo.z >= room.z1 - edge) { side = 's'; gap = Math.max(0, lo.z - room.z1); }
  else if (lo.x >= room.x1 - edge) { side = 'e'; gap = Math.max(0, lo.x - room.x1); }
  else if (hi.x <= room.x0 + edge) { side = 'w'; gap = Math.max(0, room.x0 - hi.x); }
  else {
    // Overlapping the room's edge (a tree's crown, say): the side its middle stands on.
    const mx = (lo.x + hi.x) / 2, mz = (lo.z + hi.z) / 2;
    side = mz >= room.z1 ? 's' : mx >= room.x1 ? 'e' : mx <= room.x0 ? 'w' : 'n';
    gap = 0;
  }
  return above > SIGHT * gap - 0.5 ? side : null;
}

/** Whether what stands on `side` drops with the camera at `az`: the walls' rule
 *  (World.updateWallVisibility), by side. */
export function cutDrops(side: CutSide, az: number): boolean {
  const dz = Math.cos(az), dx = Math.sin(az);
  const lean = side === 'n' ? -dz : side === 's' ? dz : side === 'w' ? -dx : dx;
  return lean > 0.05;
}
interface CutKit { side: CutSide; pivot: number; body: Kit; roof: Kit; caps: Kit }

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
interface UV { w: number; h: number; ox: number; oy: number; flipGroundZ?: boolean }
const PLAIN: UV = { w: 1, h: 1, ox: 0, oy: 0 };

function worldUV(g: Geo, uv: UV) {
  const p = g.attributes.position, n = g.attributes.normal;
  const out = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    if (ny > 0.6) { out[i * 2] = x / uv.w; out[i * 2 + 1] = (uv.flipGroundZ ? -z : z) / uv.w; }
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
      const mesh = new THREE.Mesh(merged, m);
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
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
  // Ground and façade textures depend on the render style.
  key = `${key}|${styleKey()}`;
  let m = matCache.get(key);
  if (!m) matCache.set(key, m = make());
  return m;
}
// Colours go through the display palette (docs/plan-palette.md); the cache key has the style.
const plain = (c: string, rough = 0.85, metal = 0) => mat(`plain|${c}|${rough}|${metal}`, () =>
  outdoorMaterial(new THREE.MeshStandardMaterial({ color: paletteTone(c), roughness: rough, metalness: metal })));
const leafy = (c: string, foliage: 'deciduous' | 'evergreen' = 'deciduous') => mat(`leaf|${c}|${foliage}`, () =>
  outdoorMaterial(new THREE.MeshStandardMaterial({ color: paletteTone(c), roughness: 0.9 }), false, foliage));
const groundMat = (k: GroundKind) => mat(`ground|${k}`, () => {
  if (GROUND[k].water) return new THREE.MeshStandardMaterial({ color: '#5f93a8', roughness: 0.18, metalness: 0.05 });
  const t = groundTexture(k).clone();
  t.needsUpdate = true;
  return outdoorMaterial(new THREE.MeshStandardMaterial({ map: t, color: GROUND_TINT, roughness: 0.95 }), false, GROUND[k].grows ? 'grass' : undefined);
});
/** A flat's window glass in Pebble Court's block, lit warm from inside after dark (GLOW.uGlow). */
const litGlass = () => mat('lit-glass', () => {
  const m = new THREE.MeshStandardMaterial({ color: '#4a5a66', emissive: '#ffc982', roughness: 0.3 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = GLOW.uGlow;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 0.9 * uGlow;');
  };
  m.customProgramCacheKey = () => 'backdrop-lit-glass';
  return m;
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
/** An animal wandering its field on a map: where it is and where it's heading (in the map's
 *  frame), how fast it ambles, how long it'll graze before moving on, and the patch it keeps to. */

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
  private cuts: { side: CutSide; body: THREE.Group; roof: THREE.Group; stub: number; cut: number }[] = [];
  /** Set when the scenery is rebuilt: the first frame puts the cuts straight where they belong,
   *  as the room's walls are, rather than lowering a wing in front of the room as it opens. */
  private settleCuts = true;
  private roomMin = new THREE.Vector3();
  private roomMax = new THREE.Vector3();
  /** The terrace slab under the room, and the room's size: the neighbours' terraces copy them. */
  private base = new THREE.Box3();
  private room = { width: 6, depth: 4, height: 3 };
  /** Where the storeys under the terraces end and the street begins. */
  private front = 4.9;
  private depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });

  // street life
  /** Each walker keeps to its own stretch of pavement or lane (`lo` to `hi`). At an end out of
   *  view (`openLo`, `openHi`) they walk off and someone new comes on later; at an end in view
   *  (where the lane stops at a hedge, say) they turn round. */
  private walkers: { model: AvatarModel; x: number; y: number; z: number; dir: number; speed: number; nearGarden: boolean; lo: number; hi: number; openLo: boolean; openHi: boolean; nextArrival?: number }[] = [];
  /** The walkers' models, kept out of `root` so clearing it doesn't dispose their shared parts. */
  private walkerGroup = new THREE.Group();
  private walkerFrame = { dt: 0, time: 0, shown: 0, umbrella: false };
  private precipitation = new BackdropWeather();
  private streetY = STREET_LEVEL;
  private movers: Mover[] = [];
  private grazers: Grazer[] = [];
  /** From a balcony over the Court: the people down in it, each walking to where the server
   *  last said they are (setCourtPeople). Kept out of `root`, like the walkers. */
  private overCourt = false;
  private people = new Map<string, { model: AvatarModel; x: number; z: number; tx: number; tz: number; facing: number; sitY?: number; look: string }>();
  private peopleGroup = new THREE.Group();
  private peopleFrame = { dt: 0, time: 0, umbrella: false };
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
  /** A balcony on the city's block map: the wing's own facade stands right behind the room's wall,
   *  so the room draws its wall as the facade (World: depth and shadows only), not a panel of its
   *  own that could never match the brick round it. */
  facadeIsWall = false;

  constructor() {
    this.scene.add(this.hemi, this.sun, this.sun.target, this.root, this.walkerGroup, this.peopleGroup, this.precipitation.group);
    // The sun casts shadows round the room (full detail only): balconies, railings and slabs on
    // the facade, and the buildings on the street, so the scenery isn't lit flat.
    const sc = this.sun.shadow.camera;
    sc.left = -SHADOW_REACH; sc.right = SHADOW_REACH; sc.top = SHADOW_REACH; sc.bottom = -SHADOW_REACH; sc.near = 1; sc.far = 2 * SUN_DISTANCE;
    sc.updateProjectionMatrix();
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.05;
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
    this.settleCuts = true;
    this.facadeIsWall = false;
    for (const { model } of this.walkers) model.dispose();
    this.walkers = []; this.walkerGroup.clear();
    this.walkerFrame.dt = 0;
    this.movers = [];
    this.grazers = [];
    for (const p of this.people.values()) p.model.dispose();
    this.people.clear(); this.peopleGroup.clear();
    this.overCourt = false;
    this.def = null;
    this.active = false;
  }

  /** Build the scenery for a room `width` × `depth` with walls `height` tall. */
  /** Build the scenery for a room `width` × `depth` with walls `height` tall, whose terrace
   *  slab (the diorama's base) is `base`. The storeys below it step forward to the slab's
   *  front edge, so the terrace is their roof, and the neighbours' terraces match it exactly. */
  build(def: BackdropDef, address: Address, room: { width: number; depth: number; height: number; base: THREE.Box3 }, neighbours: NeighbourBalcony[] = [], court?: CourtView) {
    this.clear();
    this.def = def;
    this.active = true;
    this.moving = true;
    this.base.copy(room.base);
    this.room = room;
    this.front = room.base.max.z;
    this.roomMin.set(room.base.min.x, room.base.min.y, room.base.min.z);
    this.roomMax.set(room.base.max.x, room.height, room.base.max.z);
    const ground = def.level === 'ground';
    // The city is one map (shared/blockMap.ts): the Court is a spot in block 0's yard, the Roof
    // Terrace one on its south wing's roof, and every flat's balcony, in Pebble Court's block or in
    // Port Schelling's, one on its wing's face.
    const blockKind = !onCityMap(address.place) ? null : def.level === 'roof' ? 'roof'
      : def.enclosed && !overlooksCourt(address) ? 'court' : ground || def.level !== undefined ? null : 'balcony';
    const onBlock = blockKind === 'roof' ? rooftopSpot() : blockKind === 'court' ? courtSpot() : blockKind ? balconyAt(address) : null;
    this.streetY = STREET = onBlock ? -onBlock.y
      : def.enclosed || def.level === 'lane' ? 0 : def.level === 'roof' ? -def.storeys * S
      : ground ? -GARDEN_LANE_DROP : -floorOf(address) * S;
    this.facadeIsWall = blockKind === 'balcony' && !!onBlock;
    if (blockKind && onBlock) return this.buildBlock(def, address, onBlock, blockKind, neighbours, court);
    // A place with a map: the room is a spot on it (docs/plan-place-maps.md). A high street
    // that stands on its place's map is drawn round by the town, in the place's own style.
    const map = placeMap(address.place);
    const high = def.level === 'lane' && map?.street ? VILLAGE_STREETS.find((s) => s.id === map.street!.id) : undefined;
    if (map?.street && high && high.shape.width === room.width && high.shape.depth === room.depth) {
      const nobody = { ...map.houses[0], index: -1, x0: NaN, x1: NaN };
      return this.buildMap(placeBackdrop(address.place), map, { house: nobody, facing: 1, x0: map.street.x, wall: map.street.z, y: 0 }, true, false, true);
    }
    if (def.level === 'lane') return this.buildLane(def, address);
    const spot = map && spotFor(map, address, ground ? 'garden' : 'balcony');
    if (map && spot) return this.buildMap(def, map, spot, ground);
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
      if (ground) {
        near.box(plain('#9c7d5a', 0.95), bd.x0, STREET, GARDEN_FRONT - def.depth, bd.x1, 0, GARDEN_FRONT);
        this.building(north.body, north, def, bd, address, -1, GARDEN_FRONT, { garden: true });
      } else this.building(near, north, def, bd, address, -1, FZ, { podium: this.front });
    }
    // Next door's terraces (or gardens): as their owners set them out where someone lives there
    // (the server sends those near enough), seeded dressing where nobody does.
    const theirs: THREE.Object3D[] = [];
    for (const bd of row) for (let bay = 0; bay < def.baysPerBuilding; bay++) {
      if (bd.b === address.building && bay === address.bay) continue; // that one is yours: the room itself
      const shift = bd.x0 + bay * BW - BAY_START, r2 = rng(buildingSeed(address.place, bd.b) + bay * 977);
      const nb = neighbours.find((n) => n.building === bd.b && n.bay === bay);
      if (ground) this.neighbourGarden(near, north.body, shift, r2, !nb);
      else this.neighbourTerrace(near, north.body, shift, r2, !nb);
      if (nb) theirs.push(...this.neighbourPieces(nb.items, shift));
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
        this.building(fixed, cut ? cutKit('s', groundTop) : null, def, bd, address, 1, across, { shops: def.opposite.kind === 'shops' });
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
      if (k === north) {
        // Next door's own pieces drop with their terraces.
        for (const obj of theirs) { obj.position.y -= k.pivot; body.add(obj); }
        occluders.push(body, roof);
      }
    }
    for (const g of occluders) g.traverse((o) => o.layers.enable(OCCLUDE_LAYER));
    this.buildLife(def, bandAt, address);
  }

  /** A home's balcony or garden as a spot on its place's map (shared/placeMaps.ts). The map is
   *  built in its own frame, then turned and moved so the spot is where the room is.
   *
   *  Seen from all four sides, by rule: each piece is sorted by where it stands from the room
   *  (behind its wall is north, past its edge south, otherwise east or west), and drops when
   *  its side faces the camera if it's taller above the room's floor than the sight line allows
   *  at its distance. It drops to just under the room's floor (to the ground behind a garden),
   *  where a floor-plan cap shows. */
  private buildMap(def: BackdropDef, map: PlaceMap, spot: MapSpot, garden: boolean, whole = false, street = false) {
    const f = spot.facing;
    // The room's frame: its wall where the spot's wall is; a balcony's sits at the building's
    // front face (FZ), a garden's at the house's back wall (GARDEN_FRONT).
    const wallZ = garden ? GARDEN_FRONT : FZ;
    const O = new THREE.Vector3(spot.x0, spot.y, spot.wall - f * wallZ);
    const toRoom = (x: number, z: number): [number, number] => [f * (x - O.x), f * (z - O.z)];
    const yard = new THREE.Group();
    yard.rotation.y = f > 0 ? 0 : Math.PI;
    yard.position.set(-f * O.x, -O.y, -f * O.z);
    // Where each cut drops to, in the map's frame, and the room's footprint in its own.
    const pivot = O.y + (garden ? 0 : PODIUM_TOP);
    const room = { x0: -0.4, x1: this.room.width + 0.4, z0: wallZ - 0.05, z1: this.room.depth + 0.35 };
    const ground = new Kit(), lower = new Kit(), caps = new Kit();
    const cutKits: Partial<Record<CutSide, { body: Kit; roof: Kit; top: number }>> = {};
    // Only what's near the room is built; the explorer builds the lot.
    const R = whole ? 1e4 : BACKDROP_GROUND_HALF + 20;

    /** Which side of the room a piece stands on, and whether it has to drop when the camera's
     *  that side: null if it never stands in the way. */
    const cutFor = (x0: number, z0: number, x1: number, z1: number, top: number): CutSide | null => {
      const [ax, az] = toRoom(x0, z0), [bx, bz] = toRoom(x1, z1);
      const lo = { x: Math.min(ax, bx), z: Math.min(az, bz) }, hi = { x: Math.max(ax, bx), z: Math.max(az, bz) };
      return whole ? null : cutSide(lo, hi, top - O.y, room);
    };
    /** Something to build: its boxes go below the cut, or into its side's dropping group, and so
     *  do whole models (Willow Lane's buildings). */
    const objects: { obj: THREE.Object3D; side: CutSide | null }[] = [];
    const piece = (x0: number, z0: number, x1: number, z1: number, top: number) => {
      const side = cutFor(x0, z0, x1, z1, top);
      const kit = side ? (cutKits[side] ??= { body: new Kit(), roof: new Kit(), top: 0 }) : null;
      if (kit) kit.top = Math.max(kit.top, top);
      return {
        cut: !!kit,
        box: (m: THREE.Material, bx0: number, y0: number, bz0: number, bx1: number, y1: number, bz1: number, uv?: UV) => {
          const [za, zb] = bz0 < bz1 ? [bz0, bz1] : [bz1, bz0];
          if (!kit || y1 <= pivot) lower.box(m, bx0, y0, za, bx1, y1, zb, uv);
          else if (y0 >= pivot) kit.body.box(m, bx0, y0, za, bx1, y1, zb, uv);
          else { lower.box(m, bx0, y0, za, bx1, pivot, zb, uv); kit.body.box(m, bx0, pivot, za, bx1, y1, zb, uv); }
        },
        add: (m: THREE.Material, g: Geo, roof = false) => (kit ? (roof ? kit.roof : kit.body) : lower).add(m, g),
        object: (obj: THREE.Object3D) => objects.push({ obj, side }),
      };
    };
    const nearby = (x0: number, z0: number, x1: number, z1: number) => x1 > O.x - R && x0 < O.x + R && z1 > O.z - R && z0 < O.z + R;

    // The ground: grass everywhere, then the streets, side streets, back lanes and greens, and
    // each plot's garden or yard.
    const flat = { w: 2, h: 2, ox: 0, oy: 0 };
    ground.box(groundMat('g'), O.x - R, -1.2, O.z - R, O.x + R, -0.02, O.z + R, flat);
    // Standing on the high street itself, its own ground is the room's: the map's leaves a hole.
    const hole = street && map.street ? { x0: map.street.x, z0: map.street.z, x1: map.street.x + this.room.width, z1: map.street.z + this.room.depth } : null;
    const outside = <B extends { x0: number; x1: number; z0: number; z1: number }>(b: B): B[] => {
      if (!hole || b.x1 <= hole.x0 || b.x0 >= hole.x1 || b.z1 <= hole.z0 || b.z0 >= hole.z1) return [b];
      return [
        { ...b, z1: Math.min(b.z1, hole.z0) }, { ...b, z0: Math.max(b.z0, hole.z1) },
        { ...b, z0: Math.max(b.z0, hole.z0), z1: Math.min(b.z1, hole.z1), x1: Math.min(b.x1, hole.x0) },
        { ...b, z0: Math.max(b.z0, hole.z0), z1: Math.min(b.z1, hole.z1), x0: Math.max(b.x0, hole.x1) },
      ].filter((r) => r.x1 - r.x0 > 0.01 && r.z1 - r.z0 > 0.01);
    };
    for (const band of map.bands) for (const b of outside(band)) {
      if (!nearby(b.x0, b.z0, b.x1, b.z1)) continue;
      // Lanes and tracks sit just over the grass laid under everything, below the gardens.
      const y = b.use === 'pavement' ? 0.12 : b.use === 'lane' || b.use === 'track' ? MAP_LANE_Y : 0.004;
      ground.box(groundMat(b.kind), Math.max(b.x0, O.x - R), -1, Math.max(b.z0, O.z - R), Math.min(b.x1, O.x + R), y, Math.min(b.z1, O.z + R), flat);
    }
    const kind = def.facade.kind, trim = def.facade.trim;
    const slab = plain('#cbc3b8', 0.85), metal = plain('#5f6b66', 0.5, 0.4), cap = plain('#e9e1d2', 0.8);
    const fence = plain('#9a7a55', 0.9), ledge = plain(trim, 0.8), stone = plain('#cfc4ae', 0.9);
    const slate = plain(def.facade.roof === 'tile' ? '#a85f43' : '#5f6872', 0.8);
    const sectionCap = (x0: number, z0: number, x1: number, z1: number) =>
      caps.box(sectionMat(), x0 + 0.03, pivot + STUB, Math.min(z0, z1) + 0.03, x1 - 0.03, pivot + STUB + 0.02, Math.max(z0, z1) - 0.03, { w: BW, h: 1, ox: 0, oy: 0 });
    /** A tree, its trunk and its crown. */
    /** A tree of its kind (shared/placeMaps.ts: MAP_TREES), its crown by the kind's shape.
     *  Trees go whole when their side faces the camera, as roofs do, rather than squashing. */
    const tree = (mt: MapTree) => {
      const def = MAP_TREES[mt.kind], H = treeHeight(mt), R = def.spread * (0.9 + mt.size * 0.2);
      const { x: tx, z: tz } = mt;
      const t = piece(tx - R, tz - R, tx + R, tz + R, H);
      const leaves = leafy(def.leaf, def.deciduous ? 'deciduous' : 'evergreen'), bark = plain(def.trunk, 0.9);
      const blob = (r: number, x: number, y: number, z: number, sy = 1) => {
        const g = new THREE.IcosahedronGeometry(r, 1); g.scale(1, sy, 1); g.translate(x, y, z); t.add(leaves, g, true);
      };
      const trunk = (r: number, top: number) => {
        const g = new THREE.CylinderGeometry(r * 0.75, r, top, 7); g.translate(tx, top / 2, tz); t.add(bark, g, true);
      };
      switch (def.crown) {
        case 'broad': // an oak: a thick trunk and a wide, lumpy crown
          trunk(0.24, H * 0.55);
          blob(R * 0.62, tx, H - R * 0.7, tz, 0.85);
          blob(R * 0.5, tx + R * 0.45, H - R * 0.95, tz + R * 0.2, 0.85);
          blob(R * 0.5, tx - R * 0.42, H - R * 0.9, tz - R * 0.25, 0.85);
          blob(R * 0.45, tx + R * 0.1, H - R * 0.85, tz - R * 0.5, 0.85);
          break;
        case 'oval': // a lime or a plane: a tall trunk and a tall rounded crown
          trunk(0.18, H * 0.5);
          blob(R * 0.85, tx, H - R * 1.15, tz, 1.35);
          blob(R * 0.55, tx + R * 0.35, H - R * 1.6, tz - R * 0.3);
          break;
        case 'narrow': // a birch: a pale trunk with dark marks, a slim crown in two lumps
          trunk(0.1, H * 0.75);
          for (const y of [0.3, 0.45, 0.6]) t.add(plain('#3d3a36', 0.9), boxGeo(tx - 0.11, H * y, tz - 0.11, tx + 0.11, H * y + 0.08, tz + 0.11), true);
          blob(R * 0.75, tx, H - R * 1.6, tz, 1.4);
          blob(R * 0.6, tx + R * 0.15, H - R * 0.6, tz - R * 0.1, 1.3);
          break;
        case 'cone': { // a pine or a yew: a dark cone, in two tiers for the tall ones
          const tall = H > 4.6;
          trunk(tall ? 0.14 : 0.18, tall ? H * 0.45 : H * 0.25);
          const tiers = tall ? [[H * 0.35, H * 0.4, R], [H * 0.62, H * 0.38, R * 0.72]] : [[H * 0.15, H * 0.85, R]];
          for (const [y, h, r] of tiers) {
            const g = new THREE.ConeGeometry(r, h, 7); g.translate(tx, y + h / 2, tz); t.add(leaves, g, true);
          }
          break;
        }
        case 'small': // an apple or a cherry: a short trunk, a round crown, fruit or blossom
          trunk(0.12, H * 0.45);
          blob(R * 0.8, tx, H - R * 0.8, tz, 0.9);
          if (def.fruit) for (let k = 0; k < 5; k++) {
            const a = k * 1.26 + mt.size * 3, f = new THREE.IcosahedronGeometry(0.11, 0);
            f.translate(tx + Math.cos(a) * R * 0.72, H - R * 0.8 + ((k % 3) - 1) * 0.3, tz + Math.sin(a) * R * 0.72);
            t.add(plain(def.fruit, 0.7), f, true);
          }
          break;
        case 'weeping': // a willow: a thick trunk, a rounded top, and long fronds hanging down all round
          trunk(0.22, H * 0.6);
          blob(R * 0.62, tx, H - R * 0.55, tz, 0.75);
          for (let k = 0; k < 7; k++) {
            const a = (k / 7) * Math.PI * 2 + mt.size * 2;
            blob(R * 0.34, tx + Math.cos(a) * R * 0.66, H - R * 1.35, tz + Math.sin(a) * R * 0.66, 2.1);
          }
          break;
      }
    };
    /** A length of the low garden hedge, as round your own garden. */
    const hedgeMat = leafy('#80aa66', 'evergreen');
    const hedgeGeo = (x0: number, z0: number, x1: number, z1: number) => {
      const g = new RoundedBoxGeometry(x1 - x0, HEDGE_H, z1 - z0, 2, 0.16);
      g.translate((x0 + x1) / 2, HEDGE_H / 2, (z0 + z1) / 2);
      return g;
    };
    /** Something in a neighbour's garden or a shop's yard (shared/placeMaps.ts: yardThings). */
    const timber = plain('#8a6d52', 0.9), darkTimber = plain('#5d4a3a', 0.9), felt = plain('#4a4f55', 0.85), soil = plain('#6b4f3a', 0.95);
    const greens = leafy('#6f9a58'), clump = leafy('#5e8a4c');
    const cloths = ['#e9e1d2', '#b8483e', '#3e5c8a', '#d9a441', '#8fb0a0', '#c98a9a'];
    const TOPS: Record<GreenThingKind, number> = {
      shed: 2.1, 'washing-line': 1.8, 'veg-beds': 0.5, table: 0.9, 'flower-border': 0.45, compost: 0.9, bins: 1.05, crates: 1.1,
      'climbing-frame': 2.2, 'court-markings': 0.05, 'bike-shelter': 2.1, bandstand: 4.2, memorial: 3.2, bench: 0.95, 'flower-bed': 0.5, bin: 0.85, 'water-butt': 1,
      'field-shelter': 2.4, horse: 1.75, sheep: 0.8, cow: 1.45, trough: 0.6, pavilion: 3.4, 'cricket-square': 0.05, 'field-gate': 1.15, stile: 1.1, footbridge: 1.1, reeds: 1.0,
    };
    /** A grazing animal, its body along the longer side of its box, its head at the end its
     *  `rot` faces: legs, a body, a neck and a head, in its coat's colours. */
    type Boxes = { box: (m: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => void };
    const animal = (k: Boxes, t: GreenThing, coat: string, head: string, legH: number, bodyH: number, patches = false) => {
      const alongX = t.x1 - t.x0 >= t.z1 - t.z0;
      const rot = ((t.rot ?? 0) % 4 + 4) % 4;
      const ahead = alongX ? (rot === 3 ? -1 : 1) : (rot === 2 ? -1 : 1);
      const [l0, l1, w0, w1] = alongX ? [t.x0, t.x1, t.z0, t.z1] : [t.z0, t.z1, t.x0, t.x1];
      const len = l1 - l0, wid = w1 - w0;
      const b0 = ahead > 0 ? l0 : l0 + len * 0.22, b1 = ahead > 0 ? l1 - len * 0.22 : l1;
      const at = (a0: number, y0: number, c0: number, a1: number, y1: number, c1: number, m: THREE.Material) =>
        alongX ? k.box(m, a0, y0, c0, a1, y1, c1) : k.box(m, c0, y0, a0, c1, y1, a1);
      const fur = plain(coat, 0.95), dark = plain(head, 0.9);
      at(b0, legH, w0, b1, legH + bodyH, w1, fur);
      if (patches) at(b0 + (b1 - b0) * 0.3, legH + bodyH * 0.35, w0 - 0.01, b0 + (b1 - b0) * 0.6, legH + bodyH + 0.01, w1 + 0.01, dark);
      for (const a of [b0 + 0.08, b1 - 0.2]) for (const c of [w0 + 0.06, w1 - 0.18]) at(a, 0, c, a + 0.12, legH, c + 0.12, dark);
      // The neck and head, out past the body at its front end.
      const front = ahead > 0 ? b1 : b0, hl = len * 0.22, mid = (w0 + w1) / 2;
      const [n0, n1] = ahead > 0 ? [front - 0.05, front + hl * 0.5] : [front - hl * 0.5, front + 0.05];
      at(n0, legH + bodyH * 0.6, mid - wid * 0.22, n1, legH + bodyH * 1.25, mid + wid * 0.22, fur);
      const [h0, h1] = ahead > 0 ? [front + hl * 0.35, front + hl] : [front - hl, front - hl * 0.35];
      at(h0, legH + bodyH * 0.85, mid - wid * 0.25, h1, legH + bodyH * 1.35, mid + wid * 0.25, dark);
    };
    /** A horse, sheep or cow, its coat picked by `n`. */
    const beast = (k: Boxes, t: GreenThing, n: number) => {
      if (t.kind === 'horse') animal(k, t, ['#7a4e32', '#5d3a26', '#a8a29a'][Math.abs(n) % 3], '#3d2c22', 0.85, 0.62);
      else if (t.kind === 'sheep') animal(k, t, '#ece6d8', '#3d3a36', 0.3, 0.42);
      else if (n % 2) animal(k, t, '#f2efe8', '#2f2b28', 0.62, 0.72, true);
      else animal(k, t, '#8a5a3c', '#5d3a26', 0.62, 0.72);
    };
    /** An animal that wanders its field: its own model, built facing +x round its middle, moved
     *  and turned every frame (`update`). Only where nothing near it ever has to drop for the
     *  room; anywhere else it stands still, built in with the rest. */
    const grazer = (t: GreenThing, n: number, roam: { x0: number; x1: number; z0: number; z1: number }) => {
      if (cutFor(roam.x0, roam.z0, roam.x1, roam.z1, TOPS[t.kind])) return false;
      const len = Math.max(t.x1 - t.x0, t.z1 - t.z0), wid = Math.min(t.x1 - t.x0, t.z1 - t.z0);
      const kit = new Kit();
      beast(kit, { kind: t.kind, x0: -len / 2, x1: len / 2, z0: -wid / 2, z1: wid / 2, rot: 1 }, n);
      const obj = kit.build();
      obj.traverse((o) => o.layers.enable(OCCLUDE_LAYER));
      const x = (t.x0 + t.x1) / 2, z = (t.z0 + t.z1) / 2;
      const rot = ((t.rot ?? 0) % 4 + 4) % 4, alongX = t.x1 - t.x0 >= t.z1 - t.z0;
      const [hx, hz] = alongX ? [rot === 3 ? -1 : 1, 0] : [0, rot === 2 ? -1 : 1];
      const heading = Math.atan2(-hz, hx);
      obj.position.set(x, 0, z);
      obj.rotation.y = heading;
      yard.add(obj);
      const speed = t.kind === 'horse' ? 0.35 : t.kind === 'cow' ? 0.18 : 0.24;
      this.grazers.push(makeGrazer(obj, roam, len, speed));
      return true;
    };
    const yardThing = (t: GreenThing, n: number) => {
      const cx = (t.x0 + t.x1) / 2, cz = (t.z0 + t.z1) / 2;
      const k = piece(t.x0, t.z0, t.x1, t.z1, TOPS[t.kind]);
      switch (t.kind) {
        case 'bench': { // the park bench that stands on the high street
          const fd = FURNITURE['park-bench'];
          if (!fd) break;
          const obj = buildFurniture(fd, { shadows: true });
          obj.position.set(cx, 0, cz);
          obj.rotation.y = ((t.rot ?? 0) * Math.PI) / 2;
          k.object(obj);
          break;
        }
        case 'bandstand': { // an eight-sided stand: a stone plinth, posts, and a green roof
          const r = (t.x1 - t.x0) / 2;
          const plinth = new THREE.CylinderGeometry(r, r, 0.5, 8); plinth.translate(cx, 0.25, cz);
          k.add(plain('#d8cfbf', 0.9), plinth);
          const deck = new THREE.CylinderGeometry(r - 0.1, r - 0.1, 0.06, 8); deck.translate(cx, 0.53, cz);
          k.add(timber, deck);
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + Math.PI / 8, px = cx + Math.cos(a) * (r - 0.35), pz = cz + Math.sin(a) * (r - 0.35);
            k.box(plain('#e9e1d2', 0.6), px - 0.06, 0.5, pz - 0.06, px + 0.06, 3.0, pz + 0.06);
            if (i % 2) k.box(plain('#e9e1d2', 0.6), px - 0.04, 0.95, pz - 0.04, px + 0.04, 1.0, pz + 0.04);
          }
          const roof = new THREE.ConeGeometry(r + 0.3, 1.1, 8); roof.rotateY(Math.PI / 8); roof.translate(cx, 3.55, cz);
          k.add(plain('#5f8a76', 0.6, 0.2), roof, true);
          const tip = new THREE.SphereGeometry(0.14, 8, 6); tip.translate(cx, 4.15, cz);
          k.add(plain(PAL.brass, 0.4, 0.6), tip, true);
          break;
        }
        case 'memorial': // a stepped stone plinth and a tall shaft
          k.box(plain('#cfc4ae', 0.9), t.x0, 0, t.z0, t.x1, 0.25, t.z1);
          k.box(plain('#cfc4ae', 0.9), t.x0 + 0.35, 0.25, t.z0 + 0.35, t.x1 - 0.35, 0.5, t.z1 - 0.35);
          k.box(plain('#d8cfbf', 0.9), cx - 0.4, 0.5, cz - 0.4, cx + 0.4, 1.2, cz + 0.4);
          k.box(plain('#d8cfbf', 0.9), cx - 0.22, 1.2, cz - 0.22, cx + 0.22, 3.0, cz + 0.22);
          k.box(plain('#d8cfbf', 0.9), cx - 0.32, 3.0, cz - 0.32, cx + 0.32, 3.2, cz + 0.32);
          break;
        case 'flower-bed': { // a raised bed, edged in stone, full of flowers
          k.box(plain('#cfc4ae', 0.9), t.x0, 0, t.z0, t.x1, 0.18, t.z1);
          k.box(soil, t.x0 + 0.12, 0.18, t.z0 + 0.12, t.x1 - 0.12, 0.2, t.z1 - 0.12);
          const flowers = ['#d9667a', '#f4dc6b', '#e9e1d2', '#a77bc0', '#e8915a'];
          let i = 0;
          for (let x = t.x0 + 0.35; x < t.x1 - 0.2; x += 0.45) for (let z = t.z0 + 0.35; z < t.z1 - 0.2; z += 0.45, i++) {
            k.box(clump, x - 0.18, 0.2, z - 0.18, x + 0.18, 0.36, z + 0.18);
            if ((n + i) % 3 !== 2) k.box(plain(flowers[(Math.abs(n) + i) % flowers.length], 0.8), x - 0.09, 0.36, z - 0.09, x + 0.09, 0.46, z + 0.09);
          }
          break;
        }
        case 'bin':
          k.box(plain('#2f4a3a', 0.6, 0.2), t.x0 + 0.05, 0, t.z0 + 0.05, t.x1 - 0.05, 0.8, t.z1 - 0.05);
          k.box(plain('#2f3437', 0.6), t.x0, 0.8, t.z0, t.x1, 0.85, t.z1);
          break;
        case 'water-butt': {
          const g = new THREE.CylinderGeometry(0.34, 0.3, 0.95, 10); g.translate(cx, 0.48, cz);
          k.add(plain('#3f5a48', 0.6), g);
          break;
        }
        case 'court-markings': { // painted lines on the playground: a court and a hopscotch
          const line = plain('#f4efe3', 0.7), y = 0.012, wl = 0.08;
          k.box(line, t.x0, 0, t.z0, t.x1, y, t.z0 + wl); k.box(line, t.x0, 0, t.z1 - wl, t.x1, y, t.z1);
          k.box(line, t.x0, 0, t.z0, t.x0 + wl, y, t.z1); k.box(line, t.x1 - wl, 0, t.z0, t.x1, y, t.z1);
          k.box(line, cx - wl / 2, 0, t.z0, cx + wl / 2, y, t.z1);
          const ring = new THREE.RingGeometry(0.9, 0.98, 24); ring.rotateX(-Math.PI / 2); ring.translate(cx, y, cz);
          k.add(line, ring);
          break;
        }
        case 'climbing-frame': { // a red frame of bars, a platform, and a slide down one side
          const bar = plain('#b8483e', 0.5, 0.3), w = t.x1 - t.x0;
          for (const x of [t.x0 + 0.1, t.x1 - 0.1]) for (const z of [t.z0 + 0.1, t.z1 - 0.1]) k.box(bar, x - 0.05, 0, z - 0.05, x + 0.05, 2.0, z + 0.05);
          for (const y of [0.7, 1.4, 2.0]) {
            k.box(bar, t.x0 + 0.1, y - 0.04, t.z0 + 0.06, t.x1 - 0.1, y + 0.04, t.z0 + 0.14);
            k.box(bar, t.x0 + 0.1, y - 0.04, t.z1 - 0.14, t.x1 - 0.1, y + 0.04, t.z1 - 0.06);
          }
          k.box(timber, t.x0 + 0.1, 1.2, t.z0 + 0.1, t.x0 + w * 0.55, 1.28, t.z1 - 0.1);
          const slide = new THREE.BoxGeometry(0.6, 0.06, 2.2); slide.rotateX(0.55); slide.translate(t.x1 - 0.5, 0.65, cz);
          k.add(plain('#d9a441', 0.5), slide);
          break;
        }
        case 'bike-shelter': // a lean-to roof on posts, bikes beneath
          for (const x of [t.x0 + 0.1, t.x1 - 0.1]) for (const z of [t.z0 + 0.1, t.z1 - 0.1]) k.box(metal, x - 0.04, 0, z - 0.04, x + 0.04, z === t.z0 + 0.1 ? 2.0 : 1.7, z + 0.04);
          k.add(plain('#cfe0e6', 0.3), boxGeo(t.x0 - 0.1, 1.95, t.z0 - 0.1, t.x1 + 0.1, 2.05, t.z1 + 0.1), true);
          for (let x = t.x0 + 0.5; x < t.x1 - 0.3; x += 0.6) k.box(plain(cloths[Math.abs(Math.round(x * 3 + n)) % cloths.length], 0.6), x - 0.03, 0.2, cz - 0.55, x + 0.03, 0.85, cz + 0.55);
          break;
        case 'shed':
          k.box(timber, t.x0, 0, t.z0, t.x1, 1.85, t.z1);
          k.add(felt, boxGeo(t.x0 - 0.12, 1.85, t.z0 - 0.12, t.x1 + 0.12, 2.0, t.z1 + 0.12), true);
          for (const [a, b] of [[t.z0 - 0.03, t.z0], [t.z1, t.z1 + 0.03]]) {
            k.box(darkTimber, cx - 0.36, 0, a, cx + 0.36, 1.6, b);
            k.box(plain('#cfe0e6', 0.3), t.x1 - 0.7, 1.0, a, t.x1 - 0.25, 1.45, b);
          }
          break;
        case 'washing-line': {
          for (const z of [t.z0 + 0.05, t.z1 - 0.05]) k.box(darkTimber, cx - 0.04, 0, z - 0.04, cx + 0.04, 1.8, z + 0.04);
          k.box(plain('#e9e1d2', 0.6), cx - 0.012, 1.74, t.z0 + 0.05, cx + 0.012, 1.76, t.z1 - 0.05);
          const len = t.z1 - t.z0, count = 2 + (Math.abs(n) % 3);
          for (let i = 0; i < count; i++) {
            const z = t.z0 + len * ((i + 1) / (count + 1)), half = 0.2 + ((n + i) % 3) * 0.08, drop = 0.4 + ((n + i * 2) % 3) * 0.12;
            k.box(plain(cloths[(Math.abs(n) + i) % cloths.length], 0.9), cx - 0.02, 1.74 - drop, z - half, cx + 0.02, 1.74, z + half);
          }
          break;
        }
        case 'veg-beds':
          for (const [a, b] of [[t.x0, cx - 0.3], [cx + 0.3, t.x1]]) {
            k.box(timber, a, 0, t.z0, b, 0.3, t.z1);
            k.box(soil, a + 0.08, 0.3, t.z0 + 0.08, b - 0.08, 0.32, t.z1 - 0.08);
            for (let x = a + 0.35; x < b - 0.2; x += 0.55) k.box(greens, x - 0.15, 0.32, t.z0 + 0.2, x + 0.15, 0.5, t.z1 - 0.2);
          }
          break;
        case 'table':
          k.box(timber, cx - 0.45, 0.68, cz - 0.45, cx + 0.45, 0.74, cz + 0.45);
          k.box(darkTimber, cx - 0.05, 0, cz - 0.05, cx + 0.05, 0.68, cz + 0.05);
          for (const s of [-1, 1]) {
            k.box(timber, cx + s * 0.75 - 0.2, 0.4, cz - 0.2, cx + s * 0.75 + 0.2, 0.45, cz + 0.2);
            k.box(timber, cx + s * 0.95 - 0.03, 0.45, cz - 0.2, cx + s * 0.95 + 0.03, 0.9, cz + 0.2);
            k.box(darkTimber, cx + s * 0.75 - 0.03, 0, cz - 0.03, cx + s * 0.75 + 0.03, 0.4, cz + 0.03);
          }
          break;
        case 'flower-border': {
          k.box(soil, t.x0, 0, t.z0, t.x1, 0.1, t.z1);
          const flowers = ['#d9667a', '#f4dc6b', '#e9e1d2', '#a77bc0', '#e8915a'];
          for (let z = t.z0 + 0.3, i = 0; z < t.z1 - 0.2; z += 0.5, i++) {
            k.box(clump, cx - 0.28, 0.1, z - 0.22, cx + 0.28, 0.32, z + 0.22);
            if ((n + i) % 3 !== 2) k.box(plain(flowers[(Math.abs(n) + i) % flowers.length], 0.8), cx - 0.12, 0.32, z - 0.1, cx + 0.12, 0.44, z + 0.1);
          }
          break;
        }
        case 'compost':
          k.box(darkTimber, t.x0 + 0.05, 0, t.z0 + 0.05, t.x1 - 0.05, 0.85, t.z1 - 0.05);
          k.box(soil, t.x0 + 0.12, 0.85, t.z0 + 0.12, t.x1 - 0.12, 0.88, t.z1 - 0.12);
          break;
        case 'bins':
          for (const [a, b] of [[t.x0 + 0.05, cx - 0.1], [cx + 0.1, t.x1 - 0.05]]) {
            k.box(plain(n % 2 ? '#3f5a48' : '#3f4a5a', 0.7), a, 0, t.z0 + 0.05, b, 0.95, t.z1 - 0.05);
            k.box(plain('#2f3437', 0.7), a - 0.03, 0.95, t.z0 + 0.02, b + 0.03, 1.03, t.z1 - 0.02);
          }
          break;
        case 'crates':
          k.box(timber, t.x0, 0, t.z0, cx - 0.05, 0.5, t.z1);
          k.box(darkTimber, cx + 0.05, 0, t.z0, t.x1, 0.5, t.z1);
          k.box(timber, t.x0 + 0.3, 0.5, t.z0 + 0.1, t.x1 - 0.3, 1.0, t.z1 - 0.1);
          break;
        // ---- out in the country (shared/placeMaps.ts: OUTSKIRTS)
        case 'horse': case 'sheep': case 'cow':
          beast(k, t, n);
          break;
        case 'trough':
          k.box(plain('#8d969b', 0.45, 0.5), t.x0, 0, t.z0, t.x1, 0.55, t.z1);
          k.box(plain('#5f93a8', 0.2), t.x0 + 0.06, 0.55, t.z0 + 0.06, t.x1 - 0.06, 0.56, t.z1 - 0.06);
          break;
        case 'field-shelter': { // a timber shelter, open on the side it faces, under a felt roof
          const rot = ((t.rot ?? 0) % 4 + 4) % 4, W = 0.1, H = 2.2;
          if (rot !== 2) k.box(timber, t.x0, 0, t.z0, t.x1, H, t.z0 + W);
          if (rot !== 0) k.box(timber, t.x0, 0, t.z1 - W, t.x1, H, t.z1);
          if (rot !== 3) k.box(timber, t.x0, 0, t.z0, t.x0 + W, H, t.z1);
          if (rot !== 1) k.box(timber, t.x1 - W, 0, t.z0, t.x1, H, t.z1);
          k.add(felt, boxGeo(t.x0 - 0.2, H, t.z0 - 0.2, t.x1 + 0.2, H + 0.18, t.z1 + 0.2), true);
          break;
        }
        case 'pavilion': { // a small white weatherboarded pavilion with a veranda on its face
          const rot = ((t.rot ?? 0) % 4 + 4) % 4, white = plain('#efe9dc', 0.8), V = 1.1;
          const body = { ...t };
          if (rot === 0) body.z1 -= V; else if (rot === 2) body.z0 += V; else if (rot === 1) body.x1 -= V; else body.x0 += V;
          k.box(white, body.x0, 0, body.z0, body.x1, 2.4, body.z1);
          k.box(timber, t.x0, 0, t.z0, t.x1, 0.2, t.z1);
          for (const [px, pz] of [[t.x0 + 0.1, t.z0 + 0.1], [t.x1 - 0.1, t.z0 + 0.1], [t.x0 + 0.1, t.z1 - 0.1], [t.x1 - 0.1, t.z1 - 0.1]]) k.box(white, px - 0.06, 0.2, pz - 0.06, px + 0.06, 2.4, pz + 0.06);
          k.add(plain('#3f5a48', 0.7), boxGeo(t.x0 - 0.3, 2.4, t.z0 - 0.3, t.x1 + 0.3, 2.62, t.z1 + 0.3), true);
          k.add(plain('#3f5a48', 0.7), boxGeo(cx - 1.2, 2.62, cz - 0.9, cx + 1.2, 2.95, cz + 0.9), true);
          k.add(white, boxGeo(cx - 0.3, 2.95, cz - 0.3, cx + 0.3, 3.4, cz + 0.3), true);
          break;
        }
        case 'cricket-square': {
          k.box(plain('#d8cf9a', 0.95), t.x0, 0, t.z0, t.x1, 0.02, t.z1);
          const line = plain('#f4efe3', 0.7), alongX = t.x1 - t.x0 > t.z1 - t.z0;
          for (const f of [0.12, 0.88]) {
            if (alongX) { const x = t.x0 + (t.x1 - t.x0) * f; k.box(line, x - 0.03, 0.02, t.z0, x + 0.03, 0.03, t.z1); }
            else { const z = t.z0 + (t.z1 - t.z0) * f; k.box(line, t.x0, 0.02, z - 0.03, t.x1, 0.03, z + 0.03); }
          }
          break;
        }
        case 'field-gate': { // a five-bar gate across the gap, on a post at each end
          const alongX = t.x1 - t.x0 >= t.z1 - t.z0, c = alongX ? cz : cx;
          const post = (a: number) => (alongX ? k.box(darkTimber, a - 0.09, 0, c - 0.09, a + 0.09, 1.15, c + 0.09) : k.box(darkTimber, c - 0.09, 0, a - 0.09, c + 0.09, 1.15, a + 0.09));
          const [a0, a1] = alongX ? [t.x0, t.x1] : [t.z0, t.z1];
          post(a0 + 0.09); post(a1 - 0.09);
          for (let i = 0; i < 5; i++) {
            const y = 0.2 + i * 0.2;
            if (alongX) k.box(plain('#b9ab8e', 0.8), a0 + 0.18, y, c - 0.03, a1 - 0.18, y + 0.07, c + 0.03);
            else k.box(plain('#b9ab8e', 0.8), c - 0.03, y, a0 + 0.18, c + 0.03, y + 0.07, a1 - 0.18);
          }
          break;
        }
        case 'stile': { // two posts, a step, and a rail over the top
          const alongX = t.x1 - t.x0 >= t.z1 - t.z0, c = alongX ? cz : cx;
          const [a0, a1] = alongX ? [t.x0, t.x1] : [t.z0, t.z1];
          const bar = (b0: number, y0: number, b1: number, y1: number, w: number) =>
            (alongX ? k.box(darkTimber, b0, y0, c - w, b1, y1, c + w) : k.box(darkTimber, c - w, y0, b0, c + w, y1, b1));
          bar(a0 + 0.1, 0, a0 + 0.26, 1.1, 0.08); bar(a1 - 0.26, 0, a1 - 0.1, 1.1, 0.08);
          bar(a0 + 0.26, 0.38, a1 - 0.26, 0.45, 0.16);
          bar(a0 + 0.26, 0.9, a1 - 0.26, 0.98, 0.04);
          break;
        }
        case 'footbridge': { // a plank deck over the stream with a handrail each side
          const alongX = t.x1 - t.x0 >= t.z1 - t.z0;
          k.box(timber, t.x0, 0.12, t.z0 + 0.2, t.x1, 0.28, t.z1 - 0.2);
          for (const side of [0, 1]) {
            const c = side ? (alongX ? t.z1 - 0.3 : t.x1 - 0.3) : (alongX ? t.z0 + 0.3 : t.x0 + 0.3);
            const [a0, a1] = alongX ? [t.x0, t.x1] : [t.z0, t.z1];
            for (let a = a0 + 0.1; a <= a1 - 0.05; a += 1.2) (alongX ? k.box(darkTimber, a - 0.05, 0.28, c - 0.05, a + 0.05, 1.05, c + 0.05) : k.box(darkTimber, c - 0.05, 0.28, a - 0.05, c + 0.05, 1.05, a + 0.05));
            if (alongX) k.box(darkTimber, a0, 1.0, c - 0.05, a1, 1.08, c + 0.05); else k.box(darkTimber, c - 0.05, 1.0, a0, c + 0.05, 1.08, a1);
          }
          break;
        }
        case 'reeds': { // a clump of reeds, a few with bulrush heads
          const reed = leafy('#7d9a52');
          for (let i = 0; i < 6; i++) {
            const a = i * 1.05 + n, px = cx + Math.cos(a) * 0.18, pz = cz + Math.sin(a) * 0.18, h = 0.65 + ((n + i) % 3) * 0.13;
            k.box(reed, px - 0.025, 0, pz - 0.025, px + 0.025, h, pz + 0.025);
            if (i % 2) k.box(plain('#5d3a26', 0.9), px - 0.04, h - 0.2, pz - 0.04, px + 0.04, h - 0.04, pz + 0.04);
          }
          break;
        }
      }
    };
    /** A street lamp, the town's one kind: the same lamp post as stands on its high street
     *  (shared/furniture/court.ts: lamp-post), its lantern glowing after dark. */
    const iron = plain(PAL.charcoal, 0.5, 0.4);
    const lampPost = (lx: number, lz: number) => {
      const y = 0.12;
      const lamp = piece(lx - 0.2, lz - 0.2, lx + 0.2, lz + 0.2, y + 2.8);
      const cyl = (r0: number, r1: number, h: number, at: number) => { const g = new THREE.CylinderGeometry(r1, r0, h, 8); g.translate(lx, y + at + h / 2, lz); return g; };
      lamp.add(iron, cyl(0.17, 0.136, 0.16, 0));
      lamp.add(iron, cyl(0.045, 0.045, 2.0, 0.14));
      lamp.add(iron, cyl(0.09, 0.09, 0.1, 2.1));
      lamp.add(lampHead(), boxGeo(lx - 0.14, y + 2.2, lz - 0.14, lx + 0.14, y + 2.52, lz + 0.14));
      const capG = new THREE.ConeGeometry(0.21 * Math.SQRT2, 0.22, 4); capG.rotateY(Math.PI / 4); capG.translate(lx, y + 2.61, lz);
      lamp.add(iron, capG);
      const knob = new THREE.SphereGeometry(0.04, 6, 4); knob.translate(lx, y + 2.74, lz);
      lamp.add(plain(PAL.brass, 0.4, 0.6), knob);
    };

    for (const p of map.plots) {
      const back = p.front - p.facing * p.depth;
      if (!nearby(p.x0, Math.min(p.front, p.plotEnd) - 6, p.x1, Math.max(p.front, p.plotEnd) + 6)) continue;
      const mine = p === spot.house;
      const H = p.storeys * S, w = p.x1 - p.x0;
      const out = (z: number, d: number) => z + p.facing * d; // `d` further out from the front
      const brick = facadeMat(kind, 'blank', p.tint, trim), windows = facadeMat(kind, 'window', p.tint, trim);
      const doors = facadeMat(kind, 'door', p.tint, trim, p.door, p.door);
      const panes = Math.max(2, Math.round(w / 3.5));
      const winUV: UV = { w: w / panes, h: S, ox: p.x0, oy: 0 }, doorUV: UV = { w, h: S, ox: p.x0, oy: 0 };
      const roofH = p.depth * 0.38;
      const z0 = Math.min(p.front, back), z1 = Math.max(p.front, back);

      // The garden or yard behind. Gardens are hedged from the neighbours' and from the lane
      // with the same low hedge as your own (World: the room's hedge), which stands in for the
      // hedges round your plot; yards are fenced.
      ground.box(groundMat(p.kind === 'house' ? 'g' : p.kind === 'church' ? 'g' : 'p'), p.x0, -0.6, back, p.x1, 0, p.plotEnd, flat);
      const z0y = Math.min(back, p.plotEnd), z1y = Math.max(back, p.plotEnd);
      if (p.kind === 'house' && back !== p.plotEnd) {
        const yardPiece = piece(p.x0 - HEDGE_W / 2, z0y, p.x1, z1y, HEDGE_H);
        // The hedge on its west side is shared with the plot next door: left out if that's yours.
        const westMine = garden && spot.house.x1 === p.x0 && spot.house.facing === p.facing && spot.house.plotEnd === p.plotEnd;
        if (!(mine && garden) && !westMine) yardPiece.add(hedgeMat, hedgeGeo(p.x0 - HEDGE_W / 2, z0y, p.x0 + HEDGE_W / 2, z1y));
        // The bottom hedge stands where a playable garden's does: just past its last tiles,
        // PLOT_GARDEN_SHORT in from the lane (World: the room's hedge, 0.06 past its tiles).
        const hIn = out(p.plotEnd, PLOT_GARDEN_SHORT - 0.06), hOut = out(p.plotEnd, PLOT_GARDEN_SHORT - 0.06 - HEDGE_W);
        if (!(mine && garden)) yardPiece.add(hedgeMat, hedgeGeo(p.x0 + HEDGE_W / 2, Math.min(hIn, hOut), p.x1 - HEDGE_W / 2, Math.max(hIn, hOut)));
      } else if (p.kind !== 'church' && back !== p.plotEnd) {
        const yardPiece = piece(p.x0, z0y, p.x1, z1y, 1.05);
        yardPiece.box(fence, p.x0 - 0.04, 0, back, p.x0 + 0.04, 1.05, p.plotEnd);
        yardPiece.box(fence, p.x0, 0, out(p.plotEnd, 0.05), p.x1, 1.05, out(p.plotEnd, -0.05));
      }
      const tt = gardenTree(p);
      if (tt && !(mine && garden)) tree(tt);
      if (!(mine && garden)) for (const t of p.things) yardThing(t, p.index * 7 + (p.x0 | 0));

      if (p.kind === 'church') {
        // A churchyard behind a low stone wall: a nave running back from the street, its west
        // tower and spire at the front, and a yew or two.
        const yard = piece(p.x0, z0, p.x1, z1, 0.8);
        yard.box(stone, p.x0, 0, p.front, p.x1, 0.8, out(p.front, -0.3));
        yard.box(stone, p.x0, 0, p.front, p.x0 + 0.3, 0.8, back);
        yard.box(stone, p.x1 - 0.3, 0, p.front, p.x1, 0.8, back);
        const cx = (p.x0 + p.x1) / 2, navW = 7, navH = 6.5, tw = 4.2;
        const nf = out(p.front, -2 - tw), nb = out(back, 2);
        const nave = piece(cx - navW / 2, Math.min(nf, nb), cx + navW / 2, Math.max(nf, nb), navH + navW * 0.75);
        nave.box(stone, cx - navW / 2, 0, nf, cx + navW / 2, navH, nb);
        const roof = gableGeo(Math.min(nf, nb) - 0.3, Math.max(nf, nb) + 0.3, navH, cx + navW / 2 + 0.3, cx - navW / 2 - 0.3, navW * 0.75);
        // gableGeo runs its ridge along x: turn it to run along the nave.
        roof.translate(-(nf + nb) / 2, 0, -cx); roof.rotateY(Math.PI / 2); roof.translate(cx, 0, (nf + nb) / 2);
        nave.add(slate, roof, true);
        for (let k = 0; k < 4; k++) {
          const zz = nf + (nb - nf) * (0.2 + k * 0.2);
          for (const sx of [-1, 1]) nave.box(plain('#4a5560', 0.4), cx + sx * (navW / 2 + 0.02) - 0.03, 2, zz - 0.4, cx + sx * (navW / 2 + 0.02) + 0.03, 4.6, zz + 0.4);
        }
        const tf = out(p.front, -2), tb = out(p.front, -2 - tw), towerH = 13;
        const tower = piece(cx - tw / 2, Math.min(tf, tb), cx + tw / 2, Math.max(tf, tb), towerH + 6);
        tower.box(stone, cx - tw / 2, 0, tf, cx + tw / 2, towerH, tb);
        tower.box(plain('#3d4148', 0.5), cx - 0.6, towerH - 3, out(tf, 0.03), cx + 0.6, towerH - 1.2, out(tf, -0.03));
        const spire = new THREE.ConeGeometry(tw * 0.62, 6, 4); spire.rotateY(Math.PI / 4); spire.translate(cx, towerH + 3, (tf + tb) / 2);
        tower.add(slate, spire, true);
        tree({ kind: p.tree ?? 'yew', x: p.x0 + 2, z: out(back, 3), size: 0.3 });
        tree({ kind: p.tree ?? 'yew', x: p.x1 - 2, z: out(back, 5), size: 0.8 });
        // Headstones in rows either side of the nave.
        const graves = piece(p.x0, z0, p.x1, z1, 0.7);
        for (let k = 0; k < 6; k++) for (const gx of [p.x0 + 1.2, p.x1 - 1.6]) {
          const gz = out(back, 4 + k * 2.2);
          graves.box(plain('#b9b2a6', 0.9), gx, 0, gz - 0.12, gx + 0.5, 0.6, gz + 0.12);
        }
        continue;
      }

      // Every other building: walls all round, its front and back faced with windows.
      const tall = p.kind === 'town-hall' ? 2.4 : roofH + 1.4;
      const body = piece(p.x0, z0, p.x1, z1, H + tall);
      const face = p.kind === 'town-hall' ? facadeMat(kind, 'window', '#efe4cf', trim) : windows;
      const groundFace = p.kind === 'shop' && !p.step ? facadeMat(kind, 'shop', p.tint, trim, p.door, p.door) : p.kind === 'town-hall' ? facadeMat(kind, 'door', '#efe4cf', trim, p.door, p.door) : doors;
      body.box(p.kind === 'town-hall' ? stone : brick, p.x0 + 0.04, 0, back, p.x1 - 0.04, H, p.front);
      body.box(groundFace, p.x0, 0, p.front, p.x1, S, out(p.front, 0.05), doorUV);
      body.box(face, p.x0, S, p.front, p.x1, H, out(p.front, 0.05), winUV);
      body.box(face, p.x0, 0, back, p.x1, H, out(back, -0.05), winUV);
      for (let k = 1; k < p.storeys; k++) body.box(ledge, p.x0, k * S - 0.07, p.front, p.x1, k * S + 0.07, out(p.front, 0.12));
      if (body.cut) sectionCap(p.x0, z0, p.x1, z1);
      if (p.kind === 'town-hall') {
        // A flat roof behind a parapet, a pediment over the door, and a clock turret.
        body.add(plain('#8d8781', 0.9), boxGeo(p.x0, H, z0, p.x1, H + 0.15, z1), true);
        body.add(stone, boxGeo(p.x0 - 0.05, H, p.front, p.x1 + 0.05, H + 0.9, out(p.front, -0.35)), true);
        const cx = (p.x0 + p.x1) / 2;
        body.add(stone, gableGeo(cx - 3.2, cx + 3.2, H + 0.9, out(p.front, 0.1), out(p.front, -0.8), 1.4), true);
        const tz = (p.front + back) / 2;
        body.add(stone, boxGeo(cx - 1.3, H, tz - 1.3, cx + 1.3, H + 3.6, tz + 1.3), true);
        body.add(plain('#f4efe3', 0.6), boxGeo(cx - 0.75, H + 2.1, out(tz, 1.32), cx + 0.75, H + 3.3, out(tz, 1.36)), true);
        const dome = new THREE.ConeGeometry(1.7, 2, 8); dome.translate(cx, H + 4.6, tz);
        body.add(plain('#6f8f86', 0.6, 0.3), dome, true);
        continue;
      }
      body.add(slate, gableGeo(p.x0 - 0.06, p.x1 + 0.06, H, out(p.front, 0.3), out(back, -0.3), roofH), true);
      const zc = (p.front + back) / 2 - p.facing * 0.4;
      body.add(brick, boxGeo(p.x0 - 0.5, H + roofH - 1.1, zc - 0.42, p.x0 + 0.5, H + roofH + 1.2, zc + 0.42), true);
      body.add(ledge, boxGeo(p.x0 - 0.57, H + roofH + 1.2, zc - 0.49, p.x0 + 0.57, H + roofH + 1.32, zc + 0.49), true);
      if (p.kind === 'school') {
        // A bell on the roof, and a playground behind.
        const cx = (p.x0 + p.x1) / 2, ridge = H + roofH, zm = (p.front + back) / 2;
        body.add(stone, boxGeo(cx - 0.5, ridge - 0.4, zm - 0.5, cx + 0.5, ridge + 1.2, zm + 0.5), true);
        body.add(slate, gableGeo(cx - 0.7, cx + 0.7, ridge + 1.2, zm + 0.7, zm - 0.7, 0.7), true);
      }
      // A shop: its awning, over the window.
      if (p.kind === 'shop') {
        const awn = new THREE.BoxGeometry(w - 0.6, 0.06, 1.4);
        awn.rotateX(p.facing > 0 ? 0.35 : -0.35);
        awn.translate((p.x0 + p.x1) / 2, S - 0.55, out(p.front + (p.step ? p.facing * p.step : 0), 0.65));
        const shopPiece = piece(p.x0, z0, p.x1, z1, S);
        shopPiece.add(plain(['#b8483e', '#2f6f5e', '#d9a441', '#3e5c8a'][Math.abs(p.x0 | 0) % 4], 0.9), awn);
      }

      // The ground floor steps forward: a house's under its terrace (the room itself, on your
      // own house), a corner shop's as its shop window.
      if (!p.step) continue;
      const shop = p.kind === 'shop';
      // Exactly under the room's slab: SLAB_MARGIN past its tiles each side (World.buildRoom).
      const near = SPOT_INSET - SLAB_MARGIN.balcony, far = SPOT_INSET + balconyShape.width + SLAB_MARGIN.balcony;
      const [t0, t1] = shop ? [p.x0, p.x1] : p.facing > 0 ? [p.x0 + near, p.x0 + far] : [p.x1 - far, p.x1 - near];
      const tEnd = out(p.front, p.step);
      const step = piece(t0, Math.min(p.front, tEnd), t1, Math.max(p.front, tEnd), mine && !garden ? S - 0.45 : shop ? S : S + 0.9);
      step.box(brick, t0, 0, p.front, t1, S - 0.45, out(tEnd, -0.05));
      step.box(shop ? facadeMat(kind, 'shop', p.tint, trim, p.door, p.door) : doors, t0, 0, out(tEnd, -0.05), t1, S - 0.6, tEnd, { w: t1 - t0, h: S, ox: t0, oy: 0 });
      step.box(ledge, t0 - 0.05, S - 0.57, p.front, t1 + 0.05, S - 0.45, out(tEnd, 0.06));
      if (shop) { step.box(plain('#8d8781', 0.9), t0, S - 0.45, p.front, t1, S - 0.35, tEnd); continue; }
      if (!mine || garden) {
        step.box(slab, t0, S - 0.4, p.front, t1, S, tEnd);
        // A railing along the front and both sides, as on the room's own terrace.
        const rail = out(tEnd, -0.12), H2 = 0.78;
        for (let x = t0 + 0.1; x <= t1 - 0.05; x += 0.5) step.box(metal, x - 0.035, S, rail - 0.035, x + 0.035, S + H2, rail + 0.035);
        step.box(cap, t0 + 0.05, S + H2 - 0.035, rail - 0.035, t1 - 0.05, S + H2 + 0.035, rail + 0.035);
        for (const x of [t0 + 0.1, t1 - 0.1]) step.box(cap, x - 0.035, S + H2 - 0.035, p.front, x + 0.035, S + H2 + 0.035, rail);
      }
    }

    // The high street, as it stands: its own ground and its buildings, trees and stalls.
    const high = !street && map.street && VILLAGE_STREETS.find((s) => s.id === map.street!.id);
    if (high && map.street && nearby(map.street.x, map.street.z, map.street.x + high.shape.width, map.street.z + high.shape.depth)) {
      const { x: hx, z: hz } = map.street;
      (high.shape.ground ?? []).forEach((row, z) => {
        for (let x = 0; x < row.length;) {
          const k = row[x] as GroundKind;
          let end = x + 1;
          while (end < row.length && row[end] === k) end++;
          const g = GROUND[k];
          // Water sits just over the grass laid under everything, or the grass hides it.
          ground.box(groundMat(g?.water ? 'w' : k), hx + x, -0.6, hz + z, hx + end, g?.water ? 0.002 : (g?.raised ?? 0) + 0.006, hz + z + 1, flat);
          x = end;
        }
      });
      // Its buildings are already at the town's scale: a mapped place's high street grows them
      // in the room too (highStreetGrowth in shared/furniture/village.ts).
      for (const it of villageLayout(high).items) {
        const fd = FURNITURE[it.def];
        if (!fd || fd.kind !== 'floor') continue;
        const [cx, cz] = footprintCentre(fd, it.x, it.z, it.rot);
        const [sx, sz] = dims(fd, it.rot);
        const obj = buildFurniture(fd, { shadows: true });
        obj.position.set(hx + cx, 0, hz + cz);
        obj.rotation.y = (it.rot * Math.PI) / 2;
        piece(hx + it.x, hz + it.z, hx + it.x + sx, hz + it.z + sz, fd.height).object(obj);
      }
    }
    for (const [lx, lz] of map.lamps) if (nearby(lx, lz, lx, lz)) lampPost(lx, lz);
    // The green spaces, dressed by their kind (shared/placeMaps.ts: GREENS): their paths just
    // over the grass, their things, and their trees; then the street trees.
    map.greens.forEach((g, gi) => {
      if (!nearby(g.x0, g.z0, g.x1, g.z1)) return;
      for (const pth of g.paths) ground.box(groundMat(pth.kind), pth.x0, -0.6, pth.z0, pth.x1, 0.01, pth.z1, flat);
      g.things.forEach((t, i) => yardThing(t, gi * 31 + i));
      for (const t of g.trees) tree(t);
    });
    for (const t of map.trees) if (nearby(t.x, t.z, t.x, t.z)) tree(t);

    // The country round the town (shared/placeMaps.ts: OUTSKIRTS): each parcel's ground (long
    // grass, crops in rows, a mown pitch), its paths, things and trees; then the hedgerows and
    // their trees, the stream, and the gates, stiles and footbridges. Only what's near is built,
    // and the small things (animals, reeds, gates) only near enough to make out.
    const country = map.country;
    if (country) {
      const DETAIL = 75;
      const close = (b: { x0: number; x1: number; z0: number; z1: number }) =>
        whole || Math.hypot(Math.max(b.x0 - O.x, 0, O.x - b.x1), Math.max(b.z0 - O.z, 0, O.z - b.z1)) < DETAIL;
      const small = new Set<GreenThingKind>(['horse', 'sheep', 'cow', 'trough', 'reeds', 'bench', 'stile', 'field-gate', 'bin', 'water-butt', 'compost', 'veg-beds']);
      const crop = mat('crop', () => outdoorMaterial(new THREE.MeshStandardMaterial({ color: paletteTone('#8f8a62'), roughness: 0.95 }), false, 'crop'));
      const mown = (c: string) => mat(`mown|${c}`, () => outdoorMaterial(new THREE.MeshStandardMaterial({ color: paletteTone(c), roughness: 0.95 }), false, 'grass'));
      country.parcels.forEach((p, pi) => {
        if (!nearby(p.x0, p.z0, p.x1, p.z1)) return;
        const near = close(p), I = HEDGEROW;
        const kindGround = OUTSKIRTS[p.kind].ground;
        if (kindGround !== 'g') ground.box(groundMat(kindGround), p.x0, -0.6, p.z0, p.x1, 0.006, p.z1, flat);
        if (p.kind === 'arable') {
          // Rows along its long way, the season's colour (SEASON_LOOK.crop); far off, just the colour.
          ground.box(soil, p.x0 + I, -0.6, p.z0 + I, p.x1 - I, 0.01, p.z1 - I);
          if (!near) ground.box(crop, p.x0 + I, -0.6, p.z0 + I, p.x1 - I, 0.12, p.z1 - I);
          else if (p.along === 'x') for (let z = p.z0 + I + 0.5; z < p.z1 - I - 0.4; z += 1.1) ground.box(crop, p.x0 + I + 0.4, 0, z, p.x1 - I - 0.4, 0.22, z + 0.6);
          else for (let x = p.x0 + I + 0.5; x < p.x1 - I - 0.4; x += 1.1) ground.box(crop, x, 0, p.z0 + I + 0.4, x + 0.6, 0.22, p.z1 - I - 0.4);
        }
        if (p.kind === 'rec-ground') {
          // Mown in stripes across it.
          const [a, b] = [mown('#86b560'), mown('#9cc672')];
          if (p.along === 'x') for (let x = p.x0 + I, k = 0; x < p.x1 - I; x += 2.5, k++) ground.box(k % 2 ? a : b, x, -0.6, p.z0 + I, Math.min(x + 2.5, p.x1 - I), 0.008, p.z1 - I);
          else for (let z = p.z0 + I, k = 0; z < p.z1 - I; z += 2.5, k++) ground.box(k % 2 ? a : b, p.x0 + I, -0.6, z, p.x1 - I, 0.008, Math.min(z + 2.5, p.z1 - I));
        }
        for (const pth of p.paths) ground.box(groundMat(pth.kind), pth.x0, -0.6, pth.z0, pth.x1, 0.012, pth.z1, flat);
        p.things.forEach((t, i) => {
          if (!near && small.has(t.kind)) return;
          if (GRAZERS.has(t.kind) && p.roam && grazer(t, pi * 31 + i, p.roam)) return;
          yardThing(t, pi * 31 + i);
        });
        for (const t of p.trees) tree(t);
      });
      // Hedgerows: taller and darker than the gardens' hedges, rounded near to, plain boxes far off.
      const hedgerow = leafy('#5f8a4a', 'evergreen');
      for (const h of country.hedgerows) {
        if (!nearby(h.x0, h.z0, h.x1, h.z1)) continue;
        const g = close(h) ? new RoundedBoxGeometry(h.x1 - h.x0, HEDGEROW_HEIGHT, h.z1 - h.z0, 1, 0.2) : new THREE.BoxGeometry(h.x1 - h.x0, HEDGEROW_HEIGHT, h.z1 - h.z0);
        g.translate((h.x0 + h.x1) / 2, HEDGEROW_HEIGHT / 2, (h.z0 + h.z1) / 2);
        piece(h.x0, h.z0, h.x1, h.z1, HEDGEROW_HEIGHT).add(hedgerow, g);
      }
      for (const t of country.trees) if (nearby(t.x, t.z, t.x, t.z)) tree(t);
      // The stream: a ribbon of water down its strip, on a muddy bank a little wider.
      if (country.stream) {
        const { points, width } = country.stream;
        const ribbon = (half: number, y: number) => {
          const pos: number[] = [];
          for (let i = 0; i < points.length - 1; i++) {
            const [ax, az] = points[i], [bx, bz] = points[i + 1];
            if (!nearby(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz))) continue;
            const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * half, nz = (dx / l) * half;
            const A = [ax - nx, y, az - nz], B = [ax + nx, y, az + nz], C = [bx + nx, y, bz + nz], E = [bx - nx, y, bz - nz];
            pos.push(...A, ...B, ...C, ...A, ...C, ...E); // facing up
          }
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          return g;
        };
        const bank = ribbon(width / 2 + 0.45, 0.009), water = ribbon(width / 2, 0.016);
        if (bank.attributes.position.count) { ground.add(groundMat('e'), bank, flat); ground.add(groundMat('w'), water, flat); }
      }
      for (const t of country.things) if (nearby(t.x0, t.z0, t.x1, t.z1) && (close(t) || !small.has(t.kind))) yardThing(t, Math.round(t.x0 * 7 + t.z0));
    }

    yard.add(ground.build(), caps.build());
    const lowerG = lower.build();
    lowerG.traverse((o) => o.layers.enable(OCCLUDE_LAYER));
    yard.add(lowerG);
    const cutGroups: Partial<Record<CutSide, THREE.Group>> = {};
    for (const [side, kit] of Object.entries(cutKits) as [CutSide, { body: Kit; roof: Kit; top: number }][]) {
      const bodyG = kit.body.build(pivot), roofG = kit.roof.build(pivot);
      cutGroups[side] = bodyG;
      yard.add(bodyG, roofG);
      this.cuts.push({ side, body: bodyG, roof: roofG, stub: STUB / Math.max(0.5, kit.top - pivot), cut: 1 });
    }
    for (const { obj, side } of objects) {
      const into = side ? cutGroups[side]! : yard;
      if (side) obj.position.y -= pivot;
      into.add(obj);
    }
    for (const g of Object.values(cutGroups)) g!.traverse((o) => o.layers.enable(OCCLUDE_LAYER));
    for (const c of this.cuts) c.roof.traverse((o) => o.layers.enable(OCCLUDE_LAYER));
    this.root.add(yard);

    // The high street has its own walkers.
    if (whole || street) return;
    // Walkers on the room's own pavement out front, or along the back lane behind a garden.
    const bands: { z0: number; z1: number; x0: number; x1: number; use: string; ground: GroundKind }[] = [];
    for (const b of map.bands) {
      const [ax, az] = toRoom(b.x0, b.z0), [bx, bz] = toRoom(b.x1, b.z1);
      const z0 = Math.min(az, bz), z1 = Math.max(az, bz);
      // Running across in front of the room, along its x.
      if (Math.min(ax, bx) > room.x0 || Math.max(ax, bx) < room.x1) continue;
      if (z0 < room.z1 - 1 || z0 > room.z1 + 20) continue;
      if (garden ? b.use === 'lane' : b.use === 'pavement' || b.use === 'road') bands.push({ z0, z1, x0: Math.min(ax, bx), x1: Math.max(ax, bx), use: b.use, ground: b.kind });
    }
    // Behind a garden they walk the back lane, on the map's lane.
    if (garden) this.streetY = MAP_LANE_Y;
    this.buildLife(def, bands, { place: map.place, building: spot.house.index, bay: 0 });
  }

  /** A street flat's balcony in Pebble Court's block, as a spot on the block map
   *  (shared/blockMap.ts, docs/plan-place-maps.md §11): both rows of blocks round it, the tram
   *  street between them, the quay and the harbour, the side streets and the inland street.
   *
   *  The map is built in its own frame, then turned and moved so the balcony is where the room
   *  is. As on a town's map, every piece is sorted by the side of the room it stands on, and drops
   *  when that side faces the camera if it's taller above the room's floor than the sight line
   *  allows at its distance. */
  private buildBlock(def: BackdropDef, address: Address, spot: BlockSpot, kind: 'balcony' | 'court' | 'roof' | 'whole', neighbours: NeighbourBalcony[], court?: CourtView) {
    // One city: every building is drawn from the same seeds, by its number on the map, whichever
    // place the room is in, so a wing looks the same from both sides of the street.
    const a: Address = { ...address, place: STARTER_PLACE, building: mapBuilding(address) ?? address.building };
    // The whole block, for looking round it, reaches further.
    const G = BACKDROP_GROUND_HALF, R = kind === 'whole' ? 240 : G + 20, DETAIL = 60;
    const turnAngle = [0, Math.PI / 2, Math.PI, -Math.PI / 2][spot.turn];
    // A point on the map in the room's frame. A spot's corner is where the outside face of its
    // wall is (FZ in the room): a balcony's on its wing's face, the Court's on both its walls'.
    // The Roof Terrace's corner is the room's own, at the back of the roof. The whole block is
    // drawn where it is on the map.
    const ox = kind === 'court' ? FZ : 0, oz = kind === 'roof' || kind === 'whole' ? 0 : kind === 'balcony' ? BLOCK_FACE : FZ;
    const toRoom = (x: number, z: number): [number, number] => { const [rx, rz] = fromMap(spot, x, z); return [rx + ox, rz + oz]; };
    /** A box in the room's frame, on the map. */
    const inRoom = (x0: number, z0: number, x1: number, z1: number) => spotBox(spot, x0 - ox, z0 - oz, x1 - ox, z1 - oz);
    const yard = new THREE.Group();
    yard.rotation.y = turnAngle;
    yard.position.set(-spot.x, -spot.y, -spot.z).applyAxisAngle(UP, turnAngle).add(new THREE.Vector3(ox, 0, oz));
    // Where what stands in front drops to: just under a balcony's floor, the roof under the
    // terrace, the ground round the Court.
    const pivot = kind === 'court' ? 0 : kind === 'roof' ? spot.y - 0.02 : spot.y + PODIUM_TOP;
    const room = { x0: kind === 'court' ? FZ - 0.05 : -0.4, x1: this.room.width + 0.4, z0: oz - 0.05, z1: this.room.depth + 0.35 };
    const mapRoom = inRoom(room.x0, room.z0, room.x1, room.z1);
    const overlaps = (p: BlockBox, q: BlockBox, m: number) => p.x1 > q.x0 - m && p.x0 < q.x1 + m && p.z1 > q.z0 - m && p.z0 < q.z1 + m;
    /** A long strip less the part of it within `m` of a box: what's left at either end. */
    const outside = (p: BlockBox, q: BlockBox, m: number): BlockBox[] => {
      if (!overlaps(p, q, m)) return [p];
      const alongX = p.x1 - p.x0 >= p.z1 - p.z0;
      const parts = alongX ? [{ ...p, x1: q.x0 - m }, { ...p, x0: q.x1 + m }] : [{ ...p, z1: q.z0 - m }, { ...p, z0: q.z1 + m }];
      return parts.filter((r) => r.x1 - r.x0 > 0.05 && r.z1 - r.z0 > 0.05);
    };
    // The look is the place's own row, so each building is the same colour front and back.
    const look = placeBackdrop(a.place);
    const [cx, cz] = dressingCentre(spot, this.room.width);
    const nearby = (x0: number, z0: number, x1: number, z1: number) => x1 > cx - R && x0 < cx + R && z1 > cz - R && z0 < cz + R;
    const close = (x0: number, z0: number, x1: number, z1: number) => x1 > cx - DETAIL && x0 < cx + DETAIL && z1 > cz - DETAIL && z0 < cz + DETAIL;
    const ground = new Kit(), lower = new Kit(), caps = new Kit();
    const cutKits: Partial<Record<CutSide, { body: Kit; roof: Kit; top: number }>> = {};

    // From a street flat's balcony, the building across the street drops right to the ground when
    // its side faces the camera, so the street in front is clear; everything else on that side
    // drops with it. Elsewhere what drops goes to just under the room's floor (`pivot`).
    const acrossDrops = kind === 'balcony' && (a.side ?? 'street') === 'street';
    const pivotOf = (side: CutSide | null) => (acrossDrops && side === 's' ? 0 : pivot);
    /** How far past the room's front the building across the street can start: past the widest
     *  street and a wing, so the next block's yard and beyond keep to the sight line. */
    const ACROSS = 40;
    /** Which side of the room a piece stands on, if it has to drop when the camera's that side.
     *  A `building` across the street always does, from a street balcony. */
    const cutFor = (x0: number, z0: number, x1: number, z1: number, top: number, building = false): CutSide | null => {
      if (kind === 'whole') return null;
      const [ax, az] = toRoom(x0, z0), [bx, bz] = toRoom(x1, z1);
      const lo = { x: Math.min(ax, bx), z: Math.min(az, bz) }, hi = { x: Math.max(ax, bx), z: Math.max(az, bz) };
      const above = top - spot.y;
      if (building && acrossDrops && lo.z >= room.z1 - 0.15 && lo.z - room.z1 < ACROSS && top > 0.05) return 's';
      // The wing behind ends on the room's wall line, give or take rounding: it counts as behind.
      return cutSide(lo, hi, above, room, 0.15);
    };
    /** Whole objects (the neighbours' pieces), added once the kits are built. */
    const objects: { side: CutSide | null; obj: THREE.Object3D; onTop: boolean }[] = [];
    /** A piece of the scenery, cut by its own place and height, or with what it hangs off (`withSide`).
     *  One `onTop` of a roof (a roof terrace and what's on it) goes altogether when it's cut,
     *  with the roof, rather than squashing down to the section. */
    const piece = (b: BlockBox, top: number, withSide?: CutSide | null, building = false, onTop = false) => {
      const side = withSide !== undefined ? withSide : cutFor(b.x0, b.z0, b.x1, b.z1, top, building);
      const kit = side ? (cutKits[side] ??= { body: new Kit(), roof: new Kit(), top: 0 }) : null;
      if (kit) kit.top = Math.max(kit.top, top);
      const pv = pivotOf(side);
      return {
        cut: !!kit,
        side,
        object: (obj: THREE.Object3D) => objects.push({ side: kit && (onTop || obj.position.y >= pv) ? side : null, obj, onTop }),
        box: (m: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, uv?: UV) => {
          const [za, zb] = z0 < z1 ? [z0, z1] : [z1, z0], [xa, xb] = x0 < x1 ? [x0, x1] : [x1, x0];
          if (kit && onTop) kit.roof.box(m, xa, y0, za, xb, y1, zb, uv);
          else if (!kit || y1 <= pv) lower.box(m, xa, y0, za, xb, y1, zb, uv);
          else if (y0 >= pv) kit.body.box(m, xa, y0, za, xb, y1, zb, uv);
          else { lower.box(m, xa, y0, za, xb, pv, zb, uv); kit.body.box(m, xa, pv, za, xb, y1, zb, uv); }
        },
        add: (m: THREE.Material, g: Geo, roof = false) => (kit ? (roof ? kit.roof : kit.body) : lower).add(m, g),
      };
    };
    const sectionCap = (b: BlockBox, side: CutSide | null) =>
      caps.box(sectionMat(), b.x0 + 0.03, pivotOf(side) + STUB, b.z0 + 0.03, b.x1 - 0.03, pivotOf(side) + STUB + 0.02, b.z1 - 0.03, { w: BW, h: 1, ox: 0, oy: 0 });

    const flat = { w: 2, h: 2, ox: 0, oy: 0 };
    const fk = look.facade.kind, trim = look.facade.trim;
    const slab = plain('#cbc3b8', 0.85), metal = plain('#5f6b66', 0.5, 0.4), cap = plain('#e9e1d2', 0.8), ledge = plain(trim, 0.8);
    const roofMat = plain('#8d8781', 0.9), kerb = plain('#c9c2b6', 0.8), rail = plain('#7d7a76', 0.4, 0.6);
    const H = BLOCK_STOREYS * S;
    const tintOf = (b: number) => buildingTint(look, a.place, b >= 0 ? b : 5000 - b);
    const doorOf = (b: number) => look.facade.doors[buildingSeed(a.place, (b >= 0 ? b : 5000 - b) * 5 + 1) % look.facade.doors.length];
    const awnings = ['#b8483e', '#2f6f5e', '#d9a441', '#3e5c8a'];

    // ---- the ground: paving everywhere, the streets, the quay and the harbour.
    const T = BLOCK_STREETS.tram, Q = BLOCK_STREETS.quay, I = BLOCK_STREETS.inland;
    const X0 = cx - R, X1 = cx + R;
    ground.box(groundMat('p'), X0, -1.2, cz - R, X1, -0.01, Q.z1, flat);
    ground.box(groundMat('w'), X0, -1.6, Q.z1, X1, -0.85, cz + R + G, flat);
    ground.box(plain(trim, 0.9), X0, -0.85, Q.z1 - 0.18, X1, 0.12, Q.z1 + 0.02);
    ground.box(groundMat('p'), X0, -1, Q.z0, X1, 0.12, Q.z1 - 0.18, flat);
    /** A street along x: a pavement each side of its road, kerbs, and the road's z range. */
    const streetX = (z0: number, z1: number, pave0: number, pave1: number) => {
      ground.box(groundMat('p'), X0, -1, z0, X1, 0.12, z0 + pave0, flat);
      ground.box(groundMat('c'), X0, -1, z0 + pave0, X1, 0.004, z1 - pave1, flat);
      ground.box(groundMat('p'), X0, -1, z1 - pave1, X1, 0.12, z1, flat);
      for (const z of [z0 + pave0, z1 - pave1]) ground.box(kerb, X0, -0.2, z - 0.1, X1, 0.14, z + 0.1);
    };
    streetX(T.z0, T.z1, TRAM_STREET.far, TRAM_STREET.pavement);
    // The tram's rails down the middle of its road.
    const mid = (BLOCK_STREETS.tramRoad.z0 + BLOCK_STREETS.tramRoad.z1) / 2;
    for (const z of [mid - 0.72, mid + 0.72]) ground.box(rail, X0, 0.004, z - 0.05, X1, 0.03, z + 0.05);
    streetX(I.z0, I.z1, 3, 3);

    // ---- the blocks: both rows, a side street between each pair along a row.
    const lamp = (lx: number, lz: number) => {
      const p = piece({ x0: lx - 0.2, x1: lx + 0.2, z0: lz - 0.2, z1: lz + 0.2 }, 3.4);
      p.box(plain('#3f4a48', 0.5, 0.4), lx - 0.05, 0.12, lz - 0.05, lx + 0.05, 3.1, lz + 0.05);
      p.add(lampHead(), boxGeo(lx - 0.16, 3.1, lz - 0.16, lx + 0.16, 3.42, lz + 0.16));
    };
    for (let x = Math.ceil(X0 / 12) * 12; x < X1; x += 12) {
      lamp(x, T.z1 - 0.7); lamp(x + 6, T.z0 + 0.7); lamp(x, Q.z0 + 0.8);
    }
    const blocks = blocksBetween(X0, X1);
    // The neighbours' balconies: the flats' windows either side of each door, by face, and
    // the things on them.
    const seen = { street: windowsSeenFrom(homeDesign(HOUSES.flat, 'street').shape), back: windowsSeenFrom(homeDesign(HOUSES.flat, 'back').shape) };
    const glass = plain('#4a5a66', 0.25, 0.1), BALCONY_WALL = balconyShape.wallRows * WALL_ROW_HEIGHT;
    const DOODADS = kind === 'whole' ? 70 : BALCONY_DRESSING_REACH;
    const doodads = (building: number, side: 'street' | 'back', bay: number, floor: number) => {
      const r = rng(buildingSeed(a.place, 70000 + building * 401 + bay * 37 + floor * 7 + (side === 'back' ? 3 : 0)));
      const du = balconyShape.door.u, taken = new Set([`${du},0`, `${du},1`]), out: { uid: string; def: string; x: number; z: number; rot: 0 | 1 | 2 | 3; parent?: string }[] = [];
      const n = Math.floor(r() * 4);
      for (let i = 0; i < n * 3 && out.length < n; i++) {
        const def = BALCONY_DOODADS[Math.floor(r() * BALCONY_DOODADS.length)], fd = FURNITURE[def];
        if (!fd || out.some((o) => o.def === def) || (def === 'balcony-parasol' && r() < 0.6)) continue;
        // Out on the balcony, clear of the wall and the way in from the door.
        const [sw, sd] = fd.size, x = Math.floor(r() * (balconyShape.width - sw + 1)), z = 1 + Math.floor(r() * (balconyShape.depth - sd));
        const tiles = Array.from({ length: sw * sd }, (_, k) => `${x + (k % sw)},${z + Math.floor(k / sw)}`);
        if (tiles.some((t) => taken.has(t))) continue;
        tiles.forEach((t) => taken.add(t));
        out.push({ uid: `d${i}`, def, x, z, rot: 0 });
      }
      return out;
    };
    // Where the roof terraces are, so the roofs' parapets and chimneys keep clear of them. Every
    // block has one on its south wing, but a room shows only its own building's: the rest are
    // for walking round the whole block.
    const terraces = blocks.filter((b) => b.homes && (kind === 'whole' || b.wings[2].building === a.building)).map((b) => {
      const spot = roofTerraceAt(b.index);
      return { b, spot, box: spotBox(spot, -0.5, -3.6, rooftopShape.width + 0.5, rooftopShape.depth + 0.5) };
    });
    for (const b of blocks) {
      const yardBox = b.yard;
      // The side street east of the block, from the inland street to the quay.
      const east = b.wings[0].x1, rowZ0 = b.wings[0].z0, rowZ1 = b.wings[2].z1;
      ground.box(groundMat('p'), east, -1, rowZ0, east + 3, 0.12, rowZ1, flat);
      ground.box(groundMat('c'), east + 3, -1, rowZ0, east + SIDE_STREET - 3, 0.004, rowZ1, flat);
      ground.box(groundMat('p'), east + SIDE_STREET - 3, -1, rowZ0, east + SIDE_STREET, 0.12, rowZ1, flat);
      for (const x of [east + 3, east + SIDE_STREET - 3]) ground.box(kerb, x - 0.1, -0.2, rowZ0, x + 0.1, 0.14, rowZ1);
      for (let z = rowZ0 + 6; z < rowZ1; z += 12) { lamp(east + 0.7, z); lamp(east + SIDE_STREET - 0.7, z + 6); }
      // The yard: a lawn with a path across and trees round it. Block 0's is the Court, which fills
      // it wall to wall (the room itself, or drawn by courtBelow from above); lawn shows only in
      // the strips between its hedge and the east and south wings.
      if (b.index === 0) {
        const cs = courtSpot(), courtShape = SHAPES[COURT_ID];
        const cx1 = cs.x - FZ + courtShape.width, cz1 = cs.z - FZ + courtShape.depth;
        if (cx1 < yardBox.x1) ground.box(groundMat('g'), cx1, -0.6, yardBox.z0, yardBox.x1, -0.004, yardBox.z1, flat);
        if (cz1 < yardBox.z1) ground.box(groundMat('g'), yardBox.x0, -0.6, cz1, cx1, -0.004, yardBox.z1, flat);
      } else if (nearby(yardBox.x0, yardBox.z0, yardBox.x1, yardBox.z1)) {
        ground.box(groundMat('g'), yardBox.x0, -0.6, yardBox.z0, yardBox.x1, 0.004, yardBox.z1, flat);
        const pz = (yardBox.z0 + yardBox.z1) / 2;
        ground.box(groundMat('p'), yardBox.x0, -0.5, pz - 1.2, yardBox.x1, 0.01, pz + 1.2, flat);
        const r = rng(buildingSeed(a.place, 7000 + b.index * 13));
        for (let k = 0; k < 5; k++) {
          const tx = yardBox.x0 + 4 + r() * (YARD - 8), tz = yardBox.z0 + 4 + r() * (YARD - 8), h = 3.6 + r() * 0.9;
          if (Math.abs(tz - pz) < 2.4) continue;
          const t = piece({ x0: tx - 1.6, x1: tx + 1.6, z0: tz - 1.6, z1: tz + 1.6 }, h * 0.72 + 1.6);
          t.box(plain('#7a5b44', 0.9), tx - 0.14, 0, tz - 0.14, tx + 0.14, h * 0.55, tz + 0.14);
          const crown = new THREE.IcosahedronGeometry(1.3 + r() * 0.4, 1); crown.scale(1, 1.1, 1); crown.translate(tx, h * 0.72, tz);
          t.add(leafy(['#5e8a4c', '#6f9a58', '#7da35d'][k % 3]), crown, true);
        }
      }
      for (const w of b.wings) {
        if (!nearby(w.x0, w.z0, w.x1, w.z1)) continue;
        const alongX = w.wing === 'n' || w.wing === 's';
        const up = upperBox(w);
        const tint = tintOf(w.building), door = doorOf(w.building);
        const windows = facadeMat(fk, 'window', tint, trim), blank = facadeMat(fk, 'blank', tint, trim);
        const doors = facadeMat(fk, 'door', tint, trim, door, door), shops = facadeMat(fk, 'shop', tint, trim, door, door);
        // Which of its faces look onto the tram street: their ground floors are shops.
        const tramFace = b.row === 'quay' ? (w.wing === 'n' ? 'street' : null) : (w.wing === 's' ? 'street' : null);
        // The wing in lengths of a bay or so, so each drops on its own side of the room.
        const [l0, l1] = alongX ? [w.x0, w.x1] : [w.z0, w.z1];
        const n = Math.max(1, Math.round((l1 - l0) / BW));
        for (let k = 0; k < n; k++) {
          const s0 = l0 + ((l1 - l0) * k) / n, s1 = l0 + ((l1 - l0) * (k + 1)) / n;
          const seg = (bx: BlockBox): BlockBox => (alongX ? { ...bx, x0: s0, x1: s1 } : { ...bx, z0: s0, z1: s1 });
          const foot = seg(w), top = seg(up);
          // The ground floor, the full footprint, with doors or shopfronts on its faces.
          const g = piece(foot, S, undefined, true);
          g.box(blank, foot.x0, 0, foot.z0, foot.x1, S - 0.45, foot.z1);
          g.box(roofMat, foot.x0, S - 0.45, foot.z0, foot.x1, S - 0.4, foot.z1);
          const faceUV = (s: number): UV => ({ w: BW, h: S, ox: s, oy: 0 });
          if (alongX) {
            g.box(tramFace && w.wing === 'n' ? shops : doors, foot.x0, 0, foot.z0 - 0.05, foot.x1, S - 0.6, foot.z0, faceUV(foot.x0));
            g.box(tramFace && w.wing === 's' ? shops : doors, foot.x0, 0, foot.z1, foot.x1, S - 0.6, foot.z1 + 0.05, faceUV(foot.x0));
            for (const z of [foot.z0, foot.z1]) g.box(ledge, foot.x0, S - 0.57, z - 0.06, foot.x1, S - 0.45, z + 0.06);
          } else {
            g.box(doors, foot.x0 - 0.05, 0, foot.z0, foot.x0, S - 0.6, foot.z1, faceUV(0));
            g.box(doors, foot.x1, 0, foot.z0, foot.x1 + 0.05, S - 0.6, foot.z1, faceUV(0));
            for (const x of [foot.x0, foot.x1]) g.box(ledge, x - 0.06, S - 0.57, foot.z0, x + 0.06, S - 0.45, foot.z1);
          }
          // An awning over each shopfront along the tram street.
          if (tramFace) {
            const z = w.wing === 'n' ? foot.z0 : foot.z1, out = w.wing === 'n' ? -1 : 1;
            const awn = new THREE.BoxGeometry(s1 - s0 - 1.2, 0.06, 1.3);
            awn.rotateX(out * 0.35);
            awn.translate((s0 + s1) / 2, S - 0.95, z + out * 0.6);
            g.add(plain(awnings[Math.abs(w.building * 3 + k) % awnings.length], 0.9), awn);
          }
          // The storeys above, set back behind the balconies, and a flat roof behind a parapet.
          // The long faces are plain: every flat's door and windows are drawn at its balcony, so
          // they keep the room's own cadence. The ends have windows all the way up.
          // The roof's surface is just under H, where the Roof Terrace's floor is.
          const u = piece(top, H - 0.02, undefined, true), Hw = H - 0.12;
          u.box(blank, top.x0, S - 0.4, top.z0, top.x1, Hw, top.z1);
          const cellUV = (o: number): UV => ({ w: BW / 2, h: S, ox: o, oy: 0 });
          if (alongX) {
            u.box(blank, top.x0, S - 0.4, top.z0 - FACE_PLATE, top.x1, Hw, top.z0, cellUV(top.x0));
            u.box(blank, top.x0, S - 0.4, top.z1, top.x1, Hw, top.z1 + FACE_PLATE, cellUV(top.x0));
            if (k === 0) u.box(windows, top.x0 - 0.05, S - 0.4, top.z0, top.x0, Hw, top.z1, cellUV(0));
            if (k === n - 1) u.box(windows, top.x1, S - 0.4, top.z0, top.x1 + 0.05, Hw, top.z1, cellUV(0));
          } else {
            u.box(blank, top.x0 - FACE_PLATE, S - 0.4, top.z0, top.x0, Hw, top.z1, cellUV(0));
            u.box(blank, top.x1, S - 0.4, top.z0, top.x1 + FACE_PLATE, Hw, top.z1, cellUV(0));
          }
          u.add(roofMat, boxGeo(top.x0 - 0.05, Hw, top.z0 - 0.05, top.x1 + 0.05, H - 0.02, top.z1 + 0.05), true);
          // A parapet along each long edge, each its own piece, so it drops on its own; on the
          // terrace's roof it stops short of the terrace, whose railing takes its place.
          const strips: BlockBox[] = alongX
            ? [{ ...top, z1: top.z0 + 0.25 }, { ...top, z0: top.z1 - 0.25 }]
            : [{ ...top, x1: top.x0 + 0.25 }, { ...top, x0: top.x1 - 0.25 }];
          for (const strip of strips) for (const part of terraces.reduce((parts, t) => parts.flatMap((q) => outside(q, t.box, 0.7)), [strip])) {
            const pp = piece(part, H + 0.6, undefined, true);
            pp.add(ledge, boxGeo(part.x0, Hw, part.z0, part.x1, H + 0.6, part.z1), true);
          }
          // Now and then a chimney stack on the roof, clear of the terrace.
          const rr = rng(buildingSeed(a.place, 8000 + w.building * 31 + k));
          if (rr() < 0.45) {
            const along = 0.25 + rr() * 0.5, across = 0.25 + rr() * 0.5;
            const sx = top.x0 + (alongX ? along : across) * (top.x1 - top.x0), sz = top.z0 + (alongX ? across : along) * (top.z1 - top.z0);
            const box = { x0: sx - 0.6, x1: sx + 0.6, z0: sz - 0.5, z1: sz + 0.5 };
            if (!terraces.some((t) => overlaps(box, t.box, 0.5))) {
              const c = piece(box, H + 2.4, undefined, true);
              c.box(blank, sx - 0.5, Hw, sz - 0.4, sx + 0.5, H + 1.9, sz + 0.4);
              c.box(ledge, sx - 0.58, H + 1.9, sz - 0.48, sx + 0.58, H + 2.02, sz + 0.48);
              for (const dx of [-0.25, 0.05, 0.3]) { const pot = new THREE.CylinderGeometry(0.09, 0.11, 0.36, 7); pot.translate(sx + dx, H + 2.2, sz); c.add(plain('#b8674a', 0.8), pot, true); }
            }
          }
          if (g.cut) sectionCap(foot, g.side);
          else if (u.cut) sectionCap(top, u.side);
        }
        // The balconies on both faces, a floor at a time, each with its flat's door and windows.
        // On your own face, above your floor, only the door and windows: a balcony would hang
        // over the room. Near ones get their railings' posts; far ones a panel.
        for (const side of ['street', 'back'] as const) for (let bay = 0; bay < BLOCK_BAYS; bay++) for (let floor = 1; floor < BLOCK_STOREYS; floor++) {
          const mineFace = kind === 'balcony' && w.building === a.building && side === (a.side ?? 'street');
          if (mineFace && floor === floorOf(a) && bay === a.bay) continue;
          const wallOnly = mineFace && floor > floorOf(a);
          const bs = balconyOn(w, side, bay, floor);
          const W = balconyShape.width, D = balconyShape.depth + RAIL_OUT, y = bs.y;
          // In the balcony's own frame, as its room is: the building's face at BLOCK_FACE.
          const F = BLOCK_FACE;
          const at = (x0: number, z0: number, x1: number, z1: number) => spotBox(bs, x0, z0 - F, x1, z1 - F);
          const area = at(-0.3, F, W + 0.3, D);
          if (!nearby(area.x0, area.z0, area.x1, area.z1)) continue;
          // It drops with the stretch of wing behind it, so no railing is left hanging in the air;
          // where that stands, by its own height.
          const behind = alongX ? { ...up, x0: area.x0, x1: area.x1 } : { ...up, z0: area.z0, z1: area.z1 };
          const p = piece(area, y + 0.9, cutFor(behind.x0, behind.z0, behind.x1, behind.z1, H, true) ?? cutFor(area.x0, area.z0, area.x1, area.z1, y + 0.9));
          const bx = (m: THREE.Material, r: BlockBox, y0: number, y1: number, uv?: UV) => p.box(m, r.x0, y0, r.z0, r.x1, y1, r.z1, uv);
          if (floor > 1 && !wallOnly) bx(slab, at(-0.3, F, W + 0.3, D), y - 0.2, y);
          const near = close(area.x0, area.z0, area.x1, area.z1);
          // Its wall as the room's is: the glazed door out and the flat's own windows either side
          // of it, where the room has them, on the facade's plain face (0.05 proud of the wing).
          // Some lit after dark, by seed. Close to, with frames, bars and sills.
          {
            const Fw = F + FACE_PLATE, lit = rng(buildingSeed(a.place, 60000 + w.building * 401 + bay * 37 + floor * 7 + (side === 'back' ? 3 : 0)));
            const glassFor = () => (lit() < 0.5 ? litGlass() : glass);
            const du = balconyShape.door.u;
            // With no balcony to step out onto (above yours, on your face), a narrow window where
            // the door would be, as wide as the door and level with the others.
            const list = seen[side];
            const ref = list[0] && windowPane(FURNITURE[list[0].def]);
            if (wallOnly && ref) {
              const cy = y + list[0].v * WALL_ROW_HEIGHT + ref.y, x0 = du + 0.2, x1 = du + 0.8;
              bx(cap, at(x0 - 0.09, Fw, x1 + 0.09, Fw + 0.07), cy - ref.h / 2 - 0.09, cy + ref.h / 2 + 0.09);
              bx(glassFor(), at(x0, Fw, x1, Fw + 0.08), cy - ref.h / 2, cy + ref.h / 2);
              if (near) {
                bx(cap, at(x0, Fw, x1, Fw + 0.1), cy - 0.025, cy + 0.025);
                bx(cap, at(x0 - 0.18, Fw, x1 + 0.18, Fw + 0.16), cy - ref.h / 2 - 0.1, cy - ref.h / 2 - 0.03);
              }
            } else {
              if (near) bx(cap, at(du - 0.02, Fw, du + 1.02, Fw + 0.07), y, y + 2.2);
              bx(plain(doorOf(w.building), 0.7), at(du + 0.08, Fw, du + 0.92, Fw + 0.09), y, y + 2.12);
              bx(glassFor(), at(du + 0.22, Fw, du + 0.78, Fw + 0.1), y + 1.0, y + 1.95);
            }
            if (near && !wallOnly) bx(cap, at(-0.26, Fw, W + 0.26, Fw + 0.08), y + BALCONY_WALL - 0.08, y + BALCONY_WALL);
            for (const sw of list) {
              const pane2 = windowPane(FURNITURE[sw.def]);
              if (!pane2) continue;
              const pw = pane2.w, ph = pane2.h;
              const mid = sw.u + FURNITURE[sw.def].size[0] / 2 + (sw.mirror ? -pane2.x : pane2.x), cy = y + sw.v * WALL_ROW_HEIGHT + pane2.y;
              const g = glassFor();
              if (!near) { bx(cap, at(mid - pw / 2 - 0.09, Fw, mid + pw / 2 + 0.09, Fw + 0.04), cy - ph / 2 - 0.09, cy + ph / 2 + 0.09); bx(g, at(mid - pw / 2, Fw, mid + pw / 2, Fw + 0.06), cy - ph / 2, cy + ph / 2); continue; }
              const pane = { w: pw, h: ph };
              bx(cap, at(mid - pane.w / 2 - 0.09, Fw, mid + pane.w / 2 + 0.09, Fw + 0.07), cy - pane.h / 2 - 0.09, cy + pane.h / 2 + 0.09);
              bx(g, at(mid - pane.w / 2, Fw, mid + pane.w / 2, Fw + 0.08), cy - pane.h / 2, cy + pane.h / 2);
              // The glazing bars, as the room's own windows have them.
              const [cols, rows] = FURNITURE[sw.def].window!.panes;
              for (let i = 1; i < cols; i++) { const gx = mid - pane.w / 2 + (pane.w * i) / cols; bx(cap, at(gx - 0.025, Fw, gx + 0.025, Fw + 0.1), cy - pane.h / 2, cy + pane.h / 2); }
              for (let i = 1; i < rows; i++) { const gy = cy - pane.h / 2 + (pane.h * i) / rows; bx(cap, at(mid - pane.w / 2, Fw, mid + pane.w / 2, Fw + 0.1), gy - 0.025, gy + 0.025); }
              bx(cap, at(mid - pane.w / 2 - 0.18, Fw, mid + pane.w / 2 + 0.18, Fw + 0.16), cy - pane.h / 2 - 0.1, cy - pane.h / 2 - 0.03);
            }
          }
          if (wallOnly) continue;
          if (near) {
            for (let x = -0.25; x <= W + 0.26; x += 0.5) bx(metal, at(x - 0.025, D - 0.06, x + 0.025, D - 0.01), y, y + 0.85);
            for (const x of [-0.25, W + 0.25]) for (let z = 0.5; z < D; z += 0.5) bx(metal, at(x - 0.025, z - 0.025, x + 0.025, z + 0.025), y, y + 0.85);
          } else {
            bx(metal, at(-0.25, D - 0.05, W + 0.25, D - 0.02), y + 0.1, y + 0.8);
            for (const x of [-0.25, W + 0.25]) bx(metal, at(x - 0.02, F, x + 0.02, D), y + 0.1, y + 0.8);
          }
          bx(cap, at(-0.28, D - 0.08, W + 0.28, D + 0.01), y + 0.85, y + 0.9);
          for (const x of [-0.25, W + 0.25]) bx(cap, at(x - 0.03, F, x + 0.03, D), y + 0.85, y + 0.9);
          // A lived-in neighbour's balcony, as they've set it out, bare if they haven't yet (the
          // server sends those close by, and every one round the Court): their pieces at their
          // own places, turned with the balcony.
          const nb = neighbours.find((n) => n.building === w.building && n.side === side && n.bay === bay && n.floor === floor);
          // One nobody lives on, close by, gets a seeded few things, so the balconies aren't all bare.
          const items = nb?.items ?? (Math.hypot((area.x0 + area.x1) / 2 - cx, (area.z0 + area.z1) / 2 - cz) < DOODADS ? doodads(w.building, side, bay, floor) : []);
          for (const it of items) {
            const fd = FURNITURE[it.def];
            if (!fd || fd.kind !== 'floor') continue;
            const parent = it.parent ? items.find((q) => q.uid === it.parent) : undefined;
            const lift = parent ? FURNITURE[parent.def]?.surface ?? 0 : 0;
            const obj = buildFurniture(fd, { shadows: true });
            const [fx, fz] = footprintCentre(fd, it.x, it.z, it.rot);
            const [mx, mz] = onMap(bs, fx, fz - F);
            obj.position.set(mx, y + lift, mz);
            obj.rotation.y = (it.rot * Math.PI) / 2 - [0, Math.PI / 2, Math.PI, -Math.PI / 2][bs.turn];
            p.object(obj);
          }
        }
      }
    }
    // ---- a roof terrace on each block's south wing (roofTerraceAt): decking, beds and lawn laid
    // as the Roof Terrace's, a railing round its open sides and its stair tower behind. Block 0's
    // is the Roof Terrace itself, with its pieces; the others take a different few of the same
    // pieces each. Pieces only close to: further off, the terrace's deck, railing and tower.
    const TW = rooftopShape.width, TD = rooftopShape.depth, furnished = kind === 'whole' ? 130 : DETAIL;
    for (const t of terraces) {
      if (kind === 'roof' && t.b.index === 0) continue; // that one is the room
      if (!nearby(t.box.x0, t.box.z0, t.box.x1, t.box.z1)) continue;
      const sp = t.spot, at = (x0: number, z0: number, x1: number, z1: number) => spotBox(sp, x0, z0, x1, z1);
      const deck = piece(at(-0.3, 0, TW + 0.3, TD + 0.3), H + 0.9, undefined, false, true);
      const bx = (p: ReturnType<typeof piece>, m: THREE.Material, r: BlockBox, y0: number, y1: number, uv?: UV) => p.box(m, r.x0, y0, r.z0, r.x1, y1, r.z1, uv);
      (rooftopShape.ground ?? []).forEach((row, z) => {
        for (let x = 0; x < row.length;) {
          const letter = row[x] as GroundKind;
          let end = x + 1;
          while (end < row.length && row[end] === letter) end++;
          bx(deck, groundMat(letter), at(x, z, end, z + 1), H - 0.1, H + (GROUND[letter]?.raised ?? 0), flat);
          x = end;
        }
      });
      for (let x = -0.27; x <= TW + 0.28; x += 1) bx(deck, metal, at(x - 0.03, TD + 0.24, x + 0.03, TD + 0.3), H, H + 0.85);
      for (const x of [-0.27, TW + 0.27]) for (let z = 0.6; z < TD + 0.27; z += 1) bx(deck, metal, at(x - 0.03, z - 0.03, x + 0.03, z + 0.03), H, H + 0.85);
      bx(deck, cap, at(-0.31, TD + 0.22, TW + 0.31, TD + 0.32), H + 0.82, H + 0.9);
      for (const x of [-0.27, TW + 0.27]) bx(deck, cap, at(x - 0.04, 0, x + 0.04, TD + 0.3), H + 0.82, H + 0.9);
      // The stair tower, with the door out onto the terrace.
      const wing = t.b.wings[2], tower = piece(at(-0.2, -3.6, TW + 0.2, 0.1), H + 3.7, undefined, true, true);
      const tb = at(0, -3.4, TW, 0), tr = at(-0.18, -3.6, TW + 0.18, 0.08), door = at(2.1, 0, 2.9, 0.05);
      bx(tower, facadeMat(fk, 'blank', tintOf(wing.building), trim), tb, H - 0.02, H + 3.5, { w: BW / 2, h: S, ox: 0, oy: 0 });
      tower.add(roofMat, boxGeo(tr.x0, H + 3.5, tr.z0, tr.x1, H + 3.7, tr.z1), true);
      bx(tower, plain(doorOf(wing.building), 0.7), door, H, H + 2.1);
      if (!close(t.box.x0 - furnished + DETAIL, t.box.z0 - furnished + DETAIL, t.box.x1 + furnished - DETAIL, t.box.z1 + furnished - DETAIL)) continue;
      const r = rng(buildingSeed(a.place, 9500 + t.b.index * 17));
      const all = rooftopLayout().items, kept = t.b.index === 0 ? all : all.filter((it) => !it.parent && r() < 0.55);
      for (const it of kept) {
        const fd = FURNITURE[it.def];
        if (!fd || fd.kind !== 'floor') continue;
        const parent = it.parent ? kept.find((q) => q.uid === it.parent) : undefined;
        if (it.parent && !parent) continue;
        const lift = parent ? FURNITURE[parent.def]?.surface ?? 0 : 0;
        const [fx, fz] = footprintCentre(fd, it.x, it.z, it.rot);
        const [mx, mz] = onMap(sp, fx, fz);
        const obj = buildFurniture(fd, { shadows: true });
        obj.position.set(mx, H + lift, mz);
        obj.rotation.y = (it.rot * Math.PI) / 2;
        piece(at(fx - 0.5, fz - 0.5, fx + 0.5, fz + 0.5), H + lift + fd.height, undefined, false, true).object(obj);
      }
    }

    // North of the inland street, the rest of the city: plain blocks, no balconies, to fill the view.
    for (let x = Math.floor(X0 / 15) * 15, i = 0; x < X1; x += 15, i++) {
      const col = Math.round(x / 15);
      const storeys = BLOCK_STOREYS + (buildingSeed(a.place, 9000 + col) % 2);
      const box = { x0: x, x1: x + 15, z0: I.z0 - WING_DEPTH, z1: I.z0 };
      const p = piece(box, storeys * S + 0.12, undefined, true);
      const tint = tintOf(9000 + col);
      p.box(facadeMat(fk, 'window', tint, trim), box.x0, 0, box.z0, box.x1, storeys * S, box.z1, { w: BW / 2, h: S, ox: box.x0, oy: 0 });
      p.add(roofMat, boxGeo(box.x0, storeys * S, box.z0, box.x1, storeys * S + 0.12, box.z1), true);
      if (p.cut) sectionCap(box, p.side);
    }

    // The Roof Terrace's stair tower, behind its wall, the full width of it.
    if (kind === 'roof') {
      const t = inRoom(0, -3.4, this.room.width, FZ - 0.015), tr = inRoom(-0.18, -3.6, this.room.width + 0.18, 0.08);
      const tower = piece(t, spot.y + this.room.height + 0.2);
      const towerTint = tintOf(a.building);
      tower.box(facadeMat(fk, 'blank', towerTint, trim), t.x0, spot.y - 0.02, t.z0, t.x1, spot.y + this.room.height, t.z1, { w: BW / 2, h: S, ox: 0, oy: 0 });
      tower.add(roofMat, boxGeo(tr.x0, spot.y + this.room.height, tr.z0, tr.x1, spot.y + this.room.height + 0.2, tr.z1), true);
    }

    yard.add(ground.build(), caps.build());
    const lowerG = lower.build();
    yard.add(lowerG);
    const groups: Partial<Record<CutSide, THREE.Group>> = {}, roofs: Partial<Record<CutSide, THREE.Group>> = {};
    for (const [side, kit] of Object.entries(cutKits) as [CutSide, { body: Kit; roof: Kit; top: number }][]) {
      const pv = pivotOf(side), bodyG = kit.body.build(pv), roofG = kit.roof.build(pv);
      yard.add(bodyG, roofG);
      groups[side] = bodyG; roofs[side] = roofG;
      this.cuts.push({ side, body: bodyG, roof: roofG, stub: STUB / Math.max(0.5, kit.top - pv), cut: 1 });
    }
    // The neighbours' pieces, in the group of the piece they stand on.
    for (const { side, obj, onTop } of objects) {
      const into = (side && (onTop ? roofs : groups)[side]) || lowerG;
      obj.position.y -= into.position.y;
      into.add(obj);
    }
    for (const g of [lowerG, ...Object.values(groups)]) g!.traverse((o) => o.layers.enable(OCCLUDE_LAYER));
    for (const c of this.cuts) if (c.roof.parent === yard) c.roof.traverse((o) => o.layers.enable(OCCLUDE_LAYER));
    this.root.add(yard);

    // The Court, seen from above (a back balcony over it, or the Roof Terrace): its own ground,
    // its hedge, its pieces as they're set out and whoever's in it, in the Court's own frame.
    if (kind !== 'court') {
      const cs = courtSpot(), [ccx, ccz] = toRoom(cs.x, cs.z);
      if (Math.abs(ccx) < R && Math.abs(ccz) < R) {
        yard.updateMatrix();
        const m = yard.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(cs.x - FZ, 0, cs.z - FZ));
        const courtG = new THREE.Group();
        m.decompose(courtG.position, courtG.quaternion, courtG.scale);
        courtG.updateMatrix();
        this.root.add(courtG);
        if (court) {
          this.peopleGroup.position.copy(courtG.position);
          this.peopleGroup.quaternion.copy(courtG.quaternion);
          this.overCourt = true;
        }
        this.courtBelow(courtG, kind === 'whole' ? Infinity : spot.y, court);
      }
    }
    // The Court is a garden inside the block: nothing passes but its own visitors.
    if (kind === 'court' || kind === 'whole') return;

    // Life on the street in front: the tram street's walkers and trams, the quay's walkers and
    // boats, or a quieter side or inland street.
    const bands: { z0: number; z1: number; x0: number; x1: number; use: string; ground: GroundKind }[] = [];
    const band = (b: BlockBox, use: string, kindOf: GroundKind) => {
      const [ax, az] = toRoom(b.x0, b.z0), [bx, bz] = toRoom(b.x1, b.z1);
      const z0 = Math.min(az, bz), z1 = Math.max(az, bz), x0 = Math.min(ax, bx), x1 = Math.max(ax, bx);
      // Only strips running across in front of the room.
      if (x0 > room.x0 || x1 < room.x1 || z0 < room.z1 - 1 || z0 > room.z1 + 40) return;
      bands.push({ z0, z1, x0, x1, use, ground: kindOf });
    };
    band({ x0: X0, x1: X1, z0: T.z1 - TRAM_STREET.pavement, z1: T.z1 }, 'pavement', 'p');
    band({ x0: X0, x1: X1, ...BLOCK_STREETS.tramRoad }, 'road', 'c');
    band({ x0: X0, x1: X1, z0: T.z0, z1: T.z0 + TRAM_STREET.far }, 'pavement', 'p');
    band({ x0: X0, x1: X1, z0: Q.z0, z1: Q.z1 }, 'pavement', 'p');
    band({ x0: X0, x1: X1, z0: Q.z1, z1: Q.z1 + 60 }, 'sea', 'w');
    band({ x0: X0, x1: X1, z0: I.z0, z1: I.z0 + 3 }, 'pavement', 'p');
    band({ x0: X0, x1: X1, z0: I.z1 - 3, z1: I.z1 }, 'pavement', 'p');
    for (const b of blocks) {
      const east = b.wings[0].x1, z0 = b.wings[0].z0, z1 = b.wings[2].z1;
      band({ x0: east, x1: east + 3, z0, z1 }, 'pavement', 'p');
      band({ x0: east + SIDE_STREET - 3, x1: east + SIDE_STREET, z0, z1 }, 'pavement', 'p');
    }
    // What passes: trams on the tram street, boats off the quay, fewer people elsewhere.
    const facing = bands.some((b) => b.use === 'road') ? def : bands.some((b) => b.use === 'sea') ? BACKDROPS.roof : { ...def, life: { walkers: 0.5, vehicle: null } };
    this.buildLife(facing, bands, a);
  }

  /** The whole of a place's map, sharp and uncut, in daylight, for looking round it (the
   *  showroom's map explorer, /?showroom&map=<place>). Returns the scene to draw. */
  buildWholeMap(def: BackdropDef, map: PlaceMap): THREE.Scene {
    this.clear();
    this.def = def;
    this.room = { width: 6, depth: 4, height: 3 };
    // A spot on no house, at the map's origin, so the map is drawn where it is.
    const nobody = { ...map.houses[0], index: -1 };
    this.buildMap(def, map, { house: nobody, facing: 1, x0: 0, wall: FZ, y: 0 }, false, true);
    this.hemi.color.set('#fff4e6'); this.hemi.groundColor.set('#a08a6c'); this.hemi.intensity = 1.6;
    this.sun.color.set('#fff0d6'); this.sun.intensity = 2.2; this.sun.position.set(30, 60, 20);
    this.scene.fog = null;
    return this.scene;
  }

  /** The whole of Pebble Court's block map (shared/blockMap.ts), sharp and uncut, in daylight,
   *  with the Court as it's set out: the showroom's block explorer, /?showroom&map=pebble-court.
   *  Returns the scene to draw. */
  buildWholeBlock(def: BackdropDef, address: Address, court?: CourtView): THREE.Scene {
    this.clear();
    this.def = def;
    this.room = { width: 6, depth: 4, height: 3 };
    this.buildBlock(def, address, { x: 0, z: 0, turn: 0, y: 0 }, 'whole', [], court);
    this.hemi.color.set('#fff4e6'); this.hemi.groundColor.set('#a08a6c'); this.hemi.intensity = 1.6;
    this.sun.color.set('#fff0d6'); this.sun.intensity = 2.2; this.sun.position.set(30, 60, 20);
    this.scene.fog = null;
    return this.scene;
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
  private building(lower: Kit, cut: CutKit | null, def: BackdropDef, bd: Building, a: Address, face: -1 | 1, front: number,
    { shops = false, podium, garden = false }: { shops?: boolean; podium?: number; garden?: boolean }) {
    const upper = cut?.body ?? lower;
    const { x0, x1 } = bd;
    const zf = front, zb = face < 0 ? front - def.depth : front + def.depth;
    const [zA, zB] = face < 0 ? [zb, zf] : [zf, zb];
    // The lower storeys reach out to the podium's front, when there is one.
    const lowF = podium ?? zf;
    const [lA, lB] = face < 0 ? [zb, lowF] : [lowF, zb];
    const baseY = garden ? 0 : STREET;
    const top = baseY + bd.storeys * S;
    const kind = def.facade.kind;
    const trim = def.facade.trim;
    const cellUV: UV = { w: BW / 2, h: S, ox: x0, oy: baseY };
    const bayUV: UV = { w: BW, h: S, ox: x0, oy: baseY };
    const accent = def.opposite.awnings.length ? def.opposite.awnings[(bd.b * 7) % def.opposite.awnings.length] : bd.door;
    const ground = facadeMat(kind, shops ? 'shop' : 'door', bd.tint, trim, bd.door, accent);
    const windows = facadeMat(kind, 'window', bd.tint, trim);
    const groundTop = baseY + S;
    // Your row is cut at the podium's roof (behind a garden, at the ground); the far side's at
    // the top of its ground floor.
    const split = garden ? baseY : podium !== undefined ? PODIUM_TOP : groundTop;
    // On the first floor the terraces' roof is lower than the top of the ground floor: the
    // ground floor stops under it.
    const podiumLow = podium !== undefined && split < groundTop;
    if (garden && bd.b === a.building) {
      // The playable garden supplies this stretch of the ground-floor facade and its door.
      // Set the opaque backing behind the frame, leaving the adjacent bays flush with it.
      const start = Math.max(x0, 0), end = Math.min(x1, this.room.width);
      if (x0 < start) lower.box(ground, x0, baseY, lA, start, groundTop, lB, bayUV);
      if (end < x1) lower.box(ground, end, baseY, lA, x1, groundTop, lB, bayUV);
      lower.box(facadeMat(kind, 'blank', bd.tint, trim), start, baseY, lA, end, groundTop, FZ - 0.015, cellUV);
    } else lower.box(ground, x0, baseY, lA, x1, podiumLow ? split : groundTop, lB, bayUV);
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
      const y = baseY + k * S;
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

  /** A lived-in neighbour's pieces on their terrace or in their garden, `shift` along the row, at
   *  their own places. Only what fits the room's own size, and stands no taller than
   *  `NEIGHBOUR_DRESSING_TOP`, since it's beside the room and never drops. */
  private neighbourPieces(items: PlacedItem[], shift: number): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const it of items) {
      const fd = FURNITURE[it.def];
      if (!fd || fd.kind !== 'floor') continue;
      const parent = it.parent ? items.find((q) => q.uid === it.parent) : undefined;
      const lift = parent ? FURNITURE[parent.def]?.surface ?? 0 : 0;
      const [sx, sz] = dims(fd, it.rot);
      if (lift + fd.height > NEIGHBOUR_DRESSING_TOP || it.x < 0 || it.z < 0 || it.x + sx > this.room.width || it.z + sz > this.room.depth) continue;
      const obj = buildFurniture(fd, { shadows: true });
      const [cx, cz] = footprintCentre(fd, it.x, it.z, it.rot);
      obj.position.set(cx + shift, lift, cz);
      obj.rotation.y = (it.rot * Math.PI) / 2;
      out.push(obj);
    }
    return out;
  }

  /** A neighbour's terrace: the same slab and railings as yours (World.buildRailings), moved
   *  `shift` along the row, with a few made-up things of theirs if `seeded`. */
  private neighbourTerrace(fixed: Kit, north: Kit, shift: number, r: () => number, seeded = true) {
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
    if (!seeded) return;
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

  /** The Court seen from a balcony up its wing: its ground, the hedge along its open edges, its
   *  pieces as they're set out and whoever's in it. A piece that stands taller than the
   *  balcony's floor drops away when its side faces the camera, as the wings do. */
  private courtBelow(yard: THREE.Group, height: number, court?: CourtView) {
    const shape = SHAPES[COURT_ID];
    const kit = new Kit();
    // The ground, a run of tiles at a time, each kind as the ground table draws it.
    (shape.ground ?? []).forEach((row, z) => {
      for (let x = 0; x < row.length;) {
        const kind = row[x] as GroundKind;
        let end = x + 1;
        while (end < row.length && row[end] === kind) end++;
        const g = GROUND[kind];
        kit.box(groundMat(g?.water ? 'w' : kind), x, -0.6, z, end, g?.water ? -0.06 : g?.raised ?? 0, z + 1, { w: 2, h: 2, ox: 0, oy: 0 });
        if (g?.water?.stones) for (let i = x; i < end; i++) kit.box(plain('#b9b2a6', 0.9), i + 0.22, -0.12, z + 0.22, i + 0.78, 0.04, z + 0.78);
        x = end;
      }
    });
    // The low hedge along its open edges, south and east.
    const hedge = leafy('#80aa66', 'evergreen');
    kit.box(hedge, 0, 0, shape.depth + 0.05, shape.width + 0.45, 0.55, shape.depth + 0.45);
    kit.box(hedge, shape.width + 0.05, 0, 0, shape.width + 0.45, 0.55, shape.depth + 0.05);
    yard.add(kit.build());

    const items = court?.items ?? [];
    const tall: Partial<Record<CutSide, THREE.Group>> = {};
    const at = new THREE.Vector3();
    for (const it of items) {
      const fd = FURNITURE[it.def];
      if (!fd || fd.kind !== 'floor') continue;
      const parent = it.parent ? items.find((p) => p.uid === it.parent) : undefined;
      const lift = parent ? FURNITURE[parent.def]?.surface ?? 0 : 0;
      const obj = buildFurniture(fd, { shadows: true });
      const [cx, cz] = footprintCentre(fd, it.x, it.z, it.rot);
      obj.position.set(cx, lift, cz);
      obj.rotation.y = (it.rot * Math.PI) / 2;
      if (lift + fd.height < height - 0.2) { yard.add(obj); continue; }
      // Tall enough to stand in front of the balcony: it goes when its side faces the camera.
      at.set(cx, 0, cz).applyMatrix4(yard.matrix);
      const dx = at.x - this.room.width / 2, dz = at.z - this.room.depth / 2;
      const side: CutSide = Math.abs(dz) >= Math.abs(dx) ? (dz > 0 ? 's' : 'n') : (dx > 0 ? 'e' : 'w');
      let group = tall[side];
      if (!group) {
        group = tall[side] = new THREE.Group();
        yard.add(group);
        this.cuts.push({ side, body: new THREE.Group(), roof: group, stub: 1, cut: 1 });
      }
      group.add(obj);
    }
    this.setCourtPeople(court?.people ?? []);
  }

  /** Who's in the Court below a balcony over it. Newcomers appear where they stand; the rest
   *  walk over to where they are now; anyone who's gone is taken away. */
  setCourtPeople(list: CourtFigure[]) {
    if (!this.overCourt) return;
    const seen = new Set<string>();
    for (const f of list) {
      seen.add(f.id);
      const look = JSON.stringify([f.avatar, f.shape ?? null]);
      let p = this.people.get(f.id);
      if (!p) {
        const model = new AvatarModel(f.avatar, f.shape ?? null);
        this.peopleGroup.add(model.root);
        p = { model, x: f.x, z: f.z, tx: f.x, tz: f.z, facing: f.facing, look };
        this.people.set(f.id, p);
      } else if (p.look !== look) {
        p.model.setLook(f.avatar);
        p.model.setShape(f.shape ?? null);
        p.look = look;
      }
      Object.assign(p, { tx: f.x, tz: f.z, facing: f.facing, sitY: f.sitY });
    }
    for (const [id, p] of this.people) {
      if (seen.has(id)) continue;
      p.model.root.removeFromParent();
      p.model.dispose();
      this.people.delete(id);
    }
    this.moving = true;
  }

  /** Walk the people in the Court towards where they are, at walking pace, between redraws. */
  private drawPeople() {
    const { dt, time, umbrella } = this.peopleFrame;
    this.peopleFrame.dt = 0;
    for (const p of this.people.values()) {
      const dx = p.tx - p.x, dz = p.tz - p.z, dist = Math.hypot(dx, dz);
      const walking = dist > 0.02;
      if (walking) {
        const k = Math.min(1, (WALK_SPEED * dt) / dist);
        p.x += dx * k; p.z += dz * k;
        p.model.root.rotation.y = Math.atan2(dx, dz);
        p.model.setSit(null);
      } else {
        p.model.root.rotation.y = p.facing;
        p.model.setSit(p.sitY ?? null);
      }
      p.model.walking = walking;
      p.model.umbrellaWanted = umbrella;
      p.model.root.position.set(p.x + 0.5, 0, p.z + 0.5);
      p.model.update(dt, time);
    }
  }

  /** Continue the street and pavement past both ends of the playable ground. */
  private buildLane(def: BackdropDef, address: Address) {
    const G = BACKDROP_GROUND_HALF;
    const land = new Kit();
    const uv = { w: 2, h: 2, ox: 0, oy: 0, flipGroundZ: true };
    const { width, depth } = this.room;
    const surround = def.laneSurround;
    land.box(groundMat(surround?.ground ?? 'g'), -G, -1.2, -G, width + G, -0.06, surround?.waterfront ? depth : depth + G, uv);
    if (surround?.waterfront) {
      land.box(groundMat('w'), -G, -1.2, depth, width + G, -.42, depth + G, uv);
      land.box(plain(def.facade.trim, .9), -G, -.85, depth - .16, width + G, -.02, depth + .02);
    }
    let z = WILLOW_LANE_PAVEMENT;
    for (const band of def.bands) {
      const ground = groundMat(band.ground);
      land.box(ground, -G, -0.6, z, 0, -0.008, z + band.depth, uv);
      land.box(ground, this.room.width, -0.6, z, this.room.width + G, -0.008, z + band.depth, uv);
      z += band.depth;
    }
    const r = rng(buildingSeed(address.place, address.building));
    if (def.trees !== 'none') for (const side of (surround?.waterfront ? [-1] : [-1, 1])) for (let x = -G; x < this.room.width + G; x += 12 + r() * 9) {
      const edge = side < 0 ? -12 : this.room.depth + 12;
      const tz = edge + side * r() * 9, h = 2.6 + r() * 2;
      land.box(plain('#7a5b44', 0.9), x - 0.16, -0.06, tz - 0.16, x + 0.16, h * 0.6, tz + 0.16);
      const crown = new THREE.IcosahedronGeometry(1.1 + r() * 0.6, 1);
      crown.translate(x, h * 0.76, tz);
      land.add(leafy('#708b55', 'deciduous'), crown);
    }
    this.root.add(land.build());
  }

  /** A neighbour's garden, behind their house as yours is behind yours: the same lawn and
   *  base, moved `shift` along the row, with a fence along each side and the bottom, and a
   *  shrub or a shed. All of it low, so nothing of theirs stands in front of yours. */
  private neighbourGarden(fixed: Kit, north: Kit, shift: number, r: () => number, seeded = true) {
    const b = this.base, W = this.room.width, D = this.room.depth;
    fixed.box(plain('#9c7d5a', 0.95), b.min.x + shift, b.min.y, b.min.z, b.max.x + shift, -0.02, b.max.z);
    fixed.box(groundMat('g'), b.min.x + shift + 0.05, -0.02, FZ + 0.05, b.max.x + shift - 0.05, 0, b.max.z - 0.05, { w: 2, h: 2, ox: 0, oy: 0 });
    const wood = plain(['#a8865f', '#8c6d4f', '#b59a76'][Math.floor(r() * 3)], 0.9);
    const H = 0.9;
    const xw = -0.27 + shift, xe = W + 0.27 + shift, zr = D + 0.27, z0 = FZ + 0.1;
    // Boards along the bottom and both sides, with a rail on top.
    for (let x = xw; x < xe; x += 0.16) north.box(wood, x, 0, zr - 0.04, x + 0.13, H, zr + 0.04);
    for (const x of [xw, xe]) for (let z = z0; z < zr; z += 0.16) north.box(wood, x - 0.04, 0, z, x + 0.04, H, z + 0.13);
    if (!seeded) return;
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
  private buildLife(def: BackdropDef, bands: { z0: number; z1: number; x0?: number; x1?: number; use: string; ground: GroundKind }[], a: Address) {
    const r = rng(buildingSeed(a.place, a.building) + 4242);
    const lanes = bands.filter((b) => b.use === 'pavement' || b.use === 'lane');
    const count = Math.min(WALKERS, Math.round(def.life.walkers * 12));
    if (count && lanes.length) {
      // The same people as in the rooms: avatars in random looks, walking with the walk cycle,
      // umbrellas and all. Kept to the stretch of street the camera can see.
      for (let i = 0; i < count; i++) {
        const lane = lanes[i % lanes.length];
        const nearGarden = def.level === 'ground' && lane.use === 'lane';
        const z0 = lane.z0 + (nearGarden ? 0.38 : 0.6);
        const z1 = nearGarden ? Math.min(lane.z1 - 0.45, z0 + 0.55) : lane.z1 - 0.6;
        const y = this.streetY + (lane.use === 'pavement' ? 0.12 : 0);
        const model = new AvatarModel(passerbyLook());
        model.walking = true;
        this.walkerGroup.add(model.root);
        // Their stretch: the strip's own length where it ends in view, else out of view either side.
        const end0 = (lane.x0 ?? -Infinity) + 0.6, end1 = (lane.x1 ?? Infinity) - 0.6;
        const lo = Math.max(-WALK_SPAN, end0), hi = Math.min(WALK_SPAN, end1);
        const wanted = nearGarden ? this.room.width / 2 + (Math.random() * 2 - 1) * 12 : (Math.random() * 2 - 1) * WALK_SPAN;
        this.walkers.push({ model, x: Math.min(hi, Math.max(lo, wanted)), y, z: z0 + Math.random() * (z1 - z0), dir: Math.random() < 0.5 ? -1 : 1,
          speed: 0.75 + Math.random() * 0.45, nearGarden, lo, hi, openLo: end0 < -WALK_SPAN, openHi: end1 > WALK_SPAN });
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
    let cutsMoving = false;
    for (const c of this.cuts) {
      const want = cutDrops(c.side, az) ? 0 : 1;
      const next = this.settleCuts ? want : c.cut + (want - c.cut) * Math.min(1, dt * 10);
      if (Math.abs(next - c.cut) > 0.0005) cutsMoving = true;
      c.cut = Math.abs(next - want) < 0.002 ? want : next;
      // Walls squash to a low stub round the section cap; roofs go altogether.
      c.body.scale.y = c.roof.scale.y = Math.max(c.stub, c.cut);
      c.roof.visible = c.cut > 0.35;
    }
    if (this.cuts.length) this.settleCuts = false;
    // Light: copy the room's, pointing the same way.
    this.hemi.color.copy(light.hemi.color); this.hemi.groundColor.copy(light.hemi.groundColor); this.hemi.intensity = light.hemi.intensity;
    this.sun.color.copy(light.sun.color); this.sun.intensity = light.sun.intensity; this.sun.shadow.intensity = light.sun.shadow.intensity;
    // Far enough off that its shadow camera takes in the tops of the buildings round the room.
    this.sun.position.copy(light.sun.position).sub(light.sun.target.position).setLength(SUN_DISTANCE);
    this.sun.target.position.set(0, 0, 0);
    this.sun.castShadow = settings.detail === 'full';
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
      this.walkerFrame.dt = Math.min(0.15, this.walkerFrame.dt + dt);
      this.walkerFrame.time = t;
      this.walkerFrame.shown = Math.round(this.walkers.length * life.walkers);
      this.walkerFrame.umbrella = fx.rain > 0.15 || fx.snow > 0.3;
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
    this.graze(dt, light.day < 0.15);
    const falling = this.precipitation.update(t, fx, settings.detail, this.room.width, this.room.depth, this.streetY);
    // The people in the Court below are real players, so they stay whatever the detail.
    let peopleMoving = false;
    if (this.people.size) {
      this.peopleFrame.dt = Math.min(0.5, this.peopleFrame.dt + dt);
      this.peopleFrame.time = t;
      this.peopleFrame.umbrella = fx.rain > 0.15 || fx.snow > 0.3;
      for (const p of this.people.values()) peopleMoving ||= Math.abs(p.tx - p.x) + Math.abs(p.tz - p.z) > 0.02;
    }
    this.moving = cutsMoving || falling || peopleMoving || (!quiet && (this.walkers.length > 0 || this.grazers.length > 0 || this.movers.some((m) => m.obj.visible)));
  }

  /** Animals in their fields: graze a while, then amble to another spot in their patch, clear
   *  of the others in it, turning to face the way they go. They lie still after dark (`resting`).
   *  The map explorer calls this too, so its fields move. */
  graze(dt: number, resting = false) {
    updateGrazers(this.grazers, dt, resting);
  }

  /** Hold the walkers' pose between backdrop redraws so the blurred colour and the sharp
   *  depth describe the same silhouette, including any umbrella raised this frame. */
  private drawWalkerPoses() {
    const { dt, time, shown, umbrella } = this.walkerFrame;
    this.walkerFrame.dt = 0;
    this.walkers.forEach((w, i) => {
      w.model.root.visible = i < shown && (w.nextArrival === undefined || time >= w.nextArrival);
      if (!w.model.root.visible) return;
      if (w.nextArrival !== undefined) {
        // Someone new comes on from an end out of view.
        w.nextArrival = undefined;
        w.dir = w.openLo && w.openHi ? (Math.random() < 0.5 ? -1 : 1) : w.openLo ? 1 : -1;
        w.x = w.dir > 0 ? w.lo : w.hi;
        w.speed = 0.75 + Math.random() * 0.45;
        w.model.setLook(passerbyLook());
      }
      w.x += w.dir * w.speed * dt;
      const past = w.x > w.hi ? 'hi' : w.x < w.lo ? 'lo' : null;
      if (past && (past === 'hi' ? w.openHi : w.openLo)) {
        w.nextArrival = time + 4 + Math.random() * 15;
        w.model.root.visible = false;
        return;
      }
      // The end of the lane or pavement, in view: turn round.
      if (past) { w.x = past === 'hi' ? w.hi : w.lo; w.dir = -w.dir; }
      w.model.root.position.set(w.x, w.y, w.z);
      w.model.root.rotation.y = Math.atan2(w.dir, 0);
      w.model.umbrellaWanted = umbrella;
      w.model.update(dt, time);
      if (w.nearGarden) w.model.root.traverse((o) => {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.Material && o.material.visible && o.material.depthWrite && !o.material.transparent) {
          o.layers.enable(OCCLUDE_LAYER);
        }
      });
    });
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
    this.drawWalkerPoses();
    this.drawPeople();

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

  /** Write near scenery's depth (sharp, full size) before drawing the room. A garden walker
   *  can pass in front of the hedge from one view and be hidden by it from the other. */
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
