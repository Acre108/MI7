// Weather on screen: sky, light, fog, rain, snow, blown leaves, cloud shade,
// wet ground and puddles, snow cover and lightning. The World owns one of these;
// it reads the shared weather state and never changes it.

import * as THREE from 'three';
import { FURNITURE } from '../../../shared/catalogue';
import { groundAtTile } from '../../../shared/ground';
import { coveredTiles } from '../../../shared/placement';
import { isFloorTile } from '../../../shared/rooms';
import type { RoomLayout, RoomShape } from '../../../shared/types';
import { blendFx, coldness, NO_GROUND, seasonChill, stepGround, weatherMix, windAloft, type GroundState, type Season, type WeatherFx, type WeatherKind, type WeatherState } from '../../../shared/weather';
import { seasonLookAt, seasonMix, type SeasonLook, type SeasonTint } from '../../../shared/seasons';
import { settings, type WeatherDetail } from '../audio';
import { live, weatherDebug } from './weatherDebug';
import { cloudTexture, dotTexture, puddleTexture } from './textures';
import { indoorStage, lightBalance } from './style';
import { setWindowWeather } from './windows';
import { dayLook } from './daylight';

// ---------------------------------------------------------------- outdoor materials

/** Shared by every outdoor material: snow cover, wetness, wind and time. */
const U = {
  uSnow: { value: 0 },
  /** Frost on cold mornings (GroundState.frost): a speckled white rime on upward faces. */
  uFrost: { value: 0 },
  uWet: { value: 0 },
  uWind: { value: 0 },
  uTime: { value: 0 },
  /** Sheltered tiles (one texel per tile): low surfaces there stay dry and clear of snow. */
  uCover: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) as THREE.Texture },
  uCoverSize: { value: new THREE.Vector2(1, 1) },
  // The season's tint for each kind of foliage (shared/seasons.ts), set every second or so.
  uFolDeciduousA: { value: new THREE.Color() }, uFolDeciduousB: { value: new THREE.Color() }, uFolDeciduousK: { value: 0 },
  uFolEvergreenA: { value: new THREE.Color() }, uFolEvergreenB: { value: new THREE.Color() }, uFolEvergreenK: { value: 0 },
  uFolGrassA: { value: new THREE.Color() }, uFolGrassB: { value: new THREE.Color() }, uFolGrassK: { value: 0 },
  uFolCropA: { value: new THREE.Color() }, uFolCropB: { value: new THREE.Color() }, uFolCropK: { value: 0 },
};

/** The day whose season this screen shows: pinned by `?date=` or the debug menu
 *  (weatherDebug.ts), otherwise the real one. The weather and the shop still follow the
 *  real date. */
const seasonDay = (serverNow: number) => weatherDebug.seasonDate ?? serverNow;

/** What kind of green an outdoor material is, for the seasons: trees that drop their
 *  leaves, everything else leafy, grass on the ground, or crops in the fields. */
export type Foliage = 'deciduous' | 'evergreen' | 'grass' | 'crop';
const FOLIAGE_UNIFORM: Record<Foliage, string> = { deciduous: 'uFolDeciduous', evergreen: 'uFolEvergreen', grass: 'uFolGrass', crop: 'uFolCrop' };

const NOISE = /* glsl */`
float wxHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wxNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wxHash(i), wxHash(i + vec2(1, 0)), f.x), mix(wxHash(i + vec2(0, 1)), wxHash(i + vec2(1, 1)), f.x), f.y);
}`;

/** A copy of `base` that darkens and shines when wet, collects snow on upward faces,
 *  with `sway` bends in the wind, and with `foliage` turns with the seasons. Copies are
 *  cached, so the indoor originals (and the catalogue thumbnails) never change: plants
 *  indoors stay green all year. */
const outdoorCache = new WeakMap<THREE.Material, Map<string, THREE.Material>>();
export function outdoorMaterial(base: THREE.Material, sway = false, foliage?: Foliage): THREE.Material {
  if (!(base instanceof THREE.MeshStandardMaterial) || base.userData.outdoor) return base;
  // Lamps and windows glow; leave them alone.
  if (base.emissiveIntensity > 0 && base.emissive.getHex() !== 0) return base;
  let variants = outdoorCache.get(base);
  if (!variants) outdoorCache.set(base, variants = new Map());
  const key = `${sway}|${foliage ?? ''}`;
  const fol = foliage && FOLIAGE_UNIFORM[foliage];
  const m = variants.get(key);
  if (m) return m;
  const mat = base.clone();
  const baseKey = base.customProgramCacheKey();
  mat.userData.outdoor = true;
  mat.onBeforeCompile = (sh, renderer) => {
    base.onBeforeCompile(sh, renderer);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nuniform float uWind;\nvarying vec3 vWxPos;\nvarying float vWxUp;`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>\nvWxUp = normalize(mat3(modelMatrix) * objectNormal).y;`)
      .replace('#include <project_vertex>', `
        vec4 wxWorld = modelMatrix * vec4(transformed, 1.0);
        ${sway ? `float wxH = max(0.0, wxWorld.y - 0.35);
        float wxS = uWind * wxH * 0.045 * (sin(uTime * 2.1 + wxWorld.x * 0.8 + wxWorld.z * 0.6) + 0.5 * sin(uTime * 3.7 + wxWorld.z));
        wxWorld.x += wxS; wxWorld.z += wxS * 0.5;` : ''}
        vWxPos = wxWorld.xyz;
        vec4 mvPosition = viewMatrix * wxWorld;
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uSnow;\nuniform float uFrost;\nuniform float uWet;\nuniform sampler2D uCover;\nuniform vec2 uCoverSize;\nvarying vec3 vWxPos;\nvarying float vWxUp;\n${fol ? `uniform vec3 ${fol}A;\nuniform vec3 ${fol}B;\nuniform float ${fol}K;\n` : ''}${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${fol ? `// The season: shift toward a tint that wanders between two colours across the
        // plant, keeping its light and shade (autumn trees go orange and gold).
        float folN = wxNoise(vWxPos.xz * 0.9 + vWxPos.y * 1.3);
        vec3 folTint = mix(${fol}A, ${fol}B, folN);
        float folLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float folTintLum = max(0.05, dot(folTint, vec3(0.299, 0.587, 0.114)));
        diffuseColor.rgb = mix(diffuseColor.rgb, folTint * (folLum / folTintLum), ${fol}K);` : ''}
        float wxUp = clamp(vWxUp, 0.0, 1.0);
        vec2 wxCuv = vWxPos.xz / uCoverSize;
        float wxCover = (wxCuv.x >= 0.0 && wxCuv.y >= 0.0 && wxCuv.x <= 1.0 && wxCuv.y <= 1.0) ? texture2D(uCover, wxCuv).r : 0.0;
        // Only low surfaces are sheltered: a parasol's own top still catches the snow.
        float wxOpen = 1.0 - wxCover * (1.0 - smoothstep(0.9, 1.3, vWxPos.y));
        float wxWet = uWet * wxOpen;
        diffuseColor.rgb *= 1.0 - 0.3 * wxWet * wxUp;
        float wxN = wxNoise(vWxPos.xz * 2.3) * 0.6 + wxNoise(vWxPos.xz * 7.0) * 0.4;
        float wxSnow = smoothstep(0.5, 0.85, wxUp) * smoothstep(wxN - 0.15, wxN + 0.15, uSnow * wxOpen * 1.3 - 0.15);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.97, 1.0), wxSnow);
        // Frost: pale, speckled rime, mostly on upward faces and in the open, under any snow.
        float wxSpeck = wxHash(floor(vWxPos.xz * 38.0 + vWxPos.y * 17.0));
        float wxFrost = uFrost * wxOpen * (0.3 + 0.7 * wxUp) * (1.0 - wxSnow);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.94, 1.0), wxFrost * (0.42 + 0.4 * wxSpeck));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.3, wxWet * wxUp * (1.0 - wxSnow));
        roughnessFactor = mix(roughnessFactor, 0.92, wxSnow);`);
  };
  mat.customProgramCacheKey = () => `wx|${sway}|${foliage ?? ''}|${baseKey}`;
  variants.set(key, mat);
  return mat;
}

/** Swap an item group's materials for outdoor copies (once). Leaf parts sway and turn
 *  with the seasons: a lot on deciduous trees, a little on everything else. */
function weatherproof(group: THREE.Object3D) {
  if (group.userData.weatherproof) return;
  group.userData.weatherproof = true;
  const def = FURNITURE[group.name];
  const body = group.children[0];
  body?.children.forEach((child, i) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const leaf = def?.parts[i]?.t === 'leaf';
    mesh.material = outdoorMaterial(mesh.material as THREE.Material, leaf, leaf ? (def?.deciduous ? 'deciduous' : 'evergreen') : undefined);
  });
}

// ---------------------------------------------------------------- looks per condition

const SKY: Record<WeatherKind, [string, string]> = {
  clear: ['#a9d6f0', '#ffe6c9'],
  cloudy: ['#c3cfdb', '#efe6dc'],
  breezy: ['#b2d7ee', '#f4ead8'],
  drizzle: ['#adb9c7', '#dcdcda'],
  rain: ['#8e9bad', '#c8cdd5'],
  storm: ['#5f6a80', '#9a94a8'],
  fog: ['#d8dcdf', '#ecebe7'],
  snow: ['#dbe4ee', '#f6f7fa'],
};

// Night and twilight tints, laid over whatever the weather is doing.
const NIGHT = {
  skyTop: new THREE.Color('#1b2140'), skyBottom: new THREE.Color('#3b3f6b'),
  overcastTop: new THREE.Color('#2b2f40'), overcastBottom: new THREE.Color('#44465a'),
  moon: new THREE.Color('#9fb2ff'),
  /** Indoors after dark: the room fill turns a little warm, as if the lights were on. */
  lamplit: new THREE.Color('#ead6c0'),
};
// The dusk palette's night outdoors: a plum-violet fill and a lilac moon instead of blue.
const NIGHT_DUSK = { hemi: new THREE.Color('#9a84c6'), ground: new THREE.Color('#4a3254'), moon: new THREE.Color('#c6b6f2') };
const GOLD = { top: new THREE.Color('#8a7bb8'), bottom: new THREE.Color('#f4a27e'), light: new THREE.Color('#ffc9a0'), sun: new THREE.Color('#ffab6e') };

/** A scatter of stars as CSS layers, tiled at two odd sizes so the repeat doesn't show. */
function starLayers(alpha: number): string {
  if (alpha < 0.02) return '';
  const a = alpha.toFixed(2), b = (alpha * 0.6).toFixed(2);
  const dot = (x: number, y: number, r: number, op: string) => `radial-gradient(circle at ${x}px ${y}px, rgba(255,250,235,${op}) 0 ${r}px, transparent ${r + 0.8}px)`;
  const tileA = [dot(23, 31, 1.1, a), dot(97, 12, 0.8, b), dot(141, 88, 1.2, a), dot(58, 104, 0.7, b), dot(160, 40, 0.8, b)];
  const tileB = [dot(40, 150, 0.9, b), dot(190, 70, 1.3, a), dot(120, 180, 0.8, b), dot(220, 20, 0.7, b)];
  return [...tileA.map((g) => `${g} 0 0 / 173px 131px`), ...tileB.map((g) => `${g} 0 0 / 241px 197px`)].join(', ') + ', ';
}

const skyCol = new THREE.Color();
/** The sky's top and bottom colours for a blend of weathers at a time of day, as seen
 *  through a window. (No lightning flash: indoors there is none.) */
export function skyColours(mix: Partial<Record<WeatherKind, number>>, fx: WeatherFx, look: { day: number; gold: number }, top: THREE.Color, bottom: THREE.Color) {
  top.setRGB(0, 0, 0); bottom.setRGB(0, 0, 0);
  for (const [k, wgt] of Object.entries(mix) as [WeatherKind, number][]) {
    top.add(skyCol.set(SKY[k][0]).multiplyScalar(wgt));
    bottom.add(skyCol.set(SKY[k][1]).multiplyScalar(wgt));
  }
  const night = 1 - look.day, clear = Math.max(0, 1 - fx.cloud * 0.6 - fx.fog);
  top.lerp(skyCol.copy(NIGHT.skyTop).lerp(NIGHT.overcastTop, fx.cloud * 0.7), night);
  bottom.lerp(skyCol.copy(NIGHT.skyBottom).lerp(NIGHT.overcastBottom, fx.cloud * 0.7), night);
  top.lerp(GOLD.top, look.gold * 0.35 * clear);
  bottom.lerp(GOLD.bottom, look.gold * 0.55 * clear);
  plumGrade(top, bottom, night);
}

// The dusk palette grades every sky toward plum (docs/plan-palette.md): lavender-blue by day,
// ember into plum at twilight, aubergine at night. Fog and windows take the same colours.
const PLUM_TOP = new THREE.Color('#6e4a7e'), PLUM_BOTTOM = new THREE.Color('#d39a9a');
const AUBERGINE_TOP = new THREE.Color('#2a1a3a'), AUBERGINE_BOTTOM = new THREE.Color('#5a3a62');
function plumGrade(top: THREE.Color, bottom: THREE.Color, night = 0) {
  top.lerp(PLUM_TOP, 0.22);
  bottom.lerp(PLUM_BOTTOM, 0.2);
  // After dark the navy night leans much further, into aubergine.
  top.lerp(AUBERGINE_TOP, 0.45 * night);
  bottom.lerp(AUBERGINE_BOTTOM, 0.5 * night);
}

const PUDDLE_WATER = new THREE.Color('#a7c1cf'), PUDDLE_ICE = new THREE.Color('#e4f0f6');
/** Footprints start as a shadowed dent in the snow and fill back in over PRINT_LIFE seconds. */
const PRINT_DENT = new THREE.Color('#9fb0c4'), PRINT_SNOW = new THREE.Color('#f2f6fb');
const PRINT_LIFE = 70;
export const WIND_DIR = new THREE.Vector2(1, 0.45).normalize();
export const rainSlant = (fx: WeatherFx) => 0.15 + fx.wind * 0.55;
const MAX = {
  full: { rain: 1400, snow: 700, leaves: 40, splash: 90, puff: 64, prints: 240, breath: 24 },
  light: { rain: 500, snow: 260, leaves: 16, splash: 40, puff: 32, prints: 120, breath: 12 },
  off: { rain: 0, snow: 0, leaves: 0, splash: 0, puff: 0, prints: 0, breath: 0 },
};
/** Rain and snow fall at the same density everywhere: MAX's counts are for a patch of
 *  16 × 14 tiles, and each room scales them by its area. A balcony gets about a ninth; a big
 *  place like the Court or Willow Lane gets more, up to FALL_CAP times the patch's count. */
const REFERENCE_AREA = 16 * 14;
const FALL_CAP = 3;
export const fallScale = (s: Pick<RoomShape, 'width' | 'depth'>) => Math.min(FALL_CAP, (s.width * s.depth) / REFERENCE_AREA);
/** Flakes in one puff from a wave in the snow. */
const PUFF_FLAKES = 22;
/** How high rain and snow start: lower over a small room (a balcony), so it doesn't fall
 *  from a tall column above the diorama. */
const topFor = (s: RoomShape) => Math.min(7.5, Math.max(3.5, (s.width + s.depth) / 3));

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export class WeatherView {
  /** The blended weather this frame (also drives the ambience). */
  fx: WeatherFx = blendFx({ clear: 1 });
  /** The weather blend this frame (also for the region map's sky). */
  mix: Partial<Record<WeatherKind, number>> = { clear: 1 };
  ground: GroundState = NO_GROUND;
  /** How cold it is outside right now, 0–1 (shared/weather.ts `coldness`): frost, ice, breath. */
  cold = 0;
  private state: WeatherState | null = null;
  private outdoor = false;
  private shape: RoomShape | null = null;
  private covered = new Set<string>();
  /** Drops and flakes for a Court-sized room at full strength (MAX, by detail). */
  private rainBase = 0;
  private snowBase = 0;
  private group = new THREE.Group();
  private fog = new THREE.Fog('#ffffff', 50, 1000);
  private flashes: { t: number; peak: number }[] = [];
  private flash = 0;
  /** Height rain and snow fall from in this room. */
  private top = 7.5;
  /** The season's look (shared/seasons.ts), worked out about once a second. */
  season: SeasonLook = seasonLookAt(Date.now());
  /** The real season's blend right now, for anything else that follows the seasons. */
  seasonWeights: Partial<Record<Season, number>> = seasonMix(Date.now());
  private seasonCheck = 0;
  /** Which drift colours the blown-leaf particles were last painted with. */
  private driftKey = '';
  private lastSky = '';
  private skyCheck = 0;
  private rainbow = 0;
  private detail: WeatherDetail = settings.detail;
  /** The time of day this frame: `day` 1 = full daylight, `gold` peaks at dawn and dusk. */
  private look = { minute: 720, day: 1, gold: 0 };

  // particles
  private rain!: THREE.LineSegments;
  private rainPos!: Float32Array;
  private rainSpeed!: Float32Array;
  private rainActive = 0;
  private splash!: THREE.InstancedMesh;
  private splashLife!: Float32Array;
  private splashXZ!: Float32Array;
  private splashNext = 0;
  private snow!: THREE.Points;
  private snowPos!: Float32Array;
  private snowPhase!: Float32Array;
  private snowActive = 0;
  private leaves!: THREE.Points;
  private leafPos!: Float32Array;
  private leafActive = 0;
  /** Flakes thrown up by a wave in the snow: position, velocity, then age. */
  private puff!: THREE.Points;
  private puffPos!: Float32Array;
  private puffVel!: Float32Array;
  private puffAge!: Float32Array;
  private puffNext = 0;
  /** Footprints in snow (and heavy frost): instanced ovals that fill back in with snow. */
  private prints!: THREE.InstancedMesh;
  private printAge!: Float32Array;
  private printNext = 0;
  /** Breath clouds on cold days: soft puffs that grow and fade. */
  private breath: { sprite: THREE.Sprite; age: number }[] = [];
  private breathNext = 0;
  private puddles = new THREE.Group();
  private puddleGeometry = new THREE.PlaneGeometry(0.95, 0.75).rotateX(-Math.PI / 2);
  private puddleMat = new THREE.MeshStandardMaterial({ color: '#a7c1cf', roughness: 0.08, metalness: 0.1, transparent: true, depthWrite: false, opacity: 0 });
  private shade: THREE.Mesh;
  private shadeTex = cloudTexture();
  private tmp = new THREE.Matrix4();
  private skyTop = new THREE.Color();
  private skyBottom = new THREE.Color();

  constructor(private scene: THREE.Scene, private hemi: THREE.HemisphereLight, private sun: THREE.DirectionalLight, private sky: HTMLElement) {
    scene.add(this.group);
    this.puddleMat.alphaMap = puddleTexture();
    this.group.add(this.puddles);
    const shadeMat = new THREE.MeshBasicMaterial({ color: '#3d3852', alphaMap: this.shadeTex, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadeMat);
    this.shade.rotation.x = -Math.PI / 2;
    this.shade.renderOrder = 3;
    this.shade.userData.noPick = true;
    this.group.add(this.shade);
    this.buildParticles();
    this.group.visible = false;
  }

  private buildParticles() {
    for (const o of [this.rain, this.splash, this.snow, this.leaves, this.puff]) if (o) { this.group.remove(o); o.geometry.dispose(); }
    if (this.prints) { this.group.remove(this.prints); this.prints.dispose(); }
    for (const b of this.breath) { this.group.remove(b.sprite); b.sprite.material.dispose(); }
    const max = MAX[this.detail === 'full' && reducedMotion() ? 'light' : this.detail];

    // Room for the biggest room's share; each room draws only its own (fallScale).
    this.rainBase = max.rain; this.snowBase = max.snow;
    this.rainPos = new Float32Array(max.rain * FALL_CAP * 6);
    this.rainSpeed = new Float32Array(max.rain * FALL_CAP);
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#d4e4f0', transparent: true, opacity: 0.55, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rainActive = 0;

    const ring = new THREE.RingGeometry(0.55, 1, 14);
    ring.rotateX(-Math.PI / 2);
    this.splash = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ color: '#eef5fa', transparent: true, opacity: 0.5, depthWrite: false }), Math.max(1, max.splash));
    this.splash.count = max.splash;
    this.splashLife = new Float32Array(max.splash).fill(1);
    this.splashXZ = new Float32Array(max.splash * 2);
    this.tmp.makeScale(0, 0, 0);
    for (let i = 0; i < max.splash; i++) this.splash.setMatrixAt(i, this.tmp);
    this.splash.frustumCulled = false;

    this.snowPos = new Float32Array(max.snow * FALL_CAP * 3);
    this.snowPhase = new Float32Array(max.snow * FALL_CAP).map(() => Math.random() * Math.PI * 2);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3).setUsage(THREE.DynamicDrawUsage));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ size: 5 * dpr, sizeAttenuation: false, map: dotTexture(), transparent: true, depthWrite: false, color: '#ffffff' }));
    this.snow.frustumCulled = false;
    this.snowActive = 0;

    this.leafPos = new Float32Array(max.leaves * 3);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(this.leafPos, 3).setUsage(THREE.DynamicDrawUsage));
    const palette = this.season.drift.colours.map((c) => new THREE.Color(c));
    this.driftKey = this.season.drift.colours.join();
    const cols = new Float32Array(max.leaves * 3);
    for (let i = 0; i < max.leaves; i++) palette[i % palette.length].toArray(cols, i * 3);
    lg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    this.leaves = new THREE.Points(lg, new THREE.PointsMaterial({ size: 6 * dpr, sizeAttenuation: false, vertexColors: true, map: dotTexture(), transparent: true, depthWrite: false }));
    this.leaves.frustumCulled = false;
    this.leafActive = 0;

    this.puffPos = new Float32Array(max.puff * 3).fill(-50);
    this.puffVel = new Float32Array(max.puff * 3);
    this.puffAge = new Float32Array(max.puff).fill(Infinity);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.puffPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.puff = new THREE.Points(pg, new THREE.PointsMaterial({ size: 6.5 * dpr, sizeAttenuation: false, map: dotTexture(), transparent: true, depthWrite: false, color: '#ffffff' }));
    this.puff.frustumCulled = false;

    this.buildWinterBits(max);
    this.group.add(this.rain, this.splash, this.snow, this.leaves, this.puff, this.prints, ...this.breath.map((b) => b.sprite));
  }

  // ------------------------------------------------------------ inputs
  setWeather(w: WeatherState) {
    this.state = w;
    this.ground = { ...w.ground };
    this.groundAt = w.at;
  }
  private groundAt = 0;

  setRoom(shape: RoomShape, layout: RoomLayout, items: THREE.Object3D[]) {
    this.shape = shape;
    this.outdoor = !!shape.outdoor;
    this.group.visible = this.outdoor;
    this.scene.fog = this.outdoor ? this.fog : null;
    // Cloud shade covers the diorama (with its rim), not the empty space around it.
    const sw = shape.width + 1.2, sd = shape.depth + 1.2;
    this.top = topFor(shape);
    this.shade.scale.set(sw, sd, 1);
    this.shade.position.set(shape.width / 2, 0.03, shape.depth / 2);
    this.shadeTex.repeat.set(sw / 9, sd / 9);
    this.lastSky = '';
    if (!this.outdoor) { this.sky.style.background = ''; this.flashes = []; }
    this.setLayout(layout, items);
    // Fresh drops at random heights, so the room doesn't open on a sheet of rain.
    this.rainActive = 0; this.snowActive = 0; this.leafActive = 0;
    this.puffAge.fill(Infinity); this.puffPos.fill(-50);
    // Footprints and breath belong to the room they were made in.
    this.printAge.fill(Infinity);
    this.tmp.makeScale(0, 0, 0);
    for (let i = 0; i < this.printAge.length; i++) this.prints.setMatrixAt(i, this.tmp);
    this.prints.instanceMatrix.needsUpdate = true;
    for (const b of this.breath) { b.age = Infinity; b.sprite.visible = false; }
    (this.puff.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  setLayout(layout: RoomLayout, items: THREE.Object3D[]) {
    if (!this.shape || !this.outdoor) return;
    this.covered = coveredTiles(this.shape, layout);
    for (const g of items) weatherproof(g);
    this.placePuddles();
    this.updateCoverMap();
  }

  private updateCoverMap() {
    const { width: w, depth: d } = this.shape!;
    const data = new Uint8Array(w * d * 4);
    for (const key of this.covered) {
      const [x, z] = key.split(',').map(Number);
      data[(z * w + x) * 4] = 255;
    }
    const tex = new THREE.DataTexture(data, w, d);
    tex.magFilter = THREE.LinearFilter; // soft edges at the rim of a canopy
    tex.needsUpdate = true;
    U.uCover.value.dispose();
    U.uCover.value = tex;
    U.uCoverSize.value.set(w, d);
  }

  /** A little splash ring at (x, z), such as a dancer's feet in the rain. */
  splashAt(x: number, z: number) { if (this.outdoor) this.addSplash(x, z); }

  /** A puff of snowflakes thrown up from `at` (a wave in the snow). */
  puffAt(at: THREE.Vector3) {
    const n = this.puffAge.length;
    if (!this.outdoor || !n) return;
    for (let k = 0; k < Math.min(PUFF_FLAKES, n); k++) {
      const i = this.puffNext = (this.puffNext + 1) % n, o = i * 3;
      const a = Math.random() * Math.PI * 2, out = 0.7 + Math.random() * 0.8;
      this.puffPos[o] = at.x; this.puffPos[o + 1] = at.y; this.puffPos[o + 2] = at.z;
      this.puffVel[o] = Math.cos(a) * out; this.puffVel[o + 1] = 1.3 + Math.random() * 1.1; this.puffVel[o + 2] = Math.sin(a) * out;
      this.puffAge[i] = 0;
    }
  }

  // ------------------------------------------------------------ footprints and breath
  private buildWinterBits(max: { prints: number; breath: number }) {
    const foot = new THREE.CircleGeometry(0.5, 12);
    foot.rotateX(-Math.PI / 2);
    foot.scale(0.075, 1, 0.13);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false });
    this.prints = new THREE.InstancedMesh(foot, mat, Math.max(1, max.prints));
    this.prints.count = max.prints;
    this.prints.frustumCulled = false;
    this.prints.renderOrder = 2;
    this.prints.userData.noPick = true;
    this.printAge = new Float32Array(max.prints).fill(Infinity);
    this.tmp.makeScale(0, 0, 0);
    for (let i = 0; i < max.prints; i++) { this.prints.setMatrixAt(i, this.tmp); this.prints.setColorAt(i, PRINT_SNOW); }
    this.printNext = 0;
    this.breath = Array.from({ length: max.breath }, () => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: '#f4f8fc', transparent: true, opacity: 0, depthWrite: false }));
      sprite.visible = false;
      return { sprite, age: Infinity };
    });
    this.breathNext = 0;
  }

  /** Can feet leave a mark at (x, z)? Out in the open, on settled snow or a thick frost. */
  printable(x: number, z: number) {
    return this.outdoor && !this.isCovered(Math.floor(x), Math.floor(z)) && (this.ground.snow > 0.25 || this.ground.frost > 0.6);
  }

  /** A footprint at (x, z), facing `heading` (the avatar's rotation.y), on the left or
   *  right foot. Prints start as a shadowed dent and fill back in with snow. */
  footstep(x: number, z: number, heading: number, side: -1 | 1) {
    const n = this.printAge.length;
    if (!n || !this.printable(x, z)) return;
    const i = this.printNext = (this.printNext + 1) % n;
    this.printAge[i] = 0;
    // Feet sit a little either side of the walking line.
    const px = x + Math.cos(heading) * 0.07 * side, pz = z - Math.sin(heading) * 0.07 * side;
    this.tmp.makeRotationY(heading).setPosition(px, 0.02 + this.ground.snow * 0.01, pz);
    this.prints.setMatrixAt(i, this.tmp);
    this.prints.setColorAt(i, PRINT_DENT);
    this.prints.instanceMatrix.needsUpdate = true;
    if (this.prints.instanceColor) this.prints.instanceColor.needsUpdate = true;
  }

  /** A breath cloud from a mouth at `at`, drifting with the wind. */
  breathe(at: THREE.Vector3) {
    const n = this.breath.length;
    if (!n || !this.outdoor) return;
    const b = this.breath[this.breathNext = (this.breathNext + 1) % n];
    b.age = 0;
    b.sprite.position.copy(at);
    b.sprite.visible = true;
  }

  private updatePrints(dt: number, fx: WeatherFx) {
    const n = this.printAge.length;
    if (!n) return;
    // Falling snow fills prints in three times as fast; a thaw takes them away quickly.
    const melting = this.ground.snow < 0.2 && this.ground.frost < 0.4;
    const rate = (1 + fx.snow * 2) * (melting ? 6 : 1) / PRINT_LIFE;
    let dirty = false;
    for (let i = 0; i < n; i++) {
      if (this.printAge[i] === Infinity) continue;
      this.printAge[i] += dt * rate;
      const k = this.printAge[i];
      if (k >= 1) {
        this.printAge[i] = Infinity;
        this.tmp.makeScale(0, 0, 0);
        this.prints.setMatrixAt(i, this.tmp);
        this.prints.instanceMatrix.needsUpdate = true;
      } else this.prints.setColorAt(i, this.printCol.lerpColors(PRINT_DENT, PRINT_SNOW, k * k));
      dirty = true;
    }
    if (dirty && this.prints.instanceColor) this.prints.instanceColor.needsUpdate = true;
  }
  private printCol = new THREE.Color();

  private updateBreath(dt: number) {
    for (const b of this.breath) {
      if (b.age === Infinity) continue;
      b.age += dt / 1.6;
      if (b.age >= 1) { b.age = Infinity; b.sprite.visible = false; continue; }
      const s = 0.06 + b.age * 0.22;
      b.sprite.scale.set(s, s, s);
      b.sprite.position.y += dt * 0.12;
      b.sprite.position.x += WIND_DIR.x * U.uWind.value * dt * 0.4;
      b.sprite.position.z += WIND_DIR.y * U.uWind.value * dt * 0.4;
      (b.sprite.material as THREE.SpriteMaterial).opacity = 0.5 * Math.sin(Math.min(1, b.age) * Math.PI);
    }
  }

  /** Is (x, z) sheltered from rain and snow? Indoors, everywhere is. */
  isCovered(x: number, z: number) { return !this.outdoor || this.covered.has(`${x},${z}`); }
  get isOutdoor() { return this.outdoor; }
  /** The colour distant things fade into: the sky's lower colour (render/backdrop.ts). */
  get haze() { return this.fog.color; }

  /** A lightning strike happened at local time `at` (ms, performance clock). */
  strike(at: number) {
    if (!this.outdoor) return;
    // Never more than two flashes in a second.
    this.flashes.push({ t: at, peak: 1 });
    if (Math.random() < 0.5) this.flashes.push({ t: at + 260 + Math.random() * 200, peak: 0.45 });
  }

  // ------------------------------------------------------------ per frame
  update(dt: number, serverNow: number, perfNow: number, t: number) {
    if (settings.detail !== this.detail) { this.detail = settings.detail; this.buildParticles(); }
    const w = this.state;
    // The debug menu can show any weather on this screen; otherwise follow the forecast.
    const mix = weatherDebug.kind ? { [weatherDebug.kind]: 1 } : w ? weatherMix(w, serverNow) : { clear: 1 };
    this.mix = mix;
    const fx = this.fx = blendFx(mix);
    // Up high it's windier: more sway, more slant, more leaves, and a louder wind.
    if (this.outdoor) windAloft(fx, this.shape?.wind ?? 1);
    this.updateSeason(serverNow);
    this.look = dayLook(serverNow);

    // The ground keeps its own memory of the weather, indoors or out.
    // Cold follows this screen's season and daylight (so date and time previews agree), even
    // before any forecast has arrived.
    this.cold = weatherDebug.cold ?? coldness(seasonChill(seasonDay(serverNow), w?.hemisphere ?? 'north'), fx, this.look.day);
    if (w) {
      let gap = (serverNow - this.groundAt) / 1000;
      this.groundAt = serverNow;
      while (gap > 0) { const s = Math.min(gap, 5); this.ground = stepGround(this.ground, fx, s, this.cold); gap -= s; }
    }
    // The debug menu's "frost now", "freeze ponds" and so on.
    if (weatherDebug.ground) { this.ground = { ...this.ground, ...weatherDebug.ground }; weatherDebug.ground = null; }
    live.kind = (Object.entries(mix) as [WeatherKind, number][]).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
    live.cold = this.cold;
    live.ground = this.ground;
    live.season = this.seasonWeights;
    U.uTime.value = t;
    U.uWind.value = THREE.MathUtils.lerp(U.uWind.value, this.outdoor ? fx.wind : 0, Math.min(1, dt * 2));
    U.uWet.value = this.outdoor ? this.ground.wet : 0;
    U.uSnow.value = this.outdoor ? this.ground.snow : 0;
    U.uFrost.value = this.outdoor ? this.ground.frost : 0;
    // Windows show the sky and let the sun in, indoors as well as out.
    skyColours(mix, fx, this.look, this.skyTop, this.skyBottom);
    setWindowWeather(this.skyTop, this.skyBottom, fx, this.ground.snow, this.look, t, dt);

    // Lightning: a soft lift of the light, capped well below full white.
    this.flash = 0;
    this.flashes = this.flashes.filter((f) => perfNow - f.t < 600);
    for (const f of this.flashes) {
      const age = perfNow - f.t;
      if (age >= 0) this.flash += f.peak * Math.exp(-age / 70);
    }
    this.flash = Math.min(1, this.flash) * (reducedMotion() ? -0.5 : 1);

    this.light(fx, dt);
    if (!this.outdoor) { this.updateStage(perfNow); return; }
    this.updateSky(mix, serverNow, perfNow);
    this.fog.near = 48;
    this.fog.far = 60 + 220 * (1 - Math.min(1, fx.fog)) ** 2 + 16;

    // Drifting cloud shade: patchy when partly cloudy, gone under full overcast.
    const patchy = Math.max(0, 4 * fx.cloud * (1 - fx.cloud)) * (1 - fx.fog);
    const shadeMat = this.shade.material as THREE.MeshBasicMaterial;
    shadeMat.opacity = this.detail === 'off' ? 0 : 0.2 * patchy;
    const drift = dt * 0.012 * (0.3 + fx.wind) * (reducedMotion() ? 0.3 : 1);
    this.shadeTex.offset.x -= WIND_DIR.x * drift;
    this.shadeTex.offset.y += WIND_DIR.y * drift;

    this.puddleMat.opacity = 0.75 * THREE.MathUtils.smoothstep(this.ground.wet, 0.35, 1) * (1 - this.ground.snow);
    // Frozen puddles go pale and glassy (and don't dry while frozen: see stepGround).
    this.puddleMat.color.lerpColors(PUDDLE_WATER, PUDDLE_ICE, this.ground.ice);
    this.puddleMat.roughness = 0.08 + 0.17 * this.ground.ice;
    this.puddles.visible = this.puddleMat.opacity > 0.01 && this.detail !== 'off';

    this.updateRain(fx, dt);
    this.updateSplashes(dt);
    this.updateSnow(fx, dt, t);
    this.updateLeaves(fx, dt, t);
    // Leaves are drawn unlit, so they dim with the light; otherwise they glow like embers at night.
    if (this.leaves) (this.leaves.material as THREE.PointsMaterial).color.setScalar(THREE.MathUtils.lerp(0.32, 1, this.look.day));
    this.updatePuffs(dt, t);
    this.updatePrints(dt, fx);
    this.updateBreath(dt);
  }

  /** Puff flakes burst out, slow quickly, then drift down like the rest of the snow. */
  private updatePuffs(dt: number, t: number) {
    const p = this.puffPos, v = this.puffVel, n = this.puffAge.length;
    let live = false;
    const drag = Math.exp(-dt * 3);
    for (let i = 0; i < n; i++) {
      if (this.puffAge[i] === Infinity) continue;
      const o = i * 3;
      this.puffAge[i] += dt;
      v[o] *= drag; v[o + 2] *= drag;
      // Ease the climb into the same slow fall as snowflakes.
      v[o + 1] += (-0.6 - v[o + 1]) * Math.min(1, dt * 1.8);
      p[o] += (v[o] + Math.sin(t * 1.3 + i) * 0.15) * dt;
      p[o + 1] += v[o + 1] * dt;
      p[o + 2] += v[o + 2] * dt;
      if (p[o + 1] <= 0 || this.puffAge[i] > 3) { this.puffAge[i] = Infinity; p[o + 1] = -50; }
      live = true;
    }
    if (live) (this.puff.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  /** The real season, blended across a change: tint the foliage and grass, and repaint the
   *  drifting leaves when the season's colours change. Indoors, outdoor plants aren't drawn,
   *  so this only shows outside. */
  private updateSeason(serverNow: number) {
    if (serverNow < this.seasonCheck) return;
    this.seasonCheck = serverNow + 1000;
    const when = seasonDay(serverNow), hemisphere = this.state?.hemisphere ?? 'north';
    this.season = seasonLookAt(when, hemisphere);
    this.seasonWeights = seasonMix(when, hemisphere);
    const u = U as unknown as Record<string, { value: THREE.Color | number }>;
    const set = (name: string, tint: SeasonTint) => {
      (u[`${name}A`].value as THREE.Color).set(tint.a);
      (u[`${name}B`].value as THREE.Color).set(tint.b);
      u[`${name}K`].value = tint.amount;
    };
    set(FOLIAGE_UNIFORM.deciduous, this.season.deciduous);
    set(FOLIAGE_UNIFORM.evergreen, this.season.evergreen);
    set(FOLIAGE_UNIFORM.grass, this.season.grass);
    set(FOLIAGE_UNIFORM.crop, this.season.crop);
    const key = this.season.drift.colours.join();
    if (key !== this.driftKey && this.leaves) {
      this.driftKey = key;
      const cols = this.leaves.geometry.getAttribute('color') as THREE.BufferAttribute;
      const palette = this.season.drift.colours.map((c) => new THREE.Color(c));
      for (let i = 0; i < cols.count; i++) palette[i % palette.length].toArray(cols.array as Float32Array, i * 3);
      cols.needsUpdate = true;
    }
  }

  private light(fx: WeatherFx, dt: number) {
    const k = Math.min(1, dt * 3);
    const { day, gold } = this.look, night = 1 - day;
    const lerp = THREE.MathUtils.lerp;
    let hemi = 1.9, sun = 2.1, shadow = 1;
    const balance = lightBalance(this.outdoor ? 'outdoor' : 'room');
    const hemiCol = new THREE.Color(balance.sky);
    const groundCol = new THREE.Color(balance.ground);
    if (this.outdoor) {
      // After dark a violet fill and a dim moon keep everyone visible. Cloud softens the sun and
      // its shadows but never takes them away, so an overcast day still has its shading.
      hemi = 1.9 * (1 - 0.12 * fx.cloud) * lerp(0.5, 1, day) + this.flash * 0.38;
      sun = 2.1 * (1 - 0.55 * fx.cloud) * (1 - 0.5 * fx.fog) * lerp(0.3, 1, day);
      shadow = (1 - 0.5 * fx.cloud) * (1 - 0.7 * fx.fog) * lerp(0.55, 1, day);
      hemiCol.lerp(new THREE.Color('#dfe6f0'), fx.cloud * 0.8);
      hemiCol.lerp(NIGHT_DUSK.hemi, night * 0.85).lerp(GOLD.light, gold * 0.45 * (1 - fx.cloud * 0.6));
      groundCol.lerp(new THREE.Color('#eef2f6'), this.ground.snow * 0.7);
      groundCol.lerp(NIGHT_DUSK.ground, night * 0.7);
    } else {
      // Indoors the weather only shows as a dimmer sun through the windows. After dark that
      // fades to faint moonlight while the room's fill goes warm, as if the lights were on.
      sun = 2.1 * (1 - 0.25 * fx.cloud) * lerp(0.2, 1, day);
      hemi = 1.9 * lerp(0.75, 1, day);
      hemiCol.lerp(NIGHT.lamplit, night * 0.5);
    }
    hemi *= balance.hemi; sun *= balance.sun;
    this.hemi.intensity += (hemi - this.hemi.intensity) * (Math.abs(this.flash) > 0.01 ? 1 : k);
    this.sun.intensity += (sun - this.sun.intensity) * k;
    this.sun.shadow.intensity += (shadow - this.sun.shadow.intensity) * k;
    this.hemi.color.lerp(hemiCol, k);
    this.hemi.groundColor.lerp(groundCol, k);
    // Golden at dawn and dusk, silver-blue under the moon.
    const sunCol = new THREE.Color(balance.sunColor).lerp(GOLD.sun, gold * 0.7).lerp(this.outdoor ? NIGHT_DUSK.moon : NIGHT.moon, night);
    this.sun.color.lerp(sunCol, k);
  }

  /** Tint the stage behind the room by the hour. */
  private updateStage(perfNow: number) {
    if (perfNow < this.skyCheck) return;
    this.skyCheck = perfNow + 250;
    const css = indoorStage(this.look.day, this.look.gold);
    if (css !== this.lastSky) { this.sky.style.background = css; this.lastSky = css; }
  }

  private updateSky(mix: Partial<Record<WeatherKind, number>>, serverNow: number, perfNow: number) {
    if (perfNow < this.skyCheck && Math.abs(this.flash) < 0.01) return;
    this.skyCheck = perfNow + 120;
    const top = new THREE.Color(0, 0, 0), bottom = new THREE.Color(0, 0, 0);
    for (const [k, wgt] of Object.entries(mix) as [WeatherKind, number][]) {
      top.add(new THREE.Color(SKY[k][0]).multiplyScalar(wgt));
      bottom.add(new THREE.Color(SKY[k][1]).multiplyScalar(wgt));
    }
    const white = new THREE.Color('#ffffff');
    if (this.flash > 0) { top.lerp(white, this.flash * 0.18); bottom.lerp(white, this.flash * 0.18); }
    if (this.flash < 0) { top.multiplyScalar(1 + this.flash * 0.15); bottom.multiplyScalar(1 + this.flash * 0.15); }
    // Night and twilight sit over the weather's own colours.
    const { day, gold } = this.look, night = 1 - day, clear = Math.max(0, 1 - this.fx.cloud * 0.6 - this.fx.fog);
    top.lerp(NIGHT.skyTop.clone().lerp(NIGHT.overcastTop, this.fx.cloud * 0.7), night);
    bottom.lerp(NIGHT.skyBottom.clone().lerp(NIGHT.overcastBottom, this.fx.cloud * 0.7), night);
    top.lerp(GOLD.top, gold * 0.35 * clear);
    bottom.lerp(GOLD.bottom, gold * 0.55 * clear);
    plumGrade(top, bottom, night);
    this.fog.color.copy(bottom);
    // Rainbow: fades in over a minute after rain, out over the last minute.
    const w = this.state;
    let rb = 0;
    if (w?.rainbowUntil && serverNow < w.rainbowUntil) rb = Math.min(1, (serverNow - w.since) / 60000, (w.rainbowUntil - serverNow) / 60000);
    this.rainbow = Math.max(0, rb) * day;
    const a = (n: number) => (0.22 * this.rainbow * n).toFixed(3);
    const bands = this.rainbow > 0.01
      // A wide arc whose ends cross the open sky above the two facades.
      ? `radial-gradient(circle at 50% 90%, transparent 79%, rgba(235,120,120,${a(1)}) 80%, rgba(245,190,110,${a(1)}) 81.5%, rgba(240,230,130,${a(1)}) 83%, rgba(140,210,140,${a(1)}) 84.5%, rgba(120,170,230,${a(1)}) 86%, rgba(170,140,220,${a(0.8)}) 87.5%, transparent 89%), `
      : '';
    const stars = starLayers(night * night * Math.max(0, 1 - this.fx.cloud * 1.2 - this.fx.fog));
    const css = `${bands}${stars}linear-gradient(180deg, #${top.getHexString()} 0%, #${bottom.getHexString()} 85%)`;
    if (css !== this.lastSky) { this.sky.style.background = css; this.lastSky = css; }
  }

  // ------------------------------------------------------------ particles

  /** A random landing spot in the open (not under a canopy), or null after a few tries. */
  private openSpot(): [number, number] | null {
    const s = this.shape!;
    for (let i = 0; i < 6; i++) {
      const x = Math.random() * s.width, z = Math.random() * s.depth;
      if (!this.covered.has(`${Math.floor(x)},${Math.floor(z)}`)) return [x, z];
    }
    return null;
  }

  private spawnDrop(i: number, fx: WeatherFx, fresh: boolean) {
    const p = this.rainPos, o = i * 6;
    const speed = this.rainSpeed[i] = (fx.rain < 0.5 ? 6 : 9) + Math.random() * 3;
    const spot = this.openSpot();
    // No open spot this time: park it below the floor as a zero-length streak, so nothing draws.
    if (!spot) { p[o + 1] = p[o + 4] = -50; p[o + 3] = p[o]; p[o + 5] = p[o + 2]; return; }
    const y = fresh ? Math.random() * this.top : this.top + Math.random() * 1.5;
    const fall = y / speed, sl = rainSlant(fx) * speed;
    p[o] = spot[0] - WIND_DIR.x * sl * fall; p[o + 1] = y; p[o + 2] = spot[1] - WIND_DIR.y * sl * fall;
    // Start as a point; the tail grows from the next frame, never from where it was parked.
    p[o + 3] = p[o]; p[o + 4] = p[o + 1]; p[o + 5] = p[o + 2];
  }

  private updateRain(fx: WeatherFx, dt: number) {
    const want = Math.round(this.rainBase * fallScale(this.shape!) * Math.min(1, fx.rain));
    for (let i = this.rainActive; i < want; i++) this.spawnDrop(i, fx, true);
    this.rainActive = want;
    this.rain.geometry.setDrawRange(0, want * 2);
    if (!want) return;
    const p = this.rainPos, sl = rainSlant(fx);
    const len = 0.22 + 0.28 * Math.min(1, fx.rain);
    for (let i = 0; i < want; i++) {
      const o = i * 6, v = this.rainSpeed[i];
      if (p[o + 1] < -10) { if (Math.random() < 0.05) this.spawnDrop(i, fx, false); continue; }
      p[o] += WIND_DIR.x * sl * v * dt;
      p[o + 1] -= v * dt;
      p[o + 2] += WIND_DIR.y * sl * v * dt;
      if (p[o + 1] <= 0) {
        if (Math.random() < 0.35) this.addSplash(p[o], p[o + 2]);
        this.spawnDrop(i, fx, false);
        if (p[o + 1] < -10) continue; // parked under cover: leave it a zero-length streak
      }
      // The streak's tail trails back up along its direction of travel.
      p[o + 3] = p[o] - WIND_DIR.x * sl * len; p[o + 4] = p[o + 1] + len; p[o + 5] = p[o + 2] - WIND_DIR.y * sl * len;
    }
    (this.rain.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private addSplash(x: number, z: number) {
    const n = this.splashLife.length;
    if (!n || !this.shape || x < 0 || z < 0 || x >= this.shape.width || z >= this.shape.depth) return;
    const i = this.splashNext = (this.splashNext + 1) % n;
    this.splashLife[i] = 0;
    this.splashXZ[i * 2] = x; this.splashXZ[i * 2 + 1] = z;
  }

  private updateSplashes(dt: number) {
    let dirty = false;
    for (let i = 0; i < this.splashLife.length; i++) {
      if (this.splashLife[i] >= 1) continue;
      this.splashLife[i] = Math.min(1, this.splashLife[i] + dt / 0.35);
      const life = this.splashLife[i];
      const s = life >= 1 ? 0 : 0.04 + life * 0.14;
      this.tmp.makeScale(s, 1, s).setPosition(this.splashXZ[i * 2], 0.025, this.splashXZ[i * 2 + 1]);
      this.splash.setMatrixAt(i, this.tmp);
      dirty = true;
    }
    if (dirty) this.splash.instanceMatrix.needsUpdate = true;
  }

  private updateSnow(fx: WeatherFx, dt: number, t: number) {
    const s = this.shape!;
    const want = Math.round(this.snowBase * fallScale(s) * Math.min(1, fx.snow));
    const p = this.snowPos;
    for (let i = this.snowActive; i < want; i++) {
      p[i * 3] = Math.random() * s.width; p[i * 3 + 1] = Math.random() * this.top; p[i * 3 + 2] = Math.random() * s.depth;
    }
    this.snowActive = want;
    this.snow.geometry.setDrawRange(0, want);
    if (!want) return;
    const drift = 0.2 + fx.wind * 0.8;
    for (let i = 0; i < want; i++) {
      const o = i * 3, ph = this.snowPhase[i];
      p[o + 1] -= (0.55 + (ph % 1) * 0.35) * dt;
      p[o] += (WIND_DIR.x * drift + Math.sin(t * 1.3 + ph) * 0.25) * dt;
      p[o + 2] += (WIND_DIR.y * drift + Math.cos(t * 1.1 + ph) * 0.2) * dt;
      if (p[o + 1] <= 0 || p[o] > s.width + 1 || p[o + 2] > s.depth + 1) {
        p[o] = Math.random() * s.width - 1; p[o + 1] = this.top + Math.random(); p[o + 2] = Math.random() * s.depth - 1;
      }
    }
    (this.snow.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private updateLeaves(fx: WeatherFx, dt: number, t: number) {
    const max = this.leafPos.length / 3, s = this.shape!;
    // Wind blows leaves about; the season adds petals in spring and falling leaves in autumn.
    const want = Math.round(max * Math.min(1, fx.leaves + this.season.drift.amount));
    const p = this.leafPos;
    for (let i = this.leafActive; i < want; i++) {
      p[i * 3] = Math.random() * s.width; p[i * 3 + 1] = 0.3 + Math.random() * 2; p[i * 3 + 2] = Math.random() * s.depth;
    }
    this.leafActive = want;
    this.leaves.geometry.setDrawRange(0, want);
    if (!want) return;
    for (let i = 0; i < want; i++) {
      const o = i * 3, v = 1.2 + (i % 5) * 0.35;
      p[o] += WIND_DIR.x * v * dt;
      p[o + 2] += WIND_DIR.y * v * dt + Math.sin(t * 2 + i) * 0.4 * dt;
      p[o + 1] = Math.max(0.1, p[o + 1] + Math.sin(t * 3 + i * 1.7) * 0.6 * dt);
      if (p[o] > s.width + 1 || p[o + 2] > s.depth + 1) { p[o] = -1; p[o + 1] = 0.3 + Math.random() * 2; p[o + 2] = Math.random() * s.depth; }
    }
    (this.leaves.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  /** Puddles on a share of the open ground (each kind's `puddles` rate in shared/ground.ts:
   *  more on a dirt path than on flagstones), the same spots every time. */
  private placePuddles() {
    this.puddles.clear();
    const s = this.shape!;
    if (!s.ground) return;
    for (let z = 0; z < s.depth; z++) for (let x = 0; x < s.width; x++) {
      const rate = groundAtTile(s, x, z)?.puddles ?? 0;
      if (!rate || !isFloorTile(s, x, z) || this.covered.has(`${x},${z}`)) continue;
      const h = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
      if (h > rate) continue;
      // Nudged off-centre by the same hash, a little at most.
      const m = new THREE.Mesh(this.puddleGeometry, this.puddleMat);
      m.position.set(x + 0.5 + (h / rate - 0.5) * 0.4, 0.014, z + 0.5);
      m.rotation.y = h * 31;
      m.renderOrder = 1;
      m.receiveShadow = true;
      m.userData.noPick = true;
      this.puddles.add(m);
    }
  }
}
