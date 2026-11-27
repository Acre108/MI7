// Small rounded avatars with big heads, built from primitives, plus their
// bouncy walk, wave, dance and sit animations.
//
// Human, alien and robot bodies share one skeleton: the same hips, shoulders, head height,
// neck anchor and pivots, built by the same code. Only the head's features, the materials
// and the skin palette differ, so every garment, seat and animation fits every body. Keep
// it that way: a new body changes `buildFace` and materials, never the skeleton numbers.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { bodyOf, hasHair } from '../../../shared/avatar';
import { BOTTOMS, HATS, NECKWEAR, TOPS, umbrellaOf } from '../../../shared/clothing';
import { UMBRELLA_SHAFT, UMBRELLA_SHAFT_LENGTH } from '../../../shared/umbrellas';
import type { AvatarLook, AvatarState, Part } from '../../../shared/types';
import { blobTexture } from './textures';
import { facet } from './lowpoly';
import { buildPart, finishMaterial } from './models';
import { boubaCurves, illustrative, kikiEdges, lowPoly, styleRadius } from './style';
import { illustrativeMaterial } from './illustrative';

const mats = new Map<string, THREE.MeshStandardMaterial>();
function mat(colour: string, rough = 0.8, metal = 0) {
  const key = `${colour}|${rough}|${metal}|${illustrative()}`;
  let m = mats.get(key);
  if (!m) {
    m = illustrativeMaterial(new THREE.MeshStandardMaterial({ color: colour, roughness: rough, metalness: metal }));
    mats.set(key, m);
  }
  return m;
}
/** A self-lit material for robot eyes and lights. */
function glow(colour: string) {
  const key = `glow|${colour}`;
  let m = mats.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 0.9, roughness: 0.4 }); mats.set(key, m); }
  return m;
}

const G = {
  head: new THREE.SphereGeometry(0.27, 28, 20),
  eye: new THREE.SphereGeometry(0.035, 10, 8),
  cheek: new THREE.CircleGeometry(0.04, 12),
  limb: new THREE.CapsuleGeometry(0.055, 0.14, 4, 10),
  arm: new THREE.CapsuleGeometry(0.048, 0.13, 4, 10),
  hand: new THREE.SphereGeometry(0.055, 10, 8),
  foot: new THREE.SphereGeometry(0.07, 12, 8),
  torso: new THREE.CapsuleGeometry(0.15, 0.1, 6, 16),
  sphere: new THREE.SphereGeometry(1, 20, 14),
  smile: new THREE.TorusGeometry(0.045, 0.012, 6, 12, Math.PI),
  skirt: new THREE.CylinderGeometry(0.14, 0.22, 0.16, 18),
  hood: new THREE.TorusGeometry(0.12, 0.05, 8, 16),
  bib: new THREE.BoxGeometry(0.16, 0.13, 0.04),
  stripe: new THREE.CylinderGeometry(0.152, 0.152, 0.025, 18),
  /** Unit-height stalk for antennae, scaled to length. */
  stalk: new THREE.CylinderGeometry(0.013, 0.013, 1, 8),
  bolt: new THREE.CylinderGeometry(0.05, 0.05, 0.05, 12),
  bobble: new THREE.SphereGeometry(0.035, 10, 8),
};

// The robot's head fills the same envelope as the round head (0.54 wide, scaled 0.95 in
// height and depth), a little inside it so hats and hoods sit the same. Its front face is
// at ROBOT_FRONT. The low-poly style gives it one bevel and flat planes, like furniture.
const ROBOT_HEAD: [number, number, number] = [0.5, 0.47, 0.47];
const ROBOT_FRONT = ROBOT_HEAD[2] / 2;
const robotHeads = new Map<string, THREE.BufferGeometry>();
function robotHeadGeometry() {
  const key = lowPoly() ? (kikiEdges() ? 'kiki' : 'lp') : (boubaCurves() ? 'bouba' : 'c');
  let g = robotHeads.get(key);
  if (!g) {
    const [w, h, d] = ROBOT_HEAD;
    // Keep a flat front around the visor, even with the softer profile.
    g = lowPoly() ? facet(new RoundedBoxGeometry(w, h, d, 1, styleRadius(0.08)))
      : new RoundedBoxGeometry(w, h, d, 4, Math.min(0.13, styleRadius(0.09)));
    robotHeads.set(key, g);
  }
  return g;
}
const visorGeo = new RoundedBoxGeometry(0.4, 0.22, 0.04, 3, 0.018);

// ---------------------------------------------------------------- low-poly head
// A ten-sided silhouette with a broad plane facing front and the eye line in the middle
// of a band. Its normals stay smooth, so the outline reads as low-poly while the face
// turns gently into shadow, like upholstery. (Flat-shaded cheek planes were trialled and
// set aside: see docs/plan-low-poly-style.md.)
const HEAD_R = 0.27, HEAD_SCALE: [number, number, number] = [1, 0.95, 0.95];
let lowHead: THREE.BufferGeometry | null = null;
function headGeometry() {
  if (!lowPoly()) return G.head;
  return lowHead ??= new THREE.SphereGeometry(HEAD_R, 10, 7, Math.PI / 2 - Math.PI / 10);
}

/** Depth for a face feature authored against the round head. On the faceted head the
 *  feature keeps the same depth relative to the surface, found by a ray from the front. */
const faceDepth = new Map<string, number>();
const faceRay = new THREE.Raycaster();
function onFace(x: number, y: number, z: number) {
  if (!lowPoly()) return z;
  const key = `${x}|${y}|${z}`;
  let out = faceDepth.get(key);
  if (out === undefined) {
    const head = new THREE.Mesh(headGeometry());
    head.scale.set(...HEAD_SCALE);
    head.updateMatrixWorld();
    faceRay.set(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1));
    const [ry, rz] = [HEAD_R * HEAD_SCALE[1], HEAD_R * HEAD_SCALE[2]];
    const round = rz * Math.sqrt(Math.max(0, 1 - (x / HEAD_R) ** 2 - (y / ry) ** 2));
    const hit = faceRay.intersectObject(head)[0]?.point.z ?? round;
    out = hit + (z - round);
    faceDepth.set(key, out);
  }
  return out;
}

function shade(hex: string, amt: number) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, amt);
  return `#${c.getHexString()}`;
}

type Add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, s?: [number, number, number]) => THREE.Mesh;

const blobMat = new THREE.MeshBasicMaterial({ color: '#4a3020', transparent: true, opacity: 0.25, depthWrite: false });

// ---------------------------------------------------------------- umbrella
// The look's umbrella slot (shared/umbrellas.ts). It opens by itself out in rain or snow
// and folds away under cover (the World decides when). It hangs from the left hand's
// attachment point, so a wave with the right hand still works, and it's round, so it
// reads from all four views. "None" carries nothing, and the rain soaks them.
type UmbrellaGarment = NonNullable<ReturnType<typeof umbrellaOf>>;

/** An open umbrella: the shaft from the grip up, and the canopy on top as its own group so
 *  it can fold. With a look, a tinted dome takes the colour of the wearer's top. */
export function buildUmbrella(g: UmbrellaGarment, look?: AvatarLook) {
  const root = new THREE.Group();
  root.name = 'umbrella';
  for (const p of UMBRELLA_SHAFT) root.add(buildPart(p));
  const canopy = new THREE.Group();
  canopy.position.y = 0.05 + UMBRELLA_SHAFT_LENGTH;
  const top = look && TOPS.find(t => t.id === look.top);
  const tint = look && 'tintDome' in g && g.tintDome ? (top && 'color' in top ? top.color : look.topColor) : null;
  g.canopy.forEach((p, i) => canopy.add(buildPart(i === 0 && tint ? { ...p, c: tint } : p)));
  root.add(canopy);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.userData.dry = true; } });
  return { root, canopy };
}

/** Rain darkens clothes and hair this much at full soak, and makes them shinier. */
const SOAK_DARKEN = 0.32;
const SOAK_ROUGHNESS = 0.38;

export class AvatarModel {
  root = new THREE.Group();
  private bob = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private legL = new THREE.Group();
  private legR = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  hitbox: THREE.Mesh;

  state: AvatarState = 'stand';
  walking = false;
  private phase = 0;
  private waveT = 0;
  private sitY = 0;
  private sitBlend = 0;
  private popT = 0;
  /** Set by the World: should the umbrella be up? */
  umbrellaWanted = false;
  /** How open the umbrella is, 0 (folded away) to 1. */
  umbrellaOpen = 0;
  private umbrella: { root: THREE.Group; canopy: THREE.Group } | null = null;
  private skinMat: THREE.Material | null = null;
  /** Per-avatar copies of clothes and hair materials, made the first time they get wet. */
  private wet: { m: THREE.MeshStandardMaterial; colour: THREE.Color; rough: number }[] | null = null;
  private soakShown = 0;

  constructor(public look: AvatarLook) {
    this.root.add(this.bob);
    this.bob.add(this.body);
    this.build(look);
    if (!blobMat.alphaMap) blobMat.alphaMap = blobTexture();
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), blobMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    shadow.userData.noPick = true;
    this.root.add(shadow);
    this.hitbox = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.1, 8), new THREE.MeshBasicMaterial({ visible: false }));
    this.hitbox.position.y = 0.55;
    this.root.add(this.hitbox);
    this.popT = 1;
  }

  setLook(look: AvatarLook) {
    this.look = look;
    this.rebuildAppearance();
    this.popT = 1;
  }

  rebuildAppearance() {
    this.body.clear();
    this.head = new THREE.Group();
    this.legL = new THREE.Group(); this.legR = new THREE.Group();
    this.armL = new THREE.Group(); this.armR = new THREE.Group();
    this.build(this.look);
  }

  private build(l: AvatarLook) {
    // A rebuild makes fresh meshes: the umbrella and wet materials are made again when needed.
    this.umbrella = null;
    this.wet = null;
    this.soakShown = 0;
    const topGarment = TOPS.find(g => g.id === l.top);
    const bottomGarment = BOTTOMS.find(g => g.id === l.bottom);
    const hat = HATS.find(g => g.id === l.hat);
    const topRecipe = topGarment?.recipe;
    const bottomRecipe = bottomGarment?.recipe;
    const body = bodyOf(l);
    // Robot "skin" is plating: the same parts (head, hands, bare legs), but metal.
    const skin = body === 'robot' ? mat(l.skin, 0.35, 0.55) : mat(l.skin);
    this.skinMat = skin;
    const top = finishMaterial(l.topFinish, 'fabric') ?? mat(topGarment && 'color' in topGarment ? topGarment.color : l.topColor);
    const bottomColor = bottomGarment && 'color' in bottomGarment ? bottomGarment.color : l.bottomColor;
    const bottom = finishMaterial(l.bottomFinish, 'fabric') ?? mat(bottomColor);
    const shoe = mat(shade(bottomColor, -0.3));
    const hair = mat(l.hairColor, 0.7);
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, s?: [number, number, number]) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      if (s) mesh.scale.set(...s);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const addGarmentPart = (parent: THREE.Object3D, part: Part) => {
      const mesh = buildPart(part);
      mesh.position.y = part.at[1];
      mesh.castShadow = true;
      parent.add(mesh);
    };

    // legs pivot at the hip
    for (const [leg, side] of [[this.legL, -1], [this.legR, 1]] as const) {
      leg.position.set(side * 0.075, 0.24, 0);
      const legMat = bottomRecipe === 'trousers' ? bottom : skin;
      const cut = bottomGarment && 'cut' in bottomGarment ? bottomGarment.cut : undefined;
      add(leg, G.limb, legMat, 0, -0.1, 0, cut === 'wide' ? [1.3,1,1.2] : undefined);
      if (bottomGarment && 'trim' in bottomGarment) {
        const trim = mat(bottomGarment.trim);
        if (cut === 'patched') add(leg, G.bib, trim, 0, -0.105, 0.058, [.47,.43,.35]);
        else if (cut === 'straight') add(leg, G.bib, trim, side * .052, -.095, 0, [.12,1,.85]);
        else add(leg, G.stripe, trim, 0, cut === 'shorts' ? -.079 : -.164, 0, cut === 'wide' ? [.43,.8,.41] : [.41,.8,.41]);
      }
      add(leg, G.foot, shoe, 0, -0.2, 0.03, [1, 0.7, 1.25]);
      this.body.add(leg);
    }
    // hips / bottoms
    if (bottomRecipe === 'skirt') add(this.body, G.skirt, bottom, 0, 0.27, 0);
    else add(this.body, G.sphere, bottom, 0, 0.28, 0, [0.16, 0.09, 0.13]);
    if (bottomRecipe === 'shorts') {
      add(this.body, G.limb, bottom, -0.075, 0.2, 0, [1.25, 0.45, 1.25]);
      add(this.body, G.limb, bottom, 0.075, 0.2, 0, [1.25, 0.45, 1.25]);
    }
    // torso
    const torsoMat = topRecipe === 'pinafore' ? mat('#fbf7f1') : top;
    add(this.body, G.torso, torsoMat, 0, 0.4, 0, [1, 0.85, 0.85]);
    if (topRecipe === 'stripe') {
      for (const y of [0.34, 0.41, 0.48]) add(this.body, G.stripe, mat('#fbf7f1'), 0, y, 0, [1, 1, 0.86]);
    }
    if (topRecipe === 'pinafore') {
      add(this.body, G.sphere, top, 0, 0.36, 0, [0.158, 0.11, 0.133]);
      add(this.body, G.bib, top, 0, 0.45, 0.11);
    }
    if (topRecipe === 'hoodie') {
      const hood = add(this.body, G.hood, top, 0, 0.55, -0.06);
      hood.rotation.x = Math.PI / 2.4;
    }
    if (topGarment && 'parts' in topGarment) for (const part of topGarment.parts) addGarmentPart(this.body, part);
    // arms pivot at the shoulder
    for (const [arm, side] of [[this.armL, -1], [this.armR, 1]] as const) {
      arm.position.set(side * 0.17, 0.5, 0);
      const sleeve = add(arm, G.arm, torsoMat, 0, -0.08, 0);
      sleeve.rotation.z = side * 0.18;
      add(arm, G.hand, skin, side * 0.03, -0.19, 0);
      this.body.add(arm);
    }
    // head: the same place for every body; the face is the body's own
    this.head.position.set(0, 0.8, 0);
    this.buildFace(l, body, skin, add, !!hat);
    if (hasHair(body)) {
      if (!hat || hat.keepsHair) this.buildHair(l, hair, add);
      else if (l.hair !== 'none') add(this.head, G.sphere, hair, .03, .137, .15, [.18,.059,.09]);
    }
    if (hat) {
      // Hats are authored on the round head. The robot's box head is a little lower on top,
      // so its hats sit down by the difference.
      const holder = new THREE.Group();
      if (body === 'robot') holder.position.y = ROBOT_HEAD[1] / 2 - HEAD_R * HEAD_SCALE[1];
      for (const part of hat.parts) addGarmentPart(holder, part);
      this.head.add(holder);
    }
    this.body.add(this.head);
    const accessory = NECKWEAR.find(g => g.id === l.neck);
    if (accessory) {
      const neck = new THREE.Group();
      neck.name = 'neck';
      neck.position.y = 0.54;
      for (const part of accessory.parts) neck.add(buildPart(part, finishMaterial(l.neckFinish, 'fabric')));
      this.body.add(neck);
    }
  }

  /** The head and its face. Every body's head sits inside the round head's envelope, so
   *  hair, hoods and the speech bubble line up the same. */
  private buildFace(l: AvatarLook, body: ReturnType<typeof bodyOf>, skin: THREE.Material, add: Add, hatOn = false) {
    const h = this.head;
    const eyeMat = mat('#3a2f33', 0.4);
    const cheeks = () => {
      const cheekMat = new THREE.MeshBasicMaterial({ color: '#f29a9a', transparent: true, opacity: 0.45, depthWrite: false });
      for (const side of [-1, 1]) {
        const ch = new THREE.Mesh(G.cheek, cheekMat);
        ch.position.set(side * 0.15, -0.06, onFace(side * 0.15, -0.06, 0.215));
        ch.rotation.y = side * 0.55;
        h.add(ch);
      }
    };
    if (body === 'robot') {
      add(h, robotHeadGeometry(), skin, 0, 0, 0);
      const light = glow('#8ff0ff');
      add(h, visorGeo, mat('#2d3440', 0.3), 0, 0.01, ROBOT_FRONT);
      for (const side of [-1, 1]) {
        add(h, G.eye, light, side * 0.085, 0.025, ROBOT_FRONT + 0.022, [1.1, 1.1, 0.4]);
        const bolt = add(h, G.bolt, mat(shade(l.skin, -0.18), 0.35, 0.55), side * (ROBOT_HEAD[0] / 2 + 0.01), 0, 0);
        bolt.rotation.z = Math.PI / 2;
      }
      const smile = add(h, G.smile, light, 0, -0.045, ROBOT_FRONT + 0.022, [0.85, 0.85, 0.6]);
      smile.rotation.z = Math.PI;
      // Antenna: a short stalk with a lit tip, kept below the speech-bubble line. A hat covers it.
      if (!hatOn) {
        add(h, G.stalk, mat(shade(l.skin, -0.18), 0.35, 0.55), 0, ROBOT_HEAD[1] / 2 + 0.05, 0, [1, 0.1, 1]);
        add(h, G.bobble, light, 0, ROBOT_HEAD[1] / 2 + 0.11, 0);
      }
      return;
    }
    add(h, headGeometry(), skin, 0, 0, 0, HEAD_SCALE);
    if (body === 'alien') {
      // Big almond eyes tilted up at the outer corners, each with a highlight.
      for (const side of [-1, 1]) {
        const eye = add(h, G.eye, eyeMat, side * 0.095, 0.01, onFace(side * 0.095, 0.01, 0.235), [2, 2.8, 0.8]);
        eye.rotation.z = side * 0.4;
        add(h, G.eye, mat('#ffffff', 0.3), side * 0.095 + 0.02, 0.045, onFace(side * 0.095 + 0.02, 0.045, 0.262), [0.4, 0.4, 0.4]);
      }
      cheeks();
      const smile = add(h, G.smile, eyeMat, 0, -0.09, onFace(0, -0.09, 0.25), [0.7, 0.7, 0.7]);
      smile.rotation.z = Math.PI;
      // Two antennae leaning out, tipped in the hair colour. They rise clear of every hairstyle,
      // and are left off under a hat rather than poking through it.
      if (!hatOn) for (const side of [-1, 1]) {
        const a = new THREE.Group();
        a.position.set(side * 0.09, 0.22, 0);
        a.rotation.z = -side * 0.35;
        add(a, G.stalk, mat(shade(l.skin, -0.12)), 0, 0.08, 0, [1, 0.16, 1]);
        add(a, G.bobble, mat(l.hairColor, 0.6), 0, 0.17, 0);
        h.add(a);
      }
      return;
    }
    add(h, G.eye, eyeMat, -0.09, 0.0, onFace(-0.09, 0, 0.24), [1, 1.3, 0.6]);
    add(h, G.eye, eyeMat, 0.09, 0.0, onFace(0.09, 0, 0.24), [1, 1.3, 0.6]);
    cheeks();
    const smile = add(h, G.smile, eyeMat, 0, -0.07, onFace(0, -0.07, 0.25));
    smile.rotation.z = Math.PI;
  }

  private buildHair(l: AvatarLook, hair: THREE.Material, add: Add) {
    const h = this.head;
    switch (l.hair) {
      // Hair is a cap set up and back on the head, so the face stays clear.
      case 'crop':
        add(h, G.sphere, hair, 0, 0.075, -0.06, [0.285, 0.255, 0.27]);
        add(h, G.sphere, hair, 0.04, 0.19, 0.12, [0.17, 0.07, 0.1]);
        break;
      case 'bob':
        add(h, G.sphere, hair, 0, 0.06, -0.06, [0.3, 0.28, 0.28]);
        add(h, G.sphere, hair, -0.22, -0.08, -0.04, [0.09, 0.15, 0.17]);
        add(h, G.sphere, hair, 0.22, -0.08, -0.04, [0.09, 0.15, 0.17]);
        add(h, G.sphere, hair, 0, 0.17, 0.12, [0.23, 0.08, 0.11]);
        break;
      case 'bun':
        add(h, G.sphere, hair, 0, 0.075, -0.06, [0.285, 0.255, 0.27]);
        add(h, G.sphere, hair, 0, 0.3, -0.08, [0.11, 0.11, 0.11]);
        break;
      case 'curly':
        for (let i = 0; i < 9; i++) {
          const a = Math.PI * 0.15 + (i / 8) * Math.PI * 1.7;
          add(h, G.sphere, hair, Math.cos(a) * 0.21, 0.13 + Math.sin(i * 1.7) * 0.03, -Math.sin(a) * 0.17 - 0.03, [0.11, 0.11, 0.11]);
        }
        add(h, G.sphere, hair, 0, 0.17, -0.04, [0.22, 0.13, 0.2]);
        add(h, G.sphere, hair, 0, 0.2, 0.12, [0.18, 0.08, 0.1]);
        break;
      case 'tuft':
        add(h, G.sphere, hair, 0, 0.1, -0.07, [0.27, 0.2, 0.24]);
        for (const [x, rz] of [[-0.05, 0.4], [0.02, 0], [0.08, -0.4]]) {
          const t = add(h, G.sphere, hair, x, 0.29, 0.06, [0.04, 0.09, 0.04]);
          t.rotation.z = rz;
        }
        break;
      case 'none':
        break;
    }
  }

  wave() { this.waveT = 1.8; }

  /** Height just above the head (or the open umbrella), for speech bubbles. */
  topY() {
    const head = this.look.hat ? 1.29 : bodyOf(this.look) === 'human' ? 1.18 : 1.24;
    return this.bob.position.y + Math.max(head, (head + 0.5) * this.umbrellaOpen);
  }

  /** The tip of the raised right hand mid-wave, in world space (for snow puffs). */
  waveHand(out: THREE.Vector3) {
    this.armR.updateWorldMatrix(true, false);
    return this.armR.localToWorld(out.set(0.03, -0.19, 0));
  }

  /** How rain-soaked the avatar looks, 0–1: clothes and hair darken and shine. */
  setSoak(v: number) {
    if (Math.abs(v - this.soakShown) < 0.01 && !(v === 0 && this.soakShown > 0)) return;
    if (!this.wet) {
      if (v <= 0) return;
      this.wet = this.makeWettable();
    }
    this.soakShown = v;
    for (const w of this.wet) {
      w.m.color.copy(w.colour).multiplyScalar(1 - SOAK_DARKEN * v);
      w.m.roughness = THREE.MathUtils.lerp(w.rough, Math.min(w.rough, SOAK_ROUGHNESS), v);
    }
  }

  /** Give this avatar its own copies of its clothes and hair materials (they are shared
   *  between avatars otherwise), so only this one darkens. Skin, eyes and lights stay. */
  private makeWettable() {
    const copies = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    const out: { m: THREE.MeshStandardMaterial; colour: THREE.Color; rough: number }[] = [];
    this.body.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.dry) return;
      const base = mesh.material as THREE.Material;
      if (!(base instanceof THREE.MeshStandardMaterial) || base === this.skinMat || base.emissiveIntensity > 0 && base.emissive.getHex() !== 0) return;
      let copy = copies.get(base);
      if (!copy) {
        copy = base.clone();
        // clone() drops shader hooks; keep the render style's.
        copy.onBeforeCompile = base.onBeforeCompile;
        copy.customProgramCacheKey = base.customProgramCacheKey;
        copies.set(base, copy);
        out.push({ m: copy, colour: base.color.clone(), rough: base.roughness });
      }
      mesh.material = copy;
    });
    return out;
  }

  /** Does this look carry an umbrella at all? ("None" doesn't.) */
  get carriesUmbrella() { return umbrellaOf(this.look) !== null; }

  private ensureUmbrella() {
    if (this.umbrella) return this.umbrella;
    const garment = umbrellaOf(this.look);
    if (!garment) return null;
    const { root, canopy } = buildUmbrella(garment, this.look);
    // The left hand's attachment point.
    root.position.set(-0.03, -0.19, 0);
    root.visible = false;
    this.armL.add(root);
    return this.umbrella = { root, canopy };
  }

  setSit(y: number | null) {
    if (y === null) { this.state = this.state === 'sit' ? 'stand' : this.state; return; }
    this.state = 'sit';
    this.sitY = y;
  }

  /** Advance animation. `speed` is tiles/second of current movement. */
  update(dt: number, t: number) {
    const walking = this.walking;
    if (walking) this.phase += dt * 11;
    const swing = walking ? Math.sin(this.phase) : 0;
    const sitting = this.state === 'sit' && !walking;
    this.sitBlend += ((sitting ? 1 : 0) - this.sitBlend) * Math.min(1, dt * 10);

    // legs and arms
    const legSwing = swing * 0.7;
    this.legL.rotation.x = legSwing * (1 - this.sitBlend) - 1.45 * this.sitBlend;
    this.legR.rotation.x = -legSwing * (1 - this.sitBlend) - 1.45 * this.sitBlend;
    this.armL.rotation.x = -swing * 0.6;
    this.armR.rotation.x = swing * 0.6;
    this.armL.rotation.z = 0;
    this.armR.rotation.z = 0;

    let bobY = walking ? Math.abs(Math.sin(this.phase)) * 0.07 : Math.sin(t * 2.2) * 0.008;
    let squash = walking ? 1 - Math.abs(Math.cos(this.phase)) * 0.05 : 1 + Math.sin(t * 2.2) * 0.012;
    this.body.rotation.y = 0;
    this.body.rotation.z = walking ? Math.sin(this.phase) * 0.05 : 0;
    this.head.rotation.z = 0;

    if (this.state === 'dance' && !walking) {
      const d = t * 7;
      bobY = Math.abs(Math.sin(d)) * 0.12;
      squash = 1 - Math.abs(Math.cos(d)) * 0.08;
      this.body.rotation.y = Math.sin(d * 0.5) * 0.6;
      this.body.rotation.z = Math.sin(d) * 0.12;
      this.armL.rotation.z = -2.4 + Math.sin(d) * 0.4;
      this.armR.rotation.z = 2.4 + Math.sin(d) * 0.4;
      this.legL.rotation.x = Math.max(0, Math.sin(d)) * -0.5;
      this.legR.rotation.x = Math.max(0, -Math.sin(d)) * -0.5;
      this.head.rotation.z = Math.sin(d) * 0.15;
    }
    if (this.waveT > 0) {
      this.waveT -= dt;
      const k = Math.min(1, this.waveT * 3, (1.8 - this.waveT) * 6);
      this.armR.rotation.z = (2.7 + Math.sin(t * 14) * 0.35) * k;
      this.armR.rotation.x = 0;
    }
    if (this.sitBlend > 0.01) {
      this.armL.rotation.x = -0.5 * this.sitBlend;
      this.armR.rotation.x = this.waveT > 0 ? 0 : -0.5 * this.sitBlend;
    }
    // Umbrella: no dancing with it up. It opens over about half a second, and the left arm
    // lifts to hold it while the shaft stays upright, leaning in over the head.
    const wantUmbrella = this.umbrellaWanted && this.carriesUmbrella && !(this.state === 'dance' && !walking);
    this.umbrellaOpen += ((wantUmbrella ? 1 : 0) - this.umbrellaOpen) * Math.min(1, dt * 5);
    if (this.umbrellaOpen < 0.005 && !wantUmbrella) this.umbrellaOpen = 0;
    const um = this.umbrellaOpen > 0 || this.umbrella ? this.ensureUmbrella() : null;
    if (um) {
      const u = this.umbrellaOpen;
      um.root.visible = u > 0.01;
      if (u > 0) {
        this.armL.rotation.x = THREE.MathUtils.lerp(this.armL.rotation.x, -0.8, u);
        this.armL.rotation.z = THREE.MathUtils.lerp(this.armL.rotation.z, -0.2, u);
        um.root.quaternion.copy(this.armL.quaternion).invert();
        // Lean the shaft in and back, so the canopy sits over the head, not out in front.
        um.root.rotateZ(-0.14);
        um.root.rotateX(-0.12);
        // Folded, it's a slim furled roll; open, a full canopy.
        const k = THREE.MathUtils.smoothstep(u, 0, 1);
        um.canopy.scale.set(0.12 + 0.88 * k, 1.5 - 0.5 * k, 0.12 + 0.88 * k);
        um.root.scale.setScalar(Math.min(1, u * 4));
      }
    }
    // A little pop when the avatar appears or changes clothes.
    let pop = 1;
    if (this.popT > 0) {
      this.popT = Math.max(0, this.popT - dt * 3);
      pop = 1 + Math.sin((1 - this.popT) * Math.PI) * 0.18;
    }
    this.bob.position.y = bobY * (1 - this.sitBlend) + (this.sitY - 0.22) * this.sitBlend;
    this.bob.position.z = -0.08 * this.sitBlend;
    this.body.scale.set(pop * (2 - squash), pop * squash, pop * (2 - squash));
  }
}
