// The 3D view. It reads game state and draws it; it never changes it.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FURNITURE, MATERIALS } from '../../../shared/catalogue';
import { positionAlong } from '../../../shared/pathfinding';
import { footprintCentre, dims } from '../../../shared/placement';
import { WALK_SPEED } from '../../../shared/protocol';
import { stepSoak, umbrellaWeather } from '../../../shared/weather';
import { DOOR_ROWS, isFloorTile, WALL_ROW_HEIGHT } from '../../../shared/rooms';
import type { AvatarLook, FurnitureDef, Occupant, Partition, PlacedItem, PlacedWallItem, RoomLayout, RoomShape, Rot, WallSegment } from '../../../shared/types';
import { PetView } from './pets';
import { AvatarModel } from './avatar';
import { LampLights } from './lamps';
import { fitWindowLight } from './windows';
import { facet } from './lowpoly';
import { borderTexture } from './lowpolyTextures';
import { buildFurniture, ghostMaterial, materialFor } from './models';
import { illustrative, lightBalance, lowPoly, styleKey, styleRadius, tone } from './style';
import { illustrativeMaterial } from './illustrative';
import { edgeTexture, facadeTexture, groundTexture, materialTexture } from './textures';
import { outdoorMaterial, WeatherView } from './weather';
import { GROUND, groundAtTile, isGroundKind, type GroundKind } from '../../../shared/ground';
import { dayLook, sunOffset } from './daylight';
import { Grass } from './grass';
import { Pond } from './pond';
import { AirDoodads } from './airDoodads';

const WALL_T = 0.22;
const ELEVATION = THREE.MathUtils.degToRad(33);
const VIEW_HEIGHT = 12.5; // world units visible vertically at zoom 1

/** A bevelled box for the room's own pieces: rounded in the classic style, a single flat
 *  chamfer in the low-poly one. */
function roomBox(w: number, h: number, d: number, r: number, segments = 2) {
  const radius = styleRadius(r);
  return lowPoly() ? facet(new RoundedBoxGeometry(w, h, d, 1, radius)) : new RoundedBoxGeometry(w, h, d, segments, radius);
}

export interface PickResult {
  tile: [number, number] | null;
  item: PlacedItem | null;
  itemPoint: THREE.Vector3 | null;
  wallItem: PlacedWallItem | null;
  wall: { id: string; along: number; y: number } | null;
  pet?: string;
  avatar: string | null;
}

interface AvatarView {
  model: AvatarModel;
  x: number; z: number;
  from: [number, number];
  path: [number, number][];
  start: number;
  facing: number;
  targetFacing: number;
  sitAfter: { y: number; facing: number } | null;
  /** How rain-soaked they look (0–1), and when their dancing feet next splash. */
  soak: number;
  splashIn: number;
  /** Seconds until a wave in the snow throws up its puff (the hand is up by then). */
  puffIn: number;
}

export class World {
  renderer: THREE.WebGLRenderer;
  pets = new PetView();
  scene = new THREE.Scene();
  camera: THREE.OrthographicCamera;
  private clock = new THREE.Clock();
  private roomGroup = new THREE.Group();
  private grass: Grass | null = null;
  /** Butterflies, bees, dragonflies, moths and fireflies, by season and time of day. */
  private insects: AirDoodads | null = null;
  private itemGroup = new THREE.Group();
  private avatarGroup = new THREE.Group();
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private sunTmp = new THREE.Vector3();
  /** Sky, rain, snow and lightning; also read by the ambience. */
  weather: WeatherView;
  /** Server clock minus local clock, so the weather lines up for everyone. */
  serverOffset = 0;
  private pond: Pond | null = null;
  private shape: RoomShape | null = null;
  private layout: RoomLayout | null = null;
  private floorMesh: THREE.Mesh | null = null;
  private wallFaces: { wall: WallSegment; meshes: THREE.Mesh[] }[] = [];
  private wallGroups = new Map<string, THREE.Group>();
  private wallPick = new Map<string, THREE.Mesh>();
  private wallFaceMat = new THREE.MeshStandardMaterial({ roughness: 0.92 });
  private floorMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  private items = new Map<string, THREE.Group>();
  private wallItems = new Map<string, THREE.Group>();
  private avatars = new Map<string, AvatarView>();
  private raycaster = new THREE.Raycaster();
  private target = new THREE.Vector3();
  /** The ground point the camera is looking at this frame (target plus pan). */
  private focus = new THREE.Vector3();
  /** See-through copies of materials, for tall outdoor items between the camera and the view. */
  private fadeMats = new Map<THREE.Material, THREE.Material>();
  private occluderBounds = new WeakMap<THREE.Group, THREE.Box3>();
  private avatarSightline = new THREE.Ray();
  private localAvatar = '';
  private pan = new THREE.Vector2();
  private az = Math.PI / 4;
  private azTarget = Math.PI / 4;
  viewStep = 0;
  zoom = 1;
  private zoomTarget = 1;
  private grid: THREE.LineSegments | null = null;
  private marker: THREE.Mesh;
  private selection: THREE.Mesh;
  private ghost: THREE.Group | null = null;
  private ghostMat = ghostMaterial();
  private wallCut = new Map<string, number>();
  /** Interior walls, each with how far up it stands (1 full, stub when cut) and a short hold. */
  private partitionViews: { p: Partition; g: THREE.Group; cut: number; hold: number }[] = [];
  private partitionFaceMat = new THREE.MeshStandardMaterial({ roughness: 0.92, side: THREE.DoubleSide });
  /** Low-poly wall border pieces (see addWallTrim). */
  private skirtMat = new THREE.MeshStandardMaterial({ color: '#dca46a', roughness: 0.8 });
  private friezeMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  private hiddenUid: string | null = null;
  onFrame: ((dt: number) => void)[] = [];
  /** Real light from lamps and windows (low-poly look only). */
  private lamps: LampLights;

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    this.scene.add(this.pets.group, this.roomGroup, this.itemGroup, this.avatarGroup);

    // Soft sky-and-floor fill plus one warm low sun for gentle floor shadows.
    this.hemi = new THREE.HemisphereLight('#fff6e8', '#d9bfa3', 1.9);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff0d6', 2.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target);
    this.lamps = new LampLights(this.scene);
    // The canvas is transparent, so the sky is the stage's own background.
    this.weather = new WeatherView(this.scene, this.hemi, this.sun, container);

    const markerGeo = new RoundedBoxGeometry(0.9, 0.02, 0.9, 2, 0.008);
    this.marker = new THREE.Mesh(markerGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false }));
    this.marker.visible = false;
    this.marker.renderOrder = 2;
    this.scene.add(this.marker);
    this.selection = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffd36b', transparent: true, opacity: 0.4, depthWrite: false }));
    this.selection.rotation.x = -Math.PI / 2;
    this.selection.visible = false;
    this.selection.renderOrder = 2;
    this.scene.add(this.selection);

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ------------------------------------------------------------ camera
  private resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
    this.updateCamera();
  }

  private updateCamera() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    const aspect = w / h;
    // On narrow (portrait) screens fit the room's width rather than height.
    const vh = (aspect < 1 ? VIEW_HEIGHT * 1.15 / aspect : VIEW_HEIGHT) / this.zoom;
    this.camera.left = (-vh * aspect) / 2;
    this.camera.right = (vh * aspect) / 2;
    this.camera.top = vh / 2;
    this.camera.bottom = -vh / 2;
    const dist = 60;
    const t = this.target.clone();
    // pan is in screen-aligned ground directions
    const right = new THREE.Vector3(Math.cos(this.az), 0, -Math.sin(this.az));
    const fwd = new THREE.Vector3(-Math.sin(this.az), 0, -Math.cos(this.az));
    t.addScaledVector(right, this.pan.x).addScaledVector(fwd, this.pan.y);
    if (this.shape?.followPlayer) {
      t.x = THREE.MathUtils.clamp(t.x, 0, this.shape.width);
      t.z = THREE.MathUtils.clamp(t.z, 0, this.shape.depth);
    }
    this.camera.position.set(
      t.x + Math.sin(this.az) * Math.cos(ELEVATION) * dist,
      t.y + Math.sin(ELEVATION) * dist,
      t.z + Math.cos(this.az) * Math.cos(ELEVATION) * dist,
    );
    this.camera.lookAt(t);
    this.focus.copy(t);
    this.camera.updateProjectionMatrix();
  }

  rotateView(dir: 1 | -1, instant = false) {
    this.viewStep = (this.viewStep + dir + 4) % 4;
    this.azTarget += (dir * Math.PI) / 2;
    if (instant) {
      this.az = this.azTarget;
      this.updateCamera();
    }
  }

  zoomBy(f: number) {
    this.zoomTarget = THREE.MathUtils.clamp(this.zoomTarget * f, this.shape?.followPlayer ? 0.3 : 0.7, 2.6);
  }

  panBy(dxPx: number, dyPx: number) {
    const h = this.container.clientHeight || 1;
    const unitsPerPx = (this.camera.top - this.camera.bottom) / h;
    this.pan.x -= dxPx * unitsPerPx;
    this.pan.y -= (dyPx * unitsPerPx) / Math.sin(ELEVATION) * 0.6;
    const lim = this.shape?.followPlayer ? Math.hypot(this.shape.width, this.shape.depth) : this.zoom * 4;
    this.pan.clampScalar(-lim, lim);
  }

  resetPan() { this.pan.set(0, 0); }

  // ------------------------------------------------------------ room
  setRoom(shape: RoomShape, layout: RoomLayout, localAvatar = '') {
    this.localAvatar = localAvatar;
    if (!shape.followPlayer) this.zoomTarget = Math.max(0.7, this.zoomTarget);
    this.shape = shape;
    this.target.set(shape.width / 2, 0.8, shape.depth / 2);
    if (shape.followPlayer) this.target.set(shape.door.x + 0.5, 0.8, shape.door.z + 0.5);
    this.pan.set(0, 0);
    this.buildGrid(shape);
    this.buildRoom(shape, layout);
  }

  refreshRenderStyle() {
    if (this.shape && this.layout) {
      this.buildRoom(this.shape, this.layout);
      this.setItemHidden(this.hiddenUid);
    }
    for (const { model } of this.avatars.values()) model.rebuildAppearance();
  }

  private buildRoom(shape: RoomShape, layout: RoomLayout) {
    for (const material of [this.floorMat, this.wallFaceMat, this.partitionFaceMat]) illustrativeMaterial(material);
    this.grass?.dispose();
    this.grass = null;
    this.insects?.dispose();
    this.insects = null;
    this.pond?.dispose();
    this.pond = null;
    this.roomGroup.clear();
    this.wallFaces = [];
    this.wallGroups.clear();
    this.wallPick.clear();
    this.wallCut.clear();

    const W = shape.width, D = shape.depth, H = shape.wallRows * WALL_ROW_HEIGHT;

    // A chunky diorama base under the floor. Outdoors it reaches further, to hold the hedge
    // or railing, on the west too when that side is open.
    const ex = shape.outdoor ? 0.7 : 0;
    const openWest = !!shape.outdoor && !shape.walls.some((w) => w.axis === 'z');
    const exW = openWest ? 0.5 : 0;
    const base = new THREE.Mesh(roomBox(W + WALL_T + 0.3 + ex + exW, 0.5, D + WALL_T + 0.3 + ex, 0.12, 3),
      new THREE.MeshStandardMaterial({ color: shape.outdoor ? '#cdb594' : lowPoly() ? '#e3c69d' : '#ead6bb', roughness: 0.9 }));
    base.position.set(W / 2 - WALL_T / 2 + 0.075 + (ex - exW) / 2, -0.25 - 0.001, D / 2 - WALL_T / 2 + 0.075 + ex / 2);
    base.receiveShadow = true;
    this.roomGroup.add(base);

    // Floor tiles (supports masked shapes): one textured plane per row run.
    if (shape.ground) {
      // What each letter means comes from shared/ground.ts. Water is drawn as a pond with
      // its `under` ground beneath the shore; everything else is one textured mesh per kind.
      const used = new Set([...shape.ground.join('')].filter(isGroundKind));
      const drawnAs = (k: GroundKind): GroundKind => GROUND[k].water?.under ?? k;
      for (const k of used) {
        if (!GROUND[k].water || this.pond) continue;
        this.pond = new Pond(shape, groundTexture(k));
        this.roomGroup.add(this.pond.mesh);
      }
      if ([...used].some((k) => GROUND[k].water?.stones)) this.buildSteppingStones(shape);
      for (const kind of new Set([...used].map(drawnAs))) {
        const geo = this.tileRuns(shape, (x, z) => {
          const surface = shape.ground![z]?.[x];
          return !!surface && isGroundKind(surface) && drawnAs(surface) === kind;
        });
        // Ground that grows (grass, meadow) turns with the seasons.
        const mat = outdoorMaterial(illustrativeMaterial(new THREE.MeshStandardMaterial({ map: groundTexture(kind), roughness: 0.95 })), false, GROUND[kind].grows ? 'grass' : undefined);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.y = GROUND[kind].raised ?? 0;
        mesh.receiveShadow = true;
        this.roomGroup.add(mesh);
      }
      // Air doodads live over growing ground and water (shared/airDoodads.ts).
      if (shape.outdoor && [...used].some((k) => GROUND[k].grows || GROUND[k].water)) {
        this.insects = new AirDoodads(shape);
        this.roomGroup.add(this.insects.group);
      }
      if (shape.outdoor && illustrative() && [...used].some((k) => GROUND[k].grows)) {
        this.grass = new Grass(shape);
        this.roomGroup.add(this.grass.mesh);
      }
      this.floorMesh = null;
      // A low hedge or railing along the open edges: south and east always, and west too
      // when there's no west wall (the Roof Terrace). Low enough to see over from any view.
      const sides: [number, number, number, number][] = [[W + 0.5, 0.42, W / 2 + 0.25, D + 0.27], [0.42, D, W + 0.27, D / 2]];
      if (openWest) sides.push([0.42, D + 0.5, -0.27, D / 2 + 0.25]);
      if (shape.edge === 'railing') this.buildRailings(sides);
      else {
        const hedgeMat = outdoorMaterial(materialFor({ c: '#80aa66', t: 'leaf' }), true, 'evergreen');
        for (const [w, d, x, z] of sides) {
          const hedge = new THREE.Mesh(new RoundedBoxGeometry(w, 0.55, d, 3, 0.16), hedgeMat);
          hedge.position.set(x, 0.275, z);
          hedge.castShadow = true; hedge.receiveShadow = true;
          hedge.userData.noPick = true;
          this.roomGroup.add(hedge);
        }
      }
    } else {
      // Rooms within the location can have their own floors; the rest uses the layout's.
      const floored = (shape.areas ?? []).filter((a) => a.floor);
      const inArea = (a: { x: number; z: number; w: number; d: number }, x: number, z: number) => x >= a.x && x < a.x + a.w && z >= a.z && z < a.z + a.d;
      for (const a of floored) {
        const mat = illustrativeMaterial(new THREE.MeshStandardMaterial({ roughness: 0.85, map: materialTexture(a.floor!) }));
        const mesh = new THREE.Mesh(this.tileRuns(shape, (x, z) => isFloorTile(shape, x, z) && inArea(a, x, z)), mat);
        mesh.receiveShadow = true;
        this.roomGroup.add(mesh);
      }
      this.floorMesh = new THREE.Mesh(this.tileRuns(shape, (x, z) => isFloorTile(shape, x, z) && !floored.some((a) => inArea(a, x, z))), this.floorMat);
      this.floorMesh.receiveShadow = true;
      this.roomGroup.add(this.floorMesh);
    }
    this.buildPartitions(shape, H);

    // Walls, each in its own group so it can be cut away when it faces the camera.
    const capMat = new THREE.MeshStandardMaterial({ color: '#f3e6d2', roughness: 0.9 });
    const aoMat = new THREE.MeshBasicMaterial({ color: '#6b4a32', transparent: true, opacity: 0.2, alphaMap: edgeTexture(), depthWrite: false });
    for (const wall of shape.walls) {
      const g = new THREE.Group();
      const faces: THREE.Mesh[] = [];
      const door = shape.door.wall === wall.id ? shape.door.u : -1;
      const startExt = wall.axis === 'x' ? WALL_T : 0;
      const pieces: [number, number, number, number][] = []; // along0, along1, y0, y1
      if (door >= 0) {
        pieces.push([-startExt, door, 0, H], [door + 1, wall.length, 0, H], [door, door + 1, DOOR_ROWS * WALL_ROW_HEIGHT, H]);
      } else pieces.push([-startExt, wall.length, 0, H]);
      for (const [a0, a1, y0, y1] of pieces) {
        const len = a1 - a0, hh = y1 - y0;
        const box = new THREE.Mesh(roomBox(len, hh, WALL_T, 0.04), capMat);
        this.placeOnWall(box, wall, a0 + len / 2, y0 + hh / 2, -WALL_T / 2);
        box.castShadow = true; box.receiveShadow = true;
        g.add(box);
        // Inner face with the wall material, UVs in world units so the pattern lines up.
        const fa0 = Math.max(a0, 0);
        const face = this.wallFace(fa0, a1, y0, y1);
        this.placeOnWall(face, wall, 0, 0, 0.002);
        face.receiveShadow = true;
        g.add(face);
        faces.push(face);
        if (lowPoly()) this.addWallTrim(g, wall, fa0, a1, y0, y1, H);
      }
      if (door >= 0) g.add(this.buildDoor(wall, door));
      // AO strip where the wall meets the floor.
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(wall.length, 0.7), aoMat);
      ao.rotation.x = -Math.PI / 2;
      const aoHolder = new THREE.Group();
      aoHolder.add(ao);
      ao.position.set(0, 0, 0.35);
      ao.rotation.set(-Math.PI / 2, 0, 0);
      this.placeOnWall(aoHolder, wall, wall.length / 2, 0.006, 0);
      this.roomGroup.add(aoHolder);
      // Invisible plane for picking wall slots.
      const pick = new THREE.Mesh(new THREE.PlaneGeometry(wall.length, H), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
      this.placeOnWall(pick, wall, wall.length / 2, H / 2, 0.01);
      pick.userData.wall = wall.id;
      g.add(pick);
      this.wallPick.set(wall.id, pick);
      this.wallFaces.push({ wall, meshes: faces });
      this.wallGroups.set(wall.id, g);
      this.roomGroup.add(g);
    }

    // Sun and its shadow camera cover the whole room.
    // The low-poly look runs a warmer, slightly brighter sun and exposure to suit its lower fill.
    const balance = lightBalance();
    this.sun.color.set(balance.sunColor);
    this.renderer.toneMappingExposure = balance.exposure;
    this.sun.position.set(W / 2 + 7, 14, D / 2 + 10);
    this.sun.target.position.set(W / 2, 0, D / 2);
    const sc = this.sun.shadow.camera;
    const ext = Math.max(W, D) * 0.85;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 60;
    sc.updateProjectionMatrix();

    this.buildingRoom = true;
    this.setLayout(layout);
    this.buildingRoom = false;
    this.weather.setRoom(shape, layout, this.allItems());
    this.updateCamera();
  }

  /** Low-poly wall border: a wooden skirting board where the piece meets the floor and a
   *  triangle frieze under the top. Both live in the wall's group, so they cut away with it. */
  private addWallTrim(g: THREE.Group, wall: WallSegment, a0: number, a1: number, y0: number, y1: number, H: number) {
    const len = a1 - a0;
    if (y0 === 0) {
      const skirt = new THREE.Mesh(roomBox(len, 0.16, 0.05, 0.012), this.skirtMat);
      this.placeOnWall(skirt, wall, a0 + len / 2, 0.08, 0.025);
      skirt.castShadow = true; skirt.receiveShadow = true;
      g.add(skirt);
    }
    const fy0 = H - 0.5, fy1 = H - 0.26;
    if (y1 >= fy1 && y0 <= fy0) {
      const frieze = this.wallFace(a0, a1, fy0, fy1);
      // The frieze texture repeats once per unit along the wall and spans the band's height.
      const uv = frieze.geometry.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) === fy0 ? 0 : 1);
      frieze.material = this.friezeMat;
      this.placeOnWall(frieze, wall, 0, 0, 0.004);
      frieze.userData.frieze = true;
      g.add(frieze);
    }
  }

  private allItems() { return [...this.items.values(), ...this.wallItems.values()]; }

  /** Is the player's own tile sheltered (under a canopy, the eaves, or indoors)? */
  sheltered(id: string): boolean {
    const t = this.avatarTile(id);
    return !t || this.weather.isCovered(t[0], t[1]);
  }

  /** Two flat, rounded stones on each stepping-stone tile (water marked `stones` in
   *  shared/ground.ts), laid in a slight zigzag so a row of them reads as a crossing. They
   *  take the outdoor wet and snow like any other low surface. */
  private buildSteppingStones(shape: RoomShape) {
    const geo = new THREE.CylinderGeometry(0.5, 0.54, 1, 14);
    const mats = ['#cfc6b8', '#bdb3a4', '#d9d1c4'].map((c) => outdoorMaterial(materialFor({ c, role: 'hard' })));
    const g = new THREE.Group();
    for (let z = 0; z < shape.depth; z++) for (let x = 0; x < shape.width; x++) {
      if (!groundAtTile(shape, x, z)?.water?.stones) continue;
      for (let i = 0; i < 2; i++) {
        // A fixed scatter per tile, so the stones are the same from every view and visit.
        const h = Math.abs(Math.sin(x * 91.7 + z * 37.3 + i * 13.1) * 43758.5453) % 1;
        const stone = new THREE.Mesh(geo, mats[Math.floor(h * mats.length)]);
        const r = 0.36 + h * 0.06;
        stone.scale.set(r, 0.07, r * (0.85 + h * 0.2));
        stone.position.set(x + 0.3 + i * 0.42 + (h - 0.5) * 0.08, 0.035, z + 0.5 + (i ? -0.12 : 0.12) + (h - 0.5) * 0.1);
        stone.rotation.y = h * 6;
        stone.castShadow = true; stone.receiveShadow = true;
        g.add(stone);
      }
    }
    g.traverse((o) => { o.userData.noPick = true; });
    this.roomGroup.add(g);
  }

  /** Painted railings along open edges, each given as the hedge's box [w, d, x, z]: a
   *  post every tile, a top rail and a mid rail. Waist-high, so nobody is hidden behind it. */
  private buildRailings(sides: [number, number, number, number][]) {
    const mat = outdoorMaterial(materialFor({ c: '#5f6b66', role: 'metal' }));
    const capMat = outdoorMaterial(materialFor({ c: '#e9e1d2', role: 'wood' }));
    const H = 0.78;
    const post = new THREE.CylinderGeometry(0.035, 0.035, H, 8);
    const g = new THREE.Group();
    for (const [w, d, x, z] of sides) {
      const alongX = w > d, len = alongX ? w : d;
      const at = (t: number): [number, number] => alongX ? [x - len / 2 + t, z] : [x, z - len / 2 + t];
      const n = Math.max(1, Math.round(len - 0.1)); // about one post per tile, one at each end
      for (let i = 0; i <= n; i++) {
        const p = new THREE.Mesh(post, mat);
        const [px, pz] = at(0.05 + (i * (len - 0.1)) / n);
        p.position.set(px, H / 2, pz);
        p.castShadow = true;
        g.add(p);
      }
      for (const [y, thick, m] of [[H, 0.07, capMat], [H * 0.5, 0.035, mat]] as const) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : thick, thick, alongX ? thick : len), m);
        rail.position.set(x, y, z);
        rail.castShadow = true;
        g.add(rail);
      }
    }
    g.traverse((o) => { o.userData.noPick = true; });
    this.roomGroup.add(g);
  }

  /** Interior walls: wallpaper on both faces, a lintel over each doorway, one group each
   *  so it can drop to a stub while it hides someone (see updatePartitions). */
  private buildPartitions(shape: RoomShape, H: number) {
    this.partitionViews = [];
    const T = WALL_T * 0.8;
    const capMat = new THREE.MeshStandardMaterial({ color: '#f3e6d2', roughness: 0.9 });
    const trim = new THREE.MeshStandardMaterial({ color: '#dca46a', roughness: 0.8 });
    const doorTop = DOOR_ROWS * WALL_ROW_HEIGHT;
    for (const p of shape.partitions ?? []) {
      const g = new THREE.Group();
      const pieces: [number, number, number, number][] = []; // along0, along1, y0, y1
      let start = 0;
      for (let i = 0; i <= p.length; i++) {
        if (i < p.length && !p.doors.includes(i)) continue;
        if (i > start) pieces.push([start, i, 0, H]);
        if (i < p.length) pieces.push([i, i + 1, doorTop, H]);
        start = i + 1;
      }
      for (const [a0, a1, y0, y1] of pieces) {
        const len = a1 - a0, hh = y1 - y0;
        const box = new THREE.Mesh(roomBox(len, hh, T, 0.03), capMat);
        this.placeOnWall(box, p, a0 + len / 2, y0 + hh / 2, 0);
        box.castShadow = true; box.receiveShadow = true;
        g.add(box);
        for (const side of [1, -1]) {
          const face = this.wallFace(a0, a1, y0, y1);
          face.material = this.partitionFaceMat;
          this.placeOnWall(face, p, 0, 0, side * (T / 2 + 0.003));
          face.receiveShadow = true;
          g.add(face);
        }
      }
      // A wooden frame round each doorway.
      for (const d of p.doors) {
        for (const [along, w, y, h] of [[d + 0.04, 0.08, doorTop / 2, doorTop], [d + 0.96, 0.08, doorTop / 2, doorTop], [d + 0.5, 1.0, doorTop, 0.1]]) {
          const post = new THREE.Mesh(roomBox(w, h, T + 0.06, 0.02), trim);
          this.placeOnWall(post, p, along, y, 0);
          post.castShadow = true;
          g.add(post);
        }
      }
      this.roomGroup.add(g);
      this.partitionViews.push({ p, g, cut: 1, hold: 0 });
    }
  }

  /** Flat geometry covering the tiles where `include` is true, merged into row runs. */
  private tileRuns(shape: RoomShape, include: (x: number, z: number) => boolean): THREE.BufferGeometry {
    const W = shape.width, D = shape.depth;
    const geo = new THREE.BufferGeometry();
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let z = 0; z < D; z++) {
      let x = 0;
      while (x < W) {
        if (!include(x, z)) { x++; continue; }
        let x1 = x;
        while (x1 < W && include(x1, z)) x1++;
        const i = pos.length / 3;
        pos.push(x, 0, z, x1, 0, z, x1, 0, z + 1, x, 0, z + 1);
        uv.push(x / 2, -z / 2, x1 / 2, -z / 2, x1 / 2, -(z + 1) / 2, x / 2, -(z + 1) / 2);
        idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
        x = x1;
      }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  private placeOnWall(obj: THREE.Object3D, wall: WallSegment, along: number, y: number, out: number) {
    if (wall.axis === 'x') {
      obj.position.set(wall.x + along, y, wall.z + out);
      obj.rotation.y = 0;
    } else {
      obj.position.set(wall.x + out, y, wall.z + along);
      obj.rotation.y = Math.PI / 2;
    }
    // Rotating a z-axis wall by +90° flips the local x direction; mirror it back.
    if (wall.axis === 'z') obj.scale.x = -Math.abs(obj.scale.x || 1);
  }

  private wallFace(a0: number, a1: number, y0: number, y1: number): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([a0, y0, 0, a1, y0, 0, a1, y1, 0, a0, y1, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([a0, y0, a1, y0, a1, y1, a0, y1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    return new THREE.Mesh(g, this.wallFaceMat);
  }

  private buildDoor(wall: WallSegment, u: number): THREE.Group {
    const g = new THREE.Group();
    const h = DOOR_ROWS * WALL_ROW_HEIGHT;
    const trim = new THREE.MeshStandardMaterial({ color: '#dca46a', roughness: 0.8 });
    const panel = new THREE.MeshStandardMaterial({ color: '#9cc7b4', roughness: 0.75 });
    const add = (m: THREE.Mesh, along: number, y: number, out: number) => { this.placeOnWall(m, wall, along, y, out); m.castShadow = true; g.add(m); };
    add(new THREE.Mesh(roomBox(0.86, h - 0.06, 0.08, 0.03), panel), u + 0.5, (h - 0.06) / 2, -WALL_T + 0.08);
    add(new THREE.Mesh(roomBox(0.1, h + 0.08, 0.1, 0.03), trim), u + 0.02, (h + 0.08) / 2, 0.03);
    add(new THREE.Mesh(roomBox(0.1, h + 0.08, 0.1, 0.03), trim), u + 0.98, (h + 0.08) / 2, 0.03);
    add(new THREE.Mesh(roomBox(1.08, 0.12, 0.12, 0.04), trim), u + 0.5, h + 0.04, 0.03);
    add(new THREE.Mesh(lowPoly() ? facet(new THREE.SphereGeometry(0.055, 8, 5)) : new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshStandardMaterial({ color: '#d8b36a', roughness: 0.4 })), u + 0.78, 1.0, -WALL_T + 0.16);
    const win = new THREE.Mesh(lowPoly() ? roomBox(0.42, 0.42, 0.04, 0.015) : new RoundedBoxGeometry(0.4, 0.4, 0.04, 2, 0.12), new THREE.MeshStandardMaterial({ color: '#d6ecf7', emissive: '#d6ecf7', emissiveIntensity: 0.5 }));
    add(win, u + 0.5, 1.5, -WALL_T + 0.13);
    // Welcome mat on the door tile.
    const mat = new THREE.Mesh(roomBox(0.8, 0.03, 0.55, 0.012), new THREE.MeshStandardMaterial({ color: tone('#c47a5a'), roughness: 0.95 }));
    this.placeOnWall(mat, wall, u + 0.5, 0.015, 0.36);
    mat.receiveShadow = true;
    g.add(mat);
    return g;
  }

  private buildGrid(shape: RoomShape) {
    if (this.grid) this.scene.remove(this.grid);
    const pts: number[] = [];
    for (let z = 0; z < shape.depth; z++) for (let x = 0; x < shape.width; x++) {
      if (!isFloorTile(shape, x, z)) continue;
      pts.push(x, 0.02, z, x + 1, 0.02, z, x, 0.02, z, x, 0.02, z + 1);
      if (!isFloorTile(shape, x + 1, z)) pts.push(x + 1, 0.02, z, x + 1, 0.02, z + 1);
      if (!isFloorTile(shape, x, z + 1)) pts.push(x, 0.02, z + 1, x + 1, 0.02, z + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.grid = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.28, depthWrite: false }));
    this.grid.visible = false;
    this.scene.add(this.grid);
  }

  setGrid(on: boolean) { if (this.grid) this.grid.visible = on; }

  setLayout(layout: RoomLayout) {
    this.layout = layout;
    this.grass?.setLayout(layout);
    this.insects?.setLayout(layout);
    // Materials
    const ft = materialTexture(layout.floor);
    if (this.floorMat.map !== ft) { this.floorMat.map = ft; this.floorMat.needsUpdate = true; }
    // Outdoors the walls are the building's brick facade, whatever the layout says.
    const wt = this.shape?.outdoor ? facadeTexture() : materialTexture(layout.wall);
    if (this.wallFaceMat.map !== wt) { this.wallFaceMat.map = wt; this.wallFaceMat.needsUpdate = true; }
    if (this.partitionFaceMat.map !== wt) { this.partitionFaceMat.map = wt; this.partitionFaceMat.needsUpdate = true; }
    if (lowPoly()) {
      const wallColour = MATERIALS[layout.wall]?.colors[0] ?? '#f6e9cf';
      const ft2 = borderTexture(wallColour, tone('#dca46a'), '#d98f98');
      if (this.friezeMat.map !== ft2) { this.friezeMat.map = ft2; this.friezeMat.needsUpdate = true; }
    }

    // Floor items: rebuild only what changed.
    const seen = new Set<string>();
    for (const it of layout.items) {
      seen.add(it.uid);
      const key = `${it.def}|${it.x}|${it.z}|${it.rot}|${it.parent ?? ''}|${it.finish ?? ''}|${styleKey()}`;
      let obj = this.items.get(it.uid);
      if (obj && obj.userData.key === key) continue;
      const def = FURNITURE[it.def];
      if (!def) continue;
      if (!obj || obj.userData.def !== it.def || obj.userData.finish !== it.finish || obj.userData.style !== styleKey()) {
        if (obj) this.itemGroup.remove(obj);
        obj = buildFurniture(def, { shadows: true, contact: !it.parent, finish: it.finish });
        obj.userData.finish = it.finish;
        obj.userData.def = it.def;
        obj.userData.style = styleKey();
        obj.userData.pop = 1;
        this.itemGroup.add(obj);
        this.items.set(it.uid, obj);
      }
      if (obj.userData.key) obj.userData.pop = 0.7;
      obj.userData.key = key;
      obj.userData.uid = it.uid;
      this.placeFloorObject(obj, def, it.x, it.z, it.rot, it.parent ? this.surfaceHeight(it.parent, layout) : 0);
      if (illustrative() && this.shape?.outdoor && def.height >= 1.8) {
        // Use the body so the bounds include overhanging roofs but exclude halos and contact shadows.
        obj.updateWorldMatrix(true, false);
        this.occluderBounds.set(obj, new THREE.Box3().setFromObject(obj.children[0]));
      }
    }
    for (const [uid, obj] of this.items) if (!seen.has(uid)) { this.itemGroup.remove(obj); this.items.delete(uid); }

    // Wall items
    const seenW = new Set<string>();
    for (const it of layout.wallItems) {
      seenW.add(it.uid);
      const key = `${it.def}|${it.wall}|${it.u}|${it.v}|${it.finish ?? ''}|${styleKey()}`;
      let obj = this.wallItems.get(it.uid);
      if (obj && obj.userData.key === key) continue;
      const def = FURNITURE[it.def];
      const wall = this.shape?.walls.find((w) => w.id === it.wall);
      if (!def || !wall) continue;
      if (obj) this.itemGroup.remove(obj);
      obj = buildFurniture(def, { shadows: true, finish: it.finish });
      // Merge, so what buildFurniture set (a window's light, animations) survives.
      Object.assign(obj.userData, { key, uid: it.uid, wallItem: true, wall: it.wall, pop: 1 });
      this.placeWallObject(obj, def, wall, it.u, it.v);
      this.itemGroup.add(obj);
      this.wallItems.set(it.uid, obj);
    }
    for (const [uid, obj] of this.wallItems) if (!seenW.has(uid)) { this.itemGroup.remove(obj); this.wallItems.delete(uid); }
    // During setRoom the weather view still has the previous room; it catches up there.
    this.lamps.setItems(this.allItems(), !!this.shape?.outdoor);
    if (!this.buildingRoom) this.weather.setLayout(layout, this.allItems());
  }
  private buildingRoom = false;

  private surfaceHeight(parentUid: string, layout: RoomLayout) {
    const p = layout.items.find((i) => i.uid === parentUid);
    return (p && FURNITURE[p.def]?.surface) || 0;
  }

  private placeFloorObject(obj: THREE.Object3D, def: FurnitureDef, x: number, z: number, rot: Rot, y: number) {
    const [cx, cz] = footprintCentre(def, x, z, rot);
    obj.position.set(cx, y, cz);
    obj.rotation.y = (rot * Math.PI) / 2;
  }

  private placeWallObject(obj: THREE.Object3D, def: FurnitureDef, wall: WallSegment, u: number, v: number) {
    const along = u + def.size[0] / 2;
    const y = v * WALL_ROW_HEIGHT;
    if (wall.axis === 'x') { obj.position.set(wall.x + along, y, wall.z + 0.01); obj.rotation.y = 0; }
    else { obj.position.set(wall.x + 0.01, y, wall.z + along); obj.rotation.y = Math.PI / 2; }
    // In the item's frame the wall runs from -along to length - along (less its thickness at the corner).
    fitWindowLight(obj, y, -along + WALL_T, wall.length - along);
  }

  // ------------------------------------------------------------ edit visuals
  showGhost(defId: string | null, place?: { x: number; z: number; rot: Rot; y: number } | { wall: string; u: number; v: number }, ok = true) {
    if (!defId || !place) {
      if (this.ghost) { this.scene.remove(this.ghost); this.ghost = null; }
      return;
    }
    const def = FURNITURE[defId];
    if (!def) return;
    if (!this.ghost || this.ghost.userData.def !== defId) {
      if (this.ghost) this.scene.remove(this.ghost);
      this.ghost = buildFurniture(def, { ghost: this.ghostMat });
      this.ghost.userData.def = defId;
      this.ghost.renderOrder = 5;
      this.scene.add(this.ghost);
    }
    this.ghostMat.color.set(ok ? '#86dc92' : '#f08a7e');
    this.ghostMat.emissive.set(ok ? '#2d6a36' : '#7a2a22');
    if ('wall' in place) {
      const wall = this.shape?.walls.find((w) => w.id === place.wall);
      if (wall) this.placeWallObject(this.ghost, def, wall, place.u, place.v);
      this.ghost.position.addScaledVector(wall?.axis === 'x' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), 0.03);
    } else {
      this.placeFloorObject(this.ghost, def, place.x, place.z, place.rot, place.y + 0.01);
    }
  }

  /** Hide the real object while it is being moved (the ghost stands in for it). */
  setItemHidden(uid: string | null) {
    this.hiddenUid = uid;
    const kids = new Set(uid ? (this.layout?.items.filter((i) => i.parent === uid) ?? []).map((k) => k.uid) : []);
    for (const [id, obj] of this.items) obj.visible = id !== uid && !kids.has(id);
  }

  showSelection(uid: string | null) {
    const it = uid ? this.layout?.items.find((i) => i.uid === uid) : null;
    const wi = uid ? this.layout?.wallItems.find((i) => i.uid === uid) : null;
    if (it) {
      const def = FURNITURE[it.def];
      const [w, d] = dims(def, it.rot);
      const [cx, cz] = footprintCentre(def, it.x, it.z, it.rot);
      this.selection.scale.set(w + 0.1, d + 0.1, 1);
      this.selection.rotation.set(-Math.PI / 2, 0, 0);
      this.selection.position.set(cx, (it.parent ? this.surfaceHeight(it.parent, this.layout!) : 0) + 0.025, cz);
      this.selection.visible = true;
    } else if (wi) {
      const def = FURNITURE[wi.def];
      const wall = this.shape!.walls.find((w) => w.id === wi.wall)!;
      this.selection.scale.set(def.size[0] + 0.1, def.size[1] * WALL_ROW_HEIGHT + 0.1, 1);
      const along = wi.u + def.size[0] / 2, y = wi.v * WALL_ROW_HEIGHT + (def.size[1] * WALL_ROW_HEIGHT) / 2;
      this.selection.rotation.set(0, wall.axis === 'x' ? 0 : Math.PI / 2, 0);
      if (wall.axis === 'x') this.selection.position.set(wall.x + along, y, wall.z + 0.02);
      else this.selection.position.set(wall.x + 0.02, y, wall.z + along);
      this.selection.visible = true;
    } else this.selection.visible = false;
  }

  showMarker(tile: [number, number] | null, colour = '#ffffff') {
    if (!tile) { this.marker.visible = false; return; }
    this.marker.visible = true;
    (this.marker.material as THREE.MeshBasicMaterial).color.set(colour);
    this.marker.position.set(tile[0] + 0.5, 0.012, tile[1] + 0.5);
  }

  // ------------------------------------------------------------ avatars
  addAvatar(o: Occupant, serverOffset: number) {
    this.removeAvatar(o.userId);
    const model = new AvatarModel(o.avatar);
    model.root.userData.avatar = o.userId;
    const av: AvatarView = { model, x: o.x, z: o.z, from: [o.x, o.z], path: [], start: 0, facing: o.facing, targetFacing: o.facing, sitAfter: null, soak: 0, splashIn: 0, puffIn: -1 };
    if (o.path.length) {
      av.path = o.path;
      av.start = performance.now() - (Date.now() + serverOffset - o.pathStart);
      if (o.state === 'sit' && o.sitY !== undefined) av.sitAfter = { y: o.sitY, facing: o.facing };
    } else if (o.state === 'sit' && o.sitY !== undefined) {
      model.setSit(o.sitY);
    } else if (o.state === 'dance') model.state = 'dance';
    this.avatars.set(o.userId, av);
    this.avatarGroup.add(model.root);
    this.syncAvatar(av);
  }

  removeAvatar(id: string) {
    const av = this.avatars.get(id);
    if (av) { this.avatarGroup.remove(av.model.root); this.avatars.delete(id); }
  }

  clearAvatars() { for (const id of [...this.avatars.keys()]) this.removeAvatar(id); }

  moveAvatar(id: string, from: [number, number], path: [number, number][], startedAgo: number, sit?: { y: number; facing: number }) {
    const av = this.avatars.get(id);
    if (!av) return;
    // Walk from wherever we are drawn now, through the server's start tile.
    av.from = [av.x, av.z];
    av.path = [from, ...path];
    av.start = performance.now() - startedAgo;
    av.sitAfter = sit ?? null;
    av.model.state = 'stand';
  }

  emote(id: string, kind: 'wave' | 'dance' | 'stand') {
    const av = this.avatars.get(id);
    if (!av) return;
    if (kind === 'wave') { av.model.wave(); av.puffIn = 0.35; }
    if (kind === 'dance') av.model.state = 'dance';
    if (kind === 'stand') av.model.state = 'stand';
  }

  /** The weather on one avatar: the umbrella goes up out in rain or snow, rain soaks
   *  them, a wave in falling snow throws up a puff and dancing in the rain splashes.
   *  All of it is worked out on each screen from shared positions and weather. */
  private weatherOn(av: AvatarView, dt: number) {
    const fx = this.weather.fx;
    const exposed = this.weather.isOutdoor && !this.weather.isCovered(Math.round(av.x), Math.round(av.z));
    av.model.umbrellaWanted = exposed && umbrellaWeather(fx);
    av.soak = stepSoak(av.soak, fx, exposed, av.model.umbrellaOpen, dt);
    av.model.setSoak(av.soak);
    if (av.puffIn >= 0 && (av.puffIn -= dt) < 0 && exposed && fx.snow > 0.1) {
      this.weather.puffAt(av.model.waveHand(this.puffTmp));
    }
    if (exposed && fx.rain > 0.1 && av.model.state === 'dance' && !av.model.walking && (av.splashIn -= dt) < 0) {
      av.splashIn = 0.12 + Math.random() * 0.12;
      const a = Math.random() * Math.PI * 2, r = 0.1 + Math.random() * 0.2;
      this.weather.splashAt(av.x + 0.5 + Math.cos(a) * r, av.z + 0.5 + Math.sin(a) * r);
    }
  }
  private puffTmp = new THREE.Vector3();

  setLook(id: string, look: AvatarLook) { this.avatars.get(id)?.model.setLook(look); }

  avatarScreen(id: string): { x: number; y: number } | null {
    const av = this.avatars.get(id);
    if (!av) return null;
    return this.toScreen(new THREE.Vector3(av.x + 0.5, av.model.topY(), av.z + 0.5));
  }

  avatarTile(id: string): [number, number] | null {
    const av = this.avatars.get(id);
    return av ? [Math.round(av.x), Math.round(av.z)] : null;
  }

  toScreen(p: THREE.Vector3) {
    const v = p.clone().project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: ((v.x + 1) / 2) * r.width + r.left, y: ((1 - v.y) / 2) * r.height + r.top };
  }

  /** Screen position of a tile centre (handy for tests and tooltips). */
  tileScreen(x: number, z: number, y = 0) { return this.toScreen(new THREE.Vector3(x + 0.5, y, z + 0.5)); }

  itemScreen(uid: string): { x: number; y: number } | null {
    const obj = this.items.get(uid) ?? this.wallItems.get(uid);
    if (!obj) return null;
    const box = new THREE.Box3().setFromObject(obj);
    return this.toScreen(new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y + 0.2, (box.min.z + box.max.z) / 2));
  }

  private syncAvatar(av: AvatarView) {
    av.model.root.position.set(av.x + 0.5, 0, av.z + 0.5);
    av.model.root.rotation.y = av.facing;
  }

  // ------------------------------------------------------------ picking
  pick(clientX: number, clientY: number, opts: { items?: boolean; walls?: boolean; avatars?: boolean } = {}): PickResult {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const out: PickResult = { tile: null, item: null, itemPoint: null, wallItem: null, wall: null, avatar: null };

    const floorHit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), floorHit) && this.shape) {
      const tx = Math.floor(floorHit.x), tz = Math.floor(floorHit.z);
      if (isFloorTile(this.shape, tx, tz)) out.tile = [tx, tz];
    }
    if (opts.avatars) {
      out.pet = this.raycaster.intersectObjects(this.pets.group.children, true)[0]?.object.userData.pet;
      const boxes = [...this.avatars.entries()].map(([id, av]) => { av.model.hitbox.userData.avatar = id; return av.model.hitbox; });
      const hit = this.raycaster.intersectObjects(boxes, false)[0];
      if (hit) out.avatar = hit.object.userData.avatar;
    }
    if (opts.items || opts.walls) {
      const targets: THREE.Object3D[] = [];
      if (opts.items) for (const obj of [...this.items.values(), ...this.wallItems.values()]) if (obj.visible && this.objectShown(obj)) targets.push(obj);
      if (opts.walls) for (const [id, m] of this.wallPick) if ((this.wallCut.get(id) ?? 1) > 0.5) targets.push(m);
      const hits = this.raycaster.intersectObjects(targets, true).filter((h) => !h.object.userData.noPick && !(h.object as THREE.Sprite).isSprite);
      for (const h of hits) {
        let o: THREE.Object3D | null = h.object;
        while (o && !o.userData.uid && !o.userData.wall) o = o.parent;
        if (!o) continue;
        if (o.userData.wall && !o.userData.uid) {
          if (!out.wall) out.wall = this.wallCoords(o.userData.wall, h.point);
          continue;
        }
        if (out.item || out.wallItem) continue;
        if (o.userData.wallItem) out.wallItem = this.layout?.wallItems.find((w) => w.uid === o!.userData.uid) ?? null;
        else { out.item = this.layout?.items.find((i) => i.uid === o!.userData.uid) ?? null; out.itemPoint = h.point.clone(); }
        if (!opts.walls) break;
      }
    }
    return out;
  }

  private objectShown(obj: THREE.Object3D) {
    // Faded occluders let clicks through to whatever is behind them.
    if (obj.userData.faded) return false;
    if (!obj.userData.wallItem) return true;
    return (this.wallCut.get(obj.userData.wall) ?? 1) > 0.5;
  }

  private wallCoords(id: string, p: THREE.Vector3) {
    const wall = this.shape!.walls.find((w) => w.id === id)!;
    const along = wall.axis === 'x' ? p.x - wall.x : p.z - wall.z;
    return { id, along, y: p.y };
  }

  // ------------------------------------------------------------ per-frame
  /** A wall faces the camera when its inward normal points away from the viewer: cut it down. */
  private updateWallVisibility(instant = false) {
    if (!this.shape) return;
    const dx = Math.sin(this.az), dz = Math.cos(this.az);
    for (const wall of this.shape.walls) {
      const dot = wall.axis === 'x' ? dz : dx;
      const want = dot > 0.05 ? 1 : 0;
      const cur = this.wallCut.get(wall.id) ?? want;
      const next = instant ? want : cur + (want - cur) * 0.18;
      this.wallCut.set(wall.id, next);
      const g = this.wallGroups.get(wall.id);
      if (g) {
        const H = this.shape.wallRows * WALL_ROW_HEIGHT;
        g.scale.y = Math.max(0.12 / H, next);
        for (const child of g.children) if (child.userData.frieze) child.visible = next > 0.6;
      }
      const up = next > 0.6;
      for (const obj of this.wallItems.values()) {
        if (obj.userData.wall !== wall.id) continue;
        // A window's sunlit patch is on the floor, so it stays when its wall is cut away.
        obj.visible = obj.userData.uid !== this.hiddenUid && (up || !!obj.userData.floorLight);
        if (obj.userData.floorLight) for (const child of obj.children) child.visible = up || !!child.userData.floorLight;
      }
    }
  }

  /** An interior wall drops to a stub while it stands between the camera and anyone in the
   *  room, and stands back up a moment after they've moved on. The camera is orthographic,
   *  so each check is one parallel ray from a character's feet, waist or head towards it. */
  private updatePartitions(dt: number) {
    if (!this.partitionViews.length || !this.shape) return;
    const H = this.shape.wallRows * WALL_ROW_HEIGHT;
    const doorTop = DOOR_ROWS * WALL_ROW_HEIGHT;
    const ce = Math.cos(ELEVATION);
    const dx = Math.sin(this.az) * ce, dy = Math.sin(ELEVATION), dz = Math.cos(this.az) * ce;
    for (const v of this.partitionViews) {
      const { p } = v;
      const dn = p.axis === 'x' ? dz : dx; // ray direction across the wall
      let hides = false;
      if (Math.abs(dn) > 1e-4) {
        check: for (const av of this.avatars.values()) {
          const ax = av.x + 0.5, az = av.z + 0.5;
          const t = p.axis === 'x' ? (p.z - az) / dn : (p.x - ax) / dn;
          if (t <= 0) continue; // the wall is behind them, not between them and the camera
          for (const y of [0.3, 0.9, 1.5]) {
            const hy = y + t * dy;
            if (hy > H) continue; // the ray clears the top of the wall
            const along = p.axis === 'x' ? ax + t * dx - p.x : az + t * dz - p.z;
            if (along < -0.1 || along > p.length + 0.1) continue;
            const slot = Math.floor(along), frac = along - slot;
            if (p.doors.includes(slot) && hy < doorTop - 0.05 && frac > 0.1 && frac < 0.9) continue; // seen through a doorway
            hides = true;
            break check;
          }
        }
      }
      v.hold = hides ? 0.5 : Math.max(0, v.hold - dt);
      const want = v.hold > 0 ? 0 : 1;
      v.cut += (want - v.cut) * Math.min(1, dt * 10);
      v.g.scale.y = Math.max(0.12 / H, v.cut);
    }
  }

  /** Outdoors, tall things (houses, trees, lamp posts) aren't walls, so they can't drop to a
   *  stub. Instead, any that stand between the camera and the view fade to see-through, so
   *  every one of the four views stays readable. Flats keep their furniture solid. */
  private updateOccluders() {
    const outdoor = !!this.shape?.outdoor;
    const dx = Math.sin(this.az), dz = Math.cos(this.az); // ground direction towards the camera
    const avatar = outdoor && illustrative() ? this.avatars.get(this.localAvatar) : undefined;
    if (avatar) {
      this.avatarSightline.origin.set(avatar.x + 0.5, 0.85, avatar.z + 0.5);
      this.avatarSightline.direction.set(dx * Math.cos(ELEVATION), Math.sin(ELEVATION), dz * Math.cos(ELEVATION));
    }
    for (const obj of this.items.values()) {
      const def = FURNITURE[obj.userData.def];
      let want = false;
      if (outdoor && def && !def.rug && def.height >= 1.8) {
        const front = (obj.position.x - this.focus.x) * dx + (obj.position.z - this.focus.z) * dz;
        want = front > 1 + Math.max(def.size[0], def.size[1]) / 2;
      }
      if (!want && avatar) {
        const bounds = this.occluderBounds.get(obj);
        want = !!bounds && this.avatarSightline.intersectsBox(bounds);
      }
      if (want !== !!obj.userData.faded) this.setFaded(obj, want);
    }
  }

  private setFaded(obj: THREE.Object3D, on: boolean) {
    obj.userData.faded = on;
    obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.noPick) return;
      if (on) {
        mesh.userData.solidMat = mesh.material;
        const base = mesh.material as THREE.Material;
        let faded = this.fadeMats.get(base);
        if (!faded) {
          faded = base.clone();
          if (illustrative()) {
            faded.onBeforeCompile = base.onBeforeCompile;
            faded.customProgramCacheKey = base.customProgramCacheKey;
          }
          faded.transparent = true;
          faded.opacity = 0.28;
          this.fadeMats.set(base, faded);
        }
        mesh.material = faded;
      } else if (mesh.userData.solidMat) {
        mesh.material = mesh.userData.solidMat;
        delete mesh.userData.solidMat;
      }
    });
  }

  private frame() {
    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.elapsedTime;
    const now = performance.now();

    // Ease rotation and zoom.
    this.az += (this.azTarget - this.az) * Math.min(1, dt * 9);
    if (Math.abs(this.azTarget - this.az) < 0.0005) this.az = this.azTarget;
    this.zoom += (this.zoomTarget - this.zoom) * Math.min(1, dt * 10);
    if (this.shape?.followPlayer) {
      const av = this.avatars.get(this.localAvatar);
      if (av) {
        const overview = 1 - THREE.MathUtils.smoothstep(this.zoom, 0.3, 0.8);
        this.target.x = THREE.MathUtils.lerp(av.x + 0.5, this.shape.width / 2, overview);
        this.target.z = THREE.MathUtils.lerp(av.z + 0.5, this.shape.depth / 2, overview);
      }
    }
    this.updateCamera();
    this.updateWallVisibility();
    this.updateOccluders();
    this.updatePartitions(dt);
    // Time of day: the sun (the moon after dark) circles the room once a game day, and lamps glow brighter at night.
    const day = dayLook(Date.now() + this.serverOffset);
    this.sun.position.copy(this.sun.target.position).add(sunOffset(day.minute, this.sunTmp));
    this.lamps.update(this.focus, dt, t, day.day);

    // Pop-in for newly placed items.
    for (const obj of [...this.items.values(), ...this.wallItems.values()]) {
      obj.userData.animateFurniture?.(t);
      if (obj.userData.pop > 0) {
        obj.userData.pop = Math.max(0, obj.userData.pop - dt * 4);
        const k = Math.sin(obj.userData.pop * Math.PI);
        obj.scale.set(1 + k * 0.12, 1 - k * 0.08, 1 + k * 0.12);
      }
    }

    for (const av of this.avatars.values()) {
      if (av.path.length) {
        const p = positionAlong(av.from, av.path, WALK_SPEED, now - av.start);
        av.x = p.x; av.z = p.z;
        if (p.heading !== null && !p.done) av.targetFacing = p.heading;
        av.model.walking = !p.done;
        if (p.done) {
          av.path = [];
          if (av.sitAfter) { av.model.setSit(av.sitAfter.y); av.targetFacing = av.sitAfter.facing; }
        }
      } else av.model.walking = false;
      let d = av.targetFacing - av.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      av.facing += d * Math.min(1, dt * 12);
      this.weatherOn(av, dt);
      av.model.update(dt, t);
      this.syncAvatar(av);
      if (av.model.walking) this.grass?.disturb(av.x + 0.5, av.z + 0.5);
    }
    this.pets.frame(Date.now() + this.serverOffset);
    this.weather.update(dt, Date.now() + this.serverOffset, now, t);
    this.pond?.update(dt, this.weather.fx);
    this.grass?.update(dt, this.weather.ground.snow);
    this.insects?.update(dt, day.day, this.weather.fx, this.weather.ground.snow, this.weather.seasonWeights);
    // Draw order: nearer avatars on top for overlapping bubbles is handled by DOM; nothing to sort here.
    for (const fn of this.onFrame) fn(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
