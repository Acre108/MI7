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
import type { CourtFigure, CourtView, NeighbourBalcony } from './backdrops';
import type { ReversiAction, ReversiMatch } from './reversi';
import type { ChessAction, ChessView } from './chess';
import type { GoAction, GoView } from './go';
import type { BoardLocation, RoomBoards } from './boardGame';
import type { ArtKind, ArtRevision, CardId, KudosAllowance, PixelArt, Provider, WorkStand } from './creative';
import type { Channel as WerewolfChannel, RoleId, SlowDayHours, WerewolfSetup, WerewolfSpeed, WerewolfView } from './werewolf';
import type { Letter, PostcardId } from './post';

/** A message in a Werewolf channel. */
export interface WerewolfMessage { id: number; channel: WerewolfChannel; userId: string; name: string; text: string; ts: number }
export interface WerewolfEmailStatus { available: boolean; enabled: boolean; pending: boolean }

export interface RoomSnapshot {
  boardGames?: RoomBoards;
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
  /** The Court, and a balcony overlooking it: the balconies of the back flats round it, as
   *  their owners have them. */
  neighbours?: NeighbourBalcony[];
  /** A balcony overlooking the Court: the Court below, its pieces and its people. */
  court?: CourtView;
  /** The Werewolf game in this room, if one is on. */
  werewolf?: string | null;
  /** The room's chat log: what's been said here lately, oldest first, less anyone blocked
   *  either way (server/chatLog.ts). */
  chat?: ChatMessage[];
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
  'work.read': [{ roomId: string }, WorkStand];
  /** Your own Kudos left to give this week, for the top bar. */
  'work.kudos': [{}, KudosAllowance];
  'work.link': [{ roomId: string; provider: Provider; input: string; caption: string }, WorkStand];
  'work.feature': [{ roomId: string; id: string | null; revision?: string }, WorkStand];
  'work.give': [{ roomId: string; card: CardId; revision: string; requestId: string }, WorkStand];
  'work.redeem': [{ roomId: string }, WorkStand];
  'work.report': [{ roomId: string; card: CardId; revision: string }, { ok: true }];
  'work.moderate': [{ roomId: string; card: CardId; revision: string; suspend?: boolean }, WorkStand];
  'paint.list': [{}, PixelArt[]];
  'paint.canModerate': [{}, boolean];
  'paint.save': [{ id?: string; expected?: string; kind: ArtKind; title: string; pixels: string }, PixelArt];
  'paint.delete': [{ id: string; revision: string }, { ok: true }];
  'paint.supplies': [{}, UserProfile];
  'paint.display': [{ roomId: string; uid: string; id: string | null; revision?: string }, { ok: true }];
  'paint.report': [{ roomId: string; uid: string; revision: string }, { ok: true }];
  'paint.moderate': [{ roomId: string; uid: string; revision: string }, { ok: true }];
  'reversi.resume': [{}, BoardLocation | null];
  'reversi.table': [BoardLocation, ReversiMatch | null];
  'reversi.action': [BoardLocation & { action: ReversiAction }, ReversiMatch | null];
  'go.resume': [{}, BoardLocation | null];
  'go.table': [BoardLocation, GoView | null];
  'go.action': [BoardLocation & { action: GoAction }, GoView | null];
  'chess.resume': [{}, BoardLocation | null];
  'chess.table': [BoardLocation, ChessView | null];
  'chess.action': [BoardLocation & { action: ChessAction }, ChessView | null];
  /** Werewolf (shared/werewolf.ts): your games, the one in your room, and the actions. */
  'werewolf.list': [{}, { here: WerewolfView | null; mine: WerewolfView[]; wins: number; correctGuesses: number }];
  'werewolf.destinations': [{}, Pick<WerewolfView, 'id' | 'roomId' | 'roomName' | 'speed' | 'phase'>[]];
  'werewolf.view': [{ id: string }, WerewolfView];
  'werewolf.host': [{ speed: WerewolfSpeed; setup?: WerewolfSetup; revealRoles: boolean; duskMinute?: number; slowDayHours?: SlowDayHours; weekdaysOnly?: boolean }, WerewolfView];
  'werewolf.join': [{ id: string; revision?: number }, WerewolfView];
  'werewolf.leave': [{ id: string; revision?: number }, WerewolfView];
  'werewolf.start': [{ id: string; revision?: number }, WerewolfView];
  'werewolf.vote': [{ id: string; revision?: number; target: string }, WerewolfView];
  'werewolf.order': [{ id: string; revision?: number; target: string | null; secondTarget?: string }, WerewolfView];
  'werewolf.mafia': [{ id: string; revision?: number; target: string | null }, WerewolfView];
  'werewolf.bet': [{ id: string; revision?: number; target: string; role: RoleId | null }, WerewolfView];
  'werewolf.end': [{ id: string; revision?: number }, WerewolfView];
  'werewolf.say': [{ id: string; channel: WerewolfChannel; text: string; actionId?: string }, { ok: true }];
  'werewolf.messages': [{ id: string; channel: WerewolfChannel }, WerewolfMessage[]];
  /** The post (shared/post.ts). */
  'post.list': [{}, Letter[]];
  'post.email.status': [{}, WerewolfEmailStatus];
  'post.email.begin': [{ address: string }, WerewolfEmailStatus];
  'post.email.confirm': [{ code: string }, WerewolfEmailStatus];
  'post.email.disable': [{}, WerewolfEmailStatus];
  'post.read': [{ id: string }, { unread: number }];
  'post.discard': [{ id: string }, { unread: number }];
  /** Write to another player, by name. */
  'post.send': [{ to: string; subject: string; text: string; card?: PostcardId }, { ok: true; to: string }];
  /** Pin a letter from your post onto a pinboard in your home (shared/post.ts), or take it down. */
  'post.pin': [{ id: string; uid: string }, { ok: true }];
  'post.unpin': [{ id: string; uid: string }, { ok: true }];
  'room.enter': [{ roomId: string; via?: { from: string; wall: string; u: number } }, RoomSnapshot];
  'debug.locations': [{}, { id: string; name: string; place: string }[] | null];
  'debug.editLocation': [{ roomId: string }, RoomSnapshot];
  'debug.saveLocation': [{ roomId: string }, { path: string }];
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

  'edit.place': [{ finish?: string; art?: ArtRevision; def: string; x: number; z: number; rot: Rot; parent?: string }, PlacedItem];
  'edit.move': [{ uid: string; x: number; z: number; rot: Rot; parent?: string }, PlacedItem];
  'edit.pickup': [{ uid: string }, { ok: true }];
  'edit.wallPlace': [{ finish?: string; art?: ArtRevision; def: string; wall: string; u: number; v: number }, PlacedWallItem];
  'edit.wallMove': [{ uid: string; wall: string; u: number; v: number }, PlacedWallItem];
  'edit.wallPickup': [{ uid: string }, { ok: true }];
  'edit.finish': [{ uid: string; finish: string | null }, { ok: true }];
  'edit.material': [{ surface: 'floor' | 'wall'; material: string }, { ok: true }];

  'pet.place': [{ def: string; x: number; z: number }, PlacedPet];
  'pet.pickup': [{ uid: string }, { ok: true }];
  'pet.greet': [{ uid: string }, { ok: true }];
  'shop.buy': [import('./shops').StockItem & { shopId: string }, UserProfile];

  'quiz.list': [{}, QuizMeta[]];
  'quiz.results': [{}, QuizResult[]];
  'quiz.start': [{ quizId: string }, { sessionId: string; questions: QuizQuestionPublic[] }];
  'quiz.answer': [{ sessionId: string; index: number; choice: number },
    { correct: boolean; correctIndex: number; score: number; done: boolean; reward?: Reward }];

  'persona.preview': [Omit<Requests['persona.submit'][0], 'expected'>, Requests['persona.submit'][1]];
  'persona.submit': [{ quizId: string; answers?: number[]; month?: number; day?: number; expected?: string },
    { outcome: string; scores: Record<string, number>; reward: Reward;
      /** Keepsakes from an earlier result, taken back (and cleared from the apartment). */
      lost: { items: string[]; garments: string[]; finishes: string[] } }];
  'persona.visibility': [{ public: boolean }, UserProfile];
  /** Mark Play cards (quiz or game ids) as seen now. */
  'play.seen': [{ ids: string[] }, { ok: true }];

  'memory.start': [{}, { sessionId: string; cards: number; cols: number; timeLimit: number; serverTime: number; bestMoves?: number }];
  'memory.flip': [{ sessionId: string; index: number },
    { index: number; face: number; pair?: { other: number; otherFace: number; match: boolean };
      moves: number; pairs: number; done: boolean; reward?: Reward; bestMoves?: number; newBest?: boolean }];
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
  | { t: 'work.changed'; roomId: string }
  | { t: 'reversi.changed' | 'go.changed' | 'chess.changed'; roomId: string }
  | { t: 'boardGames'; roomId: string; boards: RoomBoards }
  /** A Werewolf game you're in, or the one in your room, changed: fetch your view. */
  | { t: 'werewolf.changed'; id: string; roomId: string; revision: number }
  | { t: 'werewolf.message'; id: string; channel: WerewolfChannel }
  /** Letters arrived, or were read: how many are unread now. */
  | { t: 'post'; unread: number; arrived?: number; from?: string }
  | { t: 'welcome'; profile: UserProfile; blocked: string[]; serverTime: number }
  | { t: 'profile'; profile: UserProfile }
  | { t: 'room.layout'; roomId: string; layout: RoomRecord['layout']; pets: PetMotion[] }
  | { t: 'pet.move' | 'pet.idle'; roomId: string; motion: PetMotion }
  | { t: 'pet.greet'; roomId: string; uid: string }
  | { t: 'room.meta'; room: RoomRecord }
  | { t: 'room.links'; roomId: string; links: Link[] }
  /** Out on a balcony over the Court: who's down there now, and where. */
  | { t: 'court.people'; roomId: string; people: CourtFigure[] }
  | { t: 'presence.join'; occupant: Occupant }
  | { t: 'presence.leave'; userId: string }
  | { t: 'avatar.move'; userId: string; from: [number, number]; path: [number, number][]; start: number; sit?: { y: number; facing: number } }
  | { t: 'avatar.position'; occupant: Occupant }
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
/** A location's chat log keeps its last this-many messages… */
export const CHAT_LOG_KEEP = 50;
/** …said within this many hours. Arriving, you see them (RoomSnapshot.chat). */
export const CHAT_LOG_HOURS = 6;
export const GUESTBOOK_MAX = 160;
/** How long someone asked to leave a home stays out of it, in minutes. */
export const KICK_BAN_MINUTES = 10;
