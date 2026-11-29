import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { ART_LIMIT, BRASS_COST, KUDOS_ALLOWANCE, WEEK, kudosWeek, type PixelArt, type WorkCard, type CardId, type KudosAllowance, type WorkStand } from '../shared/creative';

export class CreativeStore {
  constructor(private db: DatabaseSync) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS work_cards (
        owner TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(owner, id));
      CREATE TABLE IF NOT EXISTS kudos_gifts (
        giver TEXT NOT NULL, maker TEXT NOT NULL, week INTEGER NOT NULL, card TEXT NOT NULL,
        revision TEXT NOT NULL, request_id TEXT NOT NULL, remaining INTEGER NOT NULL,
        PRIMARY KEY(giver, maker, week), UNIQUE(giver, request_id));
      CREATE INDEX IF NOT EXISTS kudos_received ON kudos_gifts(maker, week);
      CREATE TABLE IF NOT EXISTS kudos_brass (owner TEXT PRIMARY KEY, cost INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS work_suspended (owner TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS pixel_art (
        owner TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(owner, id));
      CREATE TABLE IF NOT EXISTS pixel_removed (
        revision TEXT PRIMARY KEY, owner TEXT NOT NULL, id TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS pixel_removed_images (
        owner TEXT NOT NULL, pixels TEXT NOT NULL, PRIMARY KEY(owner, pixels));
    `);
  }

  transaction<T>(write: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = write();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      // If SQLite has already rolled back (disk full, busy), ROLLBACK throws too: keep the original error.
      try { this.db.exec('ROLLBACK'); } catch { /* already rolled back */ }
      throw error;
    }
  }

  cards(owner: string): WorkCard[] {
    const rows = this.db.prepare('SELECT data FROM work_cards WHERE owner = ? ORDER BY id').all(owner) as { data: string }[];
    return rows.map(row => JSON.parse(String(row.data)));
  }

  suspended(owner: string) {
    return !!this.db.prepare('SELECT 1 FROM work_suspended WHERE owner = ?').get(owner);
  }

  setCard(owner: string, id: CardId, card: WorkCard | null) {
    if (card) this.db.prepare('INSERT OR REPLACE INTO work_cards VALUES (?, ?, ?)').run(owner, id, JSON.stringify(card));
    else this.db.prepare('DELETE FROM work_cards WHERE owner = ? AND id = ?').run(owner, id);
  }

  suspend(owner: string) {
    this.db.prepare('INSERT OR IGNORE INTO work_suspended VALUES (?)').run(owner);
    this.db.prepare('DELETE FROM work_cards WHERE owner = ?').run(owner);
  }

  private sent(giver: string, week: number) {
    const row = this.db.prepare('SELECT count(*) AS n FROM kudos_gifts WHERE giver = ? AND week = ?').get(giver, week) as { n: number };
    return row.n;
  }

  private received(maker: string, week?: number) {
    const query = 'SELECT count(*) AS n FROM kudos_gifts WHERE maker = ?';
    const row = (week === undefined ? this.db.prepare(query).get(maker) : this.db.prepare(query + ' AND week = ?').get(maker, week)) as { n: number };
    return row.n;
  }

  brass(owner: string) {
    const row = this.db.prepare('SELECT cost FROM kudos_brass WHERE owner = ?').get(owner) as { cost: number } | undefined;
    return row?.cost ?? 0;
  }

  allowance(giver: string, now = Date.now()): KudosAllowance {
    const week = kudosWeek(now);
    return { remaining: KUDOS_ALLOWANCE - this.sent(giver, week), resetAt: week + WEEK };
  }

  stand(giver: string, maker: string, ownerName: string, moderator: boolean, now = Date.now()): WorkStand {
    const week = kudosWeek(now);
    const owner = giver === maker;
    const brass = this.brass(maker);
    return {
      cards: this.cards(maker), owner, moderator, ownerName, brass: !!brass,
      remaining: KUDOS_ALLOWANCE - this.sent(giver, week), resetAt: week + WEEK,
      given: !!this.db.prepare('SELECT 1 FROM kudos_gifts WHERE giver = ? AND maker = ? AND week = ?').get(giver, maker, week),
      ...(owner ? { earned: this.received(maker) - brass, received: this.received(maker, week) } : {}),
    };
  }

  give(giver: string, maker: string, id: CardId, revision: string, request: string, now = Date.now()) {
    return this.transaction(() => {
      const existing = this.db.prepare('SELECT maker, card, revision FROM kudos_gifts WHERE giver = ? AND request_id = ?').get(giver, request) as
        { maker: string; card: string; revision: string } | undefined;
      if (existing) return existing.maker === maker && existing.card === id && existing.revision === revision ? null : 'That request was already used';
      if (giver === maker) return 'Give Kudos to another maker';
      if (!this.cards(maker).some(card => card.id === id && card.revision === revision)) return 'That card has changed. Reopen the stand.';
      const week = kudosWeek(now);
      const remaining = KUDOS_ALLOWANCE - this.sent(giver, week);
      if (remaining <= 0) return 'You have given all your Kudos for this week';
      if (this.db.prepare('SELECT 1 FROM kudos_gifts WHERE giver = ? AND maker = ? AND week = ?').get(giver, maker, week)) return 'You already gave this maker Kudos this week';
      this.db.prepare('INSERT INTO kudos_gifts VALUES (?, ?, ?, ?, ?, ?, ?)').run(giver, maker, week, id, revision, request, remaining - 1);
      return null;
    });
  }

  redeem(owner: string) {
    return this.transaction(() => {
      if (this.brass(owner)) return true;
      if (this.received(owner) < BRASS_COST) return false;
      this.db.prepare('INSERT INTO kudos_brass VALUES (?, ?)').run(owner, BRASS_COST);
      return true;
    });
  }

  designs(owner: string): PixelArt[] {
    const rows = this.db.prepare('SELECT data FROM pixel_art WHERE owner = ? ORDER BY rowid').all(owner) as { data: string }[];
    return rows.map(row => JSON.parse(row.data));
  }

  design(owner: string, id: string): PixelArt | undefined {
    const row = this.db.prepare('SELECT data FROM pixel_art WHERE owner = ? AND id = ?').get(owner, id) as { data: string } | undefined;
    return row && JSON.parse(row.data);
  }

  /** A moderator's removal covers the whole design, whatever is saved over it later, and any copy of the same image. */
  removed(owner: string, art: Pick<PixelArt, 'id' | 'revision' | 'pixels'>) {
    return !!this.db.prepare('SELECT 1 FROM pixel_removed WHERE revision = ? OR (owner = ? AND id = ?)').get(art.revision, owner, art.id)
      || !!this.db.prepare('SELECT 1 FROM pixel_removed_images WHERE owner = ? AND pixels = ?').get(owner, art.pixels);
  }

  removeRevision(owner: string, art: Pick<PixelArt, 'id' | 'revision' | 'pixels'>) {
    this.db.prepare('INSERT OR IGNORE INTO pixel_removed VALUES (?, ?, ?)').run(art.revision, owner, art.id);
    this.db.prepare('INSERT OR IGNORE INTO pixel_removed_images VALUES (?, ?)').run(owner, art.pixels);
  }

  saveDesign(owner: string, art: Omit<PixelArt, 'id' | 'revision'>, id?: string, expected?: string) {
    const previous = id ? this.design(owner, id) : undefined;
    if (id && (!previous || previous.revision !== expected || previous.kind !== art.kind)) return null;
    if (!id && this.designs(owner).length >= ART_LIMIT) return null;
    const result = { ...art, id: id ?? randomUUID(), revision: randomUUID() };
    this.db.prepare(`INSERT INTO pixel_art VALUES (?, ?, ?)
      ON CONFLICT(owner, id) DO UPDATE SET data = excluded.data`).run(owner, result.id, JSON.stringify(result));
    return result;
  }

  deleteDesign(owner: string, id: string) {
    this.db.prepare('DELETE FROM pixel_art WHERE owner = ? AND id = ?').run(owner, id);
  }
}
