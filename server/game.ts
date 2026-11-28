// Live game state: connected players, loaded rooms, presence, movement, chat,
// editing and the social features. Every request is validated here.

import type { WebSocket } from 'ws';
import { FURNITURE, MATERIALS } from '../shared/catalogue';
import { filterText } from '../shared/filter';
import { findPath, positionAlong } from '../shared/pathfinding';
import {
  blockedTiles, cells, checkFloor, checkWall, childrenOf, coveredTiles, newUid, onFixture, relocateChildren, seatAt, wallFixtures,
} from '../shared/placement';
import { CHAT_MAX, GUESTBOOK_MAX, WALK_SPEED, type Op, type Requests, type RoomSnapshot, type ServerEvent } from '../shared/protocol';
import { PETS, PET_LIMIT } from '../shared/pets';
import { petObstacles, RoomPets } from './pets';
import { DOOR_ROWS, doorFor, doorFrame, doorways, isFloorTile, layoutItemCounts, PUBLIC_LAYOUTS, PUBLIC_PLACE, SHAPES } from '../shared/rooms';
import { groundAt, NO_GROUND, seasonAt, weatherAt, weatherMix, weatherSlotAt, type GroundState, type WeatherOptions } from '../shared/weather';
import { dress, dressError, SNOWMAN, snowmanDone, snowmanInTheWay, type SnowmanSlot, type SnowmanState } from '../shared/snowman';
import { FINISHES, fitsFurniture, validGarmentFinishes } from '../shared/finishes';
import { ownsLook, validLook } from '../shared/avatar';
import { avatarShapeForTraits } from '../shared/quizCombinations';
import { SETTLEMENT, SETTLEMENTS, settleError, type SettlementDef } from '../shared/settlements';
import { homeDesign, houseOfShape, HOUSES, shapeForSide } from '../shared/houses';
import { arrivalDoor, LINK_LABEL, PANEL, type Link } from '../shared/links';
import { CORRIDOR_SHAPE_ID, corridorAddress, corridorIdFor, corridorLayout } from '../shared/corridor';
import { COMMON_ROOM_SHAPE_ID, commonRoomIdFor, commonRoomLayout, commonRoomPlace } from '../shared/commonRoom';
import { ANNEX_KINDS, annexIdFor, annexOf, balconyHome, balconyIdFor, balconyLayout, balconyShape, windowsSeenFrom, type AnnexKind, type SeenWindow } from '../shared/balcony';
import { floorOf, floorsIn, freeAddress, hasFlats, sameAddress, STARTER_PLACE, type Address } from '../shared/backdrops';
import type { Access, ChatMessage, DirectoryEntry, Occupant, PlacedItem, RoomLayout, RoomRecord, RoomShape, Rot } from '../shared/types';
import { answerQuiz, markPlaySeen, playerQuizResults, quizList, seedPlaySeen, settleRewards, startQuiz, stripKeepsakes, submitPersona, type LostKeepsakes } from './activities';
import { GAME_HANDLERS, GAME_OPS, releasePlayer, sweepSessions, type GameOp, type Player } from './minigames';
import { buy, takeItem, addItem, toProfile, giveBack, buyBack } from './economy';
import { limits } from './ratelimit';
import type { Store, UserRow } from './store';

class GameError extends Error {}
const err = (msg: string): never => { throw new GameError(msg); };

interface Client {
  ws: WebSocket;
  user: UserRow;
  roomId: string | null;
  blocked: Set<string>;
}

interface LiveOccupant {
  userId: string;
  from: [number, number];
  path: [number, number][];
  start: number;
  facing: number;
  state: Occupant['state'];
  sit?: { y: number; facing: number };
}

interface LiveRoom {
  pets: RoomPets;
  record: RoomRecord;
  shape: RoomShape;
  occupants: Map<string, LiveOccupant>;
}

const POST_COLOURS = ['#fff3c4', '#ffd9cf', '#d8efd0', '#d6e8f7', '#e8dcf5', '#fbe0e8'];

type Handler<O extends Op> = (c: Client, p: Requests[O][0]) => Requests[O][1] | Promise<Requests[O][1]>;

export class Game {
  clients = new Map<string, Client>();
  rooms = new Map<string, LiveRoom>();
  /** `${roomId}:${userId}` → time a kick expires. */
  private bans = new Map<string, number>();
  private msgSeq = 0;
  /** Hooks run once a second with the live (occupied) rooms. Weather uses it; pets can too. */
  readonly onTick: ((now: number, rooms: Map<string, LiveRoom>) => void)[] = [];
  private ticker: ReturnType<typeof setInterval>;
  private weatherSince = 0;
  private nextStrike = 0;
  /** One snowman per outdoor room while the snow lasts (shared/snowman.ts). Not saved. */
  private snowmen = new Map<string, SnowmanState>();
  private lastRoll = new Map<string, number>();
  private groundCache = { at: 0, ground: NO_GROUND as GroundState };
  /** The settled snow and so on right now (replayed from the forecast, cached for 15 s).
   *  Tests replace it to make it snow. */
  groundNow = (now: number): GroundState => {
    if (now - this.groundCache.at > 15_000) this.groundCache = { at: now, ground: groundAt(now, this.weather) };
    return this.groundCache.ground;
  };

  constructor(private store: Store, private weather: WeatherOptions = { seed: 'pebble-court' }) {
    for (const [id, layout] of Object.entries(PUBLIC_LAYOUTS)) this.ensurePublicRoom(id, layout);
    for (const s of SETTLEMENTS) this.ensureCommonRoom(s);
    this.assignAddresses();
    this.onTick.push((now) => this.weatherTick(now));
    this.onTick.push((now) => sweepSessions(now)); // release minigames whose player went quiet
    this.onTick.push((now) => this.snowmanTick(now));
    this.onTick.push((now, rooms) => {
      for (const r of rooms.values()) if (r.occupants.size) r.pets.update(r.shape, r.record.layout, now, false, motion =>
        this.broadcast(r, { t: motion.path.length ? 'pet.move' : 'pet.idle', roomId: r.record.id, motion }));
    });
    this.ticker = setInterval(() => {
      const now = Date.now();
      for (const fn of this.onTick) {
        try { fn(now, this.rooms); } catch (e) { console.error('[tick]', e); }
      }
    }, 1000);
    this.ticker.unref?.();
  }

  stop() { clearInterval(this.ticker); }

  /** Every place's Common Room, the social space its residents share (shared/commonRoom.ts). */
  private ensureCommonRoom(place: SettlementDef) {
    const id = commonRoomIdFor(place.id);
    if (this.store.room(id)) return;
    this.store.saveRoom({
      id, kind: 'public', ownerId: null, ownerName: 'Everyone', name: `${place.name} Common Room`,
      shape: COMMON_ROOM_SHAPE_ID, access: 'open', layout: commonRoomLayout(), createdAt: Date.now(),
      address: { place: place.id, building: 0, bay: 0 },
    });
  }

  private ensurePublicRoom(id: string, layout: () => RoomRecord['layout']) {
    if (this.store.room(id)) return;
    this.store.saveRoom({
      id, kind: 'public', ownerId: null, ownerName: 'Everyone', name: SHAPES[id].name,
      shape: id, access: 'open', layout: layout(), createdAt: Date.now(),
    });
  }

  // ------------------------------------------------------------ weather
  private broadcastAll(ev: ServerEvent) {
    const json = JSON.stringify(ev);
    for (const c of this.clients.values()) if (c.ws.readyState === c.ws.OPEN) c.ws.send(json);
  }

  private weatherTick(now: number) {
    const w = weatherSlotAt(now, this.weather);
    if (w.since !== this.weatherSince) {
      const first = this.weatherSince === 0;
      this.weatherSince = w.since;
      if (!first) this.broadcastAll({ t: 'weather', weather: weatherAt(now, this.weather) });
    }
    // Lightning every 15–50 s while a storm is properly under way. Everyone hears the
    // thunder (muffled indoors); only outdoor rooms show the flash.
    const storm = weatherMix(w, now).storm ?? 0;
    if (storm < 0.5) { this.nextStrike = 0; return; }
    if (!this.nextStrike) this.nextStrike = now + 8000 + Math.random() * 20000;
    if (now >= this.nextStrike) {
      this.nextStrike = now + 15000 + Math.random() * 35000;
      this.broadcastAll({ t: 'weather.strike', at: now, distance: 0.2 + Math.random() * 0.8 });
    }
  }

  // ------------------------------------------------------------ connections
  connect(ws: WebSocket, user: UserRow) {
    const old = this.clients.get(user.id);
    if (old) {
      this.leaveRoom(old);
      old.ws.close(4000, 'Signed in elsewhere');
    }
    const c: Client = { ws, user, roomId: null, blocked: new Set(this.store.blocked(user.id)) };
    this.clients.set(user.id, c);
    // Make sure the player has every reward their results earn, including ones added since they
    // last played, and nothing from a result they no longer hold.
    const { reward, lost } = settleRewards(user.data);
    const lostAny = lost.items.length + lost.garments.length + lost.finishes.length > 0;
    if (lostAny) this.clearKeepsakes(c, lost);
    const earnedAny = [reward.items, reward.garments, reward.finishes, reward.bonusItems].some(list => list?.length);
    // Windows the player bought when they were furniture are bought back.
    const boughtBack = buyBack(user.data);
    if (seedPlaySeen(user.data) || earnedAny || lostAny || boughtBack) this.store.saveUserData(user.id, user.data);
    this.send(c, { t: 'welcome', profile: toProfile(user), blocked: [...c.blocked], serverTime: Date.now() });
    if (boughtBack) this.send(c, { t: 'notice', text: `Windows are part of the building now. The ones you had were bought back for ${boughtBack} pebbles.`, tone: 'good' });

    ws.on('message', async (raw) => {
      let id = 0;
      try {
        const msg = JSON.parse(String(raw));
        id = Number(msg.id) || 0;
        if (!limits.any.take(`any:${user.id}`)) err('Slow down a little');
        const op = String(msg.op);
        // Own properties only, so names like "constructor" can't reach inherited functions.
        if (!Object.hasOwn(this.handlers, op)) err('Unknown request');
        const handler = (this.handlers as Record<string, Handler<any>>)[op];
        const data = await handler(c, msg.p ?? {});
        ws.send(JSON.stringify({ t: 'res', id, ok: true, data }));
      } catch (e) {
        const message = e instanceof GameError ? e.message : 'Something went wrong';
        if (!(e instanceof GameError)) console.error('[game]', e);
        ws.send(JSON.stringify({ t: 'res', id, ok: false, error: message }));
      }
    });
    ws.on('close', () => {
      if (this.clients.get(user.id) !== c) return;
      releasePlayer(user.id); // games in progress are abandoned, unpaid
      this.leaveRoom(c);
      this.clients.delete(user.id);
    });
  }

  private send(c: Client, ev: ServerEvent) {
    if (c.ws.readyState === c.ws.OPEN) c.ws.send(JSON.stringify(ev));
  }

  private broadcast(room: LiveRoom, ev: ServerEvent, filter?: (c: Client) => boolean) {
    const json = JSON.stringify(ev);
    for (const uid of room.occupants.keys()) {
      const c = this.clients.get(uid);
      if (c && (!filter || filter(c)) && c.ws.readyState === c.ws.OPEN) c.ws.send(json);
    }
  }

  /** Each minigame request goes to its game's module, acting for the connected player. */
  private minigameHandlers(): { [O in GameOp]: Handler<O> } {
    const out: Record<string, Handler<any>> = {};
    for (const op of GAME_OPS) {
      out[op] = (c, params) => {
        const player: Player = { userId: c.user.id, data: c.user.data, save: () => this.saveUser(c) };
        try { return (GAME_HANDLERS[op] as (p: Player, params: unknown) => unknown)(player, params); }
        catch (e) { return err((e as Error).message); }
      };
    }
    return out as { [O in GameOp]: Handler<O> };
  }

  private saveUser(c: Client, pushProfile = true) {
    this.store.saveUserData(c.user.id, c.user.data);
    if (pushProfile) this.send(c, { t: 'profile', profile: toProfile(c.user) });
  }

  // ------------------------------------------------------------ rooms
  private loadRoom(id: string): LiveRoom | null {
    let room = this.rooms.get(id);
    if (room) return room;
    const record = this.store.room(id) ?? this.newAnnex(id) ?? this.newCorridor(id);
    if (!record) return null;
    this.settleAddress(record);
    const shape = SHAPES[record.shape];
    if (!shape) return null;
    this.fitLayout(record, shape);
    this.retireBalcony(record);
    room = { record, shape, occupants: new Map(), pets: new RoomPets() };
    room.pets.update(shape, record.layout, Date.now(), true, () => {});
    this.rooms.set(id, room);
    return room;
  }

  // ------------------------------------------------------------ addresses
  // Every home has a place on its street (shared/backdrops.ts), which its balcony looks out
  // from. No two homes in a place share one; moving house gives a new one.

  /** Give homes saved before addresses existed theirs, oldest first, so long-standing
   *  residents get the low numbers. */
  private assignAddresses() {
    const homes = this.store.allRooms().filter((r) => r.kind === 'apartment' && !r.address)
      .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
    if (!homes.length) return;
    const places = this.store.settlementsOf(homes.flatMap((h) => (h.ownerId ? [h.ownerId] : [])));
    const taken = new Map<string, Address[]>();
    for (const home of homes) {
      const place = (home.ownerId && places[home.ownerId]) || STARTER_PLACE;
      let list = taken.get(place);
      if (!list) taken.set(place, list = this.store.addressesIn(place).map((t) => t.address));
      home.address = freeAddress(place, list);
      home.shape = shapeForSide(home.shape, home.address.side);
      list.push(home.address);
      this.store.saveRoom(home);
    }
  }

  /** The lowest free address in a place, ignoring the home `except` (which is leaving it). */
  private nextAddress(place: string, except?: string): Address {
    return freeAddress(place, this.store.addressesIn(place).filter((t) => t.id !== except).map((t) => t.address));
  }

  /** Make sure a home has its address, and a balcony its home's. Live records are updated
   *  in place, so a later save of the room keeps it. */
  private settleAddress(record: RoomRecord) {
    if (record.kind === 'apartment' && !record.address) {
      const place = (record.ownerId && this.store.settlementsOf([record.ownerId])[record.ownerId]) || STARTER_PLACE;
      record.address = this.nextAddress(place, record.id);
      record.shape = shapeForSide(record.shape, record.address.side);
      this.store.saveRoom(record);
    } else if (record.kind === 'apartment' && record.shape !== shapeForSide(record.shape, record.address?.side)) {
      // A flat faces the side of the block its address is on.
      record.shape = shapeForSide(record.shape, record.address?.side);
      this.store.saveRoom(record);
    } else if (annexOf(record.id)) {
      const homeId = annexOf(record.id)!.home;
      const home = homeId ? this.rooms.get(homeId)?.record ?? this.store.room(homeId) : null;
      if (!home) return;
      this.settleAddress(home);
      if (!sameAddress(home.address, record.address)) {
        record.address = home.address;
        this.store.saveRoom(record);
      }
    }
  }

  /** Make a saved room fit its shape as it is now. Rooms change: doors and windows get built,
   *  houses are redesigned, partitions move. Every piece is placed again in order, parents
   *  before what stands on them, with the same rules as placing it by hand. Whatever no
   *  longer fits goes back to the owner's inventory, with anything standing on it. Pieces no
   *  longer sold, such as windows placed when they were furniture, are bought back
   *  (economy.ts: giveBack). A shared room has no owner, so its pieces just go. */
  private fitLayout(record: RoomRecord, shape: RoomShape) {
    const extra = this.balconyWindows(record.id);
    const { items, wallItems } = record.layout;
    const placed: RoomLayout = { ...record.layout, items: [], wallItems: [] };
    const moved: { def: string }[] = [];
    // Floor pieces: a piece goes in once what it stands on has, or goes if that went.
    let pending = [...items];
    while (pending.length) {
      const next: PlacedItem[] = [];
      for (const it of pending) {
        if (it.parent && !placed.items.some((p) => p.uid === it.parent)) {
          if (pending.some((p) => p.uid === it.parent)) next.push(it);
          else moved.push(it);
          continue;
        }
        if (checkFloor(shape, placed, it).ok) placed.items.push(it);
        else moved.push(it);
      }
      if (next.length === pending.length) { moved.push(...next); break; }
      pending = next;
    }
    for (const it of wallItems) {
      if (checkWall(shape, placed, it, undefined, extra).ok) placed.wallItems.push(it);
      else moved.push(it);
    }
    if (!moved.length) return;
    record.layout = placed;
    const owner = record.ownerId ? this.clients.get(record.ownerId) : undefined;
    const row = owner || !record.ownerId ? null : this.store.userById(record.ownerId);
    const data = structuredClone(owner?.user.data ?? row?.data);
    if (!data || !record.ownerId) { this.store.saveRoom(record); return; }
    const pebbles = moved.reduce((sum, it) => sum + giveBack(data, it.def), 0);
    this.store.saveUserWithRoom(record.ownerId, data, record);
    if (!owner) return;
    owner.user.data = data;
    this.send(owner, { t: 'profile', profile: toProfile(owner.user) });
    const back = moved.length - moved.filter((it) => FURNITURE[it.def]?.boughtBack !== undefined).length;
    if (back) this.send(owner, { t: 'notice', text: `Your home has changed: ${back === 1 ? 'a piece that no longer fits is' : `${back} pieces that no longer fit are`} back in your inventory.`, tone: 'info' });
    if (pebbles) this.send(owner, { t: 'notice', text: `Windows are part of the building now. Yours were bought back for ${pebbles} pebbles.`, tone: 'good' });
  }

  /** A city building's corridor, made the first time anyone needs it. Only places whose homes
   *  are flats have them. Nobody owns it. */
  private newCorridor(id: string): RoomRecord | null {
    const at = corridorAddress(id);
    if (!at || !hasFlats(at.place) || !floorsIn(at.place).includes(at.floor)) return null;
    const street = Object.hasOwn(SETTLEMENT, at.place) ? SETTLEMENT[at.place].name : 'Pebble Court';
    const record: RoomRecord = {
      id, kind: 'corridor', ownerId: null, ownerName: 'Residents', name: `${street}, No. ${at.building + 1} · Floor ${at.floor}`,
      shape: CORRIDOR_SHAPE_ID, access: 'open', layout: corridorLayout(), createdAt: Date.now(),
      address: { place: at.place, building: at.building, bay: 0, floor: at.floor },
    };
    this.store.saveRoom(record);
    return record;
  }

  /** The home at an address, if anyone lives there. */
  private homeAt(a: Address): RoomRecord | null {
    const hit = this.store.addressesIn(a.place).find((t) => sameAddress(t.address, a));
    return hit ? this.rooms.get(hit.id)?.record ?? this.store.room(hit.id) : null;
  }

  /** May this player go into a home? The same rules as accessError, short of loading it. */
  private homeOpenTo(c: Client, r: RoomRecord): boolean {
    if (r.ownerId === c.user.id) return true;
    if (r.ownerId && this.store.blocked(r.ownerId).includes(c.user.id)) return false;
    if ((this.bans.get(`${r.id}:${c.user.id}`) ?? 0) > Date.now()) return false;
    if (r.access === 'locked') return false;
    if (r.access === 'friends') return !!r.ownerId && this.store.areFriends(r.ownerId, c.user.id);
    return true;
  }

  /** Every home has a balcony, made the first time anyone steps out onto it. */
  private newAnnex(id: string): RoomRecord | null {
    const annex = annexOf(id);
    const home = annex ? this.rooms.get(annex.home)?.record ?? this.store.room(annex.home) : null;
    if (!annex || !home || home.kind !== 'apartment' || !home.ownerId) return null;
    const shape = this.annexShape(home, annex.kind);
    if (!shape) return null;
    const name = annex.kind === 'balcony' ? 'balcony' : annex.kind === 'upstairs' ? 'upstairs' : shape.name.toLowerCase();
    const record: RoomRecord = {
      id, kind: annex.kind, ownerId: home.ownerId, ownerName: home.ownerName, name: `${home.ownerName}'s ${name}`,
      shape: shape.id, access: home.access, createdAt: Date.now(), ...(home.address ? { address: home.address } : {}),
      // What's indoors upstairs takes the home's floor and walls; outdoors starts bare.
      layout: annex.kind === 'upstairs' ? { floor: home.layout.floor, wall: home.layout.wall, items: [], wallItems: [] } : balconyLayout(),
    };
    this.store.saveRoom(record);
    return record;
  }

  /** The shape of a home's balcony, garden or upstairs, or null if it has none: a house has a
   *  garden and an upstairs, a flat a balcony, a terraced house a balcony off its upstairs. */
  private annexShape(home: RoomRecord, kind: AnnexKind): RoomShape | null {
    const house = houseOfShape(home.shape);
    if (kind === 'garden') return house?.garden ?? null;
    if (kind === 'upstairs') return house?.upstairs?.shape ?? null;
    // Every home has a balcony but the houses that gave theirs up for a garden (and the starter studio has one without a door).
    if (!house) return balconyShape;
    return [house.shape, house.back?.shape, house.upstairs?.shape].some((s) => s && doorFor(s, 'balcony')) ? balconyShape : null;
  }

  /** Cottages and farmhouses gave up their balconies for a garden: anything left on one goes
   *  back to the owner's inventory, once. */
  private retireBalcony(home: RoomRecord) {
    if (home.kind !== 'apartment' || !home.ownerId || this.annexShape(home, 'balcony')) return;
    const id = balconyIdFor(home.id);
    const balcony = this.rooms.get(id)?.record ?? this.store.room(id);
    if (!balcony || !(balcony.layout.items.length + balcony.layout.wallItems.length)) return;
    const owner = this.clients.get(home.ownerId);
    const data = structuredClone(owner?.user.data ?? this.store.userById(home.ownerId)?.data);
    if (!data) return;
    for (const it of [...balcony.layout.items, ...balcony.layout.wallItems]) giveBack(data, it.def);
    balcony.layout = balconyLayout();
    this.store.saveUserWithRoom(home.ownerId, data, balcony);
    if (!owner) return;
    owner.user.data = data;
    this.send(owner, { t: 'profile', profile: toProfile(owner.user) });
    this.send(owner, { t: 'notice', text: 'Your home has a garden now. What was on your balcony is back in your inventory.', tone: 'info' });
  }

  private currentRoom(c: Client): LiveRoom {
    const room = c.roomId ? this.rooms.get(c.roomId) : null;
    if (!room) err('You are not in a room');
    return room!;
  }

  private ownRoom(c: Client): LiveRoom {
    const room = this.currentRoom(c);
    if (room.record.ownerId !== c.user.id) err('Only the owner can decorate');
    return room;
  }

  private accessError(c: Client, room: LiveRoom): string | null {
    const r = this.gateRecord(room.record);
    if (r.ownerId === c.user.id) return null;
    if (r.ownerId && this.store.blocked(r.ownerId).includes(c.user.id)) return "You can't visit this apartment";
    // Being asked to leave a home or its balcony keeps you out of both for a while.
    const ban = Math.max(this.bans.get(`${r.id}:${c.user.id}`) ?? 0, this.bans.get(`${room.record.id}:${c.user.id}`) ?? 0);
    if (ban > Date.now()) return 'You were asked to leave. Try again a bit later.';
    if (r.access === 'locked') return `${r.ownerName}'s apartment is locked`;
    if (r.access === 'friends' && (!r.ownerId || !this.store.areFriends(r.ownerId, c.user.id))) return `${r.ownerName}'s apartment is friends only`;
    if (room.occupants.size >= room.shape.capacity) return 'That room is full';
    return null;
  }

  private occupantView(room: LiveRoom, o: LiveOccupant): Occupant {
    const u = this.clients.get(o.userId)?.user;
    const now = Date.now();
    const pos = positionAlong(o.from, o.path, WALK_SPEED, now - o.start);
    return {
      userId: o.userId, name: u?.username ?? '?', avatar: u!.data.avatar,
      avatarShape: avatarShapeForTraits(u?.data.traits),
      x: pos.done ? pos.tile[0] : o.from[0], z: pos.done ? pos.tile[1] : o.from[1],
      path: pos.done ? [] : o.path, pathStart: o.start, facing: o.facing, state: o.state, sitY: o.sit?.y,
      traits: u && (u.data.traitsPublic ?? true) ? u.data.traits ?? {} : {},
    };
  }

  private tileNow(o: LiveOccupant): [number, number] {
    const pos = positionAlong(o.from, o.path, WALK_SPEED, Date.now() - o.start);
    return pos.done ? pos.tile : pos.next!;
  }

  /** Tiles nobody can walk onto: furniture, plus the room's snowman. */
  private blocked(room: LiveRoom): Set<string> {
    const tiles = blockedTiles(room.shape, room.record.layout);
    const s = this.snowmen.get(room.record.id);
    if (s) tiles.add(`${s.x},${s.z}`);
    return tiles;
  }

  // ------------------------------------------------------------ snowmen
  /** Once the settled snow thaws, snowmen melt away over SNOWMAN.meltSeconds. Rooms see
   *  each step of the melt, and the snowman's end. */
  private snowmanTick(now: number) {
    if (!this.snowmen.size) return;
    const thawing = this.groundNow(now).snow < SNOWMAN.meltBelow;
    for (const [roomId, s] of this.snowmen) {
      const before = s.melt;
      s.melt = thawing ? Math.min(1, s.melt + 1 / SNOWMAN.meltSeconds) : Math.max(0, s.melt - 0.5 / SNOWMAN.meltSeconds);
      const live = this.rooms.get(roomId);
      if (s.melt >= 1) {
        this.snowmen.delete(roomId);
        if (live) {
          this.broadcast(live, { t: 'snowman', roomId, snowman: null });
          this.systemChat(live, 'The snowman has melted away.');
        }
      } else if (live && Math.floor(before * 20) !== Math.floor(s.melt * 20)) {
        this.broadcast(live, { t: 'snowman', roomId, snowman: s });
      }
    }
  }

  /** Where a new snowman goes: the open tile beside the builder that best faces the way
   *  they're looking, out in the open (not under cover) and not the doorway. */
  private snowmanSpot(room: LiveRoom, o: LiveOccupant): [number, number] | null {
    const [x, z] = this.tileNow(o);
    const blocked = this.blocked(room);
    const covered = coveredTiles(room.shape, room.record.layout);
    const door = room.shape.door;
    const ahead: [number, number] = [Math.sin(o.facing), Math.cos(o.facing)];
    const spots = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][])
      .sort((a, b) => (b[0] * ahead[0] + b[1] * ahead[1]) - (a[0] * ahead[0] + a[1] * ahead[1]))
      .map(([dx, dz]): [number, number] => [x + dx, z + dz])
      .filter(([tx, tz]) => isFloorTile(room.shape, tx, tz) && !blocked.has(`${tx},${tz}`) && !covered.has(`${tx},${tz}`) && !(tx === door.x && tz === door.z)
        && ![...room.occupants.values()].some((other) => { const t = this.tileNow(other); return t[0] === tx && t[1] === tz; }));
    return spots[0] ?? null;
  }

  private leaveRoom(c: Client) {
    if (!c.roomId) return;
    const room = this.rooms.get(c.roomId);
    c.roomId = null;
    if (!room) return;
    room.occupants.delete(c.user.id);
    this.broadcast(room, { t: 'presence.leave', userId: c.user.id });
    if (room.occupants.size === 0) this.rooms.delete(room.record.id);
  }

  private enter(c: Client, roomId: string): RoomSnapshot {
    const room = this.loadRoom(roomId);
    if (!room) err('That room does not exist');
    const blockedReason = this.accessError(c, room!);
    if (blockedReason) err(blockedReason);
    const cameFrom = c.roomId;
    if (c.roomId !== roomId) this.leaveRoom(c);
    const r = room!;
    // You come in through the door that leads back where you came from, or the front door.
    const links = this.linksFor(c, r);
    const door = arrivalDoor(links, cameFrom, r.shape.door);
    const occ: LiveOccupant = { userId: c.user.id, from: [door.x, door.z], path: [], start: Date.now(), facing: 0, state: 'stand' };
    // Step one tile in from the door so arrivals don't stack in the doorway.
    const f = doorFrame(r.shape, door);
    const inward: [number, number] = [door.x + f.nx, door.z + f.nz];
    const step = findPath(r.shape, this.blocked(r), [door.x, door.z], inward);
    if (step) occ.path = step;
    r.occupants.set(c.user.id, occ);
    c.roomId = r.record.id;
    this.broadcast(r, { t: 'presence.join', occupant: this.occupantView(r, occ) }, (o) => o !== c);
    const visible = [...r.occupants.values()].map((o) => this.occupantView(r, o));
    return { room: r.record, pets: [...r.pets.motions.values()], occupants: visible, you: c.user.id, serverTime: Date.now(), weather: weatherAt(Date.now(), this.weather), snowman: this.snowmen.get(r.record.id) ?? null, windows: this.balconyWindows(r.record.id), links };
  }

  /** Where this room's doors lead, for this player (shared/links.ts). */
  private linksFor(c: Client, r: LiveRoom): Link[] {
    const out: Link[] = [];
    const home = r.record.kind === 'apartment' ? r.record.id : annexOf(r.record.id)?.home ?? null;
    for (const door of doorways(r.shape)) {
      const kind = door.to ?? (r.record.kind === 'apartment' ? 'out' : null);
      if (!kind) continue;
      const link = (to: string, label = LINK_LABEL[kind], locked = false) => out.push({ door, to, kind, label, ...(locked ? { locked } : {}) });
      if (kind === 'out' || kind === 'lift') link(PANEL);
      else if (kind === 'balcony' && home) link(balconyIdFor(home));
      else if ((kind === 'garden' || kind === 'upstairs') && home) link(annexIdFor(home, kind));
      else if (kind === 'downstairs' && home) link(home);
      else if (kind === 'home' && home) link(this.balconyDoorRoom(r.record, home));
      else if (kind === 'corridor' && r.record.address) link(corridorIdFor(r.record.address));
      else if (kind === 'flat' && door.flat && r.record.address) {
        // A corridor's door opens into whoever lives in that bay, on their terms. An empty
        // flat's door stays shut.
        const at = r.record.address;
        const flat = this.homeAt({ place: at.place, building: at.building, bay: door.flat.bay, floor: floorOf(at), ...(door.flat.side === 'back' ? { side: 'back' } : {}) });
        if (flat) link(flat.id, flat.name, !this.homeOpenTo(c, flat));
      }
    }
    return out;
  }

  /** Back in from a balcony or garden: into the room whose door it is (a terraced house's
   *  balcony is off its upstairs). */
  private balconyDoorRoom(record: RoomRecord, home: string): string {
    if (annexOf(record.id)?.kind !== 'balcony') return home;
    const homeRec = this.rooms.get(home)?.record ?? this.store.room(home);
    const up = homeRec && houseOfShape(homeRec.shape)?.upstairs?.shape;
    return up && doorFor(up, 'balcony') && !doorFor(SHAPES[homeRec.shape], 'balcony') ? annexIdFor(home, 'upstairs') : home;
  }

  /** A balcony's view of its home's windows, in the wall behind it: those of the floor its
   *  door is on. Empty for other rooms. */
  private balconyWindows(roomId: string): SeenWindow[] {
    const homeId = balconyHome(roomId);
    const home = homeId ? this.rooms.get(homeId)?.record ?? this.store.room(homeId) : null;
    if (!home || !SHAPES[home.shape]) return [];
    const up = houseOfShape(home.shape)?.upstairs?.shape;
    return windowsSeenFrom(up && !doorFor(SHAPES[home.shape], 'balcony') ? up : SHAPES[home.shape]);
  }

  private saveLayout(room: LiveRoom, persisted = false) {
    if (!persisted) this.store.saveRoom(room.record);
    room.pets.update(room.shape, room.record.layout, Date.now(), true, () => {});
    this.broadcast(room, { t: 'room.layout', roomId: room.record.id, layout: room.record.layout, pets: [...room.pets.motions.values()] });
    // Anyone sitting on furniture that moved stands up.
    for (const o of room.occupants.values()) {
      if (o.state !== 'sit') continue;
      const [x, z] = this.tileNow(o);
      if (!seatAt(room.record.layout, x, z)) {
        o.state = 'stand'; o.sit = undefined;
        this.broadcast(room, { t: 'avatar.emote', userId: o.userId, kind: 'stand' });
      }
    }
  }

  private transferPet(c: Client, room: LiveRoom, pets: NonNullable<RoomRecord['layout']['pets']>, def: string, pickup: boolean) {
    const data = structuredClone(c.user.data);
    if (pickup) addItem(data, def); else takeItem(data, def);
    const record = { ...room.record, layout: { ...room.record.layout, pets } };
    this.store.savePetTransfer(c.user.id, data, record);
    c.user.data = data;
    room.record = record;
    this.saveLayout(room, true);
    this.send(c, { t: 'profile', profile: toProfile(c.user) });
  }

  /** Take lost quiz keepsakes out of the player's apartment, live or saved. Anything stacked
   *  on a removed piece goes back to their inventory; the caller saves the player. */
  private clearKeepsakes(c: Client, lost: LostKeepsakes) {
    // The home and its balcony (lost finishes come off balcony pieces too).
    for (const id of [c.user.data.apartmentId, ...ANNEX_KINDS.map((k) => annexIdFor(c.user.data.apartmentId, k))]) {
      const live = this.rooms.get(id);
      const record = live?.record ?? this.store.room(id);
      if (!record) continue;
      const { returned, changed } = stripKeepsakes(record.layout, lost);
      for (const def of returned) addItem(c.user.data, def);
      if (!changed) continue;
      if (live) this.saveLayout(live); else this.store.saveRoom(record);
    }
  }

  /** The record whose rules decide who may come in: a balcony follows its home's. */
  private gateRecord(record: RoomRecord): RoomRecord {
    const home = annexOf(record.id)?.home;
    if (!home) return record;
    return this.rooms.get(home)?.record ?? this.store.room(home) ?? record;
  }

  private checkFinish(c: Client, defId: string, id: string) {
    const finish = FINISHES.get(id);
    if (!finish || !c.user.data.finishes?.includes(id)) return err('Earn that finish first');
    if (!fitsFurniture(finish, FURNITURE[defId])) err('That finish does not fit this item');
  }

  private findItem(room: LiveRoom, uid: string): PlacedItem {
    const it = room.record.layout.items.find((i) => i.uid === uid);
    if (!it) err('That item has gone');
    return it!;
  }

  private notice(c: Client, text: string, tone: 'info' | 'good' | 'warn' = 'info') {
    this.send(c, { t: 'notice', text, tone });
  }

  private systemChat(room: LiveRoom, text: string) {
    const message: ChatMessage = { id: `s${++this.msgSeq}`, userId: '', name: '', text, ts: Date.now(), system: true };
    this.broadcast(room, { t: 'chat', message });
  }

  // ------------------------------------------------------------ handlers
  handlers: { [O in Op]: Handler<O> } = {
    'room.enter': (c, { roomId }) => this.enter(c, String(roomId)),

    'room.directory': (c) => {
      const friends = new Set(this.store.friendIds(c.user.id));
      // Only homes and shared spaces are listed: a home's other rooms and corridors are
      // reached through a door.
      const rooms = this.store.allRooms().filter((r) => r.kind === 'apartment' || r.kind === 'public');
      // Each room's place on the region map: a home is where its owner lives.
      const lives = this.store.settlementsOf(rooms.flatMap((r) => (r.ownerId ? [r.ownerId] : [])));
      const out: DirectoryEntry[] = rooms.map((r) => ({
        roomId: r.id, name: r.name, ownerId: r.ownerId, ownerName: r.ownerName, access: r.access,
        occupants: this.rooms.get(r.id)?.occupants.size ?? 0,
        isFriend: !!r.ownerId && friends.has(r.ownerId),
        ownerOnline: !!r.ownerId && this.clients.has(r.ownerId),
        settlement: r.ownerId ? lives[r.ownerId] ?? null : PUBLIC_PLACE[r.id] ?? commonRoomPlace(r.id),
        outdoor: !!SHAPES[r.shape]?.outdoor,
      }));
      // Shared spaces (no owner) are pinned to the top.
      return out.sort((a, b) => Number(!b.ownerId) - Number(!a.ownerId) || b.occupants - a.occupants || Number(b.isFriend) - Number(a.isFriend) || a.name.localeCompare(b.name));
    },

    'room.settings': (c, { name, access }) => {
      const room = this.ownRoom(c);
      if (annexOf(room.record.id)) err('This room follows your home: change its settings from inside');
      if (name !== undefined) {
        const n = String(name).trim().slice(0, 32);
        if (n.length < 2) err('Give your room a name of at least two letters');
        if (filterText(n).flagged) err('Please pick a different name');
        room.record.name = n;
      }
      if (access !== undefined) {
        if (!(['open', 'friends', 'locked'] as Access[]).includes(access)) err('Unknown setting');
        room.record.access = access;
      }
      this.store.saveRoom(room.record);
      this.broadcast(room, { t: 'room.meta', room: room.record });
      return room.record;
    },

    'move': (c, { x, z, sit }) => {
      if (!limits.move.take(`move:${c.user.id}`)) err('Slow down');
      const room = this.currentRoom(c);
      const o = room.occupants.get(c.user.id)!;
      const from = this.tileNow(o);
      const layout = room.record.layout;
      const target: [number, number] = [Math.floor(Number(x)), Math.floor(Number(z))];
      let seat: ReturnType<typeof seatAt> = null;
      if (sit) {
        seat = seatAt(layout, target[0], target[1]);
        if (!seat) err('Nowhere to sit there');
      }
      const path = findPath(room.shape, this.blocked(room), from, target, !!seat);
      if (!path) err("Can't get there");
      o.from = from;
      o.path = path!;
      o.start = Date.now();
      o.state = seat ? 'sit' : 'stand';
      o.sit = seat ? { y: seat.y, facing: seat.facing } : undefined;
      this.broadcast(room, { t: 'avatar.move', userId: c.user.id, from, path: path!, start: o.start, sit: o.sit });
      return { ok: true as const };
    },

    'chat': (c, { text }) => {
      const room = this.currentRoom(c);
      const raw = String(text ?? '').slice(0, CHAT_MAX);
      if (!raw.trim()) err('Say something first');
      if (!limits.chat.take(`chat:${c.user.id}`)) err("You're chatting very fast — take a breath");
      const { text: clean } = filterText(raw);
      const message: ChatMessage = { id: `m${++this.msgSeq}`, userId: c.user.id, name: c.user.username, text: clean, ts: Date.now() };
      this.broadcast(room, { t: 'chat', message }, (o) => !o.blocked.has(c.user.id) && !c.blocked.has(o.user.id));
      return { ok: true as const };
    },

    'snowman.roll': (c) => {
      const room = this.currentRoom(c);
      if (!room.shape.outdoor) err('Snowmen are built outside');
      const now = Date.now();
      if (now - (this.lastRoll.get(c.user.id) ?? 0) < 1500) err('Catch your breath first');
      if (this.groundNow(now).snow < SNOWMAN.snowToBuild) err("There isn't enough snow settled yet");
      const o = room.occupants.get(c.user.id)!;
      let s = this.snowmen.get(room.record.id);
      if (s && snowmanDone(s)) err('This snowman is finished. Dress it instead!');
      if (!s) {
        const spot = this.snowmanSpot(room, o);
        if (!spot) err('Find an open patch of snow first');
        const [x, z] = spot!, [px, pz] = this.tileNow(o);
        // It faces whoever started it.
        s = { x, z, facing: Math.atan2(px - x, pz - z), rolls: 0, builders: [], outfit: {}, melt: 0 };
        this.snowmen.set(room.record.id, s);
      }
      this.lastRoll.set(c.user.id, now);
      s.rolls += 1;
      if (!s.builders.includes(c.user.username)) s.builders.push(c.user.username);
      this.broadcast(room, { t: 'snowman', roomId: room.record.id, snowman: s });
      if (snowmanDone(s)) this.systemChat(room, `A snowman stands in ${room.record.name}, built by ${s.builders.join(', ')}.`);
      return s;
    },

    'snowman.dress': (c, { slot, garment }) => {
      const room = this.currentRoom(c);
      const s = this.snowmen.get(room.record.id);
      if (!s) err('There is no snowman here');
      if (!snowmanDone(s!)) err('Finish building it first');
      const problem = dressError(slot as SnowmanSlot, garment ?? null, c.user.data.wardrobe ?? []);
      if (problem) err(problem);
      s!.outfit = dress(s!.outfit, slot as SnowmanSlot, garment ?? null, c.user.data.avatar);
      this.broadcast(room, { t: 'snowman', roomId: room.record.id, snowman: s! });
      return s!;
    },

    'emote': (c, { kind }) => {
      const room = this.currentRoom(c);
      if (!['wave', 'dance', 'stand'].includes(kind)) err('Unknown emote');
      const o = room.occupants.get(c.user.id)!;
      if (kind === 'dance') { o.state = 'dance'; o.sit = undefined; }
      if (kind === 'stand') { o.state = 'stand'; o.sit = undefined; }
      this.broadcast(room, { t: 'avatar.emote', userId: c.user.id, kind });
      return { ok: true as const };
    },

    'avatar.update': (c, { avatar }) => {
      if (!validLook(avatar)) err("That look isn't available");
      if (!ownsLook(avatar, c.user.data.wardrobe ?? [])) err('Earn that garment before wearing it');
      if (!validGarmentFinishes(avatar, c.user.data.finishes ?? [])) err('That garment finish is unavailable');
      c.user.data.avatar = { ...avatar };
      c.user.data.isNew = false;
      this.saveUser(c);
      const room = c.roomId ? this.rooms.get(c.roomId) : null;
      if (room) this.broadcast(room, { t: 'avatar.look', userId: c.user.id, avatar: c.user.data.avatar });
      return toProfile(c.user);
    },

    // ---------------------------------------------------------- settling
    'settle.list': () => this.store.settlementCounts(),

    'settle.choose': (c, { id }) => {
      if (!limits.social.take(`settle:${c.user.id}`)) err('Slow down');
      const key = String(id);
      // Counting and saving run in one synchronous step, so two players can't both take the last home.
      const problem = settleError(key, this.store.settlementCounts(), c.user.data.settlement);
      if (problem) err(problem);
      this.rehouse(c, SETTLEMENT[key]);
      return { profile: toProfile(c.user), counts: this.store.settlementCounts() };
    },

    // ---------------------------------------------------------- editing
    'edit.place': (c, p) => {
      if (!limits.edit.take(`edit:${c.user.id}`)) err('Slow down');
      const room = this.ownRoom(c);
      const def = FURNITURE[p.def];
      if (!def || !c.user.data.inventory[p.def]) err("You don't have one of those to place");
      const cand = { def: p.def, x: p.x, z: p.z, rot: p.rot, parent: p.parent || undefined };
      const check = checkFloor(room.shape, room.record.layout, cand);
      if (check.ok && snowmanInTheWay(this.snowmen.get(room.record.id), def!, p.x, p.z, p.rot as Rot, cand.parent)) err('The snowman is standing there');
      if (!check.ok) err(check.reason);
      if (p.finish !== undefined) this.checkFinish(c, p.def, p.finish);
      takeItem(c.user.data, p.def);
      const item: PlacedItem = { uid: newUid(), def: p.def, x: p.x, z: p.z, rot: p.rot as Rot };
      if (p.finish) item.finish = p.finish;
      if (cand.parent) item.parent = cand.parent;
      room.record.layout.items.push(item);
      this.saveUser(c);
      this.saveLayout(room);
      return item;
    },

    'edit.move': (c, p) => {
      if (!limits.edit.take(`edit:${c.user.id}`)) err('Slow down');
      const room = this.ownRoom(c);
      const layout = room.record.layout;
      const it = this.findItem(room, p.uid);
      const cand = { def: it.def, x: p.x, z: p.z, rot: p.rot, parent: p.parent || undefined };
      const check = checkFloor(room.shape, layout, cand, it.uid);
      if (check.ok && snowmanInTheWay(this.snowmen.get(room.record.id), FURNITURE[it.def], p.x, p.z, p.rot as Rot, cand.parent)) err('The snowman is standing there');
      if (!check.ok) err(check.reason);
      const moved = relocateChildren(layout, it, { x: p.x, z: p.z, rot: p.rot as Rot });
      for (const ch of moved) Object.assign(layout.items.find((i) => i.uid === ch.uid)!, ch);
      it.x = p.x; it.z = p.z; it.rot = p.rot as Rot;
      if (cand.parent) it.parent = cand.parent; else delete it.parent;
      this.saveLayout(room);
      return it;
    },

    'edit.pickup': (c, { uid }) => {
      const room = this.ownRoom(c);
      const layout = room.record.layout;
      const it = this.findItem(room, uid);
      const gone = [it, ...childrenOf(layout, it.uid)];
      for (const g of gone) addItem(c.user.data, g.def);
      layout.items = layout.items.filter((i) => !gone.includes(i));
      this.saveUser(c);
      this.saveLayout(room);
      return { ok: true as const };
    },

    'edit.wallPlace': (c, p) => {
      if (!limits.edit.take(`edit:${c.user.id}`)) err('Slow down');
      const room = this.ownRoom(c);
      if (!FURNITURE[p.def] || !c.user.data.inventory[p.def]) err("You don't have one of those to place");
      const check = checkWall(room.shape, room.record.layout, p, undefined, this.balconyWindows(room.record.id));
      if (!check.ok) err(check.reason);
      if (p.finish !== undefined) this.checkFinish(c, p.def, p.finish);
      takeItem(c.user.data, p.def);
      const item = { uid: newUid(), def: p.def, finish: p.finish, wall: p.wall, u: p.u, v: p.v };
      room.record.layout.wallItems.push(item);
      this.saveUser(c);
      this.saveLayout(room);
      return item;
    },

    'edit.wallMove': (c, p) => {
      if (!limits.edit.take(`edit:${c.user.id}`)) err('Slow down');
      const room = this.ownRoom(c);
      const it = room.record.layout.wallItems.find((w) => w.uid === p.uid);
      if (!it) err('That item has gone');
      const check = checkWall(room.shape, room.record.layout, { def: it!.def, wall: p.wall, u: p.u, v: p.v }, it!.uid, this.balconyWindows(room.record.id));
      if (!check.ok) err(check.reason);
      Object.assign(it!, { wall: p.wall, u: p.u, v: p.v });
      this.saveLayout(room);
      return it!;
    },

    'edit.wallPickup': (c, { uid }) => {
      const room = this.ownRoom(c);
      const it = room.record.layout.wallItems.find((w) => w.uid === uid);
      if (!it) err('That item has gone');
      addItem(c.user.data, it!.def);
      room.record.layout.wallItems = room.record.layout.wallItems.filter((w) => w !== it);
      this.saveUser(c);
      this.saveLayout(room);
      return { ok: true as const };
    },

    'edit.finish': (c, { uid, finish }) => {
      const room = this.ownRoom(c);
      const { items, wallItems } = room.record.layout;
      const item = items.find(i => i.uid === uid) ?? wallItems.find(i => i.uid === uid);
      if (!item) return err('That item has gone');
      if (finish === null) delete item.finish;
      else {
        this.checkFinish(c, item.def, finish);
        item.finish = finish;
      }
      this.saveLayout(room);
      return { ok: true as const };
    },

    'edit.material': (c, { surface, material }) => {
      const room = this.ownRoom(c);
      // Outdoors the ground and the outside wall come with the place.
      if (room.shape.outdoor) err('Floors and wallpaper are for indoors');
      const m = MATERIALS[material];
      if (!m || m.surface !== surface) err('That material does not fit there');
      if (!c.user.data.materials.includes(material)) err("You don't own that material yet");
      room.record.layout[surface] = material;
      this.saveLayout(room);
      return { ok: true as const };
    },

    // ---------------------------------------------------------- economy
    'pet.place': (c, { def, x, z }) => {
      const r = this.ownRoom(c), homes = r.record.layout.pets ?? [];
      if (r.record.kind !== 'apartment' || !PETS.has(def)) return err('Choose an apartment pet');
      if (homes.length >= PET_LIMIT) return err('Three pets already live here');
      if (!Number.isInteger(x) || !Number.isInteger(z) || !isFloorTile(r.shape, x, z) ||
          petObstacles(r.shape, r.record.layout).has(x + ',' + z)) return err('Choose an open floor tile away from the door');
      if (!c.user.data.inventory[def]) return err('You do not own that pet');
      const pet = { uid: newUid(), def, x, z };
      this.transferPet(c, r, [...homes, pet], def, false);
      return pet;
    },
    'pet.pickup': (c, { uid }) => {
      const r = this.ownRoom(c), homes = r.record.layout.pets ?? [];
      const pet = homes.find(p => p.uid === uid);
      if (!pet) return err('That pet has gone');
      this.transferPet(c, r, homes.filter(p => p.uid !== uid), pet.def, true);
      return { ok: true };
    },
    'pet.greet': (c, { uid }) => {
      const r = this.currentRoom(c);
      if (!r.pets.motions.has(uid)) return err('That pet has gone');
      this.broadcast(r, { t: 'pet.greet', uid, roomId: r.record.id });
      return { ok: true };
    },
    'shop.buy': (c, { id, kind }) => {
      const problem = buy(c.user.data, String(id), kind, seasonAt(Date.now(), this.weather.hemisphere));
      if (problem) err(problem);
      this.saveUser(c);
      return toProfile(c.user);
    },

    'quiz.list': () => quizList(),
    'quiz.results': (c) => playerQuizResults(this.store, c.user.id),
    'quiz.start': (c, { quizId }) => {
      try { return startQuiz(c.user.id, String(quizId)); } catch (e) { return err((e as Error).message); }
    },
    'quiz.answer': (c, { sessionId, index, choice }) => {
      let res;
      try { res = answerQuiz(c.user.data, c.user.id, String(sessionId), Number(index), Number(choice)); }
      catch (e) { return err((e as Error).message); }
      if (res.done) this.saveUser(c);
      return res;
    },

    'persona.submit': (c, { quizId, answers, month, day }) => {
      const lookBefore = JSON.stringify(c.user.data.avatar);
      let res;
      try { res = submitPersona(c.user.data, String(quizId), Array.isArray(answers) ? answers : undefined, month, day); }
      catch (e) { return err((e as Error).message); }
      if (res.lost.items.length || res.lost.finishes.length) this.clearKeepsakes(c, res.lost);
      this.saveUser(c);
      this.broadcastTraits(c);
      const room = c.roomId ? this.rooms.get(c.roomId) : null;
      if (room && JSON.stringify(c.user.data.avatar) !== lookBefore) {
        this.broadcast(room, { t: 'avatar.look', userId: c.user.id, avatar: c.user.data.avatar });
      }
      return res;
    },

    'play.seen': (c, { ids }) => {
      try { markPlaySeen(c.user.data, ids); } catch (e) { return err((e as Error).message); }
      this.saveUser(c);
      return { ok: true as const };
    },

    'persona.visibility': (c, p) => {
      c.user.data.traitsPublic = !!p.public;
      this.saveUser(c);
      this.broadcastTraits(c);
      return toProfile(c.user);
    },

    // Minigames (memory.*, chimes.*) live in server/minigames, one module per game.
    ...this.minigameHandlers(),

    // ---------------------------------------------------------- guestbook
    'guestbook.list': (c, { roomId }) => {
      const room = this.store.room(String(roomId));
      if (!room) err('That room does not exist');
      const posts = this.store.posts(room!.id);
      return posts.filter((p) => !c.blocked.has(p.authorId));
    },

    'guestbook.post': (c, { roomId, text, colour }) => {
      const room = this.loadRoom(String(roomId));
      if (!room) err('That room does not exist');
      const reason = this.accessError(c, room!);
      if (reason && room!.record.ownerId !== c.user.id) err(reason);
      const raw = String(text ?? '').trim().slice(0, GUESTBOOK_MAX);
      if (raw.length < 2) err('Write a little more first');
      if (!limits.guestbook.take(`gb:${c.user.id}`)) err('You can leave another note in a moment');
      const post = this.store.addPost({
        roomId: room!.record.id, authorId: c.user.id, authorName: c.user.username, text: filterText(raw).text,
        colour: POST_COLOURS.includes(colour) ? colour : POST_COLOURS[0], createdAt: Date.now(),
      });
      this.broadcast(room!, { t: 'guestbook.new', post }, (o) => !o.blocked.has(c.user.id));
      const owner = room!.record.ownerId ? this.clients.get(room!.record.ownerId) : null;
      if (owner && owner !== c && owner.roomId !== room!.record.id) this.notice(owner, `${c.user.username} left a note in your guestbook`);
      if (room!.occupants.size === 0) this.rooms.delete(room!.record.id);
      return post;
    },

    'guestbook.delete': (c, { postId }) => {
      const post = this.store.post(Number(postId));
      if (!post) err('That note has already gone');
      const room = this.store.room(post!.roomId);
      if (post!.authorId !== c.user.id && room?.ownerId !== c.user.id) err('Only the owner or the author can remove a note');
      this.store.deletePost(post!.id);
      const live = this.rooms.get(post!.roomId);
      if (live) this.broadcast(live, { t: 'guestbook.deleted', postId: post!.id, roomId: post!.roomId });
      return { ok: true as const };
    },

    // ---------------------------------------------------------- friends
    'friends.list': (c) => {
      const ids = this.store.friendIds(c.user.id);
      const names = this.store.usernames([...ids, ...this.store.incoming(c.user.id), ...this.store.outgoing(c.user.id)]);
      const friends = ids.map((id) => {
        const fc = this.clients.get(id);
        const room = fc?.roomId ? this.rooms.get(fc.roomId) : null;
        return { userId: id, username: names[id] ?? '?', online: !!fc, roomId: room?.record.id ?? null, roomName: room?.record.name ?? null };
      }).sort((a, b) => Number(b.online) - Number(a.online) || a.username.localeCompare(b.username));
      return {
        friends,
        incoming: this.store.incoming(c.user.id).map((id) => ({ userId: id, username: names[id] ?? '?' })),
        outgoing: this.store.outgoing(c.user.id).map((id) => ({ userId: id, username: names[id] ?? '?' })),
      };
    },

    'friends.request': (c, { username }) => {
      if (!limits.social.take(`social:${c.user.id}`)) err('Slow down a little');
      const target = this.store.userByName(String(username ?? '').trim());
      if (!target) err('Nobody by that name lives here');
      if (target!.id === c.user.id) err("You're already your own best friend");
      if (this.store.areFriends(c.user.id, target!.id)) return { ok: true as const, message: `You and ${target!.username} are already friends` };
      if (this.store.blocked(target!.id).includes(c.user.id)) return { ok: true as const, message: 'Request sent' };
      const tc = this.clients.get(target!.id);
      if (this.store.hasRequest(target!.id, c.user.id)) {
        this.store.addFriendship(c.user.id, target!.id);
        if (tc) { this.send(tc, { t: 'friends.changed' }); this.notice(tc, `${c.user.username} accepted your friend request`, 'good'); }
        return { ok: true as const, message: `You and ${target!.username} are now friends` };
      }
      this.store.addRequest(c.user.id, target!.id);
      if (tc) { this.send(tc, { t: 'friends.changed' }); this.notice(tc, `${c.user.username} sent you a friend request`); }
      return { ok: true as const, message: 'Request sent' };
    },

    'friends.respond': (c, { userId, accept }) => {
      if (!this.store.hasRequest(String(userId), c.user.id)) err('That request has gone');
      if (accept) this.store.addFriendship(c.user.id, String(userId));
      else this.store.deleteRequest(String(userId), c.user.id);
      const other = this.clients.get(String(userId));
      if (other) {
        this.send(other, { t: 'friends.changed' });
        if (accept) this.notice(other, `${c.user.username} accepted your friend request`, 'good');
      }
      return { ok: true as const };
    },

    'friends.remove': (c, { userId }) => {
      this.store.removeFriendship(c.user.id, String(userId));
      this.store.deleteRequest(c.user.id, String(userId));
      const other = this.clients.get(String(userId));
      if (other) this.send(other, { t: 'friends.changed' });
      return { ok: true as const };
    },

    // ---------------------------------------------------------- safety
    'safety.block': (c, { userId }) => {
      const id = String(userId);
      if (id === c.user.id) err("You can't block yourself");
      if (!this.store.userById(id)) err('Player not found');
      this.store.block(c.user.id, id);
      this.store.removeFriendship(c.user.id, id);
      this.store.deleteRequest(id, c.user.id);
      c.blocked.add(id);
      // A blocked player is removed from your apartment straight away.
      const room = c.roomId ? this.rooms.get(c.roomId) : null;
      const target = this.clients.get(id);
      if (room && room.record.ownerId === c.user.id && target?.roomId === room.record.id) this.eject(room, target, c.user.username);
      return { blocked: [...c.blocked] };
    },

    'safety.unblock': (c, { userId }) => {
      this.store.unblock(c.user.id, String(userId));
      c.blocked.delete(String(userId));
      return { blocked: [...c.blocked] };
    },

    'safety.report': (c, { userId, reason, messageId, text }) => {
      if (!limits.social.take(`social:${c.user.id}`)) err('Slow down a little');
      const target = this.store.userById(String(userId));
      if (!target) err('Player not found');
      this.store.report({
        reporterId: c.user.id, targetId: target!.id, roomId: c.roomId, reason: String(reason ?? 'other').slice(0, 40),
        messageId: messageId ? String(messageId).slice(0, 20) : undefined, text: text ? String(text).slice(0, 300) : undefined,
      });
      console.log(`[report] ${c.user.username} reported ${target!.username}: ${reason}${text ? ` — "${text}"` : ''}`);
      return { ok: true as const };
    },

    'safety.kick': (c, { userId }) => {
      const room = this.ownRoom(c);
      const target = this.clients.get(String(userId));
      if (!target || target.roomId !== room.record.id) err("They're not here");
      if (target!.user.id === c.user.id) err("You can't kick yourself out");
      this.eject(room, target!, c.user.username);
      return { ok: true as const };
    },
  };

  /** Move a player to a settlement and into its kind of house. Everything in the old home
   *  goes back to their inventory, and the new house is laid out with its default furniture.
   *  That furniture is a gift only the first time they live in that kind of house; after
   *  that it's laid out from what they own. The new home gets an address on its new street,
   *  and so a fresh balcony there: what stood on the old one goes back to the inventory too.
   *  Player, home and balcony are saved together. */
  private rehouse(c: Client, place: SettlementDef) {
    const data = structuredClone(c.user.data);
    data.settlement = place.id;
    const old = this.store.room(data.apartmentId);
    if (!old) { c.user.data = data; this.saveUser(c); return; }
    const address = this.nextAddress(place.id, old.id);
    // A flat on the back of the block is laid out the other way round.
    const kind = HOUSES[place.house];
    const house = { ...kind, ...homeDesign(kind, address.side) };
    // Everything in the old home and its other rooms (balcony, garden, upstairs) is packed up.
    const annexIds = ANNEX_KINDS.map((k) => annexIdFor(old.id, k));
    const oldAnnexes = annexIds.map((id) => this.rooms.get(id)?.record ?? this.store.room(id));
    for (const room of [old, ...oldAnnexes]) {
      if (!room) continue;
      for (const it of [...room.layout.items, ...room.layout.wallItems, ...(room.layout.pets ?? [])]) giveBack(data, it.def);
    }
    const fresh = house.layout();
    const freshUp = kind.upstairs?.layout();
    data.furnished ??= [];
    if (!data.furnished.includes(house.id)) {
      data.furnished.push(house.id);
      for (const l of [fresh, freshUp]) if (l) for (const [def, n] of Object.entries(layoutItemCounts({ ...l, floor: '', wall: '' }))) addItem(data, def, n);
    }
    // Lay out what they own, in order, so a piece is placed only if what it stands on was.
    const layOut = (l: Pick<RoomLayout, 'items' | 'wallItems'>) => {
      const placed = new Set<string>();
      return {
        items: l.items.filter((it) => (!it.parent || placed.has(it.parent)) && takeItem(data, it.def) && placed.add(it.uid)),
        wallItems: l.wallItems.filter((it) => takeItem(data, it.def)),
      };
    };
    const { items, wallItems } = layOut(fresh);
    for (const m of [place.floor, place.wall]) if (!data.materials.includes(m)) data.materials.push(m);
    const defaultName = new RegExp(`^${c.user.username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'s (flat|house|cottage|farmhouse)$`);
    const record: RoomRecord = {
      ...old, shape: house.shape.id,
      name: defaultName.test(old.name) ? `${c.user.username}'s ${house.word}` : old.name,
      layout: { floor: place.floor, wall: place.wall, items, wallItems, pets: [] },
      address,
    };
    // The other rooms start again: a bare balcony and garden at the new address, and the new
    // house's upstairs laid out like its ground floor. Ones the new home doesn't have are
    // left bare, and made again if they're ever needed.
    const annexes: RoomRecord[] = [];
    ANNEX_KINDS.forEach((k, i) => {
      const was = oldAnnexes[i];
      const shape = this.annexShape(record, k);
      const layout = k === 'upstairs' && freshUp && shape
        ? { floor: place.floor, wall: place.wall, ...layOut(freshUp), pets: [] }
        : { ...balconyLayout(), ...(k === 'upstairs' ? { floor: place.floor, wall: place.wall } : {}) };
      if (was) annexes.push({ ...was, shape: shape?.id ?? was.shape, layout, address });
      else if (k === 'upstairs' && shape) {
        annexes.push({ id: annexIdFor(old.id, k), kind: k, ownerId: old.ownerId, ownerName: old.ownerName, name: `${old.ownerName}'s upstairs`, shape: shape.id, access: old.access, createdAt: Date.now(), layout, address });
      }
    });
    this.store.saveUserWithRoom(c.user.id, data, record, ...annexes);
    c.user.data = data;
    // Anyone inside the old home or any of its rooms, owner included, is sent off: the rooms
    // they knew are gone.
    for (const id of [record.id, ...annexIds]) {
      const live = this.rooms.get(id);
      if (!live) continue;
      for (const uid of [...live.occupants.keys()]) {
        const o = this.clients.get(uid);
        if (!o) continue;
        this.leaveRoom(o);
        this.send(o, { t: 'room.closed', roomId: id, text: o === c ? `Welcome to your new ${house.word}!` : `${c.user.username} has moved house.` });
      }
      this.rooms.delete(id);
    }
    this.send(c, { t: 'profile', profile: toProfile(c.user) });
  }

  private broadcastTraits(c: Client) {
    const room = c.roomId ? this.rooms.get(c.roomId) : null;
    if (!room) return;
    const traits = (c.user.data.traitsPublic ?? true) ? c.user.data.traits ?? {} : {};
    this.broadcast(room, { t: 'avatar.traits', userId: c.user.id, traits, avatarShape: avatarShapeForTraits(c.user.data.traits) });
  }

  private eject(room: LiveRoom, target: Client, by: string) {
    this.bans.set(`${room.record.id}:${target.user.id}`, Date.now() + 10 * 60 * 1000);
    this.leaveRoom(target);
    this.send(target, { t: 'kicked', by, roomName: room.record.name });
    this.systemChat(room, `${target.user.username} was shown the door.`);
  }
}
