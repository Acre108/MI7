// Live game state: connected players, loaded rooms, presence, movement, chat,
// editing and the social features. Every request is validated here.

import type { WebSocket } from 'ws';
import { randomUUID } from 'node:crypto';
import { ART_DISPLAY, validPixels, workUrl, type ArtRevision, type PixelArt } from '../shared/creative';
import { FURNITURE, MATERIALS } from '../shared/catalogue';
import { filterText } from '../shared/filter';
import { findPath, positionAlong, reachableFloor } from '../shared/pathfinding';
import {
  adjacentBoardTables, blockedTiles, boardTableTile, cells, checkFloor, checkWall, childrenOf, coveredTiles, fixedLocationItem, newUid, onFixture, relocateChildren, seatAt, wallFixtures,
} from '../shared/placement';
import { CHAT_MAX, GUESTBOOK_MAX, KICK_BAN_MINUTES, WALK_SPEED, type Op, type Requests, type RoomSnapshot, type ServerEvent } from '../shared/protocol';
import { PETS, PET_LIMIT } from '../shared/pets';
import { petObstacles, RoomPets } from './pets';
import { DOOR_ROWS, doorFor, doorFrame, doorways, PUBLIC_ADDRESS, isFloorTile, layoutItemCounts, PUBLIC_LAYOUTS, PUBLIC_PLACE, SHAPES } from '../shared/rooms';
import { VILLAGE_INTERIOR_IDS } from '../shared/villageInteriors';
import { SHOP_BY_ID, SHOP_BY_ROOM, SHOP_COUNTER_TILE, shopForStock } from '../shared/shops';
import { groundAt, NO_GROUND, seasonAt, weatherAt, weatherMix, weatherSlotAt, type GroundState, type WeatherOptions } from '../shared/weather';
import { dress, dressError, SNOWMAN, snowmanDone, snowmanInTheWay, type SnowmanSlot, type SnowmanState } from '../shared/snowman';
import { FINISHES, fitsFurniture, validGarmentFinishes } from '../shared/finishes';
import { ownsLook, validLook } from '../shared/avatar';
import { avatarShapeForTraits } from '../shared/quizCombinations';
import { SETTLEMENT, SETTLEMENTS, settleError, type SettlementDef } from '../shared/settlements';
import { homeDesign, houseOfShape, HOUSES, PLOT_GARDENS, shapeForSide } from '../shared/houses';
import { houseAt, placeMap } from '../shared/placeMaps';
import { arrivalDoor, LINK_LABEL, PANEL, type Link } from '../shared/links';
import { CORRIDOR_SHAPE_ID, corridorAddress, corridorIdFor, corridorLayout } from '../shared/corridor';
import { BOARD_GAMES, COMMON_ROOM_SHAPE_ID, commonRoomIdFor, commonRoomLayout, commonRoomPlace, commonRoomShape, gameTableFurniture, LOCAL_SLOTS } from '../shared/commonRoom';
import { ANNEX_KINDS, annexIdFor, annexOf, balconyHome, balconyIdFor, balconyLayout, balconyShape, windowsSeenFrom, type AnnexKind, type SeenWindow } from '../shared/balcony';
import { BACKDROPS, BALCONY_DRESSING_REACH, BAY_WIDTH, floorOf, floorsIn, freeAddress, hasFlats, overlooksCourt, placeBackdrop, sameAddress, STARTER_PLACE, type Address, type BackdropId, type CourtFigure, type CourtView, type NeighbourBalcony } from '../shared/backdrops';
import type { Access, ChatMessage, DirectoryEntry, Occupant, PlacedItem, RoomLayout, RoomRecord, RoomShape, Rot } from '../shared/types';
import { answerQuiz, markPlaySeen, playerQuizResults, previewPersona, quizList, releaseQuiz, seedPlaySeen, settleRewards, startQuiz, stripKeepsakes, submitPersona, sweepQuizzes, type LostKeepsakes } from './activities';
import { ChatLogs } from './chatLog';
import { BoardGameError, chessTables, chessView, GAME_HANDLERS, GAME_OPS, goTables, goView, releasePlayer, reversiTables, sweepSessions, type BoardTables, type GameOp, type Player } from './minigames';
import type { BoardGameId, BoardLocation, RoomBoards, TableAction, TableMatch } from '../shared/boardGame';
import { MINIGAME_BY_ID } from '../shared/minigames';
import { buy, takeItem, addItem, toProfile, giveBack, buyBack } from './economy';
import { limits } from './ratelimit';
import type { Store, UserRow } from './store';
import { defaultLocationFolder, readLocationLayout, writeLocationLayout } from './locationLayouts';
import { WerewolfHall } from './werewolf';
import { werewolfMailFromEnv, type WerewolfMail } from './werewolfMail';
import { PostError } from './post';
import { PIN_LIMIT, PINBOARD, pinNote } from '../shared/post';
import { channelsFor, isPhalla, isWerewolfSetup, minWerewolfPlayers, SLOW_DAY_LENGTHS, viewFor, WEREWOLF_CHANNELS, WerewolfError, type WerewolfGame } from '../shared/werewolf';
import { COURT_ID } from '../shared/rooms';
import { ROOFTOP_ID } from '../shared/rooftop';
import { balconyAt, balconyCentre, CITY_PLACES, dressingCentre, mapBuilding, onBlockMap, sharedSpot } from '../shared/blockMap';

class GameError extends Error {}
const err = (msg: string): never => { throw new GameError(msg); };

interface Client {
  ws: WebSocket;
  user: UserRow;
  roomId: string | null;
  blocked: Set<string>;
  corridorLinks?: string;
  /** Out on a balcony over the Court: the people last sent, so a change goes out once. */
  courtPeople?: string;
  locationDraft?: LiveRoom;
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
  /** Each location's recent chat, sent with the room on arrival (server/chatLog.ts). */
  readonly chatLogs = new ChatLogs();
  /** Hooks run once a second with the live (occupied) rooms. Weather uses it; pets can too. */
  readonly onTick: ((now: number, rooms: Map<string, LiveRoom>) => void)[] = [];
  private ticker: ReturnType<typeof setInterval>;
  private reversi: ReturnType<typeof reversiTables>;
  private go: ReturnType<typeof goTables>;
  private chess: ReturnType<typeof chessTables>;
  /** Werewolf games and the post (server/werewolf.ts). */
  readonly werewolf: WerewolfHall;
  private readonly werewolfMail: WerewolfMail;
  private weatherSince = 0;
  private nextStrike = 0;
  /** The project file is already committed. Retry its SQLite copy while the server is up. */
  private pendingLocationSaves = new Map<string, RoomRecord>();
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

  constructor(private store: Store, private weather: WeatherOptions = { seed: 'pebble-court' },
    private locationFolder = defaultLocationFolder) {
    const changed = (game: BoardGameId) => (roomId: string, winner?: UserRow) => {
      const event = `${game}.changed` as const;
      if (winner) {
        const player = this.clients.get(winner.id);
        if (player) {
          this.send(player, { t: 'profile', profile: toProfile(winner) });
          this.send(player, { t: 'notice', text: `You earned the ${FURNITURE[MINIGAME_BY_ID[game].prize]?.name ?? MINIGAME_BY_ID[game].title} for your first win!`, tone: 'good' });
        }
      }
      const room = this.rooms.get(roomId);
      if (room) {
        this.broadcast(room, { t: event, roomId });
        this.pushBoards(room);
      }
    };
    this.reversi = reversiTables(store, changed('reversi'));
    this.go = goTables(store, changed('go'));
    this.chess = chessTables(store, changed('chess'));
    this.onTick.push(now => { for (const game of BOARD_GAMES) this[game].sweep(now); });
    this.werewolfMail = werewolfMailFromEnv(store);
    this.werewolf = new WerewolfHall(store, {
      changed: game => this.werewolfChanged(game),
      message: (game, channel) => {
        for (const c of this.werewolfAudience(game)) if (channelsFor(game, c.user.id).read.includes(channel)) {
          this.send(c, { t: 'werewolf.message', id: game.id, channel });
        }
      },
      posted: ids => {
        for (const id of ids) {
          const c = this.clients.get(id);
          if (c) this.send(c, { t: 'post', unread: this.werewolf.post.unread(id), arrived: 1 });
        }
      },
      queueMail: (ids, now) => this.werewolfMail.enqueue(ids, now),
      rewarded: (user, reward) => {
        const c = this.clients.get(user.id);
        if (!c) return;
        this.send(c, { t: 'profile', profile: toProfile(user) });
        this.send(c, { t: 'reward', reward });
      },
      user: id => this.clients.get(id)?.user ?? this.store.userById(id),
      presentIn: roomId => new Set([...(this.rooms.get(roomId)?.occupants.keys() ?? [])].filter(id => this.clients.has(id))),
    });
    this.onTick.push(now => this.werewolf.tick(now));
    this.onTick.push(now => { void this.werewolfMail.flush(now).catch(error => console.error('[Werewolf mail queue]', error)); });
    for (const [id, layout] of Object.entries(PUBLIC_LAYOUTS)) this.ensurePublicRoom(id, layout);
    for (const s of SETTLEMENTS) this.ensureCommonRoom(s);
    this.assignAddresses();
    this.onTick.push((now) => this.weatherTick(now));
    this.onTick.push((now) => sweepSessions(now)); // release minigames whose player went quiet
    this.onTick.push(sweepQuizzes);
    this.onTick.push((now) => this.snowmanTick(now));
    this.onTick.push(() => {
      for (const [id, record] of this.pendingLocationSaves) {
        try {
          this.store.saveRoom(this.rooms.get(id)?.record ?? record);
          this.pendingLocationSaves.delete(id);
        } catch {
          // The project file still holds the published layout. Try again on the next tick.
        }
      }
    });
    this.onTick.push(() => {
      const homeAt = this.corridorHomes();
      for (const c of this.clients.values()) {
        const room = c.roomId ? this.rooms.get(c.roomId) : undefined;
        if (room?.record.kind !== 'corridor') continue;
        const links = this.linksFor(c, room, homeAt);
        const key = JSON.stringify(links);
        if (c.corridorLinks === key) continue;
        c.corridorLinks = key;
        this.send(c, { t: 'room.links', roomId: room.record.id, links });
      }
    });
    // Out on a balcony over the Court, you see who's down there as they come and go.
    this.onTick.push(() => {
      let people: CourtFigure[] | null = null;
      for (const c of this.clients.values()) {
        const room = c.roomId ? this.rooms.get(c.roomId) : undefined;
        if (!room || !this.overCourt(room.record)) continue;
        people ??= this.courtPeople();
        const seen = people.filter((p) => !c.blocked.has(p.id));
        const key = JSON.stringify(seen);
        if (c.courtPeople === key) continue;
        c.courtPeople = key;
        this.send(c, { t: 'court.people', roomId: room.record.id, people: seen });
      }
    });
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
    let chatSwept = 0;
    this.onTick.push((now) => { if (now - chatSwept >= 60_000) { chatSwept = now; this.chatLogs.sweep(now); } });
  }

  stop() { clearInterval(this.ticker); }

  /** Every place's Common Room, the social space its residents share (shared/commonRoom.ts). */
  private ensureCommonRoom(place: SettlementDef) {
    const id = commonRoomIdFor(place.id);
    const saved = this.store.room(id);
    const designed = readLocationLayout(this.locationFolder, id, commonRoomShape);
    if (saved) {
      if (designed === null) return;
      if (designed) {
        this.store.saveRoom({ ...saved, layout: { ...designed, pets: saved.layout.pets } });
        return;
      }
      const retired = new Set(['cr-brass-lantern-6-3', 'cr-reversi-board-6-3', 'cr-go-board-6-6', 'cr-stump-table-6-3', 'cr-stump-table-6-6']);
      const items = saved.layout.items.filter(item => !retired.has(item.uid));
      let changed = items.length !== saved.layout.items.length;
      saved.layout.items = items;
      for (const item of gameTableFurniture()) {
        if (saved.layout.items.some(existing => existing.uid === item.uid)) continue;
        if (!checkFloor(commonRoomShape, saved.layout, item).ok) continue;
        saved.layout.items.push(item);
        changed = true;
      }
      // Rooms made before each place had its own touches trade the shared pieces for the
      // place's, once, and take its floor and walls if they still had the shared ones.
      const fresh = commonRoomLayout(place);
      const freshUids = new Set([...fresh.items, ...fresh.wallItems].map(item => item.uid));
      const stale = new Set(LOCAL_SLOTS.filter(uid => !freshUids.has(uid)
        && [...saved.layout.items, ...saved.layout.wallItems].some(item => item.uid === uid)));
      if (stale.size) {
        saved.layout.items = saved.layout.items.filter(item => !stale.has(item.uid));
        saved.layout.wallItems = saved.layout.wallItems.filter(item => !stale.has(item.uid));
        for (const item of fresh.items) {
          if (saved.layout.items.some(existing => existing.uid === item.uid)) continue;
          if (checkFloor(commonRoomShape, saved.layout, item).ok) saved.layout.items.push(item);
        }
        for (const item of fresh.wallItems) {
          if (saved.layout.wallItems.some(existing => existing.uid === item.uid)) continue;
          if (checkWall(commonRoomShape, saved.layout, item).ok) saved.layout.wallItems.push(item);
        }
        if (saved.layout.floor === 'oak-planks') saved.layout.floor = fresh.floor;
        if (saved.layout.wall === 'buttermilk-plaster') saved.layout.wall = fresh.wall;
        changed = true;
      }
      if (changed) this.store.saveRoom(saved);
      return;
    }
    this.store.saveRoom({
      id, kind: 'public', ownerId: null, ownerName: 'Everyone', name: `${place.name} Common Room`,
      shape: COMMON_ROOM_SHAPE_ID, access: 'open', layout: designed ?? commonRoomLayout(place), createdAt: Date.now(),
      address: { place: place.id, building: 0, bay: 0 },
    });
  }

  private ensurePublicRoom(id: string, layout: () => RoomRecord['layout']) {
    // Nobody owns a shared place, so its layout and address come from the code each start:
    // a redesign reaches every server.
    const was = this.store.room(id);
    const override = readLocationLayout(this.locationFolder, id, SHAPES[id]);
    const designed = override === null ? was?.layout ?? layout() : override ?? layout();
    if (was) {
      const fresh = { ...was, layout: { ...designed, pets: was.layout.pets }, ...(PUBLIC_ADDRESS[id] ? { address: PUBLIC_ADDRESS[id] } : {}) };
      if (JSON.stringify(fresh) !== JSON.stringify(was)) this.store.saveRoom(fresh);
      return;
    }
    this.store.saveRoom({
      id, kind: 'public', ownerId: null, ownerName: 'Everyone', name: SHAPES[id].name,
      shape: id, access: 'open', layout: designed, createdAt: Date.now(),
      ...(PUBLIC_ADDRESS[id] ? { address: PUBLIC_ADDRESS[id] } : {}),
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
      this.leaveRoom(old, true);
      releasePlayer(user.id);
      releaseQuiz(user.id);
      old.ws.close(4000, 'Signed in elsewhere');
    }
    const c: Client = { ws, user, roomId: null, blocked: new Set(this.store.blocked(user.id)) };
    // Make sure the player has every reward their results earn, including ones added since they
    // last played, and nothing from a result they no longer hold.
    const data = structuredClone(user.data);
    const { reward, lost } = settleRewards(data);
    const lostAny = lost.items.length + lost.garments.length + lost.finishes.length > 0;
    const earnedAny = [reward.items, reward.materials, reward.garments, reward.finishes, reward.bonusItems].some(list => list?.length);
    // Windows the player bought when they were furniture are bought back.
    const boughtBack = buyBack(data);
    try {
      if (seedPlaySeen(data) || earnedAny || lostAny || boughtBack) this.saveQuizRewards(c, data, lost);
    } catch (error) {
      console.error('Could not save quiz rewards at sign-in', error);
      ws.close(1011, 'Could not save player data');
      return;
    }
    this.clients.set(user.id, c);
    this.send(c, { t: 'welcome', profile: toProfile(user), blocked: [...c.blocked], serverTime: Date.now() });
    const unread = this.werewolf.post.unread(user.id);
    this.send(c, { t: 'post', unread });
    if (unread) this.send(c, { t: 'notice', text: unread === 1 ? 'A letter is waiting for you. Open your post from the envelope.' : `${unread} letters are waiting for you. Open your post from the envelope.`, tone: 'info' });
    if (boughtBack) this.send(c, { t: 'notice', text: `Windows are part of the building now. The ones you had were bought back for ${boughtBack} pebbles.`, tone: 'good' });

    ws.on('message', async (raw) => {
      let id = 0;
      try {
        const msg = JSON.parse(String(raw));
        id = Number(msg.id) || 0;
        if (this.clients.get(user.id) !== c) err('Signed in elsewhere');
        if (!limits.any.take(`any:${user.id}`)) err('Slow down a little');
        const op = String(msg.op);
        // Own properties only, so names like "constructor" can't reach inherited functions.
        if (!Object.hasOwn(this.handlers, op)) err('Unknown request');
        const handler = (this.handlers as Record<string, Handler<any>>)[op];
        const data = await handler(c, msg.p ?? {});
        ws.send(JSON.stringify({ t: 'res', id, ok: true, data }));
      } catch (e) {
        const expected = e instanceof GameError || e instanceof BoardGameError || e instanceof WerewolfError || e instanceof PostError;
        if (!expected) console.error('[game]', e);
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ t: 'res', id, ok: false, error: expected ? e.message : 'Something went wrong' }));
      }
    });
    ws.on('close', () => {
      if (this.clients.get(user.id) !== c) return;
      releasePlayer(user.id); // games in progress are abandoned, unpaid
      releaseQuiz(user.id);
      this.leaveRoom(c, true);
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
        const player: Player = {
          userId: c.user.id,
          data: c.user.data,
          save: (data = c.user.data) => {
            this.store.saveUserData(c.user.id, data);
            c.user.data = data;
            this.send(c, { t: 'profile', profile: toProfile(c.user) });
          },
        };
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
    if (!this.supportsRoom(id)) return null;
    let room = this.rooms.get(id);
    if (room) return room;
    const record = this.pendingLocationSaves.get(id) ?? this.store.room(id) ?? this.newAnnex(id) ?? this.newCorridor(id);
    if (!record) return null;
    this.settleAddress(record);
    this.settleGarden(record);
    const shape = SHAPES[record.shape];
    if (!shape) return null;
    this.fitLayout(record, shape);
    if (record.kind === 'apartment' && record.ownerId && this.store.creative.brass(record.ownerId)) record.layout.standBrass = true;
    this.retireBalcony(record);
    room = { record, shape, occupants: new Map(), pets: new RoomPets() };
    room.pets.update(shape, record.layout, Date.now(), true, () => {});
    this.rooms.set(id, room);
    return room;
  }

  private supportsRoom(id: string): boolean {
    const annex = annexOf(id);
    if (!annex) return true;
    const home = this.rooms.get(annex.home)?.record ?? this.store.room(annex.home);
    return !!home && home.kind === 'apartment' && !!this.annexShape(home, annex.kind);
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

  /** Share address and room reads for one corridor refresh. Access is still checked per visitor. */
  private corridorHomes() {
    const places = new Map<string, Map<string, string>>();
    const homes = new Map<string, RoomRecord | null>();
    const key = (a: Address) => `${a.building}:${floorOf(a)}:${a.side ?? 'street'}:${a.bay}`;
    return (address: Address): RoomRecord | null => {
      let index = places.get(address.place);
      if (!index) {
        index = new Map();
        for (const { id, address: homeAddress } of this.store.addressesIn(address.place)) {
          const slot = key(homeAddress);
          if (!index.has(slot)) index.set(slot, id);
        }
        places.set(address.place, index);
      }
      const id = index.get(key(address));
      if (!id) return null;
      if (!homes.has(id)) homes.set(id, this.rooms.get(id)?.record ?? this.store.room(id));
      return homes.get(id) ?? null;
    };
  }

  /** May this player go into a home? The same rules as accessError, short of loading it. */
  private homeOpenTo(c: Client, r: RoomRecord): boolean {
    return this.visitError(c, r) === null;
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

  /** A garden made before its place was mapped, or before its house moved, takes the shape of its
   *  plot. Anything that no longer fits goes back to its owner (fitLayout). */
  private settleGarden(record: RoomRecord) {
    const annex = annexOf(record.id);
    if (annex?.kind !== 'garden') return;
    const home = this.rooms.get(annex.home)?.record ?? this.store.room(annex.home);
    const shape = home && this.annexShape(home, 'garden');
    if (!shape || shape.id === record.shape) return;
    record.shape = shape.id;
    this.store.saveRoom(record);
  }

  /** The shape of a home's balcony, garden or upstairs, or null if it has none: a house has a
   *  garden and an upstairs, a flat a balcony, a terraced house a balcony off its upstairs. */
  private annexShape(home: RoomRecord, kind: AnnexKind): RoomShape | null {
    const house = houseOfShape(home.shape);
    if (kind === 'garden') {
      // On a place's map, a garden fills its house's plot (shared/placeMaps.ts).
      const map = house?.garden && home.address ? placeMap(home.address.place) : null;
      const plot = map ? houseAt(map, home.address!) : null;
      return plot ? PLOT_GARDENS[plot.size] : house?.garden ?? null;
    }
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

  // ------------------------------------------------------------ werewolf
  private werewolfGame(id: unknown): WerewolfGame {
    return this.werewolf.get(String(id)) ?? err('That game has been cleared away');
  }

  private werewolfAction(c: Client, id: string, revision: number | undefined, apply: (game: WerewolfGame) => void) {
    const game = this.werewolfGame(id);
    if (revision !== undefined && revision !== game.revision) return { ...viewFor(game, c.user.id), stale: true as const };
    apply(game);
    return viewFor(game, c.user.id);
  }

  /** Who hears that a game changed: its players wherever they are, and everyone in its room. */
  private werewolfAudience(game: WerewolfGame): Client[] {
    const ids = new Set(game.players.map(p => p.id));
    for (const id of this.rooms.get(game.roomId)?.occupants.keys() ?? []) ids.add(id);
    return [...ids].map(id => this.clients.get(id)).filter((c): c is Client => !!c);
  }

  private werewolfChanged(game: WerewolfGame) {
    for (const c of this.werewolfAudience(game)) this.send(c, { t: 'werewolf.changed', id: game.id, roomId: game.roomId, revision: game.revision });
  }

  /** Games are hosted in your own home, or a shared room made for gathering. */
  private werewolfHostError(c: Client, room: LiveRoom): string | null {
    const r = room.record;
    if (r.ownerId === c.user.id) return null;
    if (r.kind === 'public' && (r.shape === COMMON_ROOM_SHAPE_ID || r.id === COURT_ID || r.id === ROOFTOP_ID)) return null;
    return r.ownerId ? 'Only the owner can host a game here. Try your own home, or a Common Room.' : 'Host Werewolf in your home, a Common Room, the Court or the Roof Terrace.';
  }

  private currentRoom(c: Client): LiveRoom {
    const room = c.roomId ? this.rooms.get(c.roomId) : null;
    if (!room) err('Step into a room first');
    return room!;
  }

  private ownRoom(c: Client): LiveRoom {
    const room = this.currentRoom(c);
    if (room.record.ownerId !== c.user.id) err('Only the owner can decorate');
    return room;
  }

  private locationEditor(c: Client) {
    return c.user.username.toLowerCase() === 'acre';
  }

  private locationEditable(record: RoomRecord) {
    return record.kind === 'public' && !record.ownerId &&
      (Object.hasOwn(PUBLIC_LAYOUTS, record.id) || commonRoomIdFor(record.address?.place ?? '') === record.id);
  }

  private editRoom(c: Client) {
    return c.locationDraft?.record.id === c.roomId && this.locationEditor(c) ? c.locationDraft : this.ownRoom(c);
  }

  private saveEdit(c: Client, room: LiveRoom) {
    if (room !== c.locationDraft) { this.saveLayout(room); return; }
    this.send(c, { t: 'room.layout', roomId: room.record.id, layout: room.record.layout, pets: [...room.pets.motions.values()] });
    const occupant = room.occupants.get(c.user.id)!;
    const position = positionAlong(occupant.from, occupant.path, WALK_SPEED, Date.now() - occupant.start);
    const goal = occupant.path.at(-1) ?? occupant.from;
    const seat = occupant.state === 'sit' ? seatAt(room.record.layout, ...goal) : null;
    const blocked = this.blocked(room);
    const changedSeat = occupant.state === 'sit' && (!seat || seat.y !== occupant.sit?.y || seat.facing !== occupant.sit?.facing);
    const at = position.tile.join(',');
    const next = position.done ? occupant.path.length : occupant.path.findIndex(tile => tile.join(',') === position.next?.join(','));
    const blockedRoute = occupant.path.slice(next).some(tile => blocked.has(tile.join(',')) && !(tile === goal && seat));
    // A piece can be moved onto a preview route, or moved out from under the editor.
    if (changedSeat || blockedRoute || (blocked.has(at) && (!position.done || !seat))) {
      occupant.from = blocked.has(at) ? [room.shape.door.x, room.shape.door.z] : position.tile;
      occupant.path = [];
      occupant.state = 'stand';
      occupant.sit = undefined;
      this.send(c, { t: 'avatar.position', occupant: this.occupantView(room, occupant) });
    }
  }

  private saveFurnitureTransfer(c: Client, room: LiveRoom, layout: RoomLayout, pieces: readonly { def: string }[], pickup: boolean) {
    const record = { ...room.record, layout };
    if (room === c.locationDraft) {
      room.record = record;
      this.saveEdit(c, room);
      return;
    }
    const data = structuredClone(c.user.data);
    for (const { def } of pieces) {
      if (pickup) addItem(data, def);
      else takeItem(data, def);
    }
    this.store.saveUserWithRoom(c.user.id, data, record);
    c.user.data = data;
    room.record = record;
    this.send(c, { t: 'profile', profile: toProfile(c.user) });
    this.saveLayout(room, true);
  }

  private checkLocationRoutes(room: LiveRoom, layout: RoomLayout) {
    const blocked = blockedTiles(room.shape, layout);
    const { x, z } = room.shape.door;
    const start: [number, number] = [x, z];
    const reachable = reachableFloor(room.shape, blocked, start);
    const targets = doorways(room.shape).map((door): [number, number] => [door.x, door.z]);
    if (SHOP_BY_ROOM.has(room.record.id)) targets.push([SHOP_COUNTER_TILE.x, SHOP_COUNTER_TILE.z + 1]);
    if (targets.some(tile => !reachable.has(tile.join(',')))) err('Keep a clear route between the doors and the shop counter');
    for (let z = 0; z < room.shape.depth; z++) for (let x = 0; x < room.shape.width; x++) {
      const key = `${x},${z}`;
      if (isFloorTile(room.shape, x, z) && !blocked.has(key) && !reachable.has(key)) {
        err(`Keep a clear route to tile (${x}, ${z}) before saving.`);
      }
    }
    const before = blockedTiles(room.shape, room.record.layout);
    for (const occupant of room.occupants.values()) {
      const tile = this.tileNow(occupant).join(',');
      if (blocked.has(tile) && !before.has(tile)) err('Someone is standing where a new piece goes');
    }
  }

  private creativeRoom(c: Client, id: string, ownerOnly = false) {
    const room = this.currentRoom(c);
    if (room.record.id !== id || !room.record.ownerId) return err('Visit the home first');
    const owner = room.record.ownerId;
    if (ownerOnly && owner !== c.user.id) return err('Only the resident can change this');
    const reason = this.visitError(c, room.record);
    if (reason || c.blocked.has(owner)) return err(reason ?? 'This home is unavailable');
    return { room, owner };
  }

  private moderator(c: Client) {
    return (process.env.CREATIVE_MODERATORS ?? '').split(',').map(id => id.trim()).includes(c.user.id);
  }

  private workRoom(c: Client, id: string, ownerOnly = false) {
    const view = this.creativeRoom(c, id, ownerOnly);
    if (view.room.record.kind !== 'apartment') return err('The work stand is in the main home');
    return view;
  }

  private readStand(c: Client, room: LiveRoom, owner: string) {
    return this.store.creative.stand(c.user.id, owner, room.record.ownerName, this.moderator(c));
  }

  private workChanged(room: LiveRoom) {
    this.broadcast(room, { t: 'work.changed', roomId: room.record.id });
  }

  private publishableArt(owner: string, ref: ArtRevision | undefined, def?: string) {
    const art = ref && typeof ref.id === 'string' ? this.store.creative.design(owner, ref.id) : undefined;
    if (!art || art.revision !== ref?.revision || (def && ART_DISPLAY[art.kind] !== def)) return err('Choose a saved design that fits this display');
    if (this.store.creative.removed(owner, art)) return err('A moderator removed this design, so it can’t go on display');
    return art;
  }

  private creativeWrite(c: Client) {
    if (!limits.edit.take(`creative:${c.user.id}`)) err('Slow down');
  }

  private reportCreative(c: Client, room: LiveRoom, owner: string, reason: string, revision: string, evidence: unknown) {
    if (c.user.id === owner) return err('This is your own work');
    if (!limits.social.take(`creative-report:${c.user.id}`)) return err('Try again in a moment');
    this.store.report({ reporterId: c.user.id, targetId: owner, roomId: room.record.id,
      reason, messageId: revision, text: JSON.stringify(evidence) });
    return { ok: true as const };
  }

  /** Delete a design (no `removed`), or take down a moderated revision of it (`removed`), clearing it from every display. */
  private clearArt(owner: string, id: string, removed?: PixelArt) {
    const matches = (art: { id: string; revision: string }) => art.id === id && (!removed || art.revision === removed.revision);
    const changed: RoomRecord[] = [];
    this.store.creative.transaction(() => {
      if (!removed) this.store.creative.deleteDesign(owner, id);
      else this.store.creative.removeRevision(owner, removed);
      const featured = this.store.creative.cards(owner).find(card => card.id === 'art');
      if (featured?.id === 'art' && matches(featured.art)) this.store.creative.setCard(owner, 'art', null);
      for (const record of this.store.allRooms()) {
        if (record.ownerId !== owner) continue;
        const displays = [...record.layout.items, ...record.layout.wallItems].filter(item => item.art && matches(item.art));
        if (!displays.length) continue;
        for (const item of displays) delete item.art;
        this.store.saveRoom(record);
        changed.push(record);
      }
    });
    for (const record of changed) {
      const live = this.rooms.get(record.id);
      if (live) {
        live.record.layout = record.layout;
        this.saveLayout(live, true);
      }
    }
    const home = this.store.userById(owner)?.data.apartmentId;
    const liveHome = home && this.rooms.get(home);
    if (liveHome) this.workChanged(liveHome);
  }

  private accessError(c: Client, room: LiveRoom): string | null {
    const reason = this.visitError(c, room.record);
    if (reason) return reason;
    if (room.record.ownerId !== c.user.id && !room.occupants.has(c.user.id) && room.occupants.size >= room.shape.capacity) return 'That room is full';
    return null;
  }

  private visitError(c: Client, record: RoomRecord, blockedBy?: Set<string>, friends?: Set<string>): string | null {
    const r = this.gateRecord(record);
    if (r.ownerId === c.user.id) return null;
    if (r.ownerId && (c.blocked.has(r.ownerId) || (blockedBy ? blockedBy.has(r.ownerId) : this.store.blocked(r.ownerId).includes(c.user.id)))) {
      return 'You can’t visit this home';
    }
    // Being asked to leave a home or its balcony keeps you out of both for a while.
    const ban = this.bans.get(`${r.id}:${c.user.id}`) ?? 0;
    if (ban > Date.now()) return 'You were asked to leave. Try again a bit later.';
    if (r.access === 'locked') return `${r.ownerName}’s home is locked`;
    if (r.access === 'friends' && (!r.ownerId || !(friends ? friends.has(r.ownerId) : this.store.areFriends(r.ownerId, c.user.id)))) return `${r.ownerName}’s home is friends only`;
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

  private boardChair(o: LiveOccupant | undefined, settled = true) {
    if (o?.state !== 'sit' || !o.sit) return null;
    if (settled && !positionAlong(o.from, o.path, WALK_SPEED, Date.now() - o.start).done) return null;
    return o.path.at(-1) ?? o.from;
  }

  /** Any game's tables, typed for what they share. */
  private tables(game: BoardGameId) {
    return this[game] as unknown as BoardTables<TableMatch<unknown>, { kind: string; id: string; revision: number }>;
  }

  private boardMatches(roomId: string) {
    return BOARD_GAMES.flatMap(game => this.tables(game).inRoom(roomId).map(match => ({ game, match })));
  }

  /** A table action for `game`, refused while the table holds another game, or the player has a seat at one. */
  private boardAction(game: BoardGameId, c: Client, location: BoardLocation, action: unknown) {
    const { room, table } = this.boardLocation(c, location);
    if (!action || typeof action !== 'object') err(`Choose a ${MINIGAME_BY_ID[game].title} action`);
    const { chair, tile } = this.requireBoardChair(room, table, c.user.id);
    const others = BOARD_GAMES.filter(other => other !== game);
    for (const other of others) {
      const match = this.tables(other).get(location);
      if (match && match.phase !== 'finished') err(`This table is playing ${MINIGAME_BY_ID[other].title}`);
    }
    const match = this.tables(game).act(location, c.user, action as TableAction, chair, tile,
      (id, at) => this.boardOpponentPresent(room, table, id, at),
      id => this.clients.get(id)?.user ?? this.store.userById(id), id => others.some(other => this.tables(other).hasSeat(id)));
    if (match && match.phase !== 'finished') for (const other of others) this.tables(other).clearFinished(location);
    return match;
  }

  private roomBoards(room: LiveRoom): RoomBoards {
    const boards = new Map<string, RoomBoards[number]>();
    for (const { game, match } of this.boardMatches(room.record.id)) {
      if (!room.record.layout.items.some(item => item.uid === match.tableId)) continue;
      if (match.phase === 'finished' && (boards.has(match.tableId) || !match.seats.some(seat =>
        this.boardChair(room.occupants.get(seat.id), false)?.toString() === seat.chair.toString()))) continue;
      boards.set(match.tableId, {
        game, tableId: match.tableId, board: match.board as RoomBoards[number]['board'], tile: match.tile, phase: match.phase,
        chairs: match.seats.map(seat => seat.chair),
      });
    }
    return [...boards.values()];
  }

  private pushBoards(room: LiveRoom) {
    this.broadcast(room, { t: 'boardGames', roomId: room.record.id, boards: this.roomBoards(room) });
  }

  private leaveBoardChair(room: LiveRoom, userId: string, chair: [number, number] | null, next?: [number, number] | null) {
    if (!chair || chair.toString() === next?.toString()) return;
    this.departBoardGames(room, userId, false);
  }

  private departBoardGames(room: LiveRoom, userId: string, disconnected: boolean) {
    const matches = this.boardMatches(room.record.id).filter(({ match }) => match.seats.some(seat => seat.id === userId));
    for (const { game, match } of matches) this.tables(game).depart(match, userId, disconnected);
    if (matches.length) this.pushBoards(room);
  }

  private boardLocation(c: Client, location: BoardLocation) {
    const room = location.roomId === c.roomId && this.rooms.get(location.roomId);
    const table = room && room.record.layout.items.find(item => item.uid === location.tableId && FURNITURE[item.def]?.table);
    if (!room || !table) return err('That table is unavailable');
    return { room, table };
  }

  private requireBoardChair(room: LiveRoom, table: PlacedItem, userId: string) {
    const chair = this.boardChair(room.occupants.get(userId));
    const tile = chair && boardTableTile(room.shape, room.record.layout, table, chair);
    if (!chair || !tile) return err('Sit next to this table first');
    return { chair, tile };
  }

  private boardOpponentPresent(room: LiveRoom, table: PlacedItem, userId: string, expected: [number, number]) {
    const chair = this.boardChair(room.occupants.get(userId));
    return !!chair && chair.toString() === expected.toString() && !!boardTableTile(room.shape, room.record.layout, table, chair);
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

  private leaveRoom(c: Client, disconnected = false) {
    c.locationDraft = undefined;
    if (!c.roomId) return;
    const room = this.rooms.get(c.roomId);
    c.roomId = null;
    if (!room) return;
    room.occupants.delete(c.user.id);
    this.departBoardGames(room, c.user.id, disconnected);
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
    c.corridorLinks = r.record.kind === 'corridor' ? JSON.stringify(links) : undefined;
    const door = arrivalDoor(links, cameFrom, r.shape.door);
    const occ: LiveOccupant = { userId: c.user.id, from: [door.x, door.z], path: [], start: Date.now(), facing: 0, state: 'stand' };
    // Step one tile in from the door so arrivals don't stack in the doorway.
    const f = doorFrame(r.shape, door);
    const inward: [number, number] = [door.x + f.nx, door.z + f.nz];
    const blocked = this.blocked(r);
    const reserved = new Set<string>();
    for (const other of r.occupants.values()) {
      if (other.userId === c.user.id) continue;
      const position = positionAlong(other.from, other.path, WALK_SPEED, Date.now() - other.start);
      reserved.add(position.tile.join(','));
      if (position.next) reserved.add(position.next.join(','));
      reserved.add((other.path.at(-1) ?? other.from).join(','));
    }
    let step = reserved.has(inward.join(',')) ? null : findPath(r.shape, blocked, occ.from, inward);
    if (!step?.length) {
      const free = [...reachableFloor(r.shape, blocked, occ.from)].find(([tile]) => tile !== occ.from.join(',') && !reserved.has(tile));
      if (free) step = findPath(r.shape, blocked, occ.from, free[1]);
    }
    if (step) occ.path = step;
    r.occupants.set(c.user.id, occ);
    c.roomId = r.record.id;
    for (const { game, match } of this.boardMatches(roomId)) {
      if (match.phase === 'playing') {
        const tile = match.seats.find(seat => seat.id === c.user.id)?.chair;
        if (!tile) continue;
        this.tables(game).sweep(Date.now());
        if (this.tables(game).get(match)?.phase !== 'playing') continue;
        const seat = seatAt(r.record.layout, ...tile);
        const table = r.record.layout.items.find(item => item.uid === match.tableId);
        if (!seat || !table || !boardTableTile(r.shape, r.record.layout, table, tile)) {
          this.tables(game).depart(match, c.user.id, false);
          continue;
        }
        Object.assign(occ, { from: tile, path: [], state: 'sit', facing: seat.facing, sit: { y: seat.y, facing: seat.facing } });
        this.tables(game).arrive(match, c.user.id);
      }
    }
    this.broadcast(r, { t: 'presence.join', occupant: this.occupantView(r, occ) }, (o) => o !== c);
    const visible = [...r.occupants.values()].map((o) => this.occupantView(r, o));
    const overCourt = this.overCourt(r.record);
    const court = overCourt ? this.courtView() : undefined;
    if (court) {
      court.people = court.people.filter((p) => !c.blocked.has(p.id));
      c.courtPeople = JSON.stringify(court.people);
    }
    return { room: r.record, pets: [...r.pets.motions.values()], occupants: visible, you: c.user.id, serverTime: Date.now(), weather: weatherAt(Date.now(), this.weather), snowman: this.snowmen.get(r.record.id) ?? null, windows: this.balconyWindows(r.record.id), links, werewolf: this.werewolf.inRoom(r.record.id)?.id ?? null,
      boardGames: this.roomBoards(r),
      chat: this.chatFor(c, r.record.id),
      ...this.neighbourBalconies(c, r, overCourt),
      ...(court ? { court } : {}) };
  }

  /** Does this room look down into the Court: a back flat's balcony in one of its wings, or the
   *  Roof Terrace on top of its south wing? */
  private overCourt(record: RoomRecord): boolean {
    return record.id === ROOFTOP_ID || (annexOf(record.id)?.kind === 'balcony' && overlooksCourt(record.address));
  }

  /** The lived-in neighbours a room sees, each as its owner has set it out (none yet if they
   *  haven't). A balcony nobody lives on isn't sent, so it gets seeded dressing; nor is your own,
   *  which is the room itself, nor anyone's you've blocked or who's blocked you.
   *  - On the city's block map (Pebble Court and Port Schelling): the balconies near enough to
   *    show their pieces (`BALCONY_DRESSING_REACH`), in either place, by their building on the map;
   *    and from the Court or over it, every one round the Court.
   *  - In a place drawn from a row: a balcony's or garden's neighbours along its row, on the same
   *    side and floor, near enough. Mapped places aren't done yet. */
  private neighbourBalconies(c: Client, r: LiveRoom, overCourt: boolean): { neighbours?: NeighbourBalcony[] } {
    const from = r.record, annex = annexOf(from.id), here = from.address;
    if (!here) return {};
    let blockedBy: Set<string> | undefined;
    const out: NeighbourBalcony[] = [];
    const lived = (test: (address: Address) => boolean, kind: 'balcony' | 'garden', places = [here.place], building = (a: Address) => a.building) => {
      for (const place of places) for (const { id, address, ownerId } of this.store.addressesIn(place)) {
        if (sameAddress(address, here) || id === annex?.home || !test(address)) continue;
        if (ownerId && ownerId !== c.user.id && (c.blocked.has(ownerId) || (blockedBy ??= new Set(this.store.blockedBy(c.user.id))).has(ownerId))) continue;
        const roomId = annexIdFor(id, kind);
        const room = this.rooms.get(roomId)?.record ?? this.store.room(roomId);
        out.push({ building: building(address), side: address.side ?? 'street', bay: address.bay, floor: floorOf(address), items: room?.layout.items.slice(0, 40) ?? [] });
      }
      return { neighbours: out };
    };
    const spot = annex?.kind === 'balcony' ? balconyAt(here) : sharedSpot(from.id);
    if (spot) {
      const court = overCourt || !!(r.shape.backdrop && BACKDROPS[r.shape.backdrop as BackdropId]?.enclosed);
      const [cx, cz] = dressingCentre(spot, r.shape.width);
      return lived((address) => {
        const at = balconyAt(address);
        if (!at) return false;
        const [bx, bz] = balconyCentre(at, balconyShape.width, balconyShape.depth);
        return (court && overlooksCourt(address)) || Math.hypot(bx - cx, bz - cz) <= BALCONY_DRESSING_REACH + 2;
      }, 'balcony', [...CITY_PLACES], (a) => mapBuilding(a)!); // one city: either place, by its building on the map
    }
    if ((annex?.kind !== 'balcony' && annex?.kind !== 'garden') || onBlockMap(here) || placeMap(here.place)) return {};
    // Along the row, a bay at a time: side streets only add to the gap, so this never leaves out
    // one the renderer would draw near enough.
    const bays = placeBackdrop(here.place).baysPerBuilding, along = (a: Address) => a.building * bays + a.bay;
    return lived((address) => (address.side ?? 'street') === (here.side ?? 'street') && floorOf(address) === floorOf(here)
      && Math.abs(along(address) - along(here)) * BAY_WIDTH <= BALCONY_DRESSING_REACH + BAY_WIDTH, annex.kind);
  }

  /** The Court as a balcony above it sees it: its pieces, and who's in it. */
  private courtView(): CourtView | undefined {
    const court = this.rooms.get(COURT_ID)?.record ?? this.store.room(COURT_ID);
    if (!court) return undefined;
    return { items: court.layout.items, people: this.courtPeople() };
  }

  /** Who's in the Court now: the tile each stands on (or is stepping onto), facing which way. */
  private courtPeople(): CourtFigure[] {
    const room = this.rooms.get(COURT_ID);
    if (!room) return [];
    const out: CourtFigure[] = [];
    for (const o of room.occupants.values()) {
      const u = this.clients.get(o.userId)?.user;
      if (!u) continue;
      const [x, z] = this.tileNow(o);
      out.push({ id: o.userId, avatar: u.data.avatar, shape: avatarShapeForTraits(u.data.traits), x, z, facing: o.facing,
        ...(o.state === 'sit' && o.sit ? { sitY: o.sit.y } : {}) });
    }
    return out;
  }

  /** Where this room's doors lead, for this player (shared/links.ts). */
  private linksFor(c: Client, r: LiveRoom, homeAt?: ReturnType<Game['corridorHomes']>): Link[] {
    const out: Link[] = [];
    const home = r.record.kind === 'apartment' ? r.record.id : annexOf(r.record.id)?.home ?? null;
    for (const door of doorways(r.shape)) {
      const kind = door.to ?? (r.record.kind === 'apartment' ? 'out' : null);
      if (!kind) continue;
      const link = (to: string, label = LINK_LABEL[kind], locked = false) => out.push({ door, to, kind, label, ...(locked ? { locked } : {}) });
      if (kind === 'out' || kind === 'lift') link(PANEL, door.threshold ? 'Leave street' : LINK_LABEL[kind]);
      else if ((kind === 'building' || kind === 'street') && door.target) {
        const target = SHAPES[door.target];
        if (target) link(target.id, kind === 'building' ? target.name : `Back to ${target.name}`);
      }
      else if ((kind === 'upstairs' || kind === 'downstairs') && door.target && SHAPES[door.target]) link(door.target);
      else if (kind === 'balcony' && home) link(balconyIdFor(home));
      else if ((kind === 'garden' || kind === 'upstairs') && home) link(annexIdFor(home, kind));
      else if (kind === 'downstairs' && home) link(home);
      else if (kind === 'home' && home) link(this.balconyDoorRoom(r.record, home));
      else if (kind === 'corridor' && r.record.address) link(corridorIdFor(r.record.address));
      else if (kind === 'flat' && door.flat && r.record.address) {
        // A corridor's door opens into whoever lives in that bay, on their terms. An empty
        // flat's door stays shut.
        const at = r.record.address;
        homeAt ??= this.corridorHomes();
        const flat = homeAt({ place: at.place, building: at.building, bay: door.flat.bay, floor: floorOf(at), side: door.flat.side });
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
    for (const { game, match } of this.boardMatches(room.record.id)) {
      if (match.phase === 'finished') continue;
      const table = room.record.layout.items.find(item => item.uid === match.tableId);
      if (table && cells(FURNITURE[table.def], table.x, table.z, table.rot).some(tile => tile.toString() === match.tile.toString())
        && match.seats.every(({ chair }) => seatAt(room.record.layout, ...chair) && boardTableTile(room.shape, room.record.layout, table, chair))) continue;
      for (const seat of match.seats) this.tables(game).depart(match, seat.id, false);
    }
    this.pushBoards(room);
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

  /** Commit the result, rewards, returned decorations and affected rooms together. */
  private saveQuizRewards(c: Client, data: Client['user']['data'], lost: LostKeepsakes) {
    const rooms: RoomRecord[] = [];
    if (lost.items.length || lost.finishes.length) {
      for (const id of [data.apartmentId, ...ANNEX_KINDS.map(kind => annexIdFor(data.apartmentId, kind))]) {
        const record = this.rooms.get(id)?.record ?? this.store.room(id);
        if (!record) continue;
        const layout = structuredClone(record.layout);
        const { returned, changed } = stripKeepsakes(layout, lost);
        if (!changed) continue;
        for (const def of returned) addItem(data, def);
        rooms.push({ ...record, layout });
      }
    }
    if (rooms.length) this.store.saveHomeChange(c.user.id, data, rooms, []);
    else this.store.saveUserData(c.user.id, data);
    c.user.data = data;
    for (const record of rooms) {
      const live = this.rooms.get(record.id);
      if (!live) continue;
      live.record = record;
      this.saveLayout(live, true);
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

  /** The room's chat log as this player may see it: nothing from anyone blocked either way. */
  private chatFor(c: Client, roomId: string): ChatMessage[] {
    let blockedBy: Set<string> | undefined;
    return this.chatLogs.recent(roomId, Date.now(), (id) => c.blocked.has(id) || (blockedBy ??= new Set(this.store.blockedBy(c.user.id))).has(id));
  }

  private systemChat(room: LiveRoom, text: string) {
    const message: ChatMessage = { id: `s${++this.msgSeq}`, userId: '', name: '', text, ts: Date.now(), system: true };
    this.chatLogs.add(room.record.id, message);
    this.broadcast(room, { t: 'chat', message });
  }

  // ------------------------------------------------------------ handlers
  handlers: { [O in Op]: Handler<O> } = {
    'work.read': (c, { roomId }) => {
      const { room, owner } = this.workRoom(c, roomId);
      return this.readStand(c, room, owner);
    },
    'work.kudos': c => this.store.creative.allowance(c.user.id),
    'work.link': (c, { roomId, provider, input, caption }) => {
      const { room, owner } = this.workRoom(c, roomId, true);
      this.creativeWrite(c);
      if (provider !== 'twitter' && provider !== 'substack') return err('Choose a supported site');
      if (input === '') this.store.creative.setCard(owner, provider, null);
      else {
        if (this.store.creative.suspended(owner)) return err('Posting at this stand is suspended');
        const url = workUrl(provider, input);
        if (!url || typeof caption !== 'string' || caption.length > 160) return err('Enter a supported profile or publication and a short caption');
        this.store.creative.setCard(owner, provider, { id: provider, revision: randomUUID(), url, caption: filterText(caption.trim()).text });
      }
      this.workChanged(room);
      return this.readStand(c, room, owner);
    },
    'work.feature': (c, { roomId, id, revision }) => {
      const { room, owner } = this.workRoom(c, roomId, true);
      this.creativeWrite(c);
      if (id === null) this.store.creative.setCard(owner, 'art', null);
      else {
        if (this.store.creative.suspended(owner)) return err('Posting at this stand is suspended');
        const art = this.publishableArt(owner, { id, revision: revision ?? '' });
        this.store.creative.setCard(owner, 'art', { id: 'art', revision: randomUUID(), art });
      }
      this.workChanged(room);
      return this.readStand(c, room, owner);
    },
    'work.give': (c, { roomId, card, revision, requestId }) => {
      const { room, owner } = this.workRoom(c, roomId);
      this.creativeWrite(c);
      if (typeof requestId !== 'string' || !/^[a-z0-9-]{16,64}$/i.test(requestId)) return err('Invalid gift request');
      const problem = this.store.creative.give(c.user.id, owner, card, revision, requestId);
      if (problem) return err(problem);
      const maker = this.clients.get(owner);
      if (maker?.roomId === room.record.id) this.send(maker, { t: 'work.changed', roomId });
      return this.readStand(c, room, owner);
    },
    'work.redeem': (c, { roomId }) => {
      const { room, owner } = this.workRoom(c, roomId, true);
      this.creativeWrite(c);
      if (!this.store.creative.redeem(owner)) return err('You need more earned Kudos');
      if (!room.record.layout.standBrass) {
        room.record.layout.standBrass = true;
        this.saveLayout(room);
      }
      return this.readStand(c, room, owner);
    },
    'work.report': (c, { roomId, card, revision }) => {
      const { room, owner } = this.workRoom(c, roomId);
      const evidence = this.store.creative.cards(owner).find(entry => entry.id === card && entry.revision === revision);
      if (!evidence) return err('That card has changed');
      return this.reportCreative(c, room, owner, 'work-card', revision, evidence);
    },
    'work.moderate': (c, { roomId, card, revision, suspend }) => {
      if (!this.moderator(c)) return err('Moderator access required');
      const { room, owner } = this.workRoom(c, roomId);
      const entry = this.store.creative.cards(owner).find(entry => entry.id === card && entry.revision === revision);
      if (!entry) return err('That card has changed');
      if (suspend === true) this.store.creative.transaction(() => this.store.creative.suspend(owner));
      else if (entry.id === 'art') this.clearArt(owner, entry.art.id, entry.art);
      else this.store.creative.setCard(owner, card, null);
      this.workChanged(room);
      return this.readStand(c, room, owner);
    },
    'paint.list': c => this.store.creative.designs(c.user.id),
    'paint.canModerate': c => this.moderator(c),
    'paint.save': (c, { id, expected, kind, title, pixels }) => {
      this.creativeWrite(c);
      if (!validPixels(kind, pixels) || typeof title !== 'string' || title.length > 48
        || (id !== undefined && typeof id !== 'string')) return err('Invalid drawing');
      const art = this.store.creative.saveDesign(c.user.id, {
        version: 1, kind, title: filterText(title.trim()).text || (kind === 'picture' ? 'Picture' : 'Pattern'), pixels,
      }, id, expected);
      return art ?? err(id ? 'This draft changed elsewhere. Save as a copy to keep these edits.' : 'Your design library is full');
    },
    'paint.delete': (c, { id, revision }) => {
      this.creativeWrite(c);
      const art = typeof id === 'string' ? this.store.creative.design(c.user.id, id) : undefined;
      if (!art || art.revision !== revision) return err('That design has changed');
      this.clearArt(c.user.id, id);
      return { ok: true };
    },
    'paint.supplies': c => {
      if (!c.user.data.paintSupplies) {
        const data = structuredClone(c.user.data);
        data.paintSupplies = true;
        for (const def of Object.values(ART_DISPLAY)) addItem(data, def);
        this.store.saveUserData(c.user.id, data);
        c.user.data = data;
        this.send(c, { t: 'profile', profile: toProfile(c.user) });
      }
      return toProfile(c.user);
    },
    'paint.display': (c, { roomId, uid, id, revision }) => {
      this.creativeWrite(c);
      const { room, owner } = this.creativeRoom(c, roomId, true);
      const item = [...room.record.layout.items, ...room.record.layout.wallItems].find(item => item.uid === uid);
      if (!item || !Object.values<string>(ART_DISPLAY).includes(item.def)) return err('Place a Pixel Frame or Pixel Rug first');
      if (id === null) delete item.art;
      else {
        item.art = this.publishableArt(owner, { id, revision: revision ?? '' }, item.def);
      }
      this.saveLayout(room);
      return { ok: true };
    },
    'paint.report': (c, { roomId, uid, revision }) => {
      const { room, owner } = this.creativeRoom(c, roomId);
      const art = [...room.record.layout.items, ...room.record.layout.wallItems].find(item => item.uid === uid)?.art;
      if (!art || art.revision !== revision) return err('That display has changed');
      return this.reportCreative(c, room, owner, 'pixel-display', revision, art);
    },
    'paint.moderate': (c, { roomId, uid, revision }) => {
      if (!this.moderator(c)) return err('Moderator access required');
      const { room, owner } = this.creativeRoom(c, roomId);
      const art = [...room.record.layout.items, ...room.record.layout.wallItems].find(item => item.uid === uid)?.art;
      if (!art || art.revision !== revision) return err('That display has changed');
      this.clearArt(owner, art.id, art);
      return { ok: true };
    },
    'room.enter': (c, { roomId, via }) => {
      if (via) {
        const source = this.currentRoom(c);
        if (source.record.id !== via.from) return err('You have already left that room');
        const link = this.linksFor(c, source).find((entry) => entry.door?.wall === via.wall && entry.door.u === via.u);
        if (!link || link.to !== roomId || !link.to) return err('That door no longer leads there');
      }
      const snap = this.enter(c, String(roomId));
      c.locationDraft = undefined;
      return snap;
    },

    'debug.locations': c => {
      if (!this.locationEditor(c)) return null;
      return this.store.allRooms().filter(record => this.locationEditable(record)).map(record => ({
        id: record.id, name: record.name,
        place: SETTLEMENT[PUBLIC_PLACE[record.id] ?? record.address?.place ?? STARTER_PLACE]?.name ?? '',
      }));
    },

    'debug.editLocation': (c, { roomId }) => {
      if (!this.locationEditor(c)) return err('Only Acre can edit locations');
      const record = typeof roomId === 'string' ? this.store.room(roomId) : null;
      if (!record || !this.locationEditable(record)) return err('Choose a shared location');
      const snapshot = this.enter(c, record.id);
      const live = this.currentRoom(c);
      const occupant = structuredClone(live.occupants.get(c.user.id)!);
      c.locationDraft = { ...live, record: structuredClone(live.record), occupants: new Map([[c.user.id, occupant]]) };
      return { ...snapshot, room: c.locationDraft.record };
    },

    'debug.saveLocation': (c, { roomId }) => {
      if (!this.locationEditor(c)) return err('Only Acre can edit locations');
      const live = this.currentRoom(c), draft = c.locationDraft;
      if (!draft || roomId !== live.record.id || roomId !== draft.record.id) return err('Open this location in the editor first');
      this.checkLocationRoutes(live, draft.record.layout);
      const { pets: _pets, ...design } = draft.record.layout;
      let path: string;
      try { path = writeLocationLayout(this.locationFolder, live.record.id, design); }
      catch (error) {
        console.error('[location layout]', error);
        return err('Could not save the location to the project folder. Your draft is still open.');
      }
      live.record.layout = { ...design, pets: live.record.layout.pets };
      try {
        this.store.saveRoom(live.record);
        this.pendingLocationSaves.delete(live.record.id);
      } catch (error) {
        console.error('[location database sync]', error);
        this.pendingLocationSaves.set(live.record.id, live.record);
      }
      c.locationDraft = undefined;
      this.saveLayout(live, true);
      this.send(c, { t: 'avatar.position', occupant: this.occupantView(live, live.occupants.get(c.user.id)!) });
      return { path };
    },

    'room.directory': (c) => {
      const friends = new Set(this.store.friendIds(c.user.id));
      const blockedBy = new Set(this.store.blockedBy(c.user.id));
      // Only homes and shared spaces are listed: a home's other rooms and corridors are
      // reached through a door.
      const rooms = this.store.allRooms().filter((r) => r.kind === 'apartment' || (r.kind === 'public' && !VILLAGE_INTERIOR_IDS.has(r.id)));
      // Each room's place on the region map: a home is where its owner lives.
      const lives = this.store.settlementsOf(rooms.flatMap((r) => (r.ownerId ? [r.ownerId] : [])));
      const out: DirectoryEntry[] = rooms.map((r) => ({
        roomId: r.id, name: r.name, ownerId: r.ownerId, ownerName: r.ownerName, access: r.access,
        occupants: this.rooms.get(r.id)?.occupants.size ?? 0,
        isFriend: !!r.ownerId && friends.has(r.ownerId),
        ownerOnline: !!r.ownerId && this.clients.has(r.ownerId),
        canVisit: !this.visitError(c, r, blockedBy, friends),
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
        if (filterText(n).flagged) err('That name isn’t allowed. Try another.');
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
      const room = c.locationDraft ?? this.currentRoom(c);
      const preview = room === c.locationDraft;
      const o = room.occupants.get(c.user.id)!;
      const from = this.tileNow(o);
      const layout = room.record.layout;
      const target: [number, number] = [Math.floor(Number(x)), Math.floor(Number(z))];
      let seat: ReturnType<typeof seatAt> = null;
      if (sit) {
        seat = seatAt(layout, target[0], target[1]);
        if (!seat) err('Nowhere to sit there');
      }
      const previous = this.boardChair(o, false);
      const chair = seat ? target : null;
      if (!preview && chair && adjacentBoardTables(room.shape, layout, chair).length) {
        const reserved = this.boardMatches(room.record.id).some(({ match }) => match.phase === 'playing'
          && match.seats.some(player => player.id !== c.user.id && player.chair.toString() === chair.toString()));
        const occupied = [...room.occupants.values()].some(player => {
          if (player === o) return false;
          const other = this.boardChair(player, false);
          return other?.toString() === chair.toString();
        });
        if (occupied || reserved) err('Someone already has that chair');
      }
      const path = findPath(room.shape, this.blocked(room), from, target, !!seat);
      if (!path) err('Can’t get there');
      o.from = from;
      o.path = path!;
      o.start = Date.now();
      o.state = seat ? 'sit' : 'stand';
      o.sit = seat ? { y: seat.y, facing: seat.facing } : undefined;
      if (seat) o.facing = seat.facing;
      const event = { t: 'avatar.move', userId: c.user.id, from, path: path!, start: o.start, sit: o.sit } as const;
      if (preview) this.send(c, event);
      else {
        this.broadcast(room, event);
        this.leaveBoardChair(room, c.user.id, previous, chair);
      }
      return { ok: true as const };
    },

    'chat': (c, { text }) => {
      const room = this.currentRoom(c);
      const raw = String(text ?? '').slice(0, CHAT_MAX);
      if (!raw.trim()) err('Say something first');
      if (!limits.chat.take(`chat:${c.user.id}`)) err('You’re chatting very fast — take a breath');
      const hush = this.werewolf.roomChatBlock(room.record.id, c.user.id);
      if (hush) err(hush);
      const { text: clean } = filterText(raw);
      const message: ChatMessage = { id: `m${++this.msgSeq}`, userId: c.user.id, name: c.user.username, text: clean, ts: Date.now() };
      this.chatLogs.add(room.record.id, message);
      this.broadcast(room, { t: 'chat', message }, (o) => !o.blocked.has(c.user.id) && !c.blocked.has(o.user.id));
      return { ok: true as const };
    },

    'snowman.roll': (c) => {
      const room = this.currentRoom(c);
      if (!room.shape.outdoor) err('Snowmen are built outside');
      const now = Date.now();
      if (now - (this.lastRoll.get(c.user.id) ?? 0) < 1500) err('Catch your breath first');
      if (this.groundNow(now).snow < SNOWMAN.snowToBuild) err('There isn’t enough snow settled yet');
      const o = room.occupants.get(c.user.id)!;
      let s = this.snowmen.get(room.record.id);
      if (s && snowmanDone(s)) err('This snowman is finished. Dress it instead.');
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
      const room = c.locationDraft ?? this.currentRoom(c);
      if (!['wave', 'dance', 'stand'].includes(kind)) err('Unknown emote');
      const o = room.occupants.get(c.user.id)!;
      const previous = this.boardChair(o, false);
      if (kind === 'dance') { o.state = 'dance'; o.sit = undefined; }
      if (kind === 'stand') { o.state = 'stand'; o.sit = undefined; }
      const event = { t: 'avatar.emote', userId: c.user.id, kind } as const;
      if (room === c.locationDraft) this.send(c, event);
      else {
        this.broadcast(room, event);
        if (kind !== 'wave') this.leaveBoardChair(room, c.user.id, previous);
      }
      return { ok: true as const };
    },

    'avatar.update': (c, { avatar }) => {
      if (!validLook(avatar)) err('That look isn’t available');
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
      const room = this.editRoom(c);
      const draft = room === c.locationDraft;
      const def = FURNITURE[p.def];
      if (!Object.hasOwn(FURNITURE, p.def) || (!draft && !c.user.data.inventory[p.def])) err('You don’t have one of those to place');
      if (draft && p.art !== undefined) err('Personal artwork belongs in your home');
      const cand = { def: p.def, x: p.x, z: p.z, rot: p.rot, parent: p.parent || undefined };
      const check = checkFloor(room.shape, room.record.layout, cand);
      if (check.ok && snowmanInTheWay(this.snowmen.get(room.record.id), def!, p.x, p.z, p.rot as Rot, cand.parent)) err('The snowman is standing there');
      if (!check.ok) err(check.reason);
      if (p.finish !== undefined) this.checkFinish(c, p.def, p.finish);
      const art = p.art === undefined ? undefined : this.publishableArt(c.user.id, p.art, p.def);
      const item: PlacedItem = { uid: newUid(), def: p.def, x: p.x, z: p.z, rot: p.rot as Rot };
      if (art) item.art = art;
      if (p.finish) item.finish = p.finish;
      if (cand.parent) item.parent = cand.parent;
      const layout = room.record.layout;
      this.saveFurnitureTransfer(c, room, { ...layout, items: [...layout.items, item] }, [item], false);
      return item;
    },

    'edit.move': (c, p) => {
      if (!limits.edit.take(`edit:${c.user.id}`)) err('Slow down');
      const room = this.editRoom(c);
      if (room === c.locationDraft && fixedLocationItem(room.shape, p.uid)) err('This fixture is part of the location');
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
      this.saveEdit(c, room);
      return it;
    },

    'edit.pickup': (c, { uid }) => {
      const room = this.editRoom(c);
      if (room === c.locationDraft && fixedLocationItem(room.shape, uid)) err('This fixture is part of the location');
      const layout = room.record.layout;
      const it = this.findItem(room, uid);
      const gone = [it, ...childrenOf(layout, it.uid)];
      this.saveFurnitureTransfer(c, room, { ...layout, items: layout.items.filter((i) => !gone.includes(i)) }, gone, true);
      return { ok: true as const };
    },

    'edit.wallPlace': (c, p) => {
      if (!limits.edit.take(`edit:${c.user.id}`)) err('Slow down');
      const room = this.editRoom(c);
      const draft = room === c.locationDraft;
      if (!Object.hasOwn(FURNITURE, p.def) || (!draft && !c.user.data.inventory[p.def])) err('You don’t have one of those to place');
      if (draft && p.art !== undefined) err('Personal artwork belongs in your home');
      const check = checkWall(room.shape, room.record.layout, p, undefined, this.balconyWindows(room.record.id));
      if (!check.ok) err(check.reason);
      if (p.finish !== undefined) this.checkFinish(c, p.def, p.finish);
      const art = p.art === undefined ? undefined : this.publishableArt(c.user.id, p.art, p.def);
      const item = { uid: newUid(), def: p.def, finish: p.finish, wall: p.wall, u: p.u, v: p.v };
      if (art) Object.assign(item, { art });
      const layout = room.record.layout;
      this.saveFurnitureTransfer(c, room, { ...layout, wallItems: [...layout.wallItems, item] }, [item], false);
      return item;
    },

    'edit.wallMove': (c, p) => {
      if (!limits.edit.take(`edit:${c.user.id}`)) err('Slow down');
      const room = this.editRoom(c);
      const it = room.record.layout.wallItems.find((w) => w.uid === p.uid);
      if (!it) err('That item has gone');
      const check = checkWall(room.shape, room.record.layout, { def: it!.def, wall: p.wall, u: p.u, v: p.v }, it!.uid, this.balconyWindows(room.record.id));
      if (!check.ok) err(check.reason);
      Object.assign(it!, { wall: p.wall, u: p.u, v: p.v });
      this.saveEdit(c, room);
      return it!;
    },

    'edit.wallPickup': (c, { uid }) => {
      const room = this.editRoom(c);
      const it = room.record.layout.wallItems.find((w) => w.uid === uid);
      if (!it) err('That item has gone');
      const layout = room.record.layout;
      this.saveFurnitureTransfer(c, room, { ...layout, wallItems: layout.wallItems.filter((w) => w !== it) }, [it!], true);
      return { ok: true as const };
    },

    'edit.finish': (c, { uid, finish }) => {
      const room = this.editRoom(c);
      if (room === c.locationDraft && fixedLocationItem(room.shape, uid)) err('This fixture is part of the location');
      const { items, wallItems } = room.record.layout;
      const item = items.find(i => i.uid === uid) ?? wallItems.find(i => i.uid === uid);
      if (!item) return err('That item has gone');
      if (finish === null) delete item.finish;
      else {
        this.checkFinish(c, item.def, finish);
        item.finish = finish;
      }
      this.saveEdit(c, room);
      return { ok: true as const };
    },

    'edit.material': (c, { surface, material }) => {
      const room = this.editRoom(c);
      // Outdoors the ground and the outside wall come with the place.
      if (room.shape.outdoor) err('Floors and wallpaper are for indoors');
      const m = MATERIALS[material];
      if (!m || m.surface !== surface) err('That material does not fit there');
      if (room !== c.locationDraft && !c.user.data.materials.includes(material)) err('You don’t own that material yet');
      room.record.layout[surface] = material;
      this.saveEdit(c, room);
      return { ok: true as const };
    },

    // ---------------------------------------------------------- economy
    'pet.place': (c, { def, x, z }) => {
      const r = this.ownRoom(c), homes = r.record.layout.pets ?? [];
      if (r.record.kind !== 'apartment' || !PETS.has(def)) return err('Pets live in homes');
      if (homes.length >= PET_LIMIT) return err(`${PET_LIMIT} pets already live here, which is the most a home can hold`);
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
    'shop.buy': (c, { id, kind, shopId }) => {
      const shop = SHOP_BY_ID.get(shopId);
      if (!shop || c.roomId !== shop.roomId) return err('Visit this shop to buy from it');
      if (typeof id !== 'string' || shopForStock({ id, kind }) !== shop) return err('This shop does not stock that item');
      const problem = buy(c.user.data, id, kind, seasonAt(Date.now(), this.weather.hemisphere));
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

    'persona.preview': (c, { quizId, answers, month, day }) => {
      try { return previewPersona(c.user.data, String(quizId), Array.isArray(answers) ? answers : undefined, month, day); }
      catch (e) { return err((e as Error).message); }
    },

    'persona.submit': (c, { quizId, answers, month, day, expected }) => {
      const lookBefore = JSON.stringify(c.user.data.avatar);
      const data = structuredClone(c.user.data);
      let res;
      const inputs = [String(quizId), Array.isArray(answers) ? answers : undefined, month, day, Date.now()] as const;
      try {
        if (expected !== undefined && JSON.stringify(previewPersona(c.user.data, ...inputs)) !== expected) {
          return err('Your keepsakes have changed. Preview your result again first.');
        }
        res = submitPersona(data, ...inputs);
      }
      catch (e) { return err((e as Error).message); }
      this.saveQuizRewards(c, data, res.lost);
      this.send(c, { t: 'profile', profile: toProfile(c.user) });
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
    'werewolf.list': c => {
      const here = c.roomId ? this.werewolf.inRoom(c.roomId) : null;
      const mine = this.werewolf.gamesOf(c.user.id).filter(g => g.id !== here?.id).map(g => viewFor(g, c.user.id));
      return {
        here: here ? viewFor(here, c.user.id) : null, mine,
        wins: c.user.data.werewolfWins ?? 0, correctGuesses: c.user.data.werewolfCorrectGuesses ?? 0,
      };
    },
    'werewolf.destinations': c => {
      const friends = new Set(this.store.friendIds(c.user.id));
      const blockedBy = new Set(this.store.blockedBy(c.user.id));
      return this.werewolf.liveGames().flatMap(game => {
        const room = this.rooms.get(game.roomId)?.record ?? this.store.room(game.roomId);
        if (!room || room.id === c.roomId || this.visitError(c, room, blockedBy, friends)) return [];
        if (game.players.some(p => c.blocked.has(p.id) || blockedBy.has(p.id))) return [];
        const { id, roomId, speed, phase } = viewFor(game, c.user.id);
        return [{ id, roomId, roomName: room.name, speed, phase }];
      }).sort((a, b) => Number(b.phase === 'lobby') - Number(a.phase === 'lobby') || a.roomName.localeCompare(b.roomName));
    },
    'werewolf.view': (c, { id }) => this.werewolf.view(String(id), c.user.id),
    'werewolf.host': (c, { speed, setup = 'classic', revealRoles, duskMinute, slowDayHours, weekdaysOnly }) => {
      const room = this.currentRoom(c);
      const why = this.werewolfHostError(c, room);
      if (why) err(why);
      if (speed !== 'evening' && speed !== 'slow') err('Choose an evening game or a slow one');
      if (!isWerewolfSetup(setup)) err('Choose a Werewolf setup');
      if (slowDayHours !== undefined && !SLOW_DAY_LENGTHS.includes(slowDayHours)) err('Choose one of the listed day lengths');
      if (isPhalla(setup) && room.shape.capacity < minWerewolfPlayers(setup)) err('Host this setup in a room with more seats.');
      const game = this.werewolf.host({
        roomId: room.record.id, roomName: room.record.name, host: { id: c.user.id, name: c.user.username }, speed, setup,
        ...(isPhalla(setup) ? { seatLimit: room.shape.capacity } : {}),
        revealRoles: revealRoles !== false, duskMinute: Number.isFinite(duskMinute) ? Number(duskMinute) : undefined,
        slowDayHours, weekdaysOnly: weekdaysOnly === true,
      });
      return viewFor(game, c.user.id);
    },
    'werewolf.join': (c, { id, revision }) => this.werewolfAction(c, id, revision, game => {
      if (c.roomId !== game.roomId) err(`Go to ${game.roomName} to join this game`);
      // A game where one player can't see another's messages doesn't work.
      if (game.players.some(p => c.blocked.has(p.id) || this.store.blocked(p.id).includes(c.user.id))) {
        err('There’s a block between you and someone in this game, so you can’t join it');
      }
      this.werewolf.join(game.id, { id: c.user.id, name: c.user.username });
    }),
    'werewolf.leave': (c, { id, revision }) => this.werewolfAction(c, id, revision, game => this.werewolf.leave(game.id, c.user.id)),
    'werewolf.start': (c, { id, revision }) => this.werewolfAction(c, id, revision, game => this.werewolf.start(game.id, c.user.id)),
    'werewolf.vote': (c, { id, revision, target }) => this.werewolfAction(c, id, revision, game => this.werewolf.vote(game.id, c.user.id, String(target))),
    'werewolf.order': (c, { id, revision, target, secondTarget }) => this.werewolfAction(c, id, revision, game => {
      this.werewolf.order(game.id, c.user.id, target === null ? null : String(target), undefined, secondTarget === undefined ? undefined : String(secondTarget));
    }),
    'werewolf.mafia': (c, { id, revision, target }) => this.werewolfAction(c, id, revision, game => {
      this.werewolf.mafiaOrder(game.id, c.user.id, target === null ? null : String(target));
    }),
    'werewolf.bet': (c, { id, revision, target, role }) => this.werewolfAction(c, id, revision, game => {
      this.werewolf.bet(game.id, c.user.id, String(target), role);
    }),
    'werewolf.end': (c, { id, revision }) => this.werewolfAction(c, id, revision, game => this.werewolf.end(game.id, c.user.id)),
    'werewolf.say': (c, { id, channel, text, actionId }) => {
      const game = this.werewolfGame(id);
      if (!limits.chat.take(`chat:${c.user.id}`)) err('You’re chatting very fast — take a breath');
      if (!WEREWOLF_CHANNELS.includes(channel)) err('Choose a channel');
      if (actionId !== undefined && (typeof actionId !== 'string' || !/^[a-z0-9-]{16,64}$/i.test(actionId))) err('Invalid message request');
      this.werewolf.say(game.id, { id: c.user.id, name: c.user.username }, channel, filterText(String(text ?? '')).text, undefined, actionId);
      return { ok: true as const };
    },
    'werewolf.messages': (c, { id, channel }) => this.werewolf.messages(this.werewolfGame(id).id, c.user.id, channel),
    'post.list': c => this.werewolf.post.list(c.user.id),
    'post.email.status': c => this.werewolfMail.status(c.user.id),
    'post.email.begin': (c, { address }) => this.werewolfMail.begin(c.user.id, String(address ?? '')),
    'post.email.confirm': (c, { code }) => this.werewolfMail.confirm(c.user.id, String(code ?? '')),
    'post.email.disable': c => this.werewolfMail.disable(c.user.id),
    'post.read': (c, { id }) => {
      this.werewolf.post.read(c.user.id, String(id), Date.now());
      return { unread: this.werewolf.post.unread(c.user.id) };
    },
    'post.send': (c, { to, subject, text, card }) => {
      // The daily limits in the post office keep letters in check (shared/post.ts).
      const name = String(to ?? '').trim();
      const row = this.store.db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(name) as { id: string } | undefined;
      const target = row ? this.store.userById(row.id) : null;
      if (!target) err(name ? `There’s nobody here called ${name}. Check the spelling?` : 'Who’s it to?');
      if (target!.id === c.user.id) err('You can’t post a letter to yourself');
      // A block either way stops letters both ways, without saying who blocked whom.
      if (c.blocked.has(target!.id) || this.store.blocked(target!.id).includes(c.user.id)) err(`You can’t send post to ${target!.username}`);
      this.werewolf.post.send({ id: c.user.id, name: c.user.username }, target!.id, { subject: String(subject ?? ''), text: String(text ?? ''), card: card ? String(card) : undefined }, Date.now());
      const reader = this.clients.get(target!.id);
      if (reader) this.send(reader, { t: 'post', unread: this.werewolf.post.unread(target!.id), arrived: 1, from: c.user.username });
      return { ok: true as const, to: target!.username };
    },
    'post.pin': (c, { id, uid }) => {
      const room = this.ownRoom(c);
      const board = room.record.layout.wallItems.find(item => item.uid === uid && item.def === PINBOARD);
      if (!board) err('Put up a pinboard in this room first');
      const letter = this.werewolf.post.letter(c.user.id, String(id));
      if (!letter) err('That letter isn’t in your post any more');
      const pins = board!.pins ??= [];
      if (pins.some(pin => pin.id === letter!.id)) err('That’s already on the board');
      if (pins.length >= PIN_LIMIT) err(`The board is full: it holds ${PIN_LIMIT}. Take one down first.`);
      pins.push(pinNote(letter!));
      this.saveLayout(room);
      return { ok: true as const };
    },
    'post.unpin': (c, { id, uid }) => {
      const room = this.ownRoom(c);
      const board = room.record.layout.wallItems.find(item => item.uid === uid && item.def === PINBOARD);
      if (!board?.pins?.some(pin => pin.id === id)) err('That isn’t on the board any more');
      board!.pins = board!.pins!.filter(pin => pin.id !== id);
      if (!board!.pins.length) delete board!.pins;
      this.saveLayout(room);
      return { ok: true as const };
    },
    'post.discard': (c, { id }) => {
      this.werewolf.post.discard(c.user.id, String(id));
      return { unread: this.werewolf.post.unread(c.user.id) };
    },
    'reversi.resume': c => this.reversi.resumeRoom(c.user.id),
    'reversi.table': (c, { roomId, tableId }) => {
      const location = { roomId, tableId };
      this.boardLocation(c, location);
      return this.reversi.get(location);
    },
    'reversi.action': (c, { roomId, tableId, action }) =>
      this.boardAction('reversi', c, { roomId, tableId }, action) as ReturnType<typeof this.reversi.get>,
    'go.resume': c => this.go.resumeRoom(c.user.id),
    'go.table': (c, { roomId, tableId }) => {
      const location = { roomId, tableId };
      this.boardLocation(c, location);
      return goView(this.go.get(location));
    },
    'go.action': (c, { roomId, tableId, action }) =>
      goView(this.boardAction('go', c, { roomId, tableId }, action) as ReturnType<typeof this.go.get>),
    'chess.resume': c => this.chess.resumeRoom(c.user.id),
    'chess.table': (c, { roomId, tableId }) => {
      const location = { roomId, tableId };
      this.boardLocation(c, location);
      return chessView(this.chess.get(location));
    },
    'chess.action': (c, { roomId, tableId, action }) =>
      chessView(this.boardAction('chess', c, { roomId, tableId }, action) as ReturnType<typeof this.chess.get>),

    // ---------------------------------------------------------- guestbook
    'guestbook.list': (c, { roomId }) => {
      const room = this.store.room(String(roomId));
      if (!room || !this.supportsRoom(room.id)) return err('That room does not exist');
      const reason = this.visitError(c, room);
      if (reason) err(reason);
      const posts = this.store.posts(room!.id);
      const blockedBy = new Set(this.store.blockedBy(c.user.id));
      return posts.filter((p) => !c.blocked.has(p.authorId) && !blockedBy.has(p.authorId));
    },

    'guestbook.post': (c, { roomId, text, colour }) => {
      const room = this.loadRoom(String(roomId));
      if (!room) err('That room does not exist');
      const reason = this.visitError(c, room!.record);
      if (reason && room!.record.ownerId !== c.user.id) err(reason);
      const raw = String(text ?? '').trim().slice(0, GUESTBOOK_MAX);
      if (raw.length < 2) err('Write a little more first');
      if (!limits.guestbook.take(`gb:${c.user.id}`)) err('You can leave another note in a moment');
      const post = this.store.addPost({
        roomId: room!.record.id, authorId: c.user.id, authorName: c.user.username, text: filterText(raw).text,
        colour: POST_COLOURS.includes(colour) ? colour : POST_COLOURS[0], createdAt: Date.now(),
      });
      this.broadcast(room!, { t: 'guestbook.new', post }, (o) => !o.blocked.has(c.user.id) && !c.blocked.has(o.user.id) && !this.visitError(o, room!.record));
      const owner = room!.record.ownerId ? this.clients.get(room!.record.ownerId) : null;
      if (owner && owner !== c && owner.roomId !== room!.record.id && !c.blocked.has(owner.user.id)) this.notice(owner, `${c.user.username} left a note in your guestbook`);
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
      if (target!.id === c.user.id) err('You’re already your own best friend');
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
      if (id === c.user.id) err('You can’t block yourself');
      if (!this.store.userById(id)) err('That player couldn’t be found');
      this.store.block(c.user.id, id);
      this.store.removeFriendship(c.user.id, id);
      this.store.deleteRequest(id, c.user.id);
      c.blocked.add(id);
      // A blocked player is removed from your apartment straight away.
      const target = this.clients.get(id);
      const room = target?.roomId ? this.rooms.get(target.roomId) : null;
      if (room && target && room.record.ownerId === c.user.id) this.eject(room, target, c.user.username);
      if (c.roomId && this.rooms.get(c.roomId)?.record.ownerId === id) {
        const roomId = c.roomId;
        this.leaveRoom(c);
        this.send(c, { t: 'room.closed', roomId, text: 'You’ve left their home.' });
      }
      for (const client of [c, target]) if (client) {
        this.send(client, { t: 'post', unread: this.werewolf.post.unread(client.user.id) });
      }
      return { blocked: [...c.blocked] };
    },

    'safety.unblock': (c, { userId }) => {
      const id = String(userId);
      this.store.unblock(c.user.id, id);
      c.blocked.delete(id);
      for (const client of [c, this.clients.get(id)]) if (client) {
        this.send(client, { t: 'post', unread: this.werewolf.post.unread(client.user.id) });
      }
      return { blocked: [...c.blocked] };
    },

    'safety.report': (c, { userId, reason, messageId, text }) => {
      if (!limits.social.take(`social:${c.user.id}`)) err('Slow down a little');
      const target = this.store.userById(String(userId));
      if (!target) err('That player couldn’t be found');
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
      if (!target || target.roomId !== room.record.id) err('They’re not here');
      if (target!.user.id === c.user.id) err('You can’t kick yourself out');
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
    const removed: string[] = [];
    ANNEX_KINDS.forEach((k, i) => {
      const was = oldAnnexes[i];
      const shape = this.annexShape(record, k);
      if (!shape) {
        if (was) removed.push(was.id);
        return;
      }
      const layout = k === 'upstairs' && freshUp
        ? { floor: place.floor, wall: place.wall, ...layOut(freshUp), pets: [] }
        : { ...balconyLayout(), ...(k === 'upstairs' ? { floor: place.floor, wall: place.wall } : {}) };
      if (was) annexes.push({ ...was, shape: shape.id, layout, address });
      else if (k === 'upstairs' && shape) {
        annexes.push({ id: annexIdFor(old.id, k), kind: k, ownerId: old.ownerId, ownerName: old.ownerName, name: `${old.ownerName}'s upstairs`, shape: shape.id, access: old.access, createdAt: Date.now(), layout, address });
      }
    });
    this.store.saveHomeChange(c.user.id, data, [record, ...annexes], removed);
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
      this.chatLogs.clear(id);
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
    this.bans.set(`${this.gateRecord(room.record).id}:${target.user.id}`, Date.now() + KICK_BAN_MINUTES * 60 * 1000);
    this.leaveRoom(target);
    this.send(target, { t: 'kicked', by, roomName: room.record.name });
    this.systemChat(room, `${target.user.username} was asked to leave.`);
  }
}
