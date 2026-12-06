// The 3D view. It reads game state and draws it; it never changes it.

import * as THREE from 'three';
import { stillFrame } from '../still';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FURNITURE, MATERIALS } from '../../../shared/catalogue';
import type { RoomBoards } from '../../../shared/boardGame';
import { GO_PRIZE, GO_SIZE } from '../../../shared/go';
import { REVERSI_PRIZE, REVERSI_SIZE } from '../../../shared/reversi';
import { CHESS_PRIZE, type ChessBoard } from '../../../shared/chess';
import { chessBoardParts, chessPositionParts } from '../../../shared/furniture/chessSet';
import { C, PAL } from '../../../shared/furniture/parts';
import { positionAlong } from '../../../shared/pathfinding';
import type { AvatarShape } from '../../../shared/quizCombinations';
import { cells, footprintCentre, dims, workStandSlot } from '../../../shared/placement';
import { attachPixelArt, hiddenArt } from './pixelArt';
import { WALK_SPEED } from '../../../shared/protocol';
import { stepSoak, umbrellaWeather } from '../../../shared/weather';
import { SNOW_WHITE, snowballs, snowmanDone, snowmanLook, type SnowmanState } from '../../../shared/snowman';
import { DOOR_ROWS, doorFrame, doorways, isFloorTile, STAIR_STEPS, stairStep, stairTiles, WALL_ROW_HEIGHT } from '../../../shared/rooms';
import { BALCONY_SHAPE_ID, type SeenWindow } from '../../../shared/balcony';
import { windowDef, windowPane } from '../../../shared/windows';
import type { AvatarLook, Doorway, FurnitureDef, Occupant, Partition, PlacedItem, PlacedWallItem, RoomLayout, RoomShape, Rot, Side, WallSegment } from '../../../shared/types';
import type { WindowView } from '../../../shared/windows';
import { PetView } from './pets';
import { AvatarModel } from './avatar';
import { MAT_STACK_MAX } from '../../../shared/post';
import { attachPins } from './pinboard';
import { LampLights } from './lamps';
import { fitWindowLight } from './windows';
import { facet } from './lowpoly';
import { borderTexture } from './lowpolyTextures';
import { buildFurniture, disposeFurniture, ghostMaterial, materialFor, setBuildingGlow } from './models';
import { GROUND_TINT, lightBalance, lowPoly, styleKey, styleRadius, tone } from './style';
import { edgeTexture, facadeTexture, groundTexture, materialTexture } from './textures';
import { outdoorMaterial, WeatherView } from './weather';
import { GROUND, groundAtTile, isGroundKind, type GroundKind } from '../../../shared/ground';
import { dayLook, sunOffset } from './daylight';
import { Pond } from './pond';
import { AirDoodads } from './airDoodads';
import { Backdrop, renderTexture } from './backdrop';
import { AmbientPeople } from './ambientPeople';
import { backdropFor, floorOf, GARDEN_LANE_DROP, type Address, type BackdropDef, type CourtFigure, type CourtView, type NeighbourBalcony } from '../../../shared/backdrops';
import { WILLOW_LANE_ROAD } from '../../../shared/village';
import { placeMap, SLAB_MARGIN, spotFor } from '../../../shared/placeMaps';
import { BACKDROP_MIN_ZOOM, cameraDirection, ELEVATION, FOLLOW_MIN_ZOOM, MAX_ZOOM, MIN_ZOOM, PORTRAIT_STRETCH, VIEW_HEIGHT, panLimit } from '../../../shared/camera';

export const WALL_T = 0.22;
/** How long the camera takes to draw back from the door you came in by. */
const INTRO_SECONDS = 1.3;
/** Tiles walked between footprints, and how cold (0–1) it must be to see your breath. */
const STRIDE = 0.3;
const BREATH_COLD = 0.55;

/** What a room looks out on (shared/backdrops.ts). */
/** What a room looks out on: its backdrop row and address, and in the Court (or over it) the
 *  neighbours' balconies; from a balcony over the Court, the Court itself. */
export type RoomView = { def: BackdropDef; address: Address; neighbours?: NeighbourBalcony[]; court?: CourtView } | null;


/** A bevelled box for the room's own pieces: rounded in the classic style, a single flat
 *  chamfer in the low-poly one. */
function roomBox(w: number, h: number, d: number, r: number, segments = 2) {
  const radius = styleRadius(r);
  return lowPoly() ? facet(new RoundedBoxGeometry(w, h, d, 1, radius)) : new RoundedBoxGeometry(w, h, d, segments, radius);
}

export interface PickResult {
  shopkeeper?: string;
  workStand?: boolean;
  doormat?: boolean;
  werewolfNotice?: boolean;
  tile: [number, number] | null;
  item: PlacedItem | null;
  itemPoint: THREE.Vector3 | null;
  wallItem: PlacedWallItem | null;
  wall: { id: string; along: number; y: number } | null;
  threshold?: Doorway;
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
  /** Walking state supplied by a local simulation which owns this avatar's position. */
  localWalking?: boolean;
  sitAfter: { y: number; facing: number } | null;
  /** How rain-soaked they look (0–1), and when their dancing feet next splash. */
  soak: number;
  splashIn: number;
  /** Seconds until a wave in the snow throws up its puff (the hand is up by then). */
  puffIn: number;
  /** Footprints: distance walked since the last print, and which foot is next. */
  stride: number; lastX: number; lastZ: number; foot: -1 | 1;
  /** Seconds until the next breath cloud on a cold day. */
  breathIn: number;
  /** Stepping into a doorway on the way through it (World.stepThrough): from, to, and how far. */
  through?: { x0: number; z0: number; x1: number; z1: number; t: number };
}

/** Wall tops are cream outdoors and plum indoors. */
const capColour = (outdoor?: boolean) => outdoor ? '#f3e6d2' : '#5d3a66';

export class World {
  renderer: THREE.WebGLRenderer;
  pets = new PetView();
  scene = new THREE.Scene();
  camera: THREE.OrthographicCamera;
  private clock = new THREE.Clock();
  private roomGroup = new THREE.Group();
  /** Butterflies, bees, dragonflies, moths and fireflies, by season and time of day. */
  private insects: AirDoodads | null = null;
  private itemGroup = new THREE.Group();
  private boardGames: RoomBoards = [];
  private gameBoards = new Map<string, THREE.Group>();
  private avatarGroup = new THREE.Group();
  private ambientPeople = new AmbientPeople();
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private sunTmp = new THREE.Vector3();
  /** Sky, rain, snow and lightning; also read by the ambience. */
  weather: WeatherView;
  /** Server clock minus local clock, so the weather lines up for everyone. */
  serverOffset = 0;
  /** The out-of-focus building and street around a balcony (render/backdrop.ts). */
  private backdrop = new Backdrop();
  private view: RoomView = null;
  private pond: Pond | null = null;
  private shape: RoomShape | null = null;
  private layout: RoomLayout | null = null;
  private floorMesh: THREE.Mesh | null = null;
  private wallFaces: { wall: WallSegment; meshes: THREE.Mesh[] }[] = [];
  private wallGroups = new Map<string, THREE.Group>();
  /** What a click on a wall lands on: a plane per real wall, and the doors in the edge walls. */
  private wallPick = new Map<string, THREE.Object3D>();
  private wallFaceMat = new THREE.MeshStandardMaterial({ roughness: 0.92 });
  private floorMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  private items = new Map<string, THREE.Group>();
  private wallItems = new Map<string, THREE.Group>();
  private avatars = new Map<string, AvatarView>();
  private raycaster = new THREE.Raycaster();
  private shopWaypoint = new THREE.Mesh(
    new THREE.RingGeometry(.31, .43, 32),
    new THREE.MeshBasicMaterial({ color: '#ffdd85', transparent: true, opacity: .92, depthWrite: false }),
  );
  private target = new THREE.Vector3();
  /** The ground point the camera is looking at this frame (target plus pan). */
  private focus = new THREE.Vector3();
  /** See-through copies of materials, for tall outdoor items between the camera and the view. */
  private fadeMats = new Map<THREE.Material, THREE.Material>();
  private occluderBounds = new WeakMap<THREE.Group, THREE.Box3>();
  private occluders: THREE.Group[] = [];
  private animatedFurniture = new Set<THREE.Group>();
  private rockingChairs: THREE.Group[] = [];
  private seatsByTile = new Map<string, THREE.Group>();
  private itemAnchors = new WeakMap<THREE.Group, THREE.Vector3>();
  private frameScreenRect: DOMRect | undefined;
  private projectingFrame = false;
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
  /** Indoors, the walls round the open south and east edges: scenery that stands only while
   *  it's on the far side of the view, so the room reads as enclosed from every angle.
   *  `nx`/`nz` is the way it faces, into the room. */
  /** What each outside side's windows show (shared/backdrops.ts: outlook). */
  private outlook: Partial<Record<Side, WindowView>> = {};
  private backWalls: { g: THREE.Group; nx: number; nz: number; cut: number; items: THREE.Object3D[]; side: string | null }[] = [];
  /** On a balcony, the outsides of its home's windows (setSeenWindows), by the wall they're in. */
  private seenWindows: { obj: THREE.Object3D; wall: string }[] = [];
  /** Their glass: dark by day, lit warm from inside after dark. */
  /** A wall drawn as the facade behind it (Backdrop.facadeIsWall): its body keeps its depth and
   *  casts shadows but shows nothing, and its face shows only the shadows falling on it. */
  private facadeDepthMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  private facadeShadowMat = new THREE.ShadowMaterial({ opacity: 0.32 });
  private seenGlass = new THREE.MeshStandardMaterial({ color: '#26323b', roughness: 0.18, metalness: 0.35, emissive: '#ffc77d', emissiveIntensity: 0 });
  /** Each door's leaf, by "wall:slot", with how far open it is and how far it's meant to be. */
  /** Stairs up a wall, which drop with it (buildStairs). */
  private stairs: { g: THREE.Group; wall: string } | null = null;
  private doorLeaves = new Map<string, { leaf: THREE.Group; open: number; want: number; glow: { mat: THREE.Material; max: number }[]; slide?: [THREE.Object3D, THREE.Object3D] }>();
  /** Names over doors, by "wall:slot": a corridor's flat doors carry their home's name. */
  private doorLabels: Record<string, string> = {};
  private doorPlates = new Map<string, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>>();
  private roomFixtures: THREE.Group[] = [];
  private groundMaterials = new Set<THREE.Material>();
  /** Arriving through a door: the camera starts close on it and draws back (World.arriveThrough). */
  private intro: { pan: THREE.Vector2; zoom: number; t: number } | null = null;
  /** Interior walls, each with how far up it stands (1 full, stub when cut) and a short hold. */
  private partitionViews: { p: Partition; wall: THREE.Group; jambs: THREE.Group; lintels: THREE.Group; cut: number; hold: number }[] = [];
  private partitionFaceMat = new THREE.MeshStandardMaterial({ roughness: 0.92, side: THREE.DoubleSide });
  /** Wall border pieces, skirting and frieze (see addWallTrim). */
  private skirtMat = new THREE.MeshStandardMaterial({ color: '#dca46a', roughness: 0.8 });
  private friezeMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  /** Interior walls' frieze: the same band, double-sided like their faces. */
  private partitionFriezeMat = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
  private hiddenUid: string | null = null;
  onFrame: ((dt: number) => void)[] = [];
  /** Real light from lamps and windows (low-poly look only). */
  private lamps: LampLights;

  /** The world on screen, for the debug menu's "Copy a link to this view". */
  static current: World | null = null;

  /** What's on screen, enough to open the same view in the showroom (ui/viewLink.ts). */
  viewState() {
    return this.shape && this.layout ? { shape: this.shape, layout: this.layout, address: this.view?.address ?? null, turn: this.viewStep, zoom: this.zoomTarget } : null;
  }

  constructor(private container: HTMLElement) {
    World.current = this;
    // A stencil, so what shows through an open door draws only within its doorway (buildBeyond).
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    this.scene.add(this.pets.group, this.roomGroup, this.itemGroup, this.avatarGroup, this.ambientPeople.group);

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
    this.shopWaypoint.rotation.x = -Math.PI / 2;
    this.shopWaypoint.visible = false;
    this.shopWaypoint.renderOrder = 3;
    this.scene.add(this.shopWaypoint);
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
    const vh = (aspect < 1 ? VIEW_HEIGHT * PORTRAIT_STRETCH / aspect : VIEW_HEIGHT) / this.zoom;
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
    const [cx, cy, cz] = cameraDirection(this.az);
    this.camera.position.set(t.x + cx * dist, t.y + cy * dist, t.z + cz * dist);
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

  /** How far out this room lets you zoom: further with a backdrop, to see the street below. */
  private minZoom() {
    return this.shape?.followPlayer ? FOLLOW_MIN_ZOOM : this.view ? BACKDROP_MIN_ZOOM : MIN_ZOOM;
  }

  zoomBy(f: number) {
    this.zoomTarget = THREE.MathUtils.clamp(this.zoomTarget * f, this.minZoom(), MAX_ZOOM);
  }

  panBy(dxPx: number, dyPx: number) {
    const h = this.container.clientHeight || 1;
    const unitsPerPx = (this.camera.top - this.camera.bottom) / h;
    this.pan.x -= dxPx * unitsPerPx;
    this.pan.y -= (dyPx * unitsPerPx) / Math.sin(ELEVATION) * 0.6;
    const lim = this.shape?.followPlayer ? Math.hypot(this.shape.width, this.shape.depth) : panLimit(this.zoom, !!this.view, !this.view || this.view.def.level === 'ground' ? undefined : this.view.def.level === 'roof' ? this.view.def.storeys : floorOf(this.view.address));
    this.pan.clampScalar(-lim, lim);
  }

  resetPan() { this.pan.set(0, 0); }

  // ------------------------------------------------------------ room
  /** `view` is what the room looks out on; leave it out to take the shape's own (a balcony
   *  with no address previews the starter block). Pass the room record's via `backdropFor`. */
  setRoom(shape: RoomShape, layout: RoomLayout, localAvatar = '', view: RoomView = backdropFor(shape), outlook: Partial<Record<Side, WindowView>> = {}, labels: Record<string, string> = {}) {
    this.setShopWaypoint();
    this.setBoardGames([]);
    this.doorLabels = labels;
    this.localAvatar = localAvatar;
    this.shape = shape;
    this.view = view;
    this.outlook = outlook;
    if (!shape.followPlayer) this.zoomTarget = Math.max(this.minZoom(), this.zoomTarget);
    this.target.set(shape.width / 2, 0.8, shape.depth / 2);
    if (shape.followPlayer) this.target.set(shape.door.x + 0.5, 0.8, shape.door.z + 0.5);
    this.pan.set(0, 0);
    this.buildGrid(shape);
    this.buildRoom(shape, layout);
    this.ambientPeople.setRoom(shape, layout);
    this.drawDoormat();
  }

  refreshRenderStyle() {
    const hasNotice = !!this.werewolfNotice;
    if (this.shape && this.layout) {
      this.buildRoom(this.shape, this.layout);
      this.setItemHidden(this.hiddenUid);
      if (hasNotice) this.setWerewolfNotice(true);
    }
    for (const [id, { model }] of this.avatars) { model.rebuildAppearance(); this.applyGhost(id, model); }
    this.ambientPeople.refreshStyle();
    this.drawDoormat();
  }

  private buildRoom(shape: RoomShape, layout: RoomLayout) {
    this.insects?.group.removeFromParent();
    this.insects?.dispose();
    this.insects = null;
    this.pond?.mesh.removeFromParent();
    this.pond?.dispose();
    this.pond = null;
    for (const obj of this.roomFixtures) disposeFurniture(obj);
    this.roomFixtures = [];
    for (const plate of this.doorPlates.values()) plate.material.map?.dispose();
    this.doorPlates.clear();
    const shared = new Set<THREE.Material>([this.facadeDepthMat, this.facadeShadowMat, this.floorMat, this.wallFaceMat, this.partitionFaceMat, this.skirtMat, this.friezeMat, this.partitionFriezeMat, this.seenGlass]);
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>(this.groundMaterials);
    this.roomGroup.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      geometries.add(obj.geometry);
      for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
        // Outdoor finishes on hedges, frames and rails are shared with other models.
        if (!shared.has(mat) && !mat.userData.outdoor) materials.add(mat);
      }
    });
    for (const geo of geometries) geo.dispose();
    for (const mat of materials) mat.dispose();
    this.groundMaterials.clear();
    this.roomGroup.clear();
    this.werewolfNotice = null;
    this.wallFaces = [];
    this.wallGroups.clear();
    this.wallPick.clear();
    this.wallCut.clear();
    this.backWalls = [];
    this.seenWindows = [];
    this.doorLeaves.clear();

    const W = shape.width, D = shape.depth, H = shape.wallRows * WALL_ROW_HEIGHT;

    // A chunky diorama base under the floor. Outdoors it reaches further, to hold the hedge
    // or railing, on the west too when that side is open.
    const ex = shape.outdoor ? 0.7 : 0;
    const openWest = !!shape.outdoor && !shape.walls.some((w) => w.axis === 'z');
    const exW = openWest ? 0.5 : 0;
    // With a backdrop the base is a real balcony slab, the same concrete as the neighbours'
    // (render/backdrop.ts), hanging off the building instead of floating.
    // A garden's is the ground itself, barely above the lane; a balcony's a real slab.
    const earthenBase = this.view?.def.level === 'ground' || this.view?.def.level === 'lane';
    const slab = shape.backdrop === 'garden' ? GARDEN_LANE_DROP + 0.02 : earthenBase ? 0.12 : this.view ? 0.4 : 0.5;
    // A balcony's slab is just big enough for its railings, so it sits on the terrace below; a
    // garden's earth fills its plot to the neighbours' fences. Both line up with the map
    // (shared/placeMaps.ts), so only a home on a mapped place gets them; the others keep the
    // slab their row backdrops are built round.
    const spotKind = shape.backdrop === 'garden' ? 'garden' : 'balcony';
    const map = this.view && (shape.backdrop === 'home' || shape.backdrop === 'garden') ? placeMap(this.view.address.place) : null;
    const fitted = !!(map && this.view && spotFor(map, this.view.address, spotKind));
    const m = SLAB_MARGIN[spotKind], back = WALL_T + 0.075, front = shape.backdrop === 'garden' ? 0.5 : 0.38;
    const [bw, bd] = fitted ? [W + 2 * m, D + back + front] : [W + WALL_T + 0.3 + ex + exW, D + WALL_T + 0.3 + ex];
    const base = new THREE.Mesh(roomBox(bw, slab, bd, this.view ? 0.05 : 0.12, 3),
      // A garden's is earth; a balcony's the building's concrete.
      // Dusk sets indoor rooms on a plum plinth, like a piece on a stage (docs/plan-palette.md).
      new THREE.MeshStandardMaterial({ color: earthenBase ? '#9c7d5a' : this.view ? '#cbc3b8' : shape.outdoor ? '#cdb594' : '#5d3a66', roughness: 0.9 }));
    if (fitted) base.position.set(W / 2, -slab / 2 - 0.001, (D + front - back) / 2);
    else base.position.set(W / 2 - WALL_T / 2 + 0.075 + (ex - exW) / 2, -slab / 2 - 0.001, D / 2 - WALL_T / 2 + 0.075 + ex / 2);
    base.receiveShadow = true;
    this.roomGroup.add(base);
    if (this.view) this.backdrop.build(this.view.def, this.view.address, { width: W, depth: D, height: H, base: new THREE.Box3().setFromObject(base) }, this.view.neighbours ?? [], this.view.court);
    else this.backdrop.clear();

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
        const mat = outdoorMaterial(new THREE.MeshStandardMaterial({ map: groundTexture(kind), color: GROUND_TINT, roughness: 0.95 }), false, GROUND[kind].grows ? 'grass' : undefined);
        this.groundMaterials.add(mat);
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
      this.floorMesh = null;
      // A low hedge or railing along the open edges: south and east always, and west too
      // when there's no west wall (the Roof Terrace). Low enough to see over from any view.
      const sides: [number, number, number, number][] = [];
      const southExit = doorways(shape).find(door => door.threshold?.side === 's');
      if (southExit?.threshold) {
        const { x } = doorFrame(shape, southExit);
        const width = southExit.threshold.width;
        const left = x - width / 2, right = x + width / 2;
        sides.push([left, 0.42, left / 2, D + 0.27], [W + 0.5 - right, 0.42, (right + W + 0.5) / 2, D + 0.27]);
        // Carry the path over the exposed lip of the base to meet the backdrop.
        const kind = shape.ground[southExit.z]?.[southExit.x];
        if (kind && isGroundKind(kind)) {
          const length = base.position.z + bd / 2 - D;
          const path = new THREE.Mesh(new THREE.PlaneGeometry(width, length),
            new THREE.MeshStandardMaterial({ map: groundTexture(kind), color: GROUND_TINT, roughness: 0.95 }));
          path.rotation.x = -Math.PI / 2;
          path.position.set(x, 0, D + length / 2);
          path.receiveShadow = true;
          this.roomGroup.add(path);
        }
      } else sides.push([W + 0.5, 0.42, W / 2 + 0.25, D + 0.27]);
      if (this.view?.def.level === 'lane') {
        const roadEnd = WILLOW_LANE_ROAD + 3;
        sides.push([0.42, WILLOW_LANE_ROAD, W + 0.27, WILLOW_LANE_ROAD / 2], [0.42, D - roadEnd, W + 0.27, (D + roadEnd) / 2]);
        if (openWest) sides.push([0.42, WILLOW_LANE_ROAD, -0.27, WILLOW_LANE_ROAD / 2], [0.42, D - roadEnd + .5, -0.27, (D + roadEnd + .5) / 2]);
      } else {
        sides.push([0.42, D, W + 0.27, D / 2]);
        if (openWest) sides.push([0.42, D + 0.5, -0.27, D / 2 + 0.25]);
      }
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
        const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, map: materialTexture(a.floor!) });
        const mesh = new THREE.Mesh(this.tileRuns(shape, (x, z) => isFloorTile(shape, x, z) && inArea(a, x, z)), mat);
        mesh.receiveShadow = true;
        this.roomGroup.add(mesh);
      }
      this.floorMesh = new THREE.Mesh(this.tileRuns(shape, (x, z) => isFloorTile(shape, x, z) && !floored.some((a) => inArea(a, x, z))), this.floorMat);
      this.floorMesh.receiveShadow = true;
      this.roomGroup.add(this.floorMesh);
    }
    this.buildPartitions(shape, H);
    this.buildStairs(shape, H);

    // Walls, each in its own group so it can be cut away when it faces the camera.
    const capMat = new THREE.MeshStandardMaterial({ color: capColour(shape.outdoor), roughness: 0.9 });
    const aoMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, alphaMap: edgeTexture(), depthWrite: false });
    for (const wall of shape.walls) {
      const g = new THREE.Group();
      const faces: THREE.Mesh[] = [];
      // Every door on this wall: the front door, and a home's glazed door out to its balcony.
      const doors = doorways(shape).filter((d) => d.wall === wall.id).sort((a, b) => a.u - b.u);
      const joinedFacade = shape.backdrop === 'garden' || shape.backdrop === 'court' || shape.backdrop === 'roof';
      // On a balcony in the city's block the wing's facade is right behind this wall: draw the
      // wall as that facade, keeping only its depth and the shadows cast on it.
      const asFacade = this.backdrop.facadeIsWall && !!this.view;
      // The Court's west wall still needs the north wall's overlap at the inside corner.
      const startExt = wall.axis === 'x' && (!joinedFacade || shape.backdrop === 'court') ? WALL_T : 0;
      const pieces: [number, number, number, number][] = []; // along0, along1, y0, y1
      let from = -startExt;
      for (const d of doors) {
        pieces.push([from, d.u, 0, H], [d.u, d.u + 1, DOOR_ROWS * WALL_ROW_HEIGHT, H]);
        from = d.u + 1;
      }
      pieces.push([from, wall.length, 0, H]);
      for (const [a0, a1, y0, y1] of pieces) {
        const len = a1 - a0, hh = y1 - y0;
        const box = new THREE.Mesh(joinedFacade || asFacade ? new THREE.BoxGeometry(len, hh, WALL_T) : roomBox(len, hh, WALL_T, 0.04), asFacade ? this.facadeDepthMat : capMat);
        this.placeOnWall(box, wall, a0 + len / 2, y0 + hh / 2, -WALL_T / 2);
        box.castShadow = !asFacade; box.receiveShadow = true;
        g.add(box);
        // Inner face with the wall material, UVs in world units so the pattern lines up.
        const fa0 = Math.max(a0, 0);
        const face = this.wallFace(fa0, a1, y0, y1);
        if (asFacade) face.material = this.facadeShadowMat;
        this.placeOnWall(face, wall, 0, 0, 0.002);
        face.receiveShadow = true;
        g.add(face);
        faces.push(face);
        if (!joinedFacade && !asFacade) this.addWallTrim(g, wall, fa0, a1, y0, y1, H);
      }
      for (const d of doors) g.add(this.buildDoor(wall, d.u, `${d.wall}:${d.u}`, doorStyle(shape, d)));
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
    if (!shape.outdoor) this.buildBackWalls(shape, H, capMat, aoMat);

    // Sun and its shadow camera cover the whole room.
    // The low-poly look runs a warmer, slightly brighter sun and exposure to suit its lower fill.
    const balance = lightBalance(shape.outdoor ? 'outdoor' : 'room');
    this.sun.color.set(balance.sunColor);
    this.renderer.toneMappingExposure = balance.exposure;
    this.sun.position.set(W / 2 + 7, 14, D / 2 + 10);
    this.sun.target.position.set(W / 2, 0, D / 2);
    const sc = this.sun.shadow.camera;
    const ext = Math.max(W, D) * 0.85;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 60;
    sc.updateProjectionMatrix();

    for (const door of doorways(shape)) {
      if (!door.threshold) continue;
      const { x, z, nx, nz } = doorFrame(shape, door);
      const span = door.threshold.width - .12;
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(nx ? .085 : span, nz ? .085 : span),
        new THREE.MeshBasicMaterial({ color: '#fff0cf', transparent: true, opacity: .57, depthWrite: false }),
      );
      line.rotation.x = -Math.PI / 2;
      line.position.set(x + nx * .15, .018, z + nz * .15);
      this.roomGroup.add(line);
    }
    this.buildingRoom = true;
    this.setLayout(layout);
    this.buildingRoom = false;
    this.weather.setRoom(shape, layout, this.allItems());
    this.updateCamera();
  }

  /** Walls along every edge of the floor that has no real wall: the south and east sides,
   *  and the inside of an L-shaped room's notch. They take the room's wallpaper and trim but
   *  hold no wall items, and drop to a stub whenever they face the camera, exactly as the real
   *  walls do (see updateWallVisibility), so turning the view brings them round to the back. */
  private buildBackWalls(shape: RoomShape, H: number, capMat: THREE.Material, aoMat: THREE.Material) {
    // The stairwell is part of the room, open to the floor below, not a hole to wall in.
    const well = new Set(shape.stairs?.down ? stairTiles(shape).map(([x, z]) => `${x},${z}`) : []);
    const floor = (x: number, z: number) => isFloorTile(shape, x, z) || well.has(`${x},${z}`);
    const covered = (axis: 'x' | 'z', line: number, i: number) => shape.walls.some((w) =>
      w.axis === axis && (axis === 'x' ? w.z === line && i >= w.x && i < w.x + w.length : w.x === line && i >= w.z && i < w.z + w.length));
    // Runs of open edge, as [axis, line, from, to, facing]: facing is +1 when the floor is on
    // the line's + side (a north or west edge), -1 when it's on the - side.
    const runs: ['x' | 'z', number, number, number, 1 | -1][] = [];
    for (const axis of ['x', 'z'] as const) {
      const lines = axis === 'x' ? shape.depth : shape.width;
      const span = axis === 'x' ? shape.width : shape.depth;
      for (let line = 0; line <= lines; line++) for (const facing of [1, -1] as const) {
        let start = -1;
        for (let i = 0; i <= span; i++) {
          const a = facing === 1 ? line : line - 1, b = facing === 1 ? line - 1 : line; // floor side, outside
          const open = i < span && !covered(axis, line, i) &&
            (axis === 'x' ? floor(i, a) && !floor(i, b) : floor(a, i) && !floor(b, i));
          if (open && start < 0) start = i;
          if (!open && start >= 0) { runs.push([axis, line, start, i, facing]); start = -1; }
        }
      }
    }
    for (const [axis, line, i0, i1, facing] of runs) {
      // Into the room, and along the wall with the room on its left, as a north wall runs.
      const nx = axis === 'z' ? facing : 0, nz = axis === 'x' ? facing : 0;
      const ux = nz, uz = -nx;
      // Reach round an outside corner to meet the next wall, but not into the floor at an inside one.
      const outer = (i: number) => {
        const a = facing === 1 ? line : line - 1, b = facing === 1 ? line - 1 : line;
        return axis === 'x' ? !floor(i, a) && !floor(i, b) : !floor(a, i) && !floor(b, i);
      };
      const ext0 = outer(i0 - 1) ? WALL_T : 0, ext1 = outer(i1) ? WALL_T : 0;
      const len = i1 - i0;
      // Built as if it were a north wall at the origin, then turned and moved into place.
      const local: WallSegment = { id: `back-${axis}${line}:${i0}`, x: 0, z: 0, axis: 'x', length: len };
      const holder = new THREE.Group();
      holder.rotation.y = Math.atan2(nx, nz);
      // The along direction (ux, uz) runs from i0 to i1 or back, depending on the facing.
      const start = (ux + uz) > 0 ? i0 : i1;
      holder.position.set(axis === 'x' ? start : line, 0, axis === 'x' ? line : start);
      const g = new THREE.Group();
      const [eStart, eEnd] = (ux + uz) > 0 ? [ext0, ext1] : [ext1, ext0];
      // Doors in this stretch: only the room's outer south and east edges take them.
      const side = axis === 'x' ? (facing === 1 ? 'n' : 's') : (facing === 1 ? 'w' : 'e');
      const edge = facing === -1 && line === (axis === 'x' ? shape.depth : shape.width);
      const doors = edge ? doorways(shape).filter((d) => d.wall === side && d.u >= i0 && d.u < i1) : [];
      /** A slot along the room's side, in the wall's own frame (which runs from `start`). */
      const toLocal = (a: number, b: number): [number, number] => (start === i0 ? [a - i0, b - i0] : [i1 - b, i1 - a]);
      const doorTop = DOOR_ROWS * WALL_ROW_HEIGHT;
      const pieces: [number, number, number, number][] = [];
      let from = i0;
      for (const d of [...doors].sort((a, b) => a.u - b.u)) {
        pieces.push([...toLocal(from, d.u), 0, H], [...toLocal(d.u, d.u + 1), doorTop, H]);
        from = d.u + 1;
      }
      pieces.push([...toLocal(from, i1), 0, H]);
      for (const [a0, a1, y0, y1] of pieces) {
        if (a1 <= a0) continue;
        const hh = y1 - y0;
        // The full-height pieces at either end reach round an outside corner.
        const x0 = a0 === 0 && y0 === 0 ? -eStart : a0, x1 = a1 === len && y0 === 0 ? len + eEnd : a1;
        const box = new THREE.Mesh(roomBox(x1 - x0, hh, WALL_T, 0.04), capMat);
        this.placeOnWall(box, local, (x0 + x1) / 2, y0 + hh / 2, -WALL_T / 2);
        box.castShadow = true; box.receiveShadow = true;
        g.add(box);
        const face = this.wallFace(a0, a1, y0, y1);
        this.placeOnWall(face, local, 0, 0, 0.002);
        face.receiveShadow = true;
        g.add(face);
        this.addWallTrim(g, local, a0, a1, y0, y1, H);
      }
      g.traverse((o) => { o.userData.noPick = true; });
      // The doors, and a plane over each so it can be clicked like a door in a real wall.
      const pick = new THREE.Group();
      for (const d of doors) {
        const [lu] = toLocal(d.u, d.u + 1);
        g.add(this.buildDoor(local, lu, `${d.wall}:${d.u}`, doorStyle(shape, d)));
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, doorTop), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
        this.placeOnWall(plane, local, lu + 0.5, doorTop / 2, 0.01);
        plane.userData.wall = side;
        pick.add(plane);
      }
      if (doors.length) { holder.add(pick); this.wallPick.set(side, pick); }
      holder.add(g);
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.7), aoMat);
      ao.rotation.x = -Math.PI / 2;
      ao.position.set(len / 2, 0.006, 0.35);
      ao.userData.noPick = true;
      holder.add(ao);
      // On a side that faces the outdoors, windows: real window pieces, with their painted
      // view and the daylight they let in, spaced along the wall between its corners and
      // wherever an interior wall meets it.
      const items: THREE.Object3D[] = [];
      // The shape can place them itself (RoomShape.windows), or leave them to be spaced out.
      const listed = edge ? (shape.windows ?? []).filter((w) => w.wall === side) : [];
      const auto = FURNITURE[windowDef(shape)];
      const wins = listed.length
        ? listed.map((w) => ({ def: FURNITURE[windowDef(shape, w)], u: w.u, v: w.v }))
        : !shape.explicitWindows && auto?.window && shape.outside?.includes(side as Side)
          ? backWindowSlots(shape, axis, line, i0, i1, auto.size[0], doors.map((d) => d.u)).map((u) => ({ def: auto, u, v: Math.max(1, Math.min(2, shape.wallRows - auto.size[1])) }))
          : [];
      for (const { def, u, v } of wins) {
        if (!def?.window) continue;
        {
          const obj = buildFurniture(def, { view: this.outlook[side as Side] });
          this.roomFixtures.push(obj);
          obj.name = def.id;
          // The slot in the wall's own frame, which runs from `start`.
          const lu = start === i0 ? u - i0 : i1 - (u + def.size[0]);
          this.placeWallObject(obj, def, local, lu, v);
          obj.traverse((o) => { o.userData.noPick = true; });
          holder.add(obj);
          items.push(obj);
        }
      }
      this.roomGroup.add(holder);
      this.backWalls.push({ g, nx, nz, cut: -1, items, side: doors.length ? side : null });
    }
  }

  /** On a balcony over the Court: who's down there now (the backdrop walks them over). */
  setCourtPeople(people: CourtFigure[]) {
    this.backdrop.setCourtPeople(people);
  }

  /** The home's windows seen from its balcony, in the wall behind (shared/balcony.ts). They
   *  are the outsides of the windows: a painted frame and sill round dark glass, lit warm
   *  from inside after dark, mirrored to match the room where the wall needs it. */
  setSeenWindows(list: SeenWindow[]) {
    for (const s of this.seenWindows) {
      s.obj.traverse((obj) => { if (obj instanceof THREE.Mesh) obj.geometry.dispose(); });
      s.obj.removeFromParent();
    }
    this.seenWindows = [];
    const shape = this.shape;
    if (!shape || !list.length) return;
    const wall = shape.walls.find((w) => w.id === shape.door.wall);
    const g = wall && this.wallGroups.get(wall.id);
    if (!wall || !g) return;
    const frameMat = outdoorMaterial(materialFor({ c: '#f4efe6', role: 'wood' }));
    for (const s of list) {
      const def = FURNITURE[s.def];
      const pane = def && windowPane(def);
      if (!pane) continue;
      const obj = new THREE.Group();
      const [cols, rows] = def.window!.panes;
      const { w, h } = pane;
      const add = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, y, z); m.castShadow = true; obj.add(m); };
      if (pane.round) {
        const glass = new THREE.Mesh(new THREE.CircleGeometry(w / 2, 32), this.seenGlass);
        glass.position.z = 0.02;
        obj.add(glass);
        add(new THREE.Mesh(new THREE.TorusGeometry(w / 2 + 0.04, 0.06, 8, 32), frameMat), 0, 0, 0.05);
      } else {
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.seenGlass);
        glass.position.z = 0.02;
        obj.add(glass);
        const t = 0.09;
        add(new THREE.Mesh(roomBox(w + 2 * t, t, 0.08, 0.02), frameMat), 0, h / 2 + t / 2, 0.04);
        add(new THREE.Mesh(roomBox(t, h, 0.08, 0.02), frameMat), -w / 2 - t / 2, 0, 0.04);
        add(new THREE.Mesh(roomBox(t, h, 0.08, 0.02), frameMat), w / 2 + t / 2, 0, 0.04);
        // The glazing bars, as inside.
        for (let i = 1; i < cols; i++) add(new THREE.Mesh(roomBox(0.04, h, 0.04, 0.01), frameMat), -w / 2 + (w * i) / cols, 0, 0.04);
        for (let i = 1; i < rows; i++) add(new THREE.Mesh(roomBox(w, 0.04, 0.04, 0.01), frameMat), 0, -h / 2 + (h * i) / rows, 0.04);
        // A stone sill that stands proud of the wall.
        add(new THREE.Mesh(roomBox(w + 0.36, 0.07, 0.16, 0.02), frameMat), 0, -h / 2 - 0.035, 0.08);
      }
      const along = s.u + def.size[0] / 2 + (s.mirror ? -pane.x : pane.x);
      this.placeOnWall(obj, wall, along, s.v * WALL_ROW_HEIGHT + pane.y, 0.004);
      obj.traverse((o) => { o.userData.noPick = true; });
      this.roomGroup.add(obj);
      this.seenWindows.push({ obj, wall: wall.id });
    }
  }

  /** A house's stairs (RoomShape.stairs). Downstairs, a flight of steps climbing the wall to
   *  the ceiling, with a handrail on its open side. Upstairs, the stairwell: the top of the
   *  flight going down, a railing round three sides and the landing open. Either can be
   *  clicked, as a door is, to go up or down. Stairs along a wall drop with it. */
  private buildStairs(shape: RoomShape, H: number) {
    this.stairs = null;
    const s = shape.stairs;
    if (!s) return;
    const tiles = stairTiles(shape);
    const [dx, dz] = stairStep(s.dir);
    // Across the flight, towards the middle of the room: the open side.
    const mx = shape.width / 2 - (tiles[1][0] + 0.5), mz = shape.depth / 2 - (tiles[1][1] + 0.5);
    const [ax, az] = dx === 0 ? [Math.sign(mx) || 1, 0] : [0, Math.sign(mz) || 1];
    const g = new THREE.Group();
    const tread = new THREE.MeshStandardMaterial({ color: '#c99a62', roughness: 0.8 });
    const riser = new THREE.MeshStandardMaterial({ color: '#f1e6d4', roughness: 0.9 });
    const rail = new THREE.MeshStandardMaterial({ color: '#8a6248', roughness: 0.7 });
    const per = 4, n = STAIR_STEPS * per, rise = H / n, run = 1 / per;
    // The edge the flight starts from, at floor level.
    const ex = s.x + 0.5 + dx * 0.5, ez = s.z + 0.5 + dz * 0.5;
    const box = (along0: number, along1: number, y0: number, y1: number, across0: number, across1: number, m: THREE.Material) => {
      const la = along1 - along0, lc = across1 - across0;
      const mesh = new THREE.Mesh(roomBox(dx !== 0 ? la : lc, y1 - y0, dx !== 0 ? lc : la, 0.02), m);
      const ca = (along0 + along1) / 2, cc = (across0 + across1) / 2;
      mesh.position.set(ex + dx * ca + ax * cc, (y0 + y1) / 2, ez + dz * ca + az * cc);
      mesh.castShadow = true; mesh.receiveShadow = true;
      g.add(mesh);
    };
    const railRun = (y0: number, y1: number, across: number) => {
      // A sloping handrail along the flight, from the bottom step to the top.
      const len = Math.hypot(STAIR_STEPS, y1 - y0);
      const mesh = new THREE.Mesh(roomBox(0.07, 0.07, len, 0.02), rail);
      mesh.position.set(ex + dx * STAIR_STEPS / 2 + ax * across, (y0 + y1) / 2, ez + dz * STAIR_STEPS / 2 + az * across);
      mesh.lookAt(ex + dx * STAIR_STEPS + ax * across, y1, ez + dz * STAIR_STEPS + az * across);
      mesh.castShadow = true;
      g.add(mesh);
    };
    if (!s.down) {
      for (let k = 0; k < n; k++) {
        box(k * run, (k + 1) * run, 0, (k + 1) * rise - 0.03, -0.45, 0.45, riser);
        box(k * run - 0.02, (k + 1) * run, (k + 1) * rise - 0.04, (k + 1) * rise, -0.47, 0.47, tread);
      }
      // Banisters on the open side, and the rail on top.
      for (let i = 0; i <= STAIR_STEPS; i++) box(i - 0.03, i + 0.03, i * per * rise, i * per * rise + 0.9, 0.42, 0.48, rail);
      railRun(0.9, H + 0.9, 0.45);
    } else {
      // The well: the top steps going down, each a little darker, into the dark below. (The
      // room's base fills the space under the floor, so they're painted on, flat.)
      const well = new THREE.MeshStandardMaterial({ color: '#3f3127', roughness: 1 });
      box(0, STAIR_STEPS, -0.02, 0.003, -0.5, 0.5, well);
      const lit = new THREE.Color('#c99a62'), dark = new THREE.Color('#3f3127');
      for (let k = 0; k < per * 2; k++) {
        const m = new THREE.MeshStandardMaterial({ color: lit.clone().lerp(dark, k / (per * 2)), roughness: 0.9 });
        box(STAIR_STEPS - (k + 1) * run + 0.03, STAIR_STEPS - k * run, 0.004, 0.008, -0.45, 0.45, m);
      }
      for (const side of [-0.47, 0.47]) {
        for (let i = 0; i <= STAIR_STEPS * 2; i++) box(i / 2 - 0.025, i / 2 + 0.025, 0, 0.95, side - 0.025, side + 0.025, rail);
        box(0, STAIR_STEPS, 0.92, 0.98, side - 0.04, side + 0.04, rail);
      }
      // Across the far end, away from the landing.
      box(-0.04, 0.04, 0.92, 0.98, -0.5, 0.5, rail);
      for (let i = -2; i <= 2; i++) box(-0.025, 0.025, 0, 0.95, i * 0.22 - 0.025, i * 0.22 + 0.025, rail);
    }
    g.traverse((o) => { o.userData.wall = 'stairs'; });
    g.userData.wall = 'stairs';
    this.roomGroup.add(g);
    this.wallPick.set('stairs', g);
    // Which wall the flight runs along, if any, so it drops with it.
    const along = tiles.every(([x]) => x === 0) ? 'w' : tiles.every(([, z]) => z === 0) ? 'n' : '';
    this.stairs = along && shape.walls.some((w) => w.id === along) && !s.down ? { g, wall: along } : null;
  }

  /** Wall border: a wooden skirting board where the piece meets the floor and a
   *  frieze under the top (triangles in low-poly, waves in classic). Both live in the
   *  wall's group, so they cut away with it. */
  /** `face` is where the papered face sits out from the wall line (0 for an outer wall, ±half
   *  the thickness for each side of an interior wall); the trim stands proud of it. */
  private addWallTrim(g: THREE.Group, wall: WallSegment, a0: number, a1: number, y0: number, y1: number, H: number, face = 0, friezeMat = this.friezeMat) {
    const len = a1 - a0;
    const out = face < 0 ? -1 : 1;
    if (y0 === 0) {
      const skirt = new THREE.Mesh(roomBox(len, 0.16, 0.05, 0.012), this.skirtMat);
      this.placeOnWall(skirt, wall, a0 + len / 2, 0.08, face + out * 0.025);
      skirt.castShadow = true; skirt.receiveShadow = true;
      g.add(skirt);
    }
    const fy0 = H - 0.5, fy1 = H - 0.26;
    if (y1 >= fy1 && y0 <= fy0) {
      const frieze = this.wallFace(a0, a1, fy0, fy1);
      // The frieze texture repeats once per unit along the wall and spans the band's height.
      const uv = frieze.geometry.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) === fy0 ? 0 : 1);
      frieze.material = friezeMat;
      this.placeOnWall(frieze, wall, 0, 0, face + out * 0.004);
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

  /** Interior walls with separately cut doorway trim and lintels (see updatePartitions). */
  private buildPartitions(shape: RoomShape, H: number) {
    this.partitionViews = [];
    const T = WALL_T * 0.8;
    const capMat = new THREE.MeshStandardMaterial({ color: capColour(shape.outdoor), roughness: 0.9 });
    const trim = new THREE.MeshStandardMaterial({ color: tone('#dca46a'), roughness: 0.8 });
    const doorTop = DOOR_ROWS * WALL_ROW_HEIGHT;
    for (const p of shape.partitions ?? []) {
      const g = new THREE.Group();
      const wall = new THREE.Group();
      const jambs = new THREE.Group();
      const lintels = new THREE.Group();
      g.add(wall, jambs, lintels);
      const pieces: [number, number, number, number][] = []; // along0, along1, y0, y1
      let start = 0;
      for (let i = 0; i <= p.length; i++) {
        if (i < p.length && !p.doors.includes(i)) continue;
        if (i > start) pieces.push([start, i, 0, H]);
        if (i < p.length) pieces.push([i, i + 1, doorTop, H]);
        start = i + 1;
      }
      for (const [a0, a1, y0, y1] of pieces) {
        const group = y0 === 0 ? wall : lintels;
        const len = a1 - a0, hh = y1 - y0;
        const box = new THREE.Mesh(roomBox(len, hh, T, 0.03), capMat);
        this.placeOnWall(box, p, a0 + len / 2, y0 + hh / 2, 0);
        box.castShadow = true; box.receiveShadow = true;
        group.add(box);
        for (const side of [1, -1]) {
          const face = this.wallFace(a0, a1, y0, y1);
          face.material = this.partitionFaceMat;
          this.placeOnWall(face, p, 0, 0, side * (T / 2 + 0.003));
          face.receiveShadow = true;
          group.add(face);
          // Skirting and frieze on both faces, like the outer walls. They sit in the same
          // group, so they drop with the wall when it cuts away.
          this.addWallTrim(group, p, a0, a1, y0, y1, H, side * (T / 2 + 0.003), this.partitionFriezeMat);
        }
      }
      // A wooden frame round each doorway.
      for (const d of p.doors) {
        for (const [along, w, y, h] of [[d + 0.04, 0.08, doorTop / 2, doorTop], [d + 0.96, 0.08, doorTop / 2, doorTop], [d + 0.5, 1.0, doorTop, 0.1]]) {
          const post = new THREE.Mesh(roomBox(w, h, T + 0.06, 0.02), trim);
          this.placeOnWall(post, p, along, y, 0);
          post.castShadow = true;
          (y === doorTop ? lintels : jambs).add(post);
        }
      }
      this.roomGroup.add(g);
      this.partitionViews.push({ p, wall, jambs, lintels, cut: 1, hold: 0 });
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

  /** A door in its frame. The leaf hangs on a hinge (`doorLeaves`) so it can swing open as
   *  someone walks through. A glazed door, the way out to a balcony, has panes that glow with
   *  the daylight outside instead of a solid panel. */
  private buildDoor(wall: WallSegment, u: number, key: string, style: DoorStyle): THREE.Group {
    const g = new THREE.Group();
    const h = DOOR_ROWS * WALL_ROW_HEIGHT;
    // The door, frame and mat in their own frame, set on the wall at the opening.
    const { group, leaf, slide } = doorModel(style);
    this.placeOnWall(group, wall, u, 0, 0);
    g.add(group);
    const glow = style.beyond ? this.buildBeyond(g, wall, u, h, style.beyond) : [];
    this.doorLeaves.set(key, { leaf, open: 0, want: 0, glow, slide });
    // A brass name plate over a corridor's flat doors: the home's name.
    const label = this.doorLabels[key];
    if (label || this.shape?.id === 'corridor' && !style.lift) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.17), new THREE.MeshStandardMaterial({ map: label ? namePlate(label) : null, roughness: 0.5, metalness: 0.2 }));
      plate.visible = !!label;
      this.doorPlates.set(key, plate);
      this.placeOnWall(plate, wall, u + 0.5, h + 0.3, 0.012);
      plate.userData.noPick = true;
      g.add(plate);
    }
    return g;
  }

  setDoorLabels(labels: Record<string, string>) {
    for (const [key, plate] of this.doorPlates) {
      const label = labels[key];
      if (label === this.doorLabels[key]) continue;
      plate.material.map?.dispose();
      plate.material.map = label ? namePlate(label) : null;
      plate.material.needsUpdate = true;
      plate.visible = !!label;
    }
    this.doorLabels = labels;
  }

  /** What shows through an open glazed door: a short lit passage behind the opening (warm
   *  lamplight going in from a balcony, bright daylight going out), a glow round the frame and
   *  a spill of light across the floor in front. The passage stands where the building behind
   *  the wall is written into the depth (render/backdrop.ts: occlude), so it draws first and
   *  ignores that depth. The leaf, the frame and anyone stepping through draw over it. Returns
   *  the glow's materials, which fade in as the door opens. */
  private buildBeyond(g: THREE.Group, wall: WallSegment, u: number, h: number, beyond: 'warm' | 'day') {
    const warm = beyond === 'warm';
    const D = 0.9; // how deep the passage runs behind the wall
    const back = -WALL_T - D;
    // The doorway is marked in the stencil first, and the passage draws only there, so it is
    // seen through the opening and never sticks out past the room's edge.
    const inner = (map: THREE.Texture, order: number) => {
      const m = new THREE.MeshBasicMaterial({ map, depthFunc: THREE.AlwaysDepth, fog: false,
        stencilWrite: true, stencilRef: DOOR_STENCIL, stencilFunc: THREE.EqualStencilFunc });
      return { m, order };
    };
    const hole = { m: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthFunc: THREE.AlwaysDepth,
      stencilWrite: true, stencilRef: DOOR_STENCIL, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }), order: -13 };
    const tex = doorGlowTexture(beyond);
    const add = (geo: THREE.BufferGeometry, mat: { m: THREE.Material; order: number }, along: number, y: number, out: number, rx = 0, ry = 0) => {
      const mesh = new THREE.Mesh(geo, mat.m);
      this.placeOnWall(mesh, wall, along, y, out);
      mesh.rotateX(rx); mesh.rotateY(ry);
      mesh.renderOrder = mat.order;
      mesh.userData.noPick = true;
      mesh.userData.beyond = true;
      g.add(mesh);
    };
    // Back first, then the floor and the two sides over it; each faces into the passage, so
    // the side nearest the camera is culled and the far one shows.
    add(new THREE.PlaneGeometry(1, h), hole, u + 0.5, h / 2, 0.001);
    add(new THREE.PlaneGeometry(1, h), inner(tex.back, -12), u + 0.5, h / 2, back);
    add(new THREE.PlaneGeometry(1, D), inner(tex.floor, -11), u + 0.5, 0.001, -WALL_T - D / 2, -Math.PI / 2);
    add(new THREE.PlaneGeometry(D, h), inner(tex.side, -11), u, h / 2, -WALL_T - D / 2, 0, Math.PI / 2);
    add(new THREE.PlaneGeometry(D, h), inner(tex.side, -11), u + 1, h / 2, -WALL_T - D / 2, 0, -Math.PI / 2);
    // The glow round the frame and the spill on the floor, in front of the wall.
    const glowMat = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, visible: false });
    const halo = glowMat(tex.halo), spill = glowMat(tex.spill);
    const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, h + 0.9), halo);
    this.placeOnWall(haloMesh, wall, u + 0.5, h / 2 + 0.1, 0.04);
    const spillMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.8), spill);
    this.placeOnWall(spillMesh, wall, u + 0.5, 0.012, 0.9);
    spillMesh.rotateX(-Math.PI / 2);
    for (const m of [haloMesh, spillMesh]) { m.userData.noPick = true; m.renderOrder = 4; g.add(m); }
    haloMesh.userData.beyond = true;
    return [{ mat: halo, max: warm ? 0.55 : 0.5 }, { mat: spill, max: warm ? 0.7 : 0.55 }];
  }

  private buildGrid(shape: RoomShape) {
    if (this.grid) {
      this.grid.removeFromParent();
      this.grid.geometry.dispose();
      (this.grid.material as THREE.Material).dispose();
    }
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

  setBoardGames(boards: RoomBoards) {
    this.boardGames = boards;
    const seen = new Set<string>();
    for (const { game, tableId, tile, board, chairs } of boards) {
      const table = this.layout?.items.find(item => item.uid === tableId);
      if (!table) continue;
      const tableDef = FURNITURE[table.def];
      if (!tableDef?.surface || !tableDef.table) continue;
      const [w, d] = dims(tableDef, table.rot);
      if (tile[0] < table.x || tile[0] >= table.x + w || tile[1] < table.z || tile[1] >= table.z + d) continue;
      seen.add(tableId);
      const previous = this.gameBoards.get(tableId);
      const key = `${game}|${tile}|${table.def}|${table.rot}|${board.join(',')}|${chairs?.[1] ?? ''}|${styleKey()}`;
      if (previous?.userData.key === key) continue;
      if (previous) disposeFurniture(previous);
      if (game === 'chess') {
        // White's side faces White's chair, so each player has their own pieces nearest them.
        const def = { ...FURNITURE[CHESS_PRIZE], parts: [...chessBoardParts(), ...chessPositionParts(board as ChessBoard)], small: false };
        const model = buildFurniture(def, { shadows: true, contact: false });
        Object.assign(model.userData, { key, uid: table.uid });
        this.placeFloorObject(model, def, ...tile, table.rot, tableDef.surface);
        const white = chairs?.[1];
        if (white) model.rotation.y = Math.atan2(white[0] - tile[0], white[1] - tile[1]);
        model.scale.setScalar(tableDef.canopy ? .40 : table.def === 'games-table' ? 1 : .70);
        if (tableDef.canopy) model.position.x += .19;
        this.gameBoards.set(tableId, model);
        this.itemGroup.add(model);
        continue;
      }
      const go = game === 'go';
      const size = go ? GO_SIZE : REVERSI_SIZE;
      const spacing = go ? .068 : .086;
      const base = FURNITURE[go ? GO_PRIZE : REVERSI_PRIZE];
      const parts = go ? [...base.parts] : base.parts.filter(part => part.s !== 'cyl');
      board.forEach((disc, i) => {
        if (!disc) return;
        const x = (i % size - (size - 1) / 2) * spacing - (go ? .09 : 0);
        const z = (Math.floor(i / size) - (size - 1) / 2) * spacing;
        const diameter = go ? .055 : .065;
        parts.push(C([diameter, .022, diameter], [x, go ? .075 : .06, z], disc === 'black' ? '#302e34' : PAL.cream));
      });
      const def = { ...base, parts, small: false };
      const model = buildFurniture(def, { shadows: true, contact: false });
      Object.assign(model.userData, { key, uid: table.uid });
      this.placeFloorObject(model, def, ...tile, table.rot, tableDef.surface);
      model.scale.setScalar(tableDef.canopy ? .40 : table.def === 'games-table' ? 1 : .70);
      if (tableDef.canopy) model.position.x += .19;
      this.gameBoards.set(tableId, model);
      this.itemGroup.add(model);
    }
    for (const [tableId, model] of this.gameBoards) {
      if (seen.has(tableId)) continue;
      disposeFurniture(model);
      this.gameBoards.delete(tableId);
    }
  }

  setLayout(layout: RoomLayout) {
    this.layout = layout;
    this.insects?.setLayout(layout);
    // Materials
    const ft = materialTexture(layout.floor);
    if (this.floorMat.map !== ft) { this.floorMat.map = ft; this.floorMat.needsUpdate = true; }
    // Outdoors the walls are the building's brick facade, whatever the layout says. With a
    // backdrop they match the rest of the building: its brick or render, in its colour.
    const look = this.view ? Backdrop.facadeLook(this.view.def, this.view.address) : null;
    const wt = look?.kind === 'render' ? renderTexture() : this.shape?.outdoor ? facadeTexture() : materialTexture(layout.wall);
    if (this.wallFaceMat.map !== wt) { this.wallFaceMat.map = wt; this.wallFaceMat.needsUpdate = true; }
    this.wallFaceMat.color.set(look?.tint ?? '#ffffff');
    if (this.partitionFaceMat.map !== wt) { this.partitionFaceMat.map = wt; this.partitionFaceMat.needsUpdate = true; }
    // Triangles in the low-poly look, waves in the classic one.
    // Dusk: a plum skirting and frieze with gold motifs in every room (docs/plan-palette.md).
    const wallColour = MATERIALS[layout.wall]?.colors[0] ?? '#f6e9cf';
    const indoor = !this.shape?.outdoor;
    const ft2 = indoor
      ? borderTexture('#6a4474', '#e8a83e', '#c4923c', lowPoly() ? 'triangles' : 'waves')
      : borderTexture(wallColour, tone('#dca46a'), '#d98f98', lowPoly() ? 'triangles' : 'waves');
    this.skirtMat.color.set(indoor ? '#5d3a66' : '#dca46a');
    for (const mat of [this.friezeMat, this.partitionFriezeMat]) if (mat.map !== ft2) { mat.map = ft2; mat.needsUpdate = true; }

    // Floor items: rebuild only what changed.
    const seen = new Set<string>();
    for (const it of layout.items) {
      seen.add(it.uid);
      const art = it.art && !hiddenArt.has(it.art.revision) ? it.art : undefined;
      const key = `${it.def}|${it.x}|${it.z}|${it.rot}|${it.parent ?? ''}|${it.finish ?? ''}|${styleKey()}|${art?.revision ?? ''}`;
      let obj = this.items.get(it.uid);
      if (obj && obj.userData.key === key) continue;
      const def = FURNITURE[it.def];
      if (!def) continue;
      if (!obj || obj.userData.def !== it.def || obj.userData.finish !== it.finish || obj.userData.style !== styleKey()) {
        if (obj) disposeFurniture(obj);
        obj = buildFurniture(def, { shadows: true, contact: !it.parent, finish: it.finish });
        obj.userData.finish = it.finish;
        obj.userData.def = it.def;
        obj.userData.style = styleKey();
        obj.userData.pop = 1;
        this.itemGroup.add(obj);
        this.items.set(it.uid, obj);
      }
      if (obj.userData.key) obj.userData.pop = 0.7;
      if (obj.userData.artRevision !== art?.revision) {
        attachPixelArt(obj, art);
        obj.userData.artRevision = art?.revision;
      }
      obj.userData.key = key;
      obj.userData.uid = it.uid;
      this.placeFloorObject(obj, def, it.x, it.z, it.rot, it.parent ? this.surfaceHeight(it.parent, layout) : 0);
      this.occluderBounds.delete(obj);
    }
    for (const [uid, obj] of this.items) if (!seen.has(uid)) { disposeFurniture(obj); this.items.delete(uid); }
    this.setBoardGames(this.boardGames);

    // Wall items
    const seenW = new Set<string>();
    // The windows built into the walls draw as wall items too, so they hide with their wall
    // and let the daylight in, but nobody can pick them up (shared/types.ts: RoomShape.windows).
    const shape = this.shape;
    // (Those in the south and east edge walls are built with the wall: buildBackWalls.)
    const built: (PlacedWallItem & { fixed?: boolean })[] = (shape?.windows ?? []).filter((w) => shape!.walls.some((x) => x.id === w.wall)).map((w) =>
      ({ uid: `window:${shape!.id}:${w.wall}:${w.u}:${w.v}`, def: windowDef(shape!, w), wall: w.wall, u: w.u, v: w.v, fixed: true }));
    const stand = shape && workStandSlot(shape);
    if (stand) built.push({ ...stand, uid: 'fixture:work-stand', def: layout.standBrass ? 'work-stand-brass' : 'work-stand' });
    for (const it of [...layout.wallItems, ...built]) {
      seenW.add(it.uid);
      // A built-in window shows what its side of the home looks onto.
      const view = 'fixed' in it ? this.outlook[it.wall as Side] : undefined;
      const art = it.art && !hiddenArt.has(it.art.revision) ? it.art : undefined;
      const pins = 'pins' in it ? it.pins : undefined;
      const key = `${it.def}|${it.wall}|${it.u}|${it.v}|${it.finish ?? ''}|${view ?? ''}|${styleKey()}|${art?.revision ?? ''}|${pins?.map((p) => p.id).join(',') ?? ''}`;
      let obj = this.wallItems.get(it.uid);
      if (obj && obj.userData.key === key) continue;
      const def = FURNITURE[it.def];
      const wall = this.shape?.walls.find((w) => w.id === it.wall);
      if (!def || !wall) continue;
      if (obj) disposeFurniture(obj);
      obj = buildFurniture(def, { shadows: true, finish: it.finish, view });
      attachPixelArt(obj, art);
      attachPins(obj, pins);
      // Merge, so what buildFurniture set (a window's light, animations) survives.
      Object.assign(obj.userData, { key, uid: it.uid, wallItem: true, wall: it.wall, pop: 'fixed' in it ? 0 : 1 });
      if ('fixed' in it) obj.traverse((o) => { o.userData.noPick = true; });
      this.placeWallObject(obj, def, wall, it.u, it.v);
      this.itemGroup.add(obj);
      this.wallItems.set(it.uid, obj);
    }
    for (const [uid, obj] of this.wallItems) if (!seenW.has(uid)) { disposeFurniture(obj); this.wallItems.delete(uid); }
    // During setRoom the weather view still has the previous room; it catches up there.
    const items = this.allItems();
    this.animatedFurniture = new Set(items.filter(obj => obj.userData.animateFurniture || obj.userData.pop > 0));
    this.occluders = [];
    for (const obj of this.items.values()) {
      if (this.shape?.outdoor && FURNITURE[obj.userData.def].height >= 1.8) {
        if (!this.occluderBounds.has(obj)) {
          // Use the body so the bounds include overhanging roofs but exclude halos and contact shadows.
          obj.updateWorldMatrix(true, false);
          this.occluderBounds.set(obj, new THREE.Box3().setFromObject(obj.children[0]));
        }
        this.occluders.push(obj);
      } else if (obj.userData.faded) this.setFaded(obj, false);
    }
    this.rockingChairs = [...this.items.values()].filter(obj => obj.userData.rock);
    this.seatsByTile.clear();
    if (this.rockingChairs.length) for (const it of layout.items) {
      const def = FURNITURE[it.def], obj = this.items.get(it.uid);
      if (it.parent || !def?.seat || !obj) continue;
      for (const [x, z] of cells(def, it.x, it.z, it.rot)) {
        const key = `${x},${z}`;
        if (!this.seatsByTile.has(key)) this.seatsByTile.set(key, obj);
      }
    }
    this.itemAnchors = new WeakMap();
    this.lamps.setItems(items, !!this.shape?.outdoor);
    if (!this.buildingRoom) this.weather.setLayout(layout, items);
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

  setShopWaypoint(tile?: [number, number]) {
    this.shopWaypoint.visible = !!tile;
    if (tile) this.shopWaypoint.position.set(tile[0] + .5, .035, tile[1] + .5);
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
    const model = new AvatarModel(o.avatar, o.avatarShape);
    model.root.userData.avatar = o.userId;
    const av: AvatarView = { model, x: o.x, z: o.z, from: [o.x, o.z], path: [], start: 0, facing: o.facing, targetFacing: o.facing, sitAfter: null, soak: 0, splashIn: 0, puffIn: -1, stride: 0, lastX: o.x, lastZ: o.z, foot: 1, breathIn: Math.random() * 2 };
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
    this.applyGhost(o.userId, model);
  }

  // ------------------------------------------------------------ werewolf and the post
  private ghosts = new Set<string>();
  /** Werewolf: players who've left the game stay in the room as faint, see-through figures. */
  setGhosts(ids: Set<string>) {
    this.ghosts = ids;
    for (const [id, av] of this.avatars) this.applyGhost(id, av.model);
  }

  private applyGhost(id: string, model: AvatarModel) {
    const ghost = this.ghosts.has(id);
    model.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const original = mesh.userData.unghosted as THREE.Material | THREE.Material[] | undefined;
      if (ghost && !original) {
        mesh.userData.unghosted = mesh.material;
        const fade = (m: THREE.Material) => { const c = m.clone(); c.transparent = true; c.opacity = 0.32; c.depthWrite = false; return c; };
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(fade) : fade(mesh.material);
        mesh.castShadow = false;
      } else if (!ghost && original) {
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) m.dispose();
        mesh.material = original;
        delete mesh.userData.unghosted;
        mesh.castShadow = true;
      }
    });
  }

  private matLetters = 0;
  private mat: THREE.Group | null = null;
  private werewolfNotice: THREE.Group | null = null;

  /** A light noticeboard beyond the doorway's walking tile. The room chip is its keyboard equivalent. */
  setWerewolfNotice(show: boolean) {
    if (!show) {
      this.werewolfNotice?.traverse(obj => {
        if (obj instanceof THREE.Mesh) { obj.geometry.dispose(); (obj.material as THREE.Material).dispose(); }
      });
      this.werewolfNotice?.removeFromParent();
      this.werewolfNotice = null;
      return;
    }
    const shape = this.shape;
    if (!shape || this.werewolfNotice) return;
    const { x, z, nx, nz } = doorFrame(shape, shape.door);
    const candidates = [-1, 1].map(side => [x + nx * 0.12 + nz * side, z + nz * 0.12 - nx * side]);
    const spot = candidates.find(([px, pz]) => isFloorTile(shape, Math.floor(px), Math.floor(pz)));
    if (!spot) return;
    const board = new THREE.Group();
    board.position.set(spot[0], 0, spot[1]);
    board.rotation.y = Math.atan2(nx, nz);
    const panel = (width: number, height: number, depth: number, px: number, py: number, pz: number, colour: string) => {
      const mesh = new THREE.Mesh(roomBox(width, height, depth, 0.025), new THREE.MeshStandardMaterial({ color: tone(colour), roughness: 0.9 }));
      mesh.position.set(px, py, pz);
      board.add(mesh);
    };
    panel(0.08, 1.15, 0.09, -0.33, 0.575, 0, PAL.walnut);
    panel(0.08, 1.15, 0.09, 0.33, 0.575, 0, PAL.walnut);
    panel(0.88, 0.58, 0.09, 0, 1.04, 0, PAL.walnut);
    for (const side of [-1, 1]) {
      panel(0.7, 0.43, 0.02, 0, 1.04, side * 0.05, PAL.cream);
      panel(0.49, 0.045, 0.014, 0, 1.17, side * 0.065, PAL.plum);
      for (const y of [1.06, 0.99]) panel(0.39, 0.023, 0.01, 0, y, side * 0.065, PAL.walnut);
    }
    this.werewolfNotice = board;
    this.roomGroup.add(board);
  }
  /** Letters waiting on the mat inside your front door (shared/post.ts): flat envelopes, so
   *  they read from all four views and never need to fade. 0 clears them. */
  setDoormat(count: number) {
    this.matLetters = Math.min(MAT_STACK_MAX, Math.max(0, count));
    this.drawDoormat();
  }

  private drawDoormat() {
    if (this.mat) {
      this.mat.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); } });
      this.mat.removeFromParent();
      this.mat = null;
    }
    if (!this.matLetters || !this.shape || this.shape.outdoor) return;
    const { x, z, nx, nz } = doorFrame(this.shape, this.shape.door);
    const group = new THREE.Group();
    // Just inside the door and a little to one side, resting on a doormat if there is one.
    group.position.set(x + nx * 0.42 - nz * 0.2, 0.045, z + nz * 0.42 + nx * 0.2);
    const colours = ['#fbf3e2', '#f3dcc6', '#e8eef6', '#f6e7b0', '#e9dff3'];
    for (let i = 0; i < this.matLetters; i++) {
      const envelope = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.014, 0.2), new THREE.MeshStandardMaterial({ color: tone(colours[i % colours.length]), roughness: 0.85 }));
      envelope.position.set(Math.sin(i * 2.3) * 0.04, i * 0.016, Math.cos(i * 1.7) * 0.03);
      envelope.rotation.y = Math.sin(i * 4.1) * 0.5;
      envelope.castShadow = true;
      envelope.receiveShadow = true;
      group.add(envelope);
    }
    this.mat = group;
    this.roomGroup.add(group);
  }

  removeAvatar(id: string) {
    const av = this.avatars.get(id);
    if (av) { av.model.dispose(); this.avatars.delete(id); }
  }

  clearAvatars() { for (const id of [...this.avatars.keys()]) this.removeAvatar(id); }

  moveAvatar(id: string, from: [number, number], path: [number, number][], startedAgo: number, sit?: { y: number; facing: number }) {
    const av = this.avatars.get(id);
    if (!av) return;
    av.through = undefined;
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
    // Footprints: a print every stride in settled snow or a thick frost, left foot then right.
    const moved = Math.hypot(av.x - av.lastX, av.z - av.lastZ);
    av.lastX = av.x; av.lastZ = av.z;
    if (av.model.walking && moved < 1) {
      av.stride += moved;
      if (av.stride >= STRIDE) {
        av.stride -= STRIDE;
        this.weather.footstep(av.x + 0.5, av.z + 0.5, av.facing, av.foot);
        av.foot = av.foot === 1 ? -1 : 1;
      }
    }
    // Breath clouds when it's cold out. Robots don't breathe.
    if (this.weather.isOutdoor && this.weather.cold > BREATH_COLD && av.model.breathes && (av.breathIn -= dt) < 0) {
      av.breathIn = 1.8 + Math.random() * 1.4;
      this.weather.breathe(av.model.mouth(this.puffTmp));
    }
  }
  private puffTmp = new THREE.Vector3();

  setLook(id: string, look: AvatarLook) { this.avatars.get(id)?.model.setLook(look); }
  setLocalAvatarPosition(id: string, x: number, z: number) {
    const av = this.avatars.get(id);
    if (!av) return;
    const dx = x - av.x, dz = z - av.z;
    av.localWalking = Math.hypot(dx, dz) > 0.0001;
    if (av.localWalking) av.targetFacing = Math.atan2(dx, dz);
    av.x = x;
    av.z = z;
  }
  setAvatarShape(id: string, shape: AvatarShape | null) { this.avatars.get(id)?.model.setShape(shape); }

  // ------------------------------------------------------------ snowman
  /** The room's snowman (shared/snowman.ts): three snowballs growing while it's built, then
   *  a snowman on the avatar's own skeleton wearing what people have lent it, slumping and
   *  sinking as it melts. */
  setSnowman(s: SnowmanState | null) {
    this.snowmanState = s;
    if (!s) { this.avatarGroup.remove(this.snowman.group); this.snowmanModel = null; this.snowman.balls.length = 0; this.snowman.group.clear(); return; }
    if (!this.snowman.group.parent) this.avatarGroup.add(this.snowman.group);
    const g = this.snowman.group;
    g.position.set(s.x + 0.5, 0, s.z + 0.5);
    g.rotation.y = s.facing;
    if (!snowmanDone(s)) {
      // Part-built: base, body and head as they're rolled, stacked on the avatar's proportions.
      if (this.snowmanModel) { g.clear(); this.snowmanModel = null; }
      if (!this.snowman.balls.length) {
        const m = new THREE.MeshStandardMaterial({ color: SNOW_WHITE, roughness: 0.95 });
        for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), m); b.castShadow = true; g.add(b); this.snowman.balls.push(b); }
      }
      const sizes = snowballs(s.rolls);
      const [base, body, head] = [0.2 * sizes[0], 0.16 * sizes[1], 0.25 * sizes[2]];
      this.snowman.balls.forEach((b, i) => { b.visible = sizes[i] > 0; });
      this.snowman.balls[0].scale.setScalar(Math.max(0.01, base));
      this.snowman.balls[0].position.y = base;
      this.snowman.balls[1].scale.setScalar(Math.max(0.01, body));
      this.snowman.balls[1].position.y = base * 2 + body * 0.8;
      this.snowman.balls[2].scale.setScalar(Math.max(0.01, head));
      this.snowman.balls[2].position.y = base * 2 + body * 1.6 + head * 0.9;
    } else {
      const look = snowmanLook(s.outfit);
      if (!this.snowmanModel) {
        g.clear(); this.snowman.balls.length = 0;
        this.snowmanModel = new AvatarModel(look);
        g.add(this.snowmanModel.root);
      } else if (JSON.stringify(look) !== JSON.stringify(this.snowmanModel.look)) this.snowmanModel.setLook(look);
    }
    // Melting: it slumps, spreads and sinks a little.
    g.scale.set(1 + 0.25 * s.melt, Math.max(0.05, 1 - 0.7 * s.melt), 1 + 0.25 * s.melt);
  }
  private snowman = { group: new THREE.Group(), balls: [] as THREE.Mesh[] };
  private snowmanModel: AvatarModel | null = null;
  private snowmanState: SnowmanState | null = null;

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
    const r = this.projectingFrame
      ? (this.frameScreenRect ??= this.renderer.domElement.getBoundingClientRect())
      : this.renderer.domElement.getBoundingClientRect();
    return { x: ((v.x + 1) / 2) * r.width + r.left, y: ((1 - v.y) / 2) * r.height + r.top };
  }

  /** Screen position of a tile centre (handy for tests and tooltips). */
  tileScreen(x: number, z: number, y = 0) { return this.toScreen(new THREE.Vector3(x + 0.5, y, z + 0.5)); }

  itemScreen(uid: string): { x: number; y: number } | null {
    const obj = this.items.get(uid) ?? this.wallItems.get(uid);
    if (!obj) return null;
    let anchor = this.itemAnchors.get(obj);
    if (!anchor) {
      const box = new THREE.Box3().setFromObject(obj);
      anchor = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y + 0.2, (box.min.z + box.max.z) / 2);
      if (!this.animatedFurniture.has(obj) && !obj.userData.rock) this.itemAnchors.set(obj, anchor);
    }
    return this.toScreen(anchor);
  }

  private syncAvatar(av: AvatarView) {
    av.model.root.position.set(av.x + 0.5, 0, av.z + 0.5);
    av.model.root.rotation.set(0, av.facing, 0, 'YXZ');
  }

  // ------------------------------------------------------------ picking
  pick(clientX: number, clientY: number, opts: { items?: boolean; walls?: boolean; avatars?: boolean; thresholds?: boolean; doormat?: boolean; werewolfNotice?: boolean } = {}): PickResult {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const out: PickResult = { tile: null, item: null, itemPoint: null, wallItem: null, wall: null, avatar: null };

    const floorHit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), floorHit) && this.shape) {
      const tx = Math.floor(floorHit.x), tz = Math.floor(floorHit.z);
      if (isFloorTile(this.shape, tx, tz)) out.tile = [tx, tz];
      if (opts.thresholds || opts.walls) for (const door of doorways(this.shape)) {
        if (!door.threshold) continue;
        const { x, z, nx, nz } = doorFrame(this.shape, door);
        const inward = (floorHit.x - x) * nx + (floorHit.z - z) * nz;
        const along = (floorHit.x - x) * nz - (floorHit.z - z) * nx;
        if (inward >= 0 && inward < .8 && Math.abs(along) < door.threshold.width / 2) {
          out.threshold = door;
          break;
        }
      }
    }
    if (opts.avatars) {
      out.pet = this.raycaster.intersectObjects(this.pets.group.children, true)[0]?.object.userData.pet;
      const boxes = [...this.avatars.entries()].map(([id, av]) => { av.model.hitbox.userData.avatar = id; return av.model.hitbox; });
      const keeper = this.ambientPeople.keeperHitbox;
      if (keeper) boxes.push(keeper);
      const hit = this.raycaster.intersectObjects(boxes, false)[0];
      if (hit) {
        out.avatar = hit.object.userData.avatar;
        out.shopkeeper = hit.object.userData.shopkeeper;
      }
    }
    if (opts.items || opts.walls || opts.doormat || opts.werewolfNotice) {
      const targets: THREE.Object3D[] = [];
      if (opts.items) for (const obj of [...this.items.values(), ...this.wallItems.values(), ...this.gameBoards.values()]) if (obj.visible && this.objectShown(obj)) targets.push(obj);
      if (opts.walls || (opts.doormat && this.mat) || (opts.werewolfNotice && this.werewolfNotice)) {
        for (const [id, m] of this.wallPick) if ((this.wallCut.get(id) ?? 1) > 0.5) targets.push(m);
      }
      if (opts.doormat && this.mat) targets.push(this.mat);
      if (opts.werewolfNotice && this.werewolfNotice) targets.push(this.werewolfNotice);
      const hits = this.raycaster.intersectObjects(targets, true).filter((h) => !h.object.userData.noPick && !(h.object as THREE.Sprite).isSprite);
      for (const h of hits) {
        if (this.werewolfNotice && h.object.parent === this.werewolfNotice) {
          if (!out.item && !out.wallItem && !out.wall && !out.doormat) { out.werewolfNotice = true; break; }
          continue;
        }
        if (this.mat && h.object.parent === this.mat) {
          if (!out.item && !out.wallItem && !out.wall) {
            out.doormat = true;
            break;
          }
          continue;
        }
        let o: THREE.Object3D | null = h.object;
        while (o && !o.userData.uid && !o.userData.wall) o = o.parent;
        if (!o) continue;
        if (o.userData.wall && !o.userData.uid) {
          if (!out.wall) out.wall = this.wallCoords(o.userData.wall, h.point);
          continue;
        }
        if (out.item || out.wallItem) continue;
        if (o.userData.uid === 'fixture:work-stand') { out.workStand = true; break; }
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
    // The south and east edge walls run along x and z from the room's corner.
    if (id === 's' || id === 'e') return { id, along: id === 's' ? p.x : p.z, y: p.y };
    // The stairs are one doorway, up or down (Doorway.wall 'stairs').
    if (id === 'stairs') return { id, along: 0, y: 0 };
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
        // What shows through an open door stands behind the wall, so it goes when the wall does.
        g.traverse((o) => { if (o.userData.beyond) o.visible = next > 0.6; });
      }
      const up = next > 0.6;
      for (const obj of this.wallItems.values()) {
        if (obj.userData.wall !== wall.id) continue;
        // A window's sunlit patch is on the floor, so it stays when its wall is cut away.
        obj.visible = obj.userData.uid !== this.hiddenUid && (up || !!obj.userData.floorLight);
        if (obj.userData.floorLight) for (const child of obj.children) child.visible = up || !!child.userData.floorLight;
      }
    }
    for (const s of this.seenWindows) s.obj.visible = (this.wallCut.get(s.wall) ?? 1) > 0.6;
    // Stairs up a wall drop with it.
    if (this.stairs) this.stairs.g.scale.y = Math.max(0.12 / (this.shape.wallRows * WALL_ROW_HEIGHT), this.wallCut.get(this.stairs.wall) ?? 1);
    // The walls round the open edges follow the same rule, facing the other way.
    const H = this.shape.wallRows * WALL_ROW_HEIGHT;
    for (const b of this.backWalls) {
      const want = b.nx * dx + b.nz * dz > 0.05 ? 1 : 0;
      b.cut = instant || b.cut < 0 ? want : b.cut + (want - b.cut) * 0.18;
      b.g.scale.y = Math.max(0.12 / H, b.cut);
      for (const child of b.g.children) if (child.userData.frieze) child.visible = b.cut > 0.6;
      // Windows hide with their wall, but their sunlit patch is on the floor and stays.
      for (const obj of b.items) for (const child of obj.children) child.visible = b.cut > 0.6 || !!child.userData.floorLight;
      b.g.traverse((o) => { if (o.userData.beyond) o.visible = b.cut > 0.6; });
      if (b.side) this.wallCut.set(b.side, b.cut);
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
      const height = Math.max(0.12, H * v.cut);
      v.wall.scale.y = height / H;
      v.jambs.scale.y = Math.min(1, height / doorTop);
      // Collapse the lintel towards its own base. Scaling it from the floor
      // would pull it down into the gap and make the stub look like a solid wall.
      v.lintels.visible = height > doorTop;
      if (v.lintels.visible) {
        const scale = (height - doorTop) / (H - doorTop);
        v.lintels.scale.y = scale;
        v.lintels.position.y = doorTop * (1 - scale);
      }
    }
  }

  /** Outdoors, tall things (houses, trees, lamp posts) aren't walls, so they can't drop to a
   *  stub. Instead, any that stand between the camera and the view, or in front of your own
   *  avatar, fade to see-through, so every one of the four views stays readable. Flats keep
   *  their furniture solid. */
  private updateOccluders() {
    if (!this.occluders.length) return;
    const dx = Math.sin(this.az), dz = Math.cos(this.az); // ground direction towards the camera
    const lane = this.view?.def.level === 'lane';
    // Anything tall that hides your own avatar fades too, wherever the camera is looking.
    const avatar = this.avatars.get(this.localAvatar);
    if (avatar) {
      this.avatarSightline.origin.set(avatar.x + 0.5, 0.85, avatar.z + 0.5);
      this.avatarSightline.direction.set(dx * Math.cos(ELEVATION), Math.sin(ELEVATION), dz * Math.cos(ELEVATION));
    }
    for (const obj of this.occluders) {
      const def = FURNITURE[obj.userData.def];
      let want = false;
      if (!lane && !def.rug) {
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
    // A held-still preview (`&still`) stops drawing once its picture is final.
    if (!stillFrame()) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.elapsedTime;
    const now = performance.now();

    // Ease rotation and zoom.
    this.az += (this.azTarget - this.az) * Math.min(1, dt * 9);
    if (Math.abs(this.azTarget - this.az) < 0.0005) this.az = this.azTarget;
    if (this.intro) {
      // Draw back from the door we came through, slowly at first.
      this.intro.t = Math.min(1, this.intro.t + dt / INTRO_SECONDS);
      const k = THREE.MathUtils.smootherstep(this.intro.t, 0, 1);
      this.zoom = THREE.MathUtils.lerp(this.intro.zoom, this.zoomTarget, k);
      this.pan.copy(this.intro.pan).multiplyScalar(1 - k);
      if (this.intro.t >= 1) this.intro = null;
    } else this.zoom += (this.zoomTarget - this.zoom) * Math.min(1, dt * 10);
    for (const d of this.doorLeaves.values()) {
      d.open += (d.want - d.open) * Math.min(1, dt * 7);
      // A lift's doors slide apart; every other door swings on its hinge.
      if (d.slide) {
        const k = THREE.MathUtils.smoothstep(d.open, 0, 1) * 0.42;
        d.slide[0].position.x = 0.215 - k; d.slide[1].position.x = 0.645 + k;
      } else d.leaf.rotation.y = -1.5 * THREE.MathUtils.smoothstep(d.open, 0, 1);
      const k = THREE.MathUtils.smoothstep(d.open, 0, 0.6);
      for (const gl of d.glow) { gl.mat.opacity = gl.max * k; gl.mat.visible = k > 0.002; }
    }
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
    this.seenGlass.emissiveIntensity = 0.03 + 1.07 * (1 - day.day);
    setBuildingGlow(THREE.MathUtils.smoothstep(1 - day.day, 0.35, 0.8));

    // Pop-in for newly placed items.
    for (const obj of this.animatedFurniture) {
      obj.userData.animateFurniture?.(t);
      if (obj.userData.pop > 0) {
        obj.userData.pop = Math.max(0, obj.userData.pop - dt * 4);
        const k = Math.sin(obj.userData.pop * Math.PI);
        obj.scale.set(1 + k * 0.12, 1 - k * 0.08, 1 + k * 0.12);
      }
      if (!obj.userData.animateFurniture && obj.userData.pop <= 0) this.animatedFurniture.delete(obj);
    }

    for (const av of this.avatars.values()) {
      if (av.through) {
        // Into the doorway, facing out through it.
        const th = av.through;
        th.t = Math.min(1, th.t + dt * 2.6);
        av.x = THREE.MathUtils.lerp(th.x0, th.x1, th.t); av.z = THREE.MathUtils.lerp(th.z0, th.z1, th.t);
        av.targetFacing = Math.atan2(th.x1 - th.x0, th.z1 - th.z0);
        av.model.walking = th.t < 1;
      } else if (av.path.length) {
        const p = positionAlong(av.from, av.path, WALK_SPEED, now - av.start);
        av.x = p.x; av.z = p.z;
        if (p.heading !== null && !p.done) av.targetFacing = p.heading;
        av.model.walking = !p.done;
        if (p.done) {
          av.path = [];
          if (av.sitAfter) { av.model.setSit(av.sitAfter.y); av.targetFacing = av.sitAfter.facing; }
        }
      } else av.model.walking = av.localWalking ?? false;
      let d = av.targetFacing - av.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      av.facing += d * Math.min(1, dt * 12);
      this.weatherOn(av, dt);
      av.model.update(dt, t);
      this.syncAvatar(av);
      if (av.model.state === 'sit' && this.rockingChairs.length) {
        const chair = this.seatsByTile.get(`${Math.floor(av.x)},${Math.floor(av.z)}`);
        if (chair && chair.userData.rock) chair.userData.rider = av.model.root;
      }
    }
    for (const obj of this.rockingChairs) {
      const rider: THREE.Object3D | undefined = obj.userData.rider;
      const strength = THREE.MathUtils.lerp(obj.userData.rockStrength ?? 0, rider ? 1 : 0, Math.min(1, dt * 4));
      const angle = strength * .055 * Math.sin(t * 2.25);
      obj.userData.rockStrength = strength;
      obj.userData.rock(angle);
      if (rider) rider.rotation.x = angle;
      obj.userData.rider = undefined;
    }
    if (this.snowmanModel && this.snowmanState) {
      // Snowmen stand still, but an umbrella someone lent it goes up in rain and snow.
      this.snowmanModel.umbrellaWanted = this.weather.isOutdoor && umbrellaWeather(this.weather.fx);
      this.snowmanModel.update(dt, t);
    }
    this.pets.frame(Date.now() + this.serverOffset);
    this.weather.update(dt, Date.now() + this.serverOffset, now, t);
    const umbrellas = this.weather.isOutdoor && umbrellaWeather(this.weather.fx);
    this.ambientPeople.update(dt, t, (x, z) => umbrellas && !this.weather.isCovered(x, z));
    this.pond?.update(dt, this.weather.fx, this.weather.ground.ice, this.weather.ground.snow);
    this.insects?.update(dt, day.day, this.weather.fx, this.weather.ground.snow, this.weather.seasonWeights);
    // Draw order: nearer avatars on top for overlapping bubbles is handled by DOM; nothing to sort here.
    this.projectingFrame = true;
    try {
      for (const fn of this.onFrame) fn(dt);
    } finally {
      this.projectingFrame = false;
      this.frameScreenRect = undefined;
    }
    if (this.backdrop.active) this.backdrop.update(dt, t, this.az, { hemi: this.hemi, sun: this.sun, haze: this.weather.haze, day: day.day, minute: day.minute }, this.weather.fx);
    this.draw();
  }

  /** Put the frame on the screen. */
  private draw() {
    if (this.backdrop.active) {
      // The blurred backdrop goes down first, then the room over it, sharp.
      this.backdrop.render(this.renderer, this.camera);
      this.renderer.setRenderTarget(null);
      this.renderer.autoClear = false;
      this.renderer.clear();
      this.backdrop.composite(this.renderer);
      this.backdrop.occlude(this.renderer, this.camera);
      this.renderer.render(this.scene, this.camera);
      this.renderer.autoClear = true;
    } else this.renderer.render(this.scene, this.camera);
  }

  // ------------------------------------------------------------ going through a door
  // The pieces of walking through a door to another room (ui/doorway.ts runs the show).

  /** Where a door's middle is on screen. */
  doorScreen(door: Doorway): { x: number; y: number } | null {
    if (!this.shape) return null;
    const f = doorFrame(this.shape, door);
    return this.toScreen(new THREE.Vector3(f.x, DOOR_ROWS * WALL_ROW_HEIGHT * 0.5, f.z));
  }

  /** Swing a door open (or shut again). */
  openDoor(door: Doorway, open = true) {
    const d = this.doorLeaves.get(`${door.wall}:${door.u}`);
    if (d) d.want = open ? 1 : 0;
  }

  /** Walk someone from the tile in front of a door into the doorway itself. */
  stepThrough(id: string, door: Doorway) {
    const av = this.avatars.get(id);
    if (!av || !this.shape) return;
    av.path = [];
    const f = doorFrame(this.shape, door);
    const x1 = door.facade ? f.x - .5 : door.x - f.nx * 0.75;
    const z1 = door.facade ? f.z - .5 + .12 : door.z - f.nz * 0.75;
    av.through = { x0: av.x, z0: av.z, x1, z1, t: 0 };
  }

  stepBack(id: string, door: Doorway) {
    const av = this.avatars.get(id);
    if (av) av.through = { x0: av.x, z0: av.z, x1: door.x, z1: door.z, t: 0 };
  }

  /** Is this avatar standing still on this tile? */
  avatarAt(id: string, tile: [number, number]): boolean {
    const av = this.avatars.get(id);
    return !!av && !av.path.length && !av.through && Math.round(av.x) === tile[0] && Math.round(av.z) === tile[1];
  }

  /** Draw a frame now and copy it, for the transition to lay over the next room. */
  snapshot(): HTMLCanvasElement {
    this.draw();
    const src = this.renderer.domElement;
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    c.getContext('2d')!.drawImage(src, 0, 0);
    return c;
  }

  /** Just arrived through `door`: start the camera close on it, then draw back to the room. */
  arriveThrough(door: Doorway) {
    if (!this.shape) return;
    const av = this.avatars.get(this.localAvatar);
    if (door.facade && av) {
      this.target.x = av.x + .5;
      this.target.z = av.z + .5;
    }
    const f = doorFrame(this.shape, door);
    const at = new THREE.Vector3(f.x + f.nx * 0.5, 0, f.z + f.nz * 0.5);
    const delta = at.sub(this.target);
    const right = new THREE.Vector3(Math.cos(this.az), 0, -Math.sin(this.az));
    const fwd = new THREE.Vector3(-Math.sin(this.az), 0, -Math.cos(this.az));
    this.intro = { pan: new THREE.Vector2(delta.dot(right), delta.dot(fwd)), zoom: Math.min(MAX_ZOOM, this.zoomTarget * 1.9), t: 0 };
    this.pan.copy(this.intro.pan);
    this.zoom = this.intro.zoom;
    this.updateCamera();
  }
}

/** Where the windows go on an outside back wall from i0 to i1: slots for windows w wide,
 *  spread evenly through each stretch between the corners and the interior walls that meet
 *  the wall, at least a tile clear of both. */
function backWindowSlots(shape: RoomShape, axis: 'x' | 'z', line: number, i0: number, i1: number, w: number, doors: number[] = []): number[] {
  const cuts = [i0, i1];
  // A door is a stretch of its own: windows keep a tile clear of it, as of a corner.
  for (const u of doors) cuts.push(u, u + 1);
  for (const p of shape.partitions ?? []) {
    if (p.axis === axis) continue;
    const at = axis === 'x' ? p.x : p.z, from = axis === 'x' ? p.z : p.x;
    if (line >= from && line <= from + p.length && at > i0 && at < i1) cuts.push(at);
  }
  cuts.sort((a, b) => a - b);
  const slots: number[] = [];
  for (let k = 0; k + 1 < cuts.length; k++) {
    const a = cuts[k] + 1, b = cuts[k + 1] - 1, room = b - a;
    if (room < w) continue;
    const n = Math.max(1, Math.floor((room + 2) / (w + 3)));
    for (let i = 0; i < n; i++) slots.push(Math.min(b - w, Math.max(a, Math.round(a + (room * (i + 0.5)) / n - w / 2))));
  }
  return slots;
}

/** The stencil value that marks an open doorway, for what shows through it. */
const DOOR_STENCIL = 1;

/** The gradients for what shows through an open glazed door (World.buildBeyond), one set
 *  each for lamplight and daylight, made once. */
const doorGlowCache = new Map<string, Record<'back' | 'floor' | 'side' | 'halo' | 'spill', THREE.Texture>>();
function doorGlowTexture(beyond: 'warm' | 'day') {
  let set = doorGlowCache.get(beyond);
  if (set) return set;
  const warm = beyond === 'warm';
  const paint = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    draw(canvas.getContext('2d')!);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const [hot, mid, deep] = warm ? ['#fff1cf', '#ffc879', '#c07a3e'] : ['#ffffff', '#e4f3fb', '#a9cde2'];
  const radial = (c: CanvasRenderingContext2D, w: number, h: number, cx: number, cy: number, r: number, stops: [number, string][]) => {
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
    for (const [at, col] of stops) g.addColorStop(at, col);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  };
  set = {
    // A bright pool of light in the room beyond, falling away to the edges.
    back: paint(64, 128, (c) => radial(c, 64, 128, 32, 52, 90, [[0, hot], [0.45, mid], [1, deep]])),
    floor: paint(64, 64, (c) => { const g = c.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, mid); g.addColorStop(1, deep); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }),
    side: paint(64, 128, (c) => { const g = c.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, deep); g.addColorStop(1, mid); c.fillStyle = g; c.fillRect(0, 0, 64, 128); }),
    halo: paint(64, 128, (c) => radial(c, 64, 128, 32, 64, 64, [[0, mid], [0.5, warm ? 'rgba(255,190,110,0.35)' : 'rgba(225,240,250,0.35)'], [1, 'rgba(0,0,0,0)']])),
    spill: paint(64, 64, (c) => radial(c, 64, 64, 32, 0, 64, [[0, mid], [0.6, warm ? 'rgba(255,170,90,0.25)' : 'rgba(210,235,250,0.25)'], [1, 'rgba(0,0,0,0)']])),
  };
  doorGlowCache.set(beyond, set);
  return set;
}

/** How a door looks, from where it leads (shared/types.ts: DoorTo). Doors out to a balcony or
 *  garden, and back in from one, are glazed french doors. `beyond` is what shows through it
 *  open (World.buildBeyond): lamplight going indoors, daylight going out. */
/** A door, its frame and its mat, in the door's own frame: x along the wall from the opening's
 *  left edge (the opening runs 0 to 1), y up from the floor, z out of the wall's inside face into
 *  the room (the wall runs back to -WALL_T). The leaf swings about its hinge (`leaf`); a lift's
 *  halves slide apart (`slide`). Each piece is tagged in `userData.fit` (jamb, head, lining,
 *  leaf) so tests/fit.test.ts can check the leaf fills its frame. */
export function doorModel(style: DoorStyle): { group: THREE.Group; leaf: THREE.Group; slide?: [THREE.Object3D, THREE.Object3D] } {
  const { glazed, beyond, lift } = style;
  const g = new THREE.Group();
  const h = DOOR_ROWS * WALL_ROW_HEIGHT;
  const trim = new THREE.MeshStandardMaterial({ color: lift ? '#a7afb3' : tone('#dca46a'), roughness: lift ? 0.45 : 0.8, metalness: lift ? 0.4 : 0 });
  const panel = new THREE.MeshStandardMaterial({ color: glazed ? '#f1ece2' : '#9cc7b4', roughness: 0.75 });
  let slide: [THREE.Object3D, THREE.Object3D] | undefined;
  const add = (m: THREE.Mesh, along: number, y: number, out: number, fit?: string) => { m.position.set(along, y, out); m.castShadow = true; if (fit) m.userData.fit = fit; g.add(m); };
  // The leaf: hung at its hinge side, set back in the wall, then swung about the hinge.
  const mount = new THREE.Group();
  mount.position.set(0.07, 0, -WALL_T + 0.08);
  const leaf = new THREE.Group();
  mount.add(leaf);
  g.add(mount);
  const onLeaf = (m: THREE.Mesh, x: number, y: number, z = 0) => { m.position.set(x, y, z); m.castShadow = true; m.userData.fit = 'leaf'; leaf.add(m); return m; };
  if (glazed) {
    // A frame round two tall panes, split by a glazing bar, and a kick panel below.
    const glass = beyond === 'warm'
      ? new THREE.MeshStandardMaterial({ color: '#f3d3a0', emissive: '#ffc983', emissiveIntensity: 0.6, roughness: 0.15 })
      : new THREE.MeshStandardMaterial({ color: '#cfe6f2', emissive: '#d9eef8', emissiveIntensity: 0.55, roughness: 0.15 });
    for (const [x, w] of [[0.035, 0.07], [0.825, 0.07]] as const) onLeaf(new THREE.Mesh(roomBox(w, h - 0.06, 0.08, 0.02), panel), x, (h - 0.06) / 2);
    onLeaf(new THREE.Mesh(roomBox(0.86, 0.07, 0.08, 0.02), panel), 0.43, h - 0.095);
    onLeaf(new THREE.Mesh(roomBox(0.86, 0.5, 0.08, 0.02), panel), 0.43, 0.25);
    onLeaf(new THREE.Mesh(roomBox(0.05, h - 0.62, 0.085, 0.015), panel), 0.43, 0.5 + (h - 0.62) / 2);
    onLeaf(new THREE.Mesh(roomBox(0.74, 0.05, 0.085, 0.015), panel), 0.43, 0.5 + (h - 0.62) * 0.55);
    onLeaf(new THREE.Mesh(roomBox(0.72, h - 0.64, 0.03, 0.01), glass), 0.43, 0.5 + (h - 0.62) / 2);
  } else if (lift) {
    // Two brushed steel doors that slide apart into the wall, a call button beside them
    // and a little floor dial over the top.
    const steel = new THREE.MeshStandardMaterial({ color: '#c3c9cc', roughness: 0.35, metalness: 0.55 });
    const halves = [0.215, 0.645].map((x) => onLeaf(new THREE.Mesh(roomBox(0.43, h - 0.06, 0.06, 0.01), steel), x, (h - 0.06) / 2));
    slide = [halves[0], halves[1]];
    add(new THREE.Mesh(roomBox(0.07, 0.12, 0.03, 0.01), trim), 1.13, 1.05, 0.02);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 6), new THREE.MeshStandardMaterial({ color: '#ffd38a', emissive: '#ffb347', emissiveIntensity: 0.8 })), 1.13, 1.05, 0.04);
    add(new THREE.Mesh(roomBox(0.34, 0.16, 0.03, 0.02), new THREE.MeshStandardMaterial({ color: '#3d3b38', roughness: 0.6 })), 0.5, h + 0.24, 0.03);
    add(new THREE.Mesh(roomBox(0.07, 0.07, 0.02, 0.01), new THREE.MeshStandardMaterial({ color: '#ffcf7a', emissive: '#ffb347', emissiveIntensity: 1 })), 0.5, h + 0.24, 0.05);
  } else {
    onLeaf(new THREE.Mesh(roomBox(0.86, h - 0.06, 0.08, 0.03), panel), 0.43, (h - 0.06) / 2);
    const win = new THREE.Mesh(lowPoly() ? roomBox(0.42, 0.42, 0.04, 0.015) : new RoundedBoxGeometry(0.4, 0.4, 0.04, 2, 0.12), new THREE.MeshStandardMaterial({ color: '#d6ecf7', emissive: '#d6ecf7', emissiveIntensity: 0.5 }));
    onLeaf(win, 0.43, 1.5, 0.05);
  }
  if (!lift) onLeaf(new THREE.Mesh(lowPoly() ? facet(new THREE.SphereGeometry(0.055, 8, 5)) : new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshStandardMaterial({ color: '#d8b36a', roughness: 0.4 })), 0.71, 1.0, 0.08).userData.fit = 'handle';
  add(new THREE.Mesh(roomBox(0.1, h + 0.08, 0.1, 0.03), trim), 0.02, (h + 0.08) / 2, 0.03, 'jamb');
  add(new THREE.Mesh(roomBox(0.1, h + 0.08, 0.1, 0.03), trim), 0.98, (h + 0.08) / 2, 0.03, 'jamb');
  add(new THREE.Mesh(roomBox(1.08, 0.12, 0.12, 0.04), trim), 0.5, h + 0.04, 0.03, 'head');
  // Linings round the opening, through the wall's depth, so the leaf sits in a frame and
  // nothing behind the wall (a facade, the dark beyond) shows past its edges.
  if (!lift) {
    for (const along of [0.035, 0.965]) add(new THREE.Mesh(new THREE.BoxGeometry(0.07, h, WALL_T + 0.004), trim), along, h / 2, -WALL_T / 2, 'lining');
    add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.07, WALL_T + 0.004), trim), 0.5, h - 0.035, -WALL_T / 2, 'lining-head');
  }
  // Welcome mat on the door tile.
  const mat = new THREE.Mesh(roomBox(0.8, 0.03, 0.55, 0.012), new THREE.MeshStandardMaterial({ color: tone('#c47a5a'), roughness: 0.95 }));
  mat.position.set(0.5, 0.015, 0.36);
  mat.receiveShadow = true;
  g.add(mat);
  return { group: g, leaf, slide };
}

export interface DoorStyle { glazed: boolean; beyond?: 'warm' | 'day'; lift?: boolean }
function doorStyle(shape: RoomShape, d: Doorway): DoorStyle {
  if (d.to === 'lift') return { glazed: false, lift: true, beyond: 'warm' };
  const glazed = d.to === 'balcony' || d.to === 'garden' || (!!shape.outdoor && d.to === 'home');
  if (glazed) return { glazed, beyond: shape.outdoor ? 'warm' : 'day' };
  if (d.to === 'out') return { glazed, beyond: 'day' };
  if (d.to) return { glazed, beyond: 'warm' };
  return { glazed };
}

/** A brass plate with a home's name on it, for its door in the corridor. */
function namePlate(text: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 384; c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d8b36a'; g.fillRect(0, 0, 384, 96);
  g.strokeStyle = '#a8803f'; g.lineWidth = 8; g.strokeRect(4, 4, 376, 88);
  g.fillStyle = '#4a3420';
  let size = 44;
  g.font = `600 ${size}px Nunito, system-ui, sans-serif`;
  while (g.measureText(text).width > 340 && size > 18) { size -= 2; g.font = `600 ${size}px Nunito, system-ui, sans-serif`; }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 192, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
