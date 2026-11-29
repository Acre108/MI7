// Air doodads on screen: butterflies, bees, dragonflies, moths and fireflies. Which kinds
// exist, when they're out and where they live comes from shared/airDoodads.ts; this file
// only gives each kind its wings, body and flight. They're local scenery: nothing is
// saved or sent, and each flies a small loop over its own patch, so it never wanders
// through a roof or onto an indoor floor.

import * as THREE from 'three';
import { AIR_DOODADS, airPresence, type AirKind } from '../../../shared/airDoodads';
import { FURNITURE } from '../../../shared/catalogue';
import { groundAtTile } from '../../../shared/ground';
import { cells, coveredTiles } from '../../../shared/placement';
import type { RoomLayout, RoomShape } from '../../../shared/types';
import type { Season, WeatherFx } from '../../../shared/weather';
import { glowTexture } from './textures';

type Tile = [number, number];
/** Each patch of growing ground gets one day flyer and one night flyer, taking turns
 *  through these; each patch of water gets a dragonfly. */
const DAY_FLYERS: AirKind[] = ['butterfly', 'bee', 'butterfly'];
const NIGHT_FLYERS: AirKind[] = ['moth', 'firefly', 'firefly'];
const PIGMENTS: Partial<Record<AirKind, string[]>> = {
  butterfly: ['#eea641', '#e8bb5d', '#d88786'],
  moth: ['#c9b89a', '#b8a88c'],
  robin: ['#8a6a4c'],
  flock: ['#6a5c63'],
};

interface Flyer {
  kind: AirKind;
  root: THREE.Group;
  wings: [THREE.Mesh, THREE.Mesh];
  glow?: THREE.Mesh;
  tiles: Tile[];
  anchor?: Tile;
  phase: number;
  presence: number;
}

/** Wing outlines: butterflies and moths share a broad shape, bees and fireflies a small
 *  round one, dragonflies a long double wing. */
const SHAPE: Record<AirKind, 'broad' | 'round' | 'long' | 'swept'> = { butterfly: 'broad', moth: 'broad', bee: 'round', firefly: 'round', dragonfly: 'long', robin: 'round', flock: 'swept' };

/** Paint one wing and mirror it at the hinge. Each silhouette reads from above
 * and from either side as the wing opens and closes. */
function wingTexture(kind: AirKind, pigment: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  const shape = SHAPE[kind];
  ctx.fillStyle = pigment;
  ctx.beginPath();
  ctx.moveTo(3, 47);
  if (shape === 'broad') {
    ctx.bezierCurveTo(20, 13, 66, 1, 89, 17);
    ctx.bezierCurveTo(99, 30, 86, 46, 72, 51);
    ctx.bezierCurveTo(85, 54, 83, 78, 60, 85);
    ctx.bezierCurveTo(35, 93, 16, 69, 3, 54);
  } else if (shape === 'round') {
    ctx.bezierCurveTo(30, 11, 84, 11, 91, 35);
    ctx.bezierCurveTo(95, 57, 43, 69, 3, 54);
  } else if (shape === 'swept') {
    // A bird's wing: one long, tapering curve, so a flock reads as birds and not insects.
    ctx.bezierCurveTo(28, 30, 62, 28, 94, 40);
    ctx.bezierCurveTo(70, 50, 36, 58, 3, 54);
  } else {
    ctx.bezierCurveTo(22, 27, 75, 9, 92, 17);
    ctx.bezierCurveTo(99, 28, 61, 40, 30, 46);
    ctx.bezierCurveTo(59, 46, 88, 52, 87, 64);
    ctx.bezierCurveTo(77, 83, 28, 62, 3, 54);
  }
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = shape === 'broad' ? 6 : 3;
  ctx.strokeStyle = kind === 'butterfly' ? '#784638' : kind === 'moth' ? '#7d6d58' : kind === 'robin' ? '#5e4430' : kind === 'flock' ? '#4f4349' : '#a0b7ad';
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,247,210,0.38)';
  ctx.lineCap = 'round';
  ctx.lineWidth = shape === 'broad' ? 7 : 4;
  for (const [x, y] of [[70, 23], [68, 38], [60, 68]]) {
    ctx.beginPath(); ctx.moveTo(12, 50); ctx.quadraticCurveTo(x / 2, y + 6, x, y); ctx.stroke();
  }
  ctx.restore();
  if (shape === 'broad') {
    // Butterflies have dark spots; moths have soft eye-spots.
    ctx.fillStyle = kind === 'moth' ? '#8a7860' : '#643f3d';
    for (const [x, y] of kind === 'moth' ? [[70, 30], [62, 68]] : [[79, 24], [72, 38], [65, 65], [54, 74]]) {
      ctx.beginPath(); ctx.ellipse(x, y, kind === 'moth' ? 6 : 4, kind === 'moth' ? 5 : 3, -0.4, 0, 2 * Math.PI); ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function bodyGeometry(kind: AirKind) {
  const geometry = new THREE.SphereGeometry(1, 10, 8);
  const [w, h, d] = { bee: [0.041, 0.035, 0.065], dragonfly: [0.015, 0.014, 0.107], firefly: [0.018, 0.016, 0.05], moth: [0.02, 0.018, 0.06], butterfly: [0.015, 0.014, 0.065], robin: [0.055, 0.055, 0.075], flock: [0.05, 0.042, 0.11] }[kind];
  geometry.scale(w, h, d);
  const positions = geometry.getAttribute('position');
  const colors: number[] = [];
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const z = positions.getZ(i);
    // A robin is brown with a red breast (the front, lower half); flocking birds are dark.
    const y = positions.getY(i);
    color.set(kind === 'robin' ? (z > 0.012 && y < 0.03 ? '#d9643a' : '#7a5a40') : kind === 'flock' ? '#5a4d54'
      : kind === 'bee' && Math.sin(z * 153) > 0.06 ? '#d6a33e' : kind === 'dragonfly' ? '#3d8990' : kind === 'moth' ? '#8f7d63' : '#443128');
    color.toArray(colors, colors.length);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

const WING_SIZE: Record<AirKind, [number, number]> = { butterfly: [0.205, 0.23], moth: [0.17, 0.19], bee: [0.092, 0.11], firefly: [0.07, 0.085], dragonfly: [0.16, 0.16], robin: [0.12, 0.12], flock: [0.34, 0.2] };

export class AirDoodads {
  readonly group = new THREE.Group();
  private readonly flyers: Flyer[] = [];
  private readonly resources: { dispose(): void }[] = [];
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly shape: RoomShape;
  private time = 0;

  constructor(shape: RoomShape) {
    this.shape = shape;
    this.group.name = 'air-doodads';
    // Patches of 6×6 tiles of each habitat; every patch gets its flyers.
    const patches = { grows: new Map<string, Tile[]>(), water: new Map<string, Tile[]>() };
    for (let z = 0; z < shape.depth; z++) for (let x = 0; x < shape.width; x++) {
      const ground = groundAtTile(shape, x, z);
      const habitat = ground?.water ? 'water' : ground?.grows ? 'grows' : null;
      if (!habitat) continue;
      const key = `${Math.floor(x / 6)},${Math.floor(z / 6)}`;
      const map = patches[habitat];
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push([x, z]);
    }
    const bodyMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    const glowMaterial = new THREE.MeshBasicMaterial({ color: '#f4f28c', transparent: true, opacity: 0.95, depthWrite: false });
    const glowGeometry = new THREE.SphereGeometry(0.03, 10, 8);
    const haloMaterial = new THREE.SpriteMaterial({ map: glowTexture(), color: '#e8f27a', transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending });
    this.resources.push(bodyMaterial, glowMaterial, glowGeometry, haloMaterial);
    const bodies = new Map<AirKind, THREE.BufferGeometry>();
    const wingModels = new Map<string, { geometry: THREE.PlaneGeometry; material: THREE.MeshStandardMaterial }>();
    const add = (kind: AirKind, tiles: Tile[]) => {
      const index = this.flyers.length;
      const pigments = PIGMENTS[kind];
      const pigment = pigments ? pigments[index % pigments.length] : '#e5eee7';
      let body = bodies.get(kind);
      if (!body) { body = bodyGeometry(kind); bodies.set(kind, body); this.resources.push(body); }
      let wing = wingModels.get(pigment + kind);
      if (!wing) {
        const [span, length] = WING_SIZE[kind];
        const texture = wingTexture(kind, pigment);
        const geometry = new THREE.PlaneGeometry(span, length).rotateX(-Math.PI / 2).translate(span / 2, 0, 0);
        const material = new THREE.MeshStandardMaterial({ map: texture, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.88 });
        wing = { geometry, material };
        wingModels.set(pigment + kind, wing);
        this.resources.push(geometry, material, texture);
      }
      const root = new THREE.Group();
      root.name = kind;
      const left = new THREE.Mesh(wing.geometry, wing.material);
      const right = new THREE.Mesh(wing.geometry, wing.material);
      left.scale.x = -1;
      left.position.y = right.position.y = 0.012;
      root.add(left, right, new THREE.Mesh(body, bodyMaterial));
      let glow: THREE.Mesh | undefined;
      if (kind === 'firefly') {
        // A lit tail with a soft halo, so fireflies show as green-gold sparks after dark.
        glow = new THREE.Mesh(glowGeometry, glowMaterial);
        glow.position.z = -0.04;
        const halo = new THREE.Sprite(haloMaterial);
        halo.scale.setScalar(0.32); // world units: a soft spark about a third of a tile across
        glow.add(halo);
        root.add(glow);
      }
      root.visible = false;
      this.group.add(root);
      this.flyers.push({ kind, root, wings: [left, right], glow, tiles, phase: index * 2.399, presence: 0 });
    };
    let i = 0;
    for (const tiles of patches.grows.values()) {
      add(DAY_FLYERS[i % DAY_FLYERS.length], tiles);
      add(NIGHT_FLYERS[i % NIGHT_FLYERS.length], tiles);
      // Robins on every other patch: the winter's company.
      if (i % 2 === 0) add('robin', tiles);
      i++;
    }
    for (const tiles of patches.water.values()) add('dragonfly', tiles);
    // One flock per outdoor room, crossing the sky now and then: five birds in a V.
    const birds: [THREE.Mesh, THREE.Mesh][] = [];
    const flockRoot = new THREE.Group();
    flockRoot.name = 'flock';
    for (let b = 0; b < 5; b++) {
      add('flock', []);
      const bird = this.flyers.pop()!;
      const side = b === 0 ? 0 : (b % 2 ? 1 : -1) * Math.ceil(b / 2);
      bird.root.position.set(side * 0.75, Math.abs(side) * 0.06, -Math.abs(side) * 0.8);
      bird.root.visible = true;
      this.group.remove(bird.root);
      flockRoot.add(bird.root);
      birds.push(bird.wings);
    }
    flockRoot.visible = false;
    this.group.add(flockRoot);
    this.flock = { root: flockRoot, birds, presence: 0 };
  }

  private flock!: { root: THREE.Group; birds: [THREE.Mesh, THREE.Mesh][]; presence: number };
  /** Seconds between flocks passing over, and how long one takes to cross. */
  private static readonly FLOCK_EVERY = 45;
  private static readonly FLOCK_CROSSING = 12;

  /** The flock flies right across the room, high up, corner to corner, coming from a
   *  different side each time, flapping and gliding in a loose V. */
  private updateFlock(about: number, reduce: boolean) {
    const f = this.flock, t = this.time;
    const pass = Math.floor(t / AirDoodads.FLOCK_EVERY);
    const u = (t % AirDoodads.FLOCK_EVERY) / AirDoodads.FLOCK_CROSSING;
    // Each pass is a fresh chance, so a quiet season only sometimes sends one over.
    const lucky = ((Math.sin(pass * 12.9898) * 43758.5453) % 1 + 1) % 1 < about;
    f.root.visible = !reduce && lucky && u < 1 && about > 0.05;
    if (!f.root.visible) return;
    const { width: w, depth: d } = this.shape;
    const corners: [number, number][] = [[-4, -4], [w + 4, -4], [w + 4, d + 4], [-4, d + 4]];
    const from = corners[pass % 4], to = corners[(pass + 2) % 4];
    const x = from[0] + (to[0] - from[0]) * u, z = from[1] + (to[1] - from[1]) * u;
    f.root.position.set(x, AIR_DOODADS.flock.height + Math.sin(u * Math.PI) * 0.6, z);
    f.root.rotation.y = Math.atan2(to[0] - from[0], to[1] - from[1]);
    // Flap a few beats, then glide.
    f.birds.forEach(([l, r], b) => {
      const flap = (t * 7 + b) % 6 < 3 ? 0.5 * Math.sin(t * 11 + b) : 0.08;
      l.rotation.z = -flap; r.rotation.z = flap;
    });
  }

  setLayout(layout: RoomLayout) {
    const covered = coveredTiles(this.shape, layout);
    for (const item of layout.items) {
      const def = FURNITURE[item.def];
      if (!def || item.parent) continue;
      for (const [x, z] of cells(def, item.x, item.z, item.rot)) covered.add(`${x},${z}`);
    }
    this.flyers.forEach((flyer, i) => {
      if (flyer.anchor && !covered.has(flyer.anchor.join(','))) return;
      const open = flyer.tiles.filter(([x, z]) => !covered.has(`${x},${z}`));
      flyer.anchor = open.length ? open[(i * 7 + 3) % open.length] : undefined;
      if (!flyer.anchor) flyer.root.visible = false;
    });
  }

  /** `season` is the real season's blend (shared/seasons.ts `seasonMix`). */
  update(dt: number, day: number, weather: WeatherFx, snow: number, season: Partial<Record<Season, number>>) {
    const reduce = this.reducedMotion.matches;
    if (!reduce) this.time += dt;
    // Rain keeps everything in; snow (falling or settled) keeps all but the hardy in.
    const wet = { rain: weather.rain, snow: Math.max(weather.snow, snow) };
    this.updateFlock(airPresence('flock', season, day, wet), reduce);
    const presence = new Map<AirKind, number>();
    for (const flyer of this.flyers) {
      if (!flyer.anchor) continue;
      const def = AIR_DOODADS[flyer.kind];
      let about = presence.get(flyer.kind);
      if (about === undefined) { about = airPresence(flyer.kind, season, day, wet); presence.set(flyer.kind, about); }
      // Each flyer has its own threshold, so a kind thins out gradually rather than all at once.
      const threshold = 0.23 + 0.26 * (0.5 + 0.5 * Math.sin(flyer.phase));
      const target = THREE.MathUtils.smoothstep(about, threshold, threshold + 0.28);
      flyer.presence = THREE.MathUtils.lerp(flyer.presence, target, 1 - Math.exp(-dt * 3));
      const root = flyer.root;
      root.visible = flyer.presence > 0.04;
      if (!root.visible) continue;
      root.scale.setScalar(flyer.presence);
      const t = this.time, phase = flyer.phase;
      const broad = SHAPE[flyer.kind] === 'broad';
      // Fireflies drift slowly; robins flit; bees and dragonflies dart; butterflies and moths flutter.
      const pace = flyer.kind === 'firefly' ? 0.45 : flyer.kind === 'robin' ? 0.9 : broad ? 1.15 : 1.8;
      const drift = t * pace + phase;
      const [x, z] = flyer.anchor;
      const breeze = reduce ? 0 : Math.sin(t * 1.3 + phase) * weather.wind * 0.075;
      const reach = flyer.kind === 'firefly' || flyer.kind === 'robin' ? 0.4 : 0.29;
      root.position.set(x + 0.5 + Math.cos(drift) * reach + breeze,
        def.height + Math.sin(drift * 2.1 + phase) * 0.13,
        z + 0.5 + Math.sin(drift) * reach * 0.93);
      root.rotation.y = Math.PI - drift;
      const flap = reduce ? 0.22 : broad ? 0.52 + 0.61 * Math.sin(t * (flyer.kind === 'moth' ? 14 : 18) + phase) : 0.13 + 0.26 * Math.sin(t * 29 + phase);
      flyer.wings[0].rotation.z = -flap;
      flyer.wings[1].rotation.z = flap;
      if (flyer.glow) flyer.glow.scale.setScalar(reduce ? 1 : 0.7 + 0.5 * Math.max(0, Math.sin(t * 2.3 + phase * 3)));
    }
  }

  dispose() {
    for (const resource of this.resources) resource.dispose();
  }
}
