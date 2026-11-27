// Core data model shared by client and server.
// Everything here is plain data: rooms are stored as layouts (item id, grid
// position, rotation, stacking parent), never as scene graphs.

export type Rot = 0 | 1 | 2 | 3;
export type Access = 'open' | 'friends' | 'locked';
export type ThemeId = 'cabin' | 'seaside' | 'garden' | 'studio';
/** 'fixtures' are the fixed pieces of shared spaces (the Court's benches and lamp
 *  posts). They are never sold, listed or owned. 'weather' pieces are sold only in
 *  their `seasons`. */
export type FurnitureSectionId = ThemeId | 'keepsakes' | 'weather' | 'fixtures';
/** A balcony is a home's private outdoor room: owned with the home, and visited on the
 *  home's terms (see `balconyHome` in shared/rooms.ts). */
export type RoomKind = 'apartment' | 'public' | 'balcony';

// ---------------------------------------------------------------- avatars

export type HairStyle = 'crop' | 'bob' | 'bun' | 'curly' | 'tuft' | 'none';
export type TopStyle = import('./clothing').GarmentId<'top'>;
export type BottomStyle = import('./clothing').GarmentId<'bottom'>;
/** Every body shares one skeleton and head envelope, so clothes, seats and animations fit all. */
export type BodyKind = 'human' | 'alien' | 'robot';

export interface AvatarLook {
  /** Missing on older saves, which are human. */
  body?: BodyKind;
  topFinish?: string;
  bottomFinish?: string;
  neckFinish?: string;
  skin: string;
  hair: HairStyle;
  hairColor: string;
  top: TopStyle;
  topColor: string;
  bottom: BottomStyle;
  bottomColor: string;
  neck?: import('./clothing').GarmentId<'neck'>;
  hat?: import('./clothing').GarmentId<'hat'>;
  /** The umbrella carried in the rain: unset is the free Everyday Brolly, 'none' is none. */
  umbrella?: import('./clothing').GarmentId<'umbrella'> | 'none';
}

// ---------------------------------------------------------------- room shapes

/** A wall segment starts at grid corner (x, z) and runs `length` tiles along `axis`.
 *  It faces into the room (+z for an x-axis wall, +x for a z-axis wall). */
export interface WallSegment {
  id: string;
  x: number;
  z: number;
  axis: 'x' | 'z';
  length: number;
}

export interface RoomShape {
  /** Keep the local avatar in view along larger walking routes. */
  followPlayer?: boolean;
  id: string;
  name: string;
  width: number; // tiles along x
  depth: number; // tiles along z
  /** Optional floor mask, one string per z row, '#' = floor, anything else = void.
   *  Lets later room shapes be L-shaped, have alcoves and so on. */
  mask?: string[];
  walls: WallSegment[];
  /** Wall grid rows. Each row is WALL_ROW_HEIGHT tall. */
  wallRows: number;
  /** The door sits on a wall at slot `u`; (x, z) is the floor tile in front of it. */
  door: { wall: string; u: number; x: number; z: number };
  /** Max avatars allowed at once. */
  capacity: number;
  /** Open to the sky: weather falls here, and the sky and outdoor sound are on. */
  outdoor?: boolean;
  /** Outdoors: what closes the open edges, low enough to see over (default a hedge). */
  edge?: 'hedge' | 'railing';
  /** Outdoors: how much windier than the Court (1). Scales sway, slanting rain, blown
   *  leaves and the wind's sound. */
  wind?: number;
  /** Only furniture from these shelves can be placed here (a balcony takes garden pieces). */
  decorThemes?: FurnitureSectionId[];
  /** Outdoor surfaces, one string per z row, one letter per tile. The letters and their
   *  rules live in shared/ground.ts; build `mask` from them with `groundMask`. */
  ground?: string[];
  /** Interior walls between rooms of one location. Unlike `walls` they can stand anywhere,
   *  block walking except at their doorways, and drop to a stub while they hide anyone. */
  partitions?: Partition[];
  /** Named rooms within the location, each optionally with its own floor material. */
  areas?: RoomArea[];
}

/** An interior wall on the grid line at (x, z), running `length` tiles along `axis`.
 *  `doors` lists the slots along it (0 = first tile) that are open doorways. */
export interface Partition {
  id: string;
  x: number;
  z: number;
  axis: 'x' | 'z';
  length: number;
  doors: number[];
}

export interface RoomArea {
  id: string;
  name: string;
  /** Tile rectangle: x, z of the first tile, w × d tiles. */
  x: number;
  z: number;
  w: number;
  d: number;
  floor?: string;
}

// ---------------------------------------------------------------- layouts

export interface PlacedItem {
  finish?: string;
  uid: string;
  def: string;
  /** Anchor = the footprint's minimum-x, minimum-z tile after rotation. */
  x: number;
  z: number;
  rot: Rot;
  /** uid of the surface item this sits on (one level of stacking). */
  parent?: string;
}

export interface PlacedWallItem {
  finish?: string;
  uid: string;
  def: string;
  wall: string;
  /** Slot along the wall (left edge) and row up from the floor (bottom edge). */
  u: number;
  v: number;
}

export interface RoomLayout {
  pets?: import('./pets').PlacedPet[];
  floor: string; // material id
  wall: string; // material id
  items: PlacedItem[];
  wallItems: PlacedWallItem[];
}

export interface RoomRecord {
  id: string;
  kind: RoomKind;
  ownerId: string | null;
  ownerName: string;
  name: string;
  shape: string;
  access: Access;
  layout: RoomLayout;
  createdAt: number;
}

// ---------------------------------------------------------------- catalogue

export type PartShape = 'box' | 'cyl' | 'sphere' | 'cone' | 'torus' | 'capsule' | 'gable';
export type PartTexture =
  | 'plain' | 'wood' | 'fabric' | 'weave' | 'knit' | 'stripe' | 'band' | 'plaid' | 'terrazzo' | 'glow' | 'leaf' | 'paper' | 'squiggle' | 'dip-dye';

/** One chunk of a code-built model. Units are tiles (1 tile = 1 world unit).
 *  `at` is [x, bottom-y, z] relative to the footprint centre at floor level;
 *  for wall items it is [along wall, bottom-y above the item's slot, out from wall]. */
/** What a part is made of. Finishes target roles; 'natural' (leaves, bark, flowers, fruit,
 *  soil) keeps its rounded classic shape in the low-poly style and takes no finish. */
export type PartRole = 'fabric' | 'wood' | 'metal' | 'hard' | 'glass' | 'natural';

export interface Part {
  /** Painted lettering on the +z face of a flat architectural panel. */
  lettering?: string;
  role?: PartRole;
  s: PartShape;
  size: [number, number, number];
  at: [number, number, number];
  c: string; // colour (hex)
  /** Second colour for two-tone textures (stripe, band, plaid, paper, squiggle). */
  c2?: string;
  t?: PartTexture;
  /** Bevel radius for boxes, rim rounding for cylinders. */
  r?: number;
  /** Rotation in degrees around the part's own centre: [tilt x, yaw y, roll z],
   *  applied roll first, then tilt, then yaw (Euler order YXZ). */
  rot?: [number, number, number];
  /** Cylinders: top radius as a fraction of the bottom radius. */
  taper?: number;
  /** Segment count override for round parts. */
  seg?: number;
}

export type ItemSource = { id: string; label: string } & (
  | { type: 'quiz' | 'minigame' | 'set' | 'starter' }
  | { type: 'persona' | 'combination'; outcome: string }
);

export interface FurnitureDef {
  /** Moving parts are modelled relative to the hinge or centre of rotation. */
  animation?: { kind: 'turn-page' | 'hover-spin'; pivot: Part['at']; parts: Part[] };
  /** Fixed, opaque architecture with solid colours can use one draw per building. */
  batchParts?: boolean;
  id: string;
  name: string;
  desc: string;
  theme: FurnitureSectionId;
  kind: 'floor' | 'wall';
  /** Floor: [width x, depth z] in tiles. Wall: [width in slots, height in rows]. */
  size: [number, number];
  /** Visual height, used for picking and contact shadows. */
  height: number;
  /** Height of the top surface if small items can stand on it. */
  surface?: number;
  /** Small 1×1 items can stand on a surface. */
  small?: boolean;
  /** Seat height if avatars can sit here. */
  seat?: number;
  /** Rugs lie flat: other furniture can stand on them and avatars can walk on them. */
  rug?: boolean;
  /** Emits a warm glow (cosmetic). */
  light?: boolean;
  /** Wall items only: a window onto the outside. Its glass part (`t: 'glow'`) shows a
   *  little painted view under the live sky, and daylight falls through it onto the floor
   *  (see shared/windows.ts and client/src/render/windows.ts). */
  window?: import('./windows').WindowDef;
  /** Outdoors: the [width, depth] area (centred on the item, unrotated) that it keeps
   *  rain and snow off. Can be bigger than the footprint, like a parasol. */
  canopy?: [number, number];
  /** null = not sold in the catalogue (earned from a quiz, minigame or set). */
  price: number | null;
  /** Outdoors, its leaves turn with the seasons (orange in autumn, bare and dull in winter).
   *  Other foliage is evergreen and only shifts a little. Indoors nothing changes. */
  deciduous?: boolean;
  /** Sold only in these seasons of the block's weather. Owned pieces stay all year. */
  seasons?: import('./weather').Season[];
  source?: ItemSource;
  parts: Part[];
}

export interface MaterialDef {
  id: string;
  name: string;
  surface: 'floor' | 'wall';
  theme: ThemeId;
  price: number | null;
  source?: ItemSource;
  /** Procedural texture recipe (see client/src/render/textures.ts). */
  pattern: keyof typeof import('./finishes').MATERIAL_PALETTE_SIZE;
  colors: string[];
}

export interface ThemeDef {
  id: ThemeId;
  name: string;
  blurb: string;
  colour: string;
  /** Owning every item in `items` grants `bonus`. */
  items: string[];
  bonus: string;
}

// ---------------------------------------------------------------- live state

export interface UserProfile {
  finishes: string[];
  wardrobe: string[];
  id: string;
  username: string;
  avatar: AvatarLook;
  tokens: number;
  inventory: Record<string, number>;
  materials: string[];
  /** Every item id this player has ever owned (drives set completion). */
  collection: string[];
  bonuses: string[];
  apartmentId: string;
  isNew: boolean;
  /** Personality quiz results: quiz id → outcome key. */
  traits: Record<string, string>;
  /** When each quiz was last taken (quiz id → ms), so the Play screen can show when a retake opens. */
  traitsTakenAt: Record<string, number>;
  /** When each Play card was last seen (id → ms), for New badges and reopened retakes. */
  playSeen: Record<string, number>;
  /** Whether visitors can see those results on the player card. */
  traitsPublic: boolean;
  /** Settlement id (shared/settlements.ts), or null until the player picks one. */
  settlement: string | null;
}

export type AvatarState = 'stand' | 'sit' | 'dance';

export interface Occupant {
  userId: string;
  name: string;
  avatar: AvatarLook;
  x: number;
  z: number;
  /** Remaining path (tiles) if walking, with the server time it started. */
  path: [number, number][];
  pathStart: number;
  facing: number; // radians around y
  state: AvatarState;
  sitY?: number;
  /** Personality results the player has chosen to show. */
  traits?: Record<string, string>;
}

export interface ChatMessage {
  id: string;
  userId: string;
  name: string;
  text: string;
  ts: number;
  system?: boolean;
}

export interface GuestbookPost {
  id: number;
  roomId: string;
  authorId: string;
  authorName: string;
  text: string;
  colour: string;
  createdAt: number;
}

export interface DirectoryEntry {
  roomId: string;
  name: string;
  ownerId: string | null;
  ownerName: string;
  access: Access;
  occupants: number;
  isFriend: boolean;
  ownerOnline: boolean;
  /** Shared spaces: open to the sky (the Court, Willow Lane) or indoors (the Lantern House). */
  outdoor?: boolean;
}

export interface FriendEntry {
  userId: string;
  username: string;
  online: boolean;
  roomId: string | null;
  roomName: string | null;
}

export interface QuizMeta {
  id: string;
  title: string;
  blurb: string;
  theme: ThemeId;
  questionCount: number;
  rewardItem?: string;
  rewardMaterial?: string;
  bands: { min: number; tokens: number; label: string }[];
}

export interface QuizQuestionPublic {
  q: string;
  options: string[];
}

export interface Reward {
  finishes?: string[];
  garments?: string[];
  tokens: number;
  items: string[];
  materials: string[];
  bonusItems: string[];
  label: string;
  multiplier: number;
}
