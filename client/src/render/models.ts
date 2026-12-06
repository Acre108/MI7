// Turns catalogue part lists into three.js groups. Geometries and materials are
// cached and shared, which keeps draw setup cheap on modest laptops.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FINISHES } from '../../../shared/finishes';
import { FURNITURE } from '../../../shared/catalogue';
import type { FurnitureDef, Part } from '../../../shared/types';
import type { WindowView } from '../../../shared/windows';
import { lowPolyGeometry } from './lowpoly';
import { boubaCurves, lowPoly, paletteTone, styleKey, styleRadius, tone } from './style';
import { duskParts } from '../../../shared/palette';
import { blobTexture, glowTexture, partTexture } from './textures';
import { addWindowLight, buildWindowPane } from './windows';

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.Material>();
const DEG = Math.PI / 180;
export const SMALL_SCALE = 1.3;

function roundedCylinder(rb: number, rt: number, h: number, bevel: number, seg: number): THREE.BufferGeometry {
  const b = Math.min(bevel, rb * 0.5, rt * 0.5, h * 0.45);
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    for (let i = 0; i <= 4; i++) {
      const a = a0 + ((a1 - a0) * i) / 4;
      pts.push(new THREE.Vector2(cx + Math.cos(a) * b, cy + Math.sin(a) * b));
    }
  };
  if (b > 0.001) {
    arc(rb - b, b, -Math.PI / 2, 0);
    arc(rt - b, h - b, 0, Math.PI / 2);
  } else {
    pts.push(new THREE.Vector2(rb, 0), new THREE.Vector2(rt, h));
  }
  pts.push(new THREE.Vector2(0, h));
  const g = new THREE.LatheGeometry(pts, seg);
  g.translate(0, -h / 2, 0);
  g.computeVertexNormals();
  return g;
}

/** Geometry for a part, built at its real size where bevels matter, unit size otherwise.
 *  Natural parts (leaves, bark, flowers) stay rounded in the low-poly style too. */
function geometryFor(p: Part): { geo: THREE.BufferGeometry; scale: THREE.Vector3 } {
  if (lowPoly() && p.role !== 'natural') return lowPolyGeometry(p, geoCache);
  const [w, h, d] = p.size;
  const seg = p.seg ?? 0;
  const radiusFor = (radius: number) => p.role === 'natural' ? radius : styleRadius(radius);
  switch (p.s) {
    case 'gable': {
      let geo = geoCache.get('gable');
      if (!geo) {
        const triangle = new THREE.Shape();
        triangle.moveTo(-0.5, -0.5); triangle.lineTo(0.5, -0.5); triangle.lineTo(0, 0.5); triangle.closePath();
        geo = new THREE.ExtrudeGeometry(triangle, { depth: 1, bevelEnabled: false });
        geo.translate(0, 0, -0.5);
        geoCache.set('gable', geo);
      }
      return { geo, scale: new THREE.Vector3(w, h, d) };
    }
    case 'box': {
      if (p.r === 0) {
        let geo = geoCache.get('box');
        if (!geo) { geo = new THREE.BoxGeometry(); geoCache.set('box', geo); }
        return { geo, scale: new THREE.Vector3(w, h, d) };
      }
      const r = Math.max(0.001, Math.min(radiusFor(p.r ?? 0.06), Math.min(w, h, d) / 2 - 0.001));
      const segments = boubaCurves() && p.role !== 'natural' ? 4 : 2;
      const key = `box|${w}|${h}|${d}|${r}|${segments}`;
      let geo = geoCache.get(key);
      if (!geo) { geo = new RoundedBoxGeometry(w, h, d, segments, r); geoCache.set(key, geo); }
      return { geo, scale: new THREE.Vector3(1, 1, 1) };
    }
    case 'cyl': {
      const taper = p.taper ?? 1;
      const rim = radiusFor(p.r ?? 0.03);
      const key = `cyl|${w}|${h}|${taper}|${rim}|${seg}`;
      let geo = geoCache.get(key);
      if (!geo) { geo = roundedCylinder(w / 2, (w / 2) * taper, h, rim, seg || 22); geoCache.set(key, geo); }
      return { geo, scale: new THREE.Vector3(1, 1, d / w) };
    }
    case 'sphere': {
      const key = `sph|${seg}`;
      let geo = geoCache.get(key);
      if (!geo) { geo = new THREE.SphereGeometry(0.5, seg || 20, Math.max(8, Math.round((seg || 20) * 0.7))); geoCache.set(key, geo); }
      return { geo, scale: new THREE.Vector3(w, h, d) };
    }
    case 'cone': {
      const key = `cone|${seg}`;
      let geo = geoCache.get(key);
      if (!geo) { geo = new THREE.ConeGeometry(0.5, 1, seg || 20); geoCache.set(key, geo); }
      return { geo, scale: new THREE.Vector3(w, h, d) };
    }
    case 'torus': {
      const tube = h / 2;
      const R = w / 2 - tube;
      const key = `tor|${R}|${tube}|${seg}`;
      let geo = geoCache.get(key);
      if (!geo) { geo = new THREE.TorusGeometry(R, tube, 10, seg || 24); geo.rotateX(-Math.PI / 2); geoCache.set(key, geo); }
      return { geo, scale: new THREE.Vector3(1, 1, d / w) };
    }
    case 'capsule': {
      const key = `cap|${seg}`;
      let geo = geoCache.get(key);
      if (!geo) { geo = new THREE.CapsuleGeometry(0.5, 1, 6, seg || 14); geoCache.set(key, geo); }
      return { geo, scale: new THREE.Vector3(w, h / 2, d) };
    }
  }
}

/** Glow parts lit only after dark (`afterDark`), and how dark it is now (0 by day, 1 at night). */
const afterDarkGlass: { m: THREE.MeshStandardMaterial; lit: THREE.Color }[] = [];
let buildingNight = 0;
const DAY_GLASS = new THREE.Color('#2a343c');
function setAfterDark(m: THREE.MeshStandardMaterial, lit: THREE.Color, night: number) {
  m.color.copy(DAY_GLASS).lerp(lit, night);
  m.emissiveIntensity = 1.05 * night;
}

export function materialFor(p: Pick<Part, 'c' | 'c2' | 't' | 'role' | 'afterDark'>): THREE.Material {
  // Glass that isn't lit is clear, so a snow globe's scene shows through.
  const clear = p.role === 'glass' && p.t !== 'glow';
  const afterDark = p.t === 'glow' && !!p.afterDark;
  const key = `${p.c}|${p.c2 ?? ''}|${p.t ?? 'plain'}|${styleKey()}${clear ? '|clear' : ''}${afterDark ? '|dark' : ''}`;
  let m = matCache.get(key);
  if (m) return m;
  const c = tone(p.c, p.t), c2 = p.c2 && tone(p.c2);
  if (afterDark) {
    // Lit after dark only (setBuildingGlow): dark glass by day, warm at night.
    const lit = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0, roughness: 0.3 });
    // Weather leaves it alone (no outdoor copy), so the glow set each frame reaches it.
    lit.userData.outdoor = true;
    afterDarkGlass.push({ m: lit, lit: new THREE.Color(c) });
    m = lit;
    setAfterDark(lit, afterDarkGlass[afterDarkGlass.length - 1].lit, buildingNight);
  } else if (p.t === 'glow') {
    // Low-poly shades burn a little brighter so the faceted lamp still reads as lit.
    m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.05, roughness: 0.6 });
  } else {
    const tex = p.t ? partTexture(p.t, c, c2) : null;
    m = new THREE.MeshStandardMaterial({
      color: tex && !tex.tinted ? '#ffffff' : c,
      map: tex?.map ?? null,
      roughness: 0.82,
    });
    if (clear) Object.assign(m, { transparent: true, opacity: 0.35, depthWrite: false, roughness: 0.12 });
  }
  matCache.set(key, m);
  return m;
}

const finishCache = new Map<string, THREE.MeshStandardMaterial>();
export function finishMaterial(id: string | undefined, role: Part['role']) {
  if (!id || !role) return undefined;
  const finish = FINISHES.get(id);
  if (!finish?.roles.includes(role)) return undefined;
  const opacity = role === 'glass' ? finish.glassOpacity : undefined;
  const key = `${id}|${styleKey()}|${opacity ?? ''}`;
  let material = finishCache.get(key);
  if (!material) {
    const [c, c2] = finish.colors.map(paletteTone);
    const texture = partTexture(finish.pattern, c, c2);
    material = new THREE.MeshStandardMaterial({
      color: texture && !texture.tinted ? '#ffffff' : c, map: texture?.map ?? null,
      roughness: { matte: 0.94, soft: 0.7, gloss: 0.23 }[finish.sheen],
      metalness: finish.metalness ?? 0,
      ...(opacity === undefined ? {} : { transparent: true, opacity, depthWrite: false }),
    });
    finishCache.set(key, material);
  }
  return material;
}

export function buildPart(p: Part, override?: THREE.Material): THREE.Mesh {
  const { geo, scale } = geometryFor(p);
  const mesh = new THREE.Mesh(geo, override ?? materialFor(p));
  mesh.scale.copy(scale);
  mesh.position.set(p.at[0], p.at[1] + p.size[1] / 2, p.at[2]);
  if (p.rot) {
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(p.rot[0] * DEG, p.rot[1] * DEG, p.rot[2] * DEG);
  }
  return mesh;
}

export interface BuildOptions {
  finish?: string;
  ghost?: THREE.Material;
  shadows?: boolean;
  /** Add a soft contact shadow under floor items. */
  contact?: boolean;
  /** Skip glow halos (for thumbnails). */
  noHalo?: boolean;
  /** A window's view, for one built into a home (shared/backdrops.ts: outlook). */
  view?: WindowView;
}

const blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false });

const paintedMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
// Buildings' glass: most windows light up warm after dark, a few stay dark (a fixed hash
// of each pane's position), so a street at night looks lived in.
const litGlass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: '#ffc47a', emissiveIntensity: 0 });
// Weather leaves it alone (no outdoor copy), so the glow set each frame reaches the street.
litGlass.userData.outdoor = true;
const darkGlass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });
/** How lit buildings' windows are: 0 by day, 1 at night. The world sets it each frame. */
export function setBuildingGlow(night: number) {
  litGlass.emissiveIntensity = 0.9 * night;
  if (night === buildingNight) return;
  buildingNight = night;
  for (const g of afterDarkGlass) setAfterDark(g.m, g.lit, night);
}
// Shopfronts and front parlours (unturned glass on the ground floor) always stay lit.
const paneLit = ({ at: [x, y, z], rot }: Part) => (!rot && y < 1.2)
  || Math.abs(Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453) % 1 < 0.72;
const buildingMeshes = new Map<string, THREE.Group>();

function withColourway(def: FurnitureDef): FurnitureDef {
  const parts = duskParts(def.id, def.parts);
  return parts === def.parts ? def : { ...def, parts };
}

function paintedBuilding(def: FurnitureDef) {
  const cacheKey = `${def.id}|${styleKey()}`;
  const cached = buildingMeshes.get(cacheKey);
  if (cached) return cached.clone();
  const body = new THREE.Group();
  const lit: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [];
  const pieces = def.parts.map(part => {
    const mesh = buildPart(part, paintedMaterial);
    mesh.updateMatrix();
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrix);
    const color = new THREE.Color(tone(part.c, part.t));
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (part.lettering) {
      const canvas = document.createElement('canvas');
      canvas.width = 768; canvas.height = 80;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = part.c; ctx.fillRect(0, 0, 768, 80);
      ctx.fillStyle = '#fff5d9'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 54px Georgia, serif'; ctx.fillText(part.lettering, 384, 44, 716);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(part.size[0], part.size[1]), new THREE.MeshStandardMaterial({ map: texture }));
      sign.position.copy(mesh.position); sign.position.z += part.size[2] / 2 + 0.007;
      body.add(sign);
    }
    if (part.role === 'glass') { (paneLit(part) ? lit : dark).push(geometry); return null; }
    return geometry;
  }).filter((g): g is THREE.BufferGeometry => !!g);
  body.add(new THREE.Mesh(mergeGeometries(pieces)!, paintedMaterial));
  if (lit.length) body.add(new THREE.Mesh(mergeGeometries(lit)!, litGlass));
  if (dark.length) body.add(new THREE.Mesh(mergeGeometries(dark)!, darkGlass));
  for (const geometry of [...pieces, ...lit, ...dark]) geometry.dispose();
  buildingMeshes.set(cacheKey, body);
  return body.clone();
}

/** Model centred on its footprint, front facing +z, sitting on y = 0. */
export function buildFurniture(saved: FurnitureDef, opts: BuildOptions = {}): THREE.Group {
  // The dusk palette gives a few starter items their own colourway (shared/palette.ts).
  const def = withColourway(saved);
  const g = new THREE.Group();
  g.name = def.id;
  // Small table-top things are drawn a touch oversized so they stay chunky and readable.
  const batched = def.batchParts && !opts.ghost;
  const body = batched ? paintedBuilding(def) : new THREE.Group();
  if (def.small) body.scale.setScalar(SMALL_SCALE);
  g.add(body);
  const addPart = (parent: THREE.Group, p: Part) => {
    const mesh = buildPart(p, opts.ghost ?? finishMaterial(opts.finish, p.role));
    if (opts.shadows && !opts.ghost) {
      mesh.castShadow = !def.rug && p.t !== 'glow' && p.role !== 'glass';
      mesh.receiveShadow = true;
    }
    parent.add(mesh);
  };
  // A window's glass shows its view instead of a flat glow (the placement ghost keeps the glass).
  const pane = def.window && !opts.ghost ? buildWindowPane(def, opts.view) : null;
  if (pane) { pane.userData.ownedGeometry = true; body.add(pane); }
  if (!batched) for (const p of def.parts) if (!(pane && p.t === 'glow')) addPart(body, p);
  if (def.rocking) g.userData.rock = (angle: number) => { body.rotation.x = angle; };
  if (pane && !opts.noHalo) addWindowLight(g, def);
  if (def.animation) {
    const { kind, pivot, parts } = def.animation;
    const moving = new THREE.Group();
    moving.name = kind;
    moving.position.set(...pivot);
    for (const p of parts) addPart(moving, p);
    body.add(moving);
    const animate = (time: number) => {
      if (kind === 'turn-page') {
        // Rest on each stack between turns. Both stacks sit below the hinge.
        const progress = THREE.MathUtils.smoothstep(time % 4.8, .7, 3.6);
        moving.rotation.z = Math.PI * progress;
      } else {
        moving.position.y = pivot[1] + .075 * Math.sin(time * 1.6);
        moving.rotation.y = time * .8;
      }
    };
    animate(1.8);
    g.userData.animateFurniture = animate;
  }
  if (def.batchParts && opts.shadows) {
    for (const mesh of body.children) { mesh.castShadow = true; mesh.receiveShadow = true; }
  }
  if (opts.contact && def.kind === 'floor' && !def.rug && !opts.ghost) {
    if (!blobMat.alphaMap) { blobMat.alphaMap = blobTexture(); blobMat.needsUpdate = true; }
    // Low-poly feet are thinner at the floor, so the contact shadow does more of the work.
    blobMat.opacity = lowPoly() ? 0.3 : 0.22;
    // Size the shadow to the model's own footprint, not the grid footprint.
    let ex = 0, ez = 0;
    for (const p of def.parts) {
      ex = Math.max(ex, Math.abs(p.at[0]) + p.size[0] / 2);
      ez = Math.max(ez, Math.abs(p.at[2]) + p.size[2] / 2);
    }
    const k = def.small ? SMALL_SCALE : 1;
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(ex * 2.3 * k + 0.1, ez * 2.3 * k + 0.1), blobMat);
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.012;
    blob.renderOrder = 1;
    blob.userData.noPick = true;
    blob.userData.ownedGeometry = true;
    g.add(blob);
  }
  if (def.light && !opts.ghost && !opts.noHalo) {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: def.window ? 0.28 : 0.65 }));
    const glowPart = def.parts.find((p) => p.t === 'glow');
    if (glowPart) {
      halo.position.set(glowPart.at[0], glowPart.at[1] + glowPart.size[1] / 2, glowPart.at[2] + (def.kind === 'wall' ? 0.1 : 0));
      if (def.small) halo.position.multiplyScalar(SMALL_SCALE);
      const s = def.kind === 'wall' ? 2.2 : 1.4;
      halo.scale.set(s, s, s);
      halo.userData.noPick = true;
      // Read by LampLights, which gives the nearest few real light.
      halo.userData.lamp = { color: glowPart.c, wall: def.kind === 'wall', afterDark: !!glowPart.afterDark };
      g.add(halo);
    }
  }
  return g;
}

/** Release the per-instance parts of a model. Catalogue geometry and materials are shared. */
export function disposeFurniture(obj: THREE.Object3D) {
  obj.traverse((part) => {
    if (part.userData.ownedGeometry) (part as THREE.Mesh).geometry.dispose();
    if (part.userData.ownedArt) {
      const material = (part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material;
      material.map?.dispose();
      material.dispose();
    }
    if (part instanceof THREE.Sprite) part.material.dispose();
  });
  obj.removeFromParent();
}

export function buildById(id: string, opts?: BuildOptions) {
  const def = FURNITURE[id];
  return def ? buildFurniture(def, opts) : new THREE.Group();
}

export function ghostMaterial() {
  return new THREE.MeshStandardMaterial({ color: '#7fd68a', transparent: true, opacity: 0.55, depthWrite: false, roughness: 0.7, emissive: '#2a5a30', emissiveIntensity: 0.3 });
}
