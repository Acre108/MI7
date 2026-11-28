// WebSocket protocol. Clients send requests and get one response each;
// the server also pushes events. Both directions are JSON.

import type {
  Access, AvatarLook, ChatMessage, DirectoryEntry, FriendEntry, GuestbookPost, Occupant,
  PlacedItem, PlacedWallItem, QuizMeta, QuizQuestionPublic, Reward, RoomRecord, Rot, UserProfile,
} from './types';
import type { PetMotion, PlacedPet } from './pets';
import type { SettlementCounts } from './settlements';
import type { WeatherState } from './weather';
import type { SnowmanSlot, SnowmanState } from './snowman';
import type { AvatarShape } from './quizCombinations';
import type { SeenWindow } from './balcony';
import type { Link } from './links';

export interface RoomSnapshot {
  room: RoomRecord;
  occupants: Occupant[];
  pets: PetMotion[];
  you: string;
  serverTime: number;
  /** The block's weather; flats hear it muffled, outdoor rooms see it. */
  weather: WeatherState;
  /** The room's snowman, if one is standing (outdoors, in the snow). */
  snowman: SnowmanState | null;
  /** A balcony: its home's windows on the wall behind it (shared/balcony.ts). */
  windows?: SeenWindow[];
  /** Where the room's doors lead, for you (shared/links.ts). */
  links?: Link[];
}

export type QuizResult = {
  quizId: string;
  title: string;
  matchingPlayers: number;
  comparedPlayers: number;
} & (
  | { kind: 'personality'; outcome: string; score: null; questionCount: null }
  | { kind: 'combination'; outcome: string; score: null; questionCount: null }
  | { kind: 'trivia'; outcome: null; score: number; questionCount: number }
);

/** op name → [params, result] */
export interface Requests {
  'room.enter': [{ roomId: string }, RoomSnapshot];
  'room.directory': [{}, DirectoryEntry[]];
  'room.settings': [{ name?: string; access?: Access }, RoomRecord];
  'move': [{ x: number; z: number; sit?: boolean }, { ok: true }];
  'chat': [{ text: string }, { ok: true }];
  'emote': [{ kind: 'wave' | 'dance' | 'stand' }, { ok: true }];
  /** Start a snowman where you stand (outdoors, in settled snow), or add a roll of snow to it. */
  'snowman.roll': [{}, SnowmanState];
  /** Put one of your unlocked garments on the snowman, or take it off with null. */
  'snowman.dress': [{ slot: SnowmanSlot; garment: string | null }, SnowmanState];
  'avatar.update': [{ avatar: AvatarLook }, UserProfile];
  /** Residents per settlement id (shared/settlements.ts). */
  'settle.list': [{}, SettlementCounts];
  /** Move to a settlement. Fails if it's full. */
  'settle.choose': [{ id: string }, { profile: UserProfile; counts: SettlementCounts }];

  'edit.place': [{ finish?: string; def: string; x: number; z: number; rot: Rot; parent?: string }, PlacedItem];
  'edit.move': [{ uid: string; x: number; z: number; rot: Rot; parent?: string }, PlacedItem];
  'edit.pickup': [{ uid: string }, { ok: true }];
  'edit.wallPlace': [{ finish?: string; def: string; wall: string; u: number; v: number }, PlacedWallItem];
  'edit.wallMove': [{ uid: string; wall: string; u: number; v: number }, PlacedWallItem];
  'edit.wallPickup': [{ uid: string }, { ok: true }];
  'edit.finish': [{ uid: string; finish: string | null }, { ok: true }];
  'edit.material': [{ surface: 'floor' | 'wall'; material: string }, { ok: true }];

  'pet.place': [{ def: string; x: number; z: number }, PlacedPet];
  'pet.pickup': [{ uid: string }, { ok: true }];
  'pet.greet': [{ uid: string }, { ok: true }];
  'shop.buy': [{ id: string; kind: 'item' | 'material' | 'pet' | 'garment' }, UserProfile];

  'quiz.list': [{}, QuizMeta[]];
  'quiz.results': [{}, QuizResult[]];
  'quiz.start': [{ quizId: string }, { sessionId: string; questions: QuizQuestionPublic[] }];
  'quiz.answer': [{ sessionId: string; index: number; choice: number },
    { correct: boolean; correctIndex: number; score: number; done: boolean; reward?: Reward }];

  'persona.submit': [{ quizId: string; answers?: number[]; month?: number; day?: number },
    { outcome: string; scores: Record<string, number>; reward: Reward;
      /** Keepsakes from an earlier result, taken back (and cleared from the apartment). */
      lost: { items: string[]; garments: string[]; finishes: string[] } }];
  'persona.visibility': [{ public: boolean }, UserProfile];
  /** Mark Play cards (quiz or game ids) as seen now. */
  'play.seen': [{ ids: string[] }, { ok: true }];

  'memory.start': [{}, { sessionId: string; cards: number; cols: number; timeLimit: number; serverTime: number }];
  'memory.flip': [{ sessionId: string; index: number },
    { index: number; face: number; pair?: { other: number; otherFace: number; match: boolean };
      moves: number; pairs: number; done: boolean; reward?: Reward }];
  'memory.end': [{ sessionId: string }, { reward: Reward }];

  // Wind Chimes: the server sends each round's tune; the client plays it back in one go.
  'chimes.start': [{}, { sessionId: string; tune: number[]; roundSeconds: number; serverTime: number }];
  'chimes.play': [{ sessionId: string; notes: number[] },
    { correct: boolean; best: number; done: boolean; tune?: number[]; roundSeconds?: number;
      expected?: number[]; timedOut?: boolean; reward?: Reward }];
  'chimes.end': [{ sessionId: string }, { reward: Reward }];

  'guestbook.list': [{ roomId: string }, GuestbookPost[]];
  'guestbook.post': [{ roomId: string; text: string; colour: string }, GuestbookPost];
  'guestbook.delete': [{ postId: number }, { ok: true }];

  'friends.list': [{}, { friends: FriendEntry[]; incoming: { userId: string; username: string }[]; outgoing: { userId: string; username: string }[] }];
  'friends.request': [{ username: string }, { ok: true; message: string }];
  'friends.respond': [{ userId: string; accept: boolean }, { ok: true }];
  'friends.remove': [{ userId: string }, { ok: true }];

  'safety.block': [{ userId: string }, { blocked: string[] }];
  'safety.unblock': [{ userId: string }, { blocked: string[] }];
  'safety.report': [{ userId: string; reason: string; messageId?: string; text?: string }, { ok: true }];
  'safety.kick': [{ userId: string }, { ok: true }];
}

export type Op = keyof Requests;
export type Params<O extends Op> = Requests[O][0];
export type Result<O extends Op> = Requests[O][1];

export type ClientMessage = { id: number; op: Op; p: unknown };

export type ServerMessage =
  | { t: 'res'; id: number; ok: true; data: unknown }
  | { t: 'res'; id: number; ok: false; error: string }
  | ServerEvent;

export type ServerEvent =
  | { t: 'welcome'; profile: UserProfile; blocked: string[]; serverTime: number }
  | { t: 'profile'; profile: UserProfile }
  | { t: 'room.layout'; roomId: string; layout: RoomRecord['layout']; pets: PetMotion[] }
  | { t: 'pet.move' | 'pet.idle'; roomId: string; motion: PetMotion }
  | { t: 'pet.greet'; roomId: string; uid: string }
  | { t: 'room.meta'; room: RoomRecord }
  | { t: 'presence.join'; occupant: Occupant }
  | { t: 'presence.leave'; userId: string }
  | { t: 'avatar.move'; userId: string; from: [number, number]; path: [number, number][]; start: number; sit?: { y: number; facing: number } }
  | { t: 'avatar.emote'; userId: string; kind: 'wave' | 'dance' | 'stand' }
  | { t: 'avatar.look'; userId: string; avatar: AvatarLook }
  | { t: 'avatar.traits'; userId: string; traits: Record<string, string>; avatarShape: AvatarShape | null }
  | { t: 'chat'; message: ChatMessage }
  | { t: 'guestbook.new'; post: GuestbookPost }
  | { t: 'guestbook.deleted'; postId: number; roomId: string }
  | { t: 'friends.changed' }
  | { t: 'kicked'; by: string; roomName: string }
  /** The room you were in has changed into a different home (its owner moved house). */
  | { t: 'room.closed'; roomId: string; text: string }
  | { t: 'notice'; text: string; tone?: 'info' | 'good' | 'warn' }
  | { t: 'reward'; reward: Reward }
  | { t: 'weather'; weather: WeatherState }
  | { t: 'snowman'; roomId: string; snowman: SnowmanState | null }
  /** A lightning strike: everyone outdoors sees the flash at `at` (server time);
   *  `distance` (0.2–1) sets how loud the thunder is and how far it lags. */
  | { t: 'weather.strike'; at: number; distance: number };

export const WALK_SPEED = 3.2; // tiles per second
export const CHAT_MAX = 120;
export const GUESTBOOK_MAX = 160;
