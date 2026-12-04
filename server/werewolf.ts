// Werewolf games on the server: saving them, running their clocks, the channels, the post,
// and the keepsake. The rules are in shared/werewolf.ts; this file only keeps games safe and
// tells people when they change. server/game.ts checks who's asking and where they stand.

import { randomInt, randomUUID } from 'node:crypto';
import { FURNITURE } from '../shared/catalogue';
import type { Reward } from '../shared/types';
import {
  castVote, channelsFor, endGame, giveOrder, isLive, joinGame, leaveGame, MESSAGE_MAX, newGame, presence, roomChatBlock,
  startGame, tickGame, viewFor, WEREWOLF_TIMINGS, WerewolfError, werewolfPrizes, winners,
  type Channel, type LetterDraft, type WerewolfGame, type WerewolfSpeed, type WerewolfView,
} from '../shared/werewolf';
import type { WerewolfMessage } from '../shared/protocol';
import { grant } from './economy';
import { PostOffice } from './post';
import type { Store, UserRow } from './store';


/** The engine's rng, from the server's crypto source. */
export const cryptoRng = () => randomInt(0, 2 ** 32) / 2 ** 32;

export interface HallHooks {
  /** A game changed: tell its players and the room. */
  changed(game: WerewolfGame): void;
  /** A message was posted to a channel. */
  message(game: WerewolfGame, channel: Channel): void;
  /** Letters were posted to these players. */
  posted(userIds: string[]): void;
  /** These players won the keepsake; their records are already saved. */
  rewarded(user: UserRow, reward: Reward): void;
  /** The live record for a player if they're connected, else the saved one. */
  user(id: string): UserRow | null;
  /** Who's in a room right now (evening games need everyone there). */
  presentIn(roomId: string): Set<string>;
}

export class WerewolfHall {
  private games = new Map<string, WerewolfGame>();
  readonly post: PostOffice;

  constructor(private store: Store, private hooks: HallHooks, private rng: () => number = cryptoRng, now = Date.now()) {
    this.post = new PostOffice(store);
    store.db.exec(`
      CREATE TABLE IF NOT EXISTS werewolf_games (id TEXT PRIMARY KEY, room_id TEXT NOT NULL, data TEXT NOT NULL, ended_at INTEGER);
      CREATE TABLE IF NOT EXISTS werewolf_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT, game_id TEXT NOT NULL, channel TEXT NOT NULL,
        user_id TEXT NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, ts INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS werewolf_messages_game ON werewolf_messages(game_id, channel, id);
    `);
    const cutoff = now - WEREWOLF_TIMINGS.keepDays * 86_400_000;
    store.db.prepare('DELETE FROM werewolf_messages WHERE game_id IN (SELECT id FROM werewolf_games WHERE ended_at < ?)').run(cutoff);
    store.db.prepare('DELETE FROM werewolf_games WHERE ended_at < ?').run(cutoff);
    for (const row of store.db.prepare('SELECT data FROM werewolf_games').all() as { data: string }[]) {
      const game = JSON.parse(row.data) as WerewolfGame;
      // Present players get a fresh grace after a restart, like the board tables.
      for (const p of game.players) if (p.awayUntil !== null && !p.away) p.awayUntil = null;
      this.games.set(game.id, game);
    }
    // Catch up on deadlines missed while the server was down, in order.
    this.tick(now);
  }

  // ------------------------------------------------------------ finding games

  get(id: string) { return this.games.get(id) ?? null; }

  /** The live game in a room, if there is one. */
  inRoom(roomId: string) {
    return [...this.games.values()].find(g => g.roomId === roomId && isLive(g)) ?? null;
  }

  /** The games a player is in or has just finished, newest first. */
  gamesOf(userId: string) {
    return [...this.games.values()].filter(g => g.players.some(p => p.id === userId)).sort((a, b) => b.createdAt - a.createdAt);
  }

  private liveGameOf(userId: string, speed: WerewolfSpeed) {
    return [...this.games.values()].find(g => isLive(g) && g.speed === speed && g.players.some(p => p.id === userId && (g.phase === 'lobby' || p.alive)));
  }

  view(id: string, userId: string): WerewolfView {
    const game = this.games.get(id);
    if (!game) throw new WerewolfError('That game has been cleared away');
    return viewFor(game, userId);
  }

  roomChatBlock(roomId: string, userId: string) {
    const game = this.inRoom(roomId);
    return game ? roomChatBlock(game, userId) : null;
  }

  // ------------------------------------------------------------ actions

  host(fields: { roomId: string; roomName: string; host: { id: string; name: string }; speed: WerewolfSpeed; revealRoles?: boolean; duskMinute?: number }, now = Date.now()) {
    if (this.inRoom(fields.roomId)) throw new WerewolfError('There’s already a game here. Join that one, or wait for it to finish.');
    if ([...this.games.values()].some(g => isLive(g) && g.hostId === fields.host.id)) throw new WerewolfError('You’re already hosting a game. Finish that one first.');
    if (this.liveGameOf(fields.host.id, fields.speed)) throw new WerewolfError(`You’re already in ${fields.speed === 'slow' ? 'a slow' : 'an evening'} game`);
    const game = newGame({ ...fields, id: randomUUID() }, now);
    this.commit(game, []);
    return game;
  }

  join(id: string, who: { id: string; name: string }, now = Date.now()) {
    const game = structuredClone(this.need(id));
    if (!game.players.some(p => p.id === who.id) && this.liveGameOf(who.id, game.speed)) throw new WerewolfError(`You’re already in ${game.speed === 'slow' ? 'a slow' : 'an evening'} game`);
    joinGame(game, who, now);
    this.commit(game, []);
  }

  leave(id: string, userId: string, now = Date.now()) {
    const game = structuredClone(this.need(id));
    this.commit(game, leaveGame(game, userId, now, this.rng));
  }

  start(id: string, userId: string, now = Date.now()) {
    const game = structuredClone(this.need(id));
    if (game.speed === 'evening') {
      const present = this.hooks.presentIn(game.roomId);
      const missing = game.players.filter(p => !present.has(p.id)).map(p => p.name);
      if (missing.length) throw new WerewolfError(`Everyone needs to be in the room to start. Waiting for ${missing.join(', ')}.`);
    }
    this.commit(game, startGame(game, userId, now, this.rng));
  }

  vote(id: string, userId: string, target: string, now = Date.now()) {
    const game = structuredClone(this.need(id));
    castVote(game, userId, target);
    // A majority ends an evening day at once.
    this.commit(game, tickGame(game, now, this.rng));
  }

  order(id: string, userId: string, target: string, now = Date.now()) {
    const game = structuredClone(this.need(id));
    giveOrder(game, userId, target);
    this.commit(game, tickGame(game, now, this.rng));
  }

  end(id: string, userId: string) {
    const game = structuredClone(this.need(id));
    this.commit(game, endGame(game, userId));
  }

  say(id: string, user: { id: string; name: string }, channel: Channel, text: string, now = Date.now()) {
    const game = this.need(id);
    if (!channelsFor(game, user.id).write.includes(channel)) throw new WerewolfError(
      channel === 'village' && game.speed === 'evening' && game.phase !== 'over' ? 'In an evening game, the village talks in the room' : 'You can’t post there right now');
    if (channel === 'village' && game.speed === 'evening' && game.phase !== 'over' && game.phase !== 'lobby') throw new WerewolfError('In an evening game, the village talks in the room');
    const clean = text.trim().slice(0, MESSAGE_MAX);
    if (!clean) throw new WerewolfError('Say something first');
    this.store.db.prepare('INSERT INTO werewolf_messages (game_id, channel, user_id, name, text, ts) VALUES (?, ?, ?, ?, ?, ?)')
      .run(game.id, channel, user.id, user.name, clean, now);
    this.hooks.message(game, channel);
  }

  /** A channel's messages that this player may read, oldest first. */
  messages(id: string, userId: string, channel: Channel, limit = 200): WerewolfMessage[] {
    const game = this.need(id);
    if (!channelsFor(game, userId).read.includes(channel)) throw new WerewolfError('You can’t read that channel');
    const rows = this.store.db.prepare(`SELECT id, channel, user_id, name, text, ts FROM werewolf_messages
      WHERE game_id = ? AND channel = ? AND (? OR NOT EXISTS (
        SELECT 1 FROM blocks WHERE (user_id = ? AND blocked_id = werewolf_messages.user_id)
          OR (user_id = werewolf_messages.user_id AND blocked_id = ?)
      )) ORDER BY id DESC LIMIT ?`).all(game.id, channel, isLive(game) ? 1 : 0, userId, userId, limit) as
      { id: number; channel: Channel; user_id: string; name: string; text: string; ts: number }[];
    return rows.reverse().map(r => ({ id: r.id, channel: r.channel, userId: r.user_id, name: r.name, text: r.text, ts: r.ts }));
  }

  /** Run every game's clock: evening presence, deadlines, reminders. */
  tick(now = Date.now()) {
    for (const current of this.games.values()) {
      if (!isLive(current)) continue;
      const before = JSON.stringify(current);
      const game = structuredClone(current);
      const moved = game.speed === 'evening' ? presence(game, this.hooks.presentIn(game.roomId), now) : false;
      const letters = tickGame(game, now, this.rng);
      if (moved || letters.length || JSON.stringify(game) !== before) this.commit(game, letters, now);
    }
  }

  // ------------------------------------------------------------ saving

  private need(id: string) {
    const game = this.games.get(id);
    if (!game) throw new WerewolfError('That game has been cleared away');
    return game;
  }

  /** Save a change, its letters and any keepsakes together, then tell people. */
  private commit(game: WerewolfGame, letters: LetterDraft[], now = Date.now()) {
    game.revision++;
    // Every counted win goes on the winner's record, and whatever keepsakes the new total
    // earns are granted with it: the first win, then 5, 10 and 50.
    const prizes: { user: UserRow; data: UserRow['data']; reward: Reward | null }[] = [];
    if (game.phase === 'over' && !game.settled) {
      game.settled = true;
      for (const id of winners(game)) {
        const user = this.hooks.user(id);
        if (!user) continue;
        const data = structuredClone(user.data);
        const wins = data.werewolfWins = (data.werewolfWins ?? 0) + 1;
        const items = werewolfPrizes(wins, data.collection).filter(item => FURNITURE[item]);
        const reward = items.length ? grant(data, { tokens: 0, items, label: wins === 1 ? 'Your first Werewolf win' : `${wins} Werewolf wins` }) : null;
        prizes.push({ user, data, reward });
      }
    }
    let posted: string[] = [];
    this.store.db.exec('BEGIN');
    try {
      this.store.db.prepare('INSERT OR REPLACE INTO werewolf_games (id, room_id, data, ended_at) VALUES (?, ?, ?, ?)')
        .run(game.id, game.roomId, JSON.stringify(game), game.phase === 'over' ? now : null);
      posted = this.post.insert(letters.map(l => ({ ...l, from: 'The narrator', about: { kind: 'werewolf' as const, id: game.id } })), now);
      for (const { user, data } of prizes) this.store.saveUserData(user.id, data);
      this.store.db.exec('COMMIT');
    } catch (error) {
      this.store.db.exec('ROLLBACK');
      throw error;
    }
    const live = this.games.get(game.id);
    if (live) Object.assign(live, game);
    else this.games.set(game.id, game);
    for (const { user, data, reward } of prizes) { user.data = data; if (reward) this.hooks.rewarded(user, reward); }
    this.hooks.changed(game);
    if (posted.length) this.hooks.posted(posted);
  }
}
