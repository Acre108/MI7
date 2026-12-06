// Persistent store on Node's built-in SQLite. Documents that change shape as
// the game grows (user data, room records) are kept as JSON columns, so new
// fields don't need migrations; relationships get proper tables.

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { AvatarLook, GuestbookPost, RoomRecord } from '../shared/types';
import type { Address } from '../shared/backdrops';
import type { QuizResult, Requests } from '../shared/protocol';
import { CreativeStore } from './creative';

type QuizComparison = Omit<Extract<QuizResult, { kind: 'personality' }>, 'title'>
  | Omit<Extract<QuizResult, { kind: 'trivia' }>, 'title'>;

export interface UserData {
  paintSupplies?: boolean;
  finishes?: string[];
  wardrobe?: string[];
  avatar: AvatarLook;
  tokens: number;
  inventory: Record<string, number>;
  materials: string[];
  collection: string[];
  bonuses: string[];
  apartmentId: string;
  isNew: boolean;
  /** Recent reward timestamps per activity, for diminishing returns. */
  activity: Record<string, number[]>;
  /** Fewest moves in a completed Tide Pool Pairs round. */
  memoryBest?: number;
  /** The latest Wind Chimes payout and its reply, saved together for retries. */
  chimesReceipt?: { sessionId: string; reward: Requests['chimes.end'][1]['reward']; play?: Requests['chimes.play'][1] };
  /** When each personality quiz was last taken (quiz id → ms), for the weekly retake. */
  personaTakenAt?: Record<string, number>;
  /** When each Play card (quiz or game id) was last seen in the menu. Seeded on first connection. */
  playSeen?: Record<string, number>;
  /** Personality quiz results (quiz id → outcome). Only the outcome is kept, never answers or birthdays. */
  traits?: Record<string, string>;
  /** Latest completed trivia attempt per quiz. */
  triviaResults?: Record<string, { score: number; questionCount: number; completedAt: number }>;
  traitsPublic?: boolean;
  /** Settlement id from shared/settlements.ts. Unset until the player picks one. */
  settlement?: string;
  /** House designs (shared/houses.ts) whose default furniture this player has been given. */
  furnished?: string[];
  /** Counted Werewolf wins (shared/werewolf.ts), for the milestone keepsakes. Missing means none. */
  werewolfWins?: number;
  werewolfCorrectGuesses?: number;
}

export interface UserRow {
  id: string;
  username: string;
  passHash: string;
  salt: string;
  createdAt: number;
  data: UserData;
}

export class Store {
  db: DatabaseSync;
  creative: CreativeStore;

  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.creative = new CreativeStore(this.db);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        pass_hash TEXT NOT NULL, salt TEXT NOT NULL, created_at INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE VIEW IF NOT EXISTS quiz_results AS
        SELECT u.id AS user_id, u.username AS username, 'personality' AS kind, result.key AS quiz_id,
          result.value AS outcome, NULL AS score, NULL AS question_count, taken.value AS completed_at
        FROM users u
        JOIN json_each(u.data, '$.traits') result
        LEFT JOIN json_each(u.data, '$.personaTakenAt') taken ON taken.key = result.key
        UNION ALL
        SELECT u.id, u.username, 'trivia', result.key, NULL,
          json_extract(result.value, '$.score'), json_extract(result.value, '$.questionCount'),
          json_extract(result.value, '$.completedAt')
        FROM users u
        JOIN json_each(u.data, '$.triviaResults') result;
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS rooms (
        id TEXT PRIMARY KEY, owner_id TEXT, kind TEXT NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS guestbook (
        id INTEGER PRIMARY KEY AUTOINCREMENT, room_id TEXT NOT NULL, author_id TEXT NOT NULL,
        author_name TEXT NOT NULL, text TEXT NOT NULL, colour TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS guestbook_room ON guestbook(room_id, created_at);
      CREATE TABLE IF NOT EXISTS friends (a TEXT NOT NULL, b TEXT NOT NULL, PRIMARY KEY (a, b));
      CREATE TABLE IF NOT EXISTS friend_requests (from_id TEXT NOT NULL, to_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (from_id, to_id));
      CREATE TABLE IF NOT EXISTS blocks (user_id TEXT NOT NULL, blocked_id TEXT NOT NULL, PRIMARY KEY (user_id, blocked_id));
      CREATE TABLE IF NOT EXISTS reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT, reporter_id TEXT NOT NULL, target_id TEXT NOT NULL,
        room_id TEXT, reason TEXT NOT NULL, message_id TEXT, text TEXT, created_at INTEGER NOT NULL);
    `);
  }

  // ------------------------------------------------------------ users
  createUser(row: UserRow) {
    this.db.prepare('INSERT INTO users (id, username, pass_hash, salt, created_at, data) VALUES (?, ?, ?, ?, ?, ?)')
      .run(row.id, row.username, row.passHash, row.salt, row.createdAt, JSON.stringify(row.data));
  }

  createUserWithHome(row: UserRow, room: RoomRecord) {
    this.db.exec('BEGIN');
    try {
      this.createUser(row);
      this.db.prepare('INSERT INTO rooms (id, owner_id, kind, data) VALUES (?, ?, ?, ?)')
        .run(room.id, room.ownerId, room.kind, JSON.stringify(room));
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  private toUser(r: any): UserRow | null {
    if (!r) return null;
    return { id: r.id, username: r.username, passHash: r.pass_hash, salt: r.salt, createdAt: r.created_at, data: JSON.parse(r.data) };
  }

  userById(id: string) { return this.toUser(this.db.prepare('SELECT * FROM users WHERE id = ?').get(id)); }
  userByName(name: string) { return this.toUser(this.db.prepare('SELECT * FROM users WHERE username = ?').get(name)); }

  saveUserData(id: string, data: UserData) {
    this.db.prepare('UPDATE users SET data = ? WHERE id = ?').run(JSON.stringify(data), id);
  }

  quizResults(userId: string): QuizComparison[] {
    return this.db.prepare(`
      WITH mine AS (SELECT * FROM quiz_results WHERE user_id = ?),
      peers AS (
        SELECT r.* FROM quiz_results r JOIN users u ON u.id = r.user_id
        WHERE r.user_id != ? AND (r.kind = 'trivia' OR COALESCE(json_extract(u.data, '$.traitsPublic'), 1))
      )
      SELECT mine.quiz_id AS quizId, mine.kind, mine.outcome, mine.score, mine.question_count AS questionCount,
        COUNT(peers.user_id) AS comparedPlayers,
        COUNT(CASE WHEN peers.outcome = mine.outcome OR peers.score = mine.score THEN 1 END) AS matchingPlayers
      FROM mine
      LEFT JOIN peers ON peers.quiz_id = mine.quiz_id AND peers.kind = mine.kind
        AND peers.question_count IS mine.question_count
      GROUP BY mine.kind, mine.quiz_id
      ORDER BY mine.completed_at DESC, mine.kind, mine.quiz_id
    `).all(userId, userId) as QuizComparison[];
  }

  sharedTraitsFromOthers(userId: string): Record<string, string>[] {
    const rows = this.db.prepare(`SELECT json_extract(data, '$.traits') AS traits FROM users
      WHERE id != ? AND COALESCE(json_extract(data, '$.traitsPublic'), 1)
      AND json_type(data, '$.traits') = 'object'`).all(userId) as { traits: string }[];
    return rows.map(row => JSON.parse(row.traits));
  }

  /** Residents per settlement id. */
  settlementCounts(): Record<string, number> {
    // Alias it `place`, not `id`: GROUP BY would pick the users table's own id column.
    const rows = this.db.prepare(`SELECT json_extract(data, '$.settlement') AS place, COUNT(*) AS n FROM users
      WHERE json_extract(data, '$.settlement') IS NOT NULL GROUP BY place`).all() as { place: string; n: number }[];
    return Object.fromEntries(rows.map((r) => [r.place, Number(r.n)]));
  }

  /** Where each of these players lives (their settlement id, or null). */
  settlementsOf(ids: string[]): Record<string, string | null> {
    const out: Record<string, string | null> = {};
    const stmt = this.db.prepare("SELECT json_extract(data, '$.settlement') AS place FROM users WHERE id = ?");
    for (const id of ids) out[id] = ((stmt.get(id) as { place: string | null } | undefined)?.place) ?? null;
    return out;
  }

  usernames(ids: string[]): Record<string, string> {
    const out: Record<string, string> = {};
    const stmt = this.db.prepare('SELECT username FROM users WHERE id = ?');
    for (const id of ids) {
      const r = stmt.get(id) as { username: string } | undefined;
      if (r) out[id] = r.username;
    }
    return out;
  }

  // ------------------------------------------------------------ sessions
  createSession(token: string, userId: string) {
    this.db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, userId, Date.now());
  }
  sessionUser(token: string): string | null {
    const r = this.db.prepare('SELECT user_id FROM sessions WHERE token = ?').get(token) as { user_id: string } | undefined;
    return r?.user_id ?? null;
  }
  deleteSession(token: string) { this.db.prepare('DELETE FROM sessions WHERE token = ?').run(token); }

  // ------------------------------------------------------------ rooms
  savePetTransfer(id: string, data: UserData, room: RoomRecord) {
    this.db.exec('BEGIN');
    try {
      this.saveUserData(id, data);
      this.saveRoom(room);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  /** Save a player and their home together, so neither is saved without the other. */
  saveUserWithRoom(id: string, data: UserData, room: RoomRecord, ...more: RoomRecord[]) {
    this.saveHomeChange(id, data, [room, ...more], []);
  }

  saveHomeChange(id: string, data: UserData, rooms: RoomRecord[], removed: string[]) {
    this.db.exec('BEGIN');
    try {
      this.saveUserData(id, data);
      for (const r of rooms) this.saveRoom(r);
      for (const id of removed) this.db.prepare('DELETE FROM rooms WHERE id = ?').run(id);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  saveRoom(room: RoomRecord) {
    this.db.prepare('INSERT INTO rooms (id, owner_id, kind, data) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data')
      .run(room.id, room.ownerId, room.kind, JSON.stringify(room));
  }
  room(id: string): RoomRecord | null {
    const r = this.db.prepare('SELECT data FROM rooms WHERE id = ?').get(id) as { data: string } | undefined;
    return r ? JSON.parse(r.data) : null;
  }
  /** The addresses homes hold in a place (shared/backdrops.ts), with each home's id. */
  addressesIn(place: string): { id: string; address: Address; ownerId: string | null }[] {
    const rows = this.db.prepare(`SELECT id, json_extract(data, '$.address') AS address, json_extract(data, '$.ownerId') AS owner FROM rooms
      WHERE kind = 'apartment' AND json_extract(data, '$.address.place') = ?`).all(place) as { id: string; address: string; owner: string | null }[];
    return rows.map((r) => ({ id: r.id, address: JSON.parse(r.address), ownerId: r.owner }));
  }
  allRooms(): RoomRecord[] {
    return (this.db.prepare('SELECT data FROM rooms').all() as { data: string }[]).map((r) => JSON.parse(r.data));
  }

  // ------------------------------------------------------------ guestbook
  posts(roomId: string, limit = 60): GuestbookPost[] {
    return (this.db.prepare('SELECT * FROM guestbook WHERE room_id = ? ORDER BY created_at DESC, id DESC LIMIT ?').all(roomId, limit) as any[])
      .map((r) => ({ id: r.id, roomId: r.room_id, authorId: r.author_id, authorName: r.author_name, text: r.text, colour: r.colour, createdAt: r.created_at }));
  }
  addPost(p: Omit<GuestbookPost, 'id'>): GuestbookPost {
    const res = this.db.prepare('INSERT INTO guestbook (room_id, author_id, author_name, text, colour, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(p.roomId, p.authorId, p.authorName, p.text, p.colour, p.createdAt);
    return { ...p, id: Number(res.lastInsertRowid) };
  }
  post(id: number): GuestbookPost | null {
    const r = this.db.prepare('SELECT * FROM guestbook WHERE id = ?').get(id) as any;
    return r ? { id: r.id, roomId: r.room_id, authorId: r.author_id, authorName: r.author_name, text: r.text, colour: r.colour, createdAt: r.created_at } : null;
  }
  deletePost(id: number) { this.db.prepare('DELETE FROM guestbook WHERE id = ?').run(id); }

  // ------------------------------------------------------------ friends
  friendIds(userId: string): string[] {
    return (this.db.prepare('SELECT b FROM friends WHERE a = ?').all(userId) as { b: string }[]).map((r) => r.b);
  }
  areFriends(a: string, b: string): boolean {
    return !!this.db.prepare('SELECT 1 FROM friends WHERE a = ? AND b = ?').get(a, b);
  }
  addFriendship(a: string, b: string) {
    const stmt = this.db.prepare('INSERT OR IGNORE INTO friends (a, b) VALUES (?, ?)');
    stmt.run(a, b); stmt.run(b, a);
    this.db.prepare('DELETE FROM friend_requests WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)').run(a, b, b, a);
  }
  removeFriendship(a: string, b: string) {
    this.db.prepare('DELETE FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)').run(a, b, b, a);
  }
  addRequest(from: string, to: string) {
    this.db.prepare('INSERT OR IGNORE INTO friend_requests (from_id, to_id, created_at) VALUES (?, ?, ?)').run(from, to, Date.now());
  }
  hasRequest(from: string, to: string) {
    return !!this.db.prepare('SELECT 1 FROM friend_requests WHERE from_id = ? AND to_id = ?').get(from, to);
  }
  deleteRequest(from: string, to: string) {
    this.db.prepare('DELETE FROM friend_requests WHERE from_id = ? AND to_id = ?').run(from, to);
  }
  incoming(userId: string): string[] {
    return (this.db.prepare('SELECT from_id FROM friend_requests WHERE to_id = ?').all(userId) as { from_id: string }[]).map((r) => r.from_id);
  }
  outgoing(userId: string): string[] {
    return (this.db.prepare('SELECT to_id FROM friend_requests WHERE from_id = ?').all(userId) as { to_id: string }[]).map((r) => r.to_id);
  }

  // ------------------------------------------------------------ safety
  blocked(userId: string): string[] {
    return (this.db.prepare('SELECT blocked_id FROM blocks WHERE user_id = ?').all(userId) as { blocked_id: string }[]).map((r) => r.blocked_id);
  }
  blockedBy(userId: string): string[] {
    return (this.db.prepare('SELECT user_id FROM blocks WHERE blocked_id = ?').all(userId) as { user_id: string }[]).map((r) => r.user_id);
  }
  block(userId: string, target: string) { this.db.prepare('INSERT OR IGNORE INTO blocks (user_id, blocked_id) VALUES (?, ?)').run(userId, target); }
  unblock(userId: string, target: string) { this.db.prepare('DELETE FROM blocks WHERE user_id = ? AND blocked_id = ?').run(userId, target); }
  report(r: { reporterId: string; targetId: string; roomId: string | null; reason: string; messageId?: string; text?: string }) {
    this.db.prepare('INSERT INTO reports (reporter_id, target_id, room_id, reason, message_id, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(r.reporterId, r.targetId, r.roomId, r.reason, r.messageId ?? null, r.text ?? null, Date.now());
  }
}
