// Client-side game state. Pure data plus change events; the renderer and the UI
// both subscribe, and neither owns the state.

import { SHAPES } from '../../shared/rooms';
import { CHAT_LOG_KEEP } from '../../shared/protocol';
import type { WeatherState } from '../../shared/weather';
import type { SnowmanState } from '../../shared/snowman';
import type { SeenWindow } from '../../shared/balcony';
import type { Link } from '../../shared/links';
import type { CourtFigure, CourtView, NeighbourBalcony } from '../../shared/backdrops';
import type { KudosAllowance } from '../../shared/creative';
import type { RoomBoards } from '../../shared/boardGame';
import type { Shop, StockItem } from '../../shared/shops';
import type { ChatMessage, GuestbookPost, Occupant, Reward, RoomLayout, RoomRecord, RoomShape, UserProfile, AvatarLook } from '../../shared/types';

type Events = {
  work: string;
  kudos: KudosAllowance;
  profile: UserProfile;
  room: RoomRecord;
  boardGames: RoomBoards;
  /** Unread letters (shared/post.ts). */
  post: number;
  /** A Werewolf game you're in, or the one in your room, changed. */
  werewolf: { id: string; roomId: string; revision: number };
  werewolfMessage: { id: string; channel: string };
  /** The Werewolf game in this room changed to another (or none). */
  werewolfHere: string | null;
  shopTrip: { shop: Shop; item: StockItem } | null;
  meta: RoomRecord;
  layout: RoomLayout;
  join: Occupant;
  leave: string;
  move: { userId: string; from: [number, number]; path: [number, number][]; startedAgo: number; sit?: { y: number; facing: number } };
  emote: { userId: string; kind: 'wave' | 'dance' | 'stand' };
  look: { userId: string; avatar: AvatarLook };
  chat: ChatMessage;
  /** You've arrived somewhere: its chat log so far. */
  chatLog: ChatMessage[];
  mode: 'walk' | 'edit';
  blocked: Set<string>;
  muted: Set<string>;
  guestbook: { kind: 'new'; post: GuestbookPost } | { kind: 'deleted'; postId: number };
  friends: null;
  reward: Reward;
  weather: WeatherState;
  snowman: SnowmanState | null;
  windows: SeenWindow[];
  courtPeople: CourtFigure[];
};

class Emitter<E extends Record<string, any>> {
  private map = new Map<keyof E, Set<(v: any) => void>>();
  on<K extends keyof E>(k: K, fn: (v: E[K]) => void) {
    if (!this.map.has(k)) this.map.set(k, new Set());
    this.map.get(k)!.add(fn);
    return () => this.map.get(k)!.delete(fn);
  }
  emit<K extends keyof E>(k: K, v: E[K]) {
    for (const fn of this.map.get(k) ?? []) fn(v);
  }
}

function loadSet(key: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(key) ?? '[]')); } catch { return new Set(); }
}

export class GameState extends Emitter<Events> {
  profile: UserProfile | null = null;
  room: RoomRecord | null = null;
  shape: RoomShape | null = null;
  you = '';
  occupants = new Map<string, Occupant>();
  /** This location's chat log, oldest first. */
  chat: ChatMessage[] = [];
  mode: 'walk' | 'edit' = 'walk';
  blocked = new Set<string>();
  muted = loadSet('pc.muted');
  /** The block's weather, from the last snapshot or weather event. */
  weather: WeatherState | null = null;

  setWeather(w: WeatherState) { this.weather = w; this.emit('weather', w); }
  boardGames: RoomBoards = [];
  setBoardGames(boards: RoomBoards) { this.boardGames = boards; this.emit('boardGames', boards); }
  postUnread = 0;
  setPostUnread(n: number) { this.postUnread = n; this.emit('post', n); }
  /** The Werewolf game in this room, if one is on. */
  werewolfHere: string | null = null;
  setWerewolfHere(id: string | null) { if (id !== this.werewolfHere) { this.werewolfHere = id; this.emit('werewolfHere', id); } }
  shopTrip: Events['shopTrip'] = null;
  setShopTrip(trip: Events['shopTrip']) { this.shopTrip = trip; this.emit('shopTrip', trip); }
  /** The current room's snowman, if one is standing. */
  snowman: SnowmanState | null = null;
  setSnowman(s: SnowmanState | null) { this.snowman = s; this.emit('snowman', s); }
  /** On a balcony, the home's windows in the wall behind it. */
  windows: SeenWindow[] = [];
  /** Where this room's doors lead (shared/links.ts), set on entry. */
  links: Link[] = [];
  /** In the Court, or on a balcony over it, the balconies round it (shared/backdrops.ts: NeighbourBalcony). */
  neighbours: NeighbourBalcony[] = [];
  /** On a balcony over the Court, the Court below: its pieces and its people. */
  court: CourtView | null = null;
  setCourtPeople(people: CourtFigure[]) {
    if (this.court) this.court = { ...this.court, people };
    this.emit('courtPeople', people);
  }
  setWindows(w: SeenWindow[]) { this.windows = w; this.emit('windows', w); }
  /** Your own Kudos left to give this week; null until the server has said. */
  kudos: KudosAllowance | null = null;
  setKudos(k: KudosAllowance) { this.kudos = k; this.emit('kudos', k); }

  get isOwner() { return !!this.room && this.room.ownerId === this.you; }
  editingLocation = false;
  get canDecorate() { return this.isOwner || this.editingLocation; }

  setProfile(p: UserProfile) { this.profile = p; this.you = p.id; this.emit('profile', p); }

  setRoom(room: RoomRecord, occupants: Occupant[]) {
    this.room = room;
    this.shape = SHAPES[room.shape];
    this.occupants = new Map(occupants.map((o) => [o.userId, o]));
    this.mode = 'walk';
    if (this.shopTrip && room.id !== this.shopTrip.shop.street && room.id !== this.shopTrip.shop.roomId) this.setShopTrip(null);
    this.emit('room', room);
    this.emit('mode', 'walk');
  }

  setMode(m: 'walk' | 'edit') {
    if (m === 'edit' && !this.canDecorate) return;
    this.mode = m;
    this.emit('mode', m);
  }

  setChatLog(log: ChatMessage[]) {
    this.chat = log.slice(-CHAT_LOG_KEEP);
    this.emit('chatLog', this.chat);
  }

  addChat(m: ChatMessage) {
    this.chat.push(m);
    if (this.chat.length > CHAT_LOG_KEEP) this.chat.shift();
    this.emit('chat', m);
  }

  toggleMute(userId: string) {
    if (this.muted.has(userId)) this.muted.delete(userId); else this.muted.add(userId);
    try { localStorage.setItem('pc.muted', JSON.stringify([...this.muted])); } catch { /* private mode */ }
    this.emit('muted', this.muted);
  }

  hidden(userId: string) { return this.blocked.has(userId) || this.muted.has(userId); }
}

export const state = new GameState();
