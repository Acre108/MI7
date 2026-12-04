// The post office: saves letters, lists a player's post, marks letters read and throws them
// away. Letters are written in the caller's transaction where it matters (Werewolf saves a
// game and its dusk letters together), so `insert` doesn't open one of its own.
//
// Players can write to each other too (`send`). The server checks who's writing and any
// blocks; this checks the letter itself and the daily limits.

import { randomUUID } from 'node:crypto';
import { filterText } from '../shared/filter';
import {
  letterText, POST_KEEP, POST_PER_DAY, POST_PER_PERSON_PER_DAY, POST_SUBJECT_MAX, POSTCARD_TEXT_MAX, POSTCARDS, type Letter, type PostcardId,
} from '../shared/post';
import type { Store } from './store';

export interface NewLetter extends Omit<Letter, 'id' | 'sentAt' | 'readAt'> { to: string }

export class PostError extends Error {}
const DAY = 86_400_000;
const VISIBLE_POST = `NOT EXISTS (
  SELECT 1 FROM blocks WHERE (user_id = post.recipient AND blocked_id = post.sender)
    OR (user_id = post.sender AND blocked_id = post.recipient)
)`;

export class PostOffice {
  constructor(private store: Store) {
    store.db.exec(`
      CREATE TABLE IF NOT EXISTS post (
        id TEXT PRIMARY KEY, recipient TEXT NOT NULL, sent_at INTEGER NOT NULL, read_at INTEGER, data TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS post_recipient ON post(recipient, sent_at);
    `);
    // Who wrote a letter, for the daily limits. Letters from before players could write have none.
    const columns = store.db.prepare('PRAGMA table_info(post)').all() as { name: string }[];
    if (!columns.some(c => c.name === 'sender')) store.db.exec('ALTER TABLE post ADD COLUMN sender TEXT');
    store.db.exec('CREATE INDEX IF NOT EXISTS post_sender ON post(sender, sent_at)');
  }

  /** Save letters. Call inside the caller's transaction when they must land with other changes. */
  insert(letters: NewLetter[], now: number): string[] {
    const stmt = this.store.db.prepare('INSERT INTO post (id, recipient, sent_at, read_at, data, sender) VALUES (?, ?, ?, NULL, ?, ?)');
    const recipients = new Set<string>();
    for (const { to, ...letter } of letters) {
      stmt.run(randomUUID(), to, now, JSON.stringify(letter), letter.sender?.id ?? null);
      recipients.add(to);
    }
    for (const to of recipients) this.trim(to);
    return [...recipients];
  }

  /** A letter from one player to another. Throws a PostError a player can read if it can't go. */
  send(from: { id: string; name: string }, to: string, fields: { subject: string; text: string; card?: string }, now: number) {
    const card = fields.card ? fields.card as PostcardId : undefined;
    if (card && !Object.hasOwn(POSTCARDS, card)) throw new PostError('Choose one of the postcards');
    const lines = letterText(String(fields.text ?? ''), card ? POSTCARD_TEXT_MAX : undefined).map(line => filterText(line).text).filter(Boolean);
    if (!lines.length) throw new PostError('Write something first');
    const subject = filterText(String(fields.subject ?? '').slice(0, POST_SUBJECT_MAX)).text || (card ? POSTCARDS[card].name : `A letter from ${from.name}`);
    const since = now - DAY;
    const count = (sql: string, ...args: (string | number)[]) => (this.store.db.prepare(sql).get(...args) as { n: number }).n;
    if (count('SELECT COUNT(*) AS n FROM post WHERE sender = ? AND recipient = ? AND sent_at > ?', from.id, to, since) >= POST_PER_PERSON_PER_DAY) {
      throw new PostError(`You’ve sent them ${POST_PER_PERSON_PER_DAY} letters today. Try again tomorrow.`);
    }
    if (count('SELECT COUNT(*) AS n FROM post WHERE sender = ? AND sent_at > ?', from.id, since) >= POST_PER_DAY) {
      throw new PostError(`You’ve sent ${POST_PER_DAY} letters today, which is the most a day allows. Try again tomorrow.`);
    }
    this.insert([{ to, from: from.name, sender: from, subject, lines, ...(card ? { card } : {}) }], now);
  }

  /** Keep the newest `POST_KEEP` letters; unread ones are never thrown away. */
  private trim(to: string) {
    this.store.db.prepare(`DELETE FROM post WHERE recipient = ? AND read_at IS NOT NULL AND id NOT IN
      (SELECT id FROM post WHERE recipient = ? ORDER BY sent_at DESC LIMIT ?)`).run(to, to, POST_KEEP);
  }

  list(to: string): Letter[] {
    const rows = this.store.db.prepare(`SELECT id, sent_at, read_at, data FROM post WHERE recipient = ? AND ${VISIBLE_POST} ORDER BY sent_at DESC, rowid DESC`)
      .all(to) as { id: string; sent_at: number; read_at: number | null; data: string }[];
    return rows.map(r => ({ ...JSON.parse(r.data), id: r.id, sentAt: r.sent_at, readAt: r.read_at }));
  }

  unread(to: string): number {
    return (this.store.db.prepare(`SELECT COUNT(*) AS n FROM post WHERE recipient = ? AND read_at IS NULL AND ${VISIBLE_POST}`).get(to) as { n: number }).n;
  }

  read(to: string, id: string, now: number) {
    this.store.db.prepare('UPDATE post SET read_at = ? WHERE id = ? AND recipient = ? AND read_at IS NULL').run(now, id, to);
  }

  discard(to: string, id: string) {
    this.store.db.prepare('DELETE FROM post WHERE id = ? AND recipient = ?').run(id, to);
  }

  /** A letter in this player's post, if it's there. */
  letter(to: string, id: string): Letter | null {
    return this.list(to).find(l => l.id === id) ?? null;
  }
}
