// The post office: saves letters, lists a player's post, marks letters read and throws them
// away. Letters are written in the caller's transaction where it matters (Werewolf saves a
// game and its dusk letters together), so `insert` doesn't open one of its own.

import { randomUUID } from 'node:crypto';
import { POST_KEEP, type Letter } from '../shared/post';
import type { Store } from './store';

export interface NewLetter extends Omit<Letter, 'id' | 'sentAt' | 'readAt'> { to: string }

export class PostOffice {
  constructor(private store: Store) {
    store.db.exec(`
      CREATE TABLE IF NOT EXISTS post (
        id TEXT PRIMARY KEY, recipient TEXT NOT NULL, sent_at INTEGER NOT NULL, read_at INTEGER, data TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS post_recipient ON post(recipient, sent_at);
    `);
  }

  /** Save letters. Call inside the caller's transaction when they must land with other changes. */
  insert(letters: NewLetter[], now: number): string[] {
    const stmt = this.store.db.prepare('INSERT INTO post (id, recipient, sent_at, read_at, data) VALUES (?, ?, ?, NULL, ?)');
    const recipients = new Set<string>();
    for (const { to, ...letter } of letters) {
      stmt.run(randomUUID(), to, now, JSON.stringify(letter));
      recipients.add(to);
    }
    for (const to of recipients) this.trim(to);
    return [...recipients];
  }

  /** Keep the newest `POST_KEEP` letters; unread ones are never thrown away. */
  private trim(to: string) {
    this.store.db.prepare(`DELETE FROM post WHERE recipient = ? AND read_at IS NOT NULL AND id NOT IN
      (SELECT id FROM post WHERE recipient = ? ORDER BY sent_at DESC LIMIT ?)`).run(to, to, POST_KEEP);
  }

  list(to: string): Letter[] {
    const rows = this.store.db.prepare('SELECT id, sent_at, read_at, data FROM post WHERE recipient = ? ORDER BY sent_at DESC, rowid DESC')
      .all(to) as { id: string; sent_at: number; read_at: number | null; data: string }[];
    return rows.map(r => ({ ...JSON.parse(r.data), id: r.id, sentAt: r.sent_at, readAt: r.read_at }));
  }

  unread(to: string): number {
    return (this.store.db.prepare('SELECT COUNT(*) AS n FROM post WHERE recipient = ? AND read_at IS NULL').get(to) as { n: number }).n;
  }

  read(to: string, id: string, now: number) {
    this.store.db.prepare('UPDATE post SET read_at = ? WHERE id = ? AND recipient = ? AND read_at IS NULL').run(now, id, to);
  }

  discard(to: string, id: string) {
    this.store.db.prepare('DELETE FROM post WHERE id = ? AND recipient = ?').run(id, to);
  }
}
