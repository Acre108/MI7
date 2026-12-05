import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { PostError } from './post';
import type { Store } from './store';

type Message = { to: string; subject: string; text: string; id: string };
type Deliver = (message: Message) => Promise<void>;
const MINUTE = 60_000;
const RETRY_LIMIT = 12 * 60 * MINUTE;
const hash = (text: string) => createHash('sha256').update(text).digest('hex');

export function werewolfMailFromEnv(store: Store) {
  const key = process.env.WEREWOLF_RESEND_KEY;
  const from = process.env.WEREWOLF_MAIL_FROM;
  const url = process.env.WEREWOLF_GAME_URL;
  if (!key || !from || !url || !URL.canParse(url) || new URL(url).protocol !== 'https:') return new WerewolfMail(store, null, '');
  const gameUrl = new URL(url);
  if (gameUrl.username || gameUrl.password || gameUrl.search || gameUrl.hash) return new WerewolfMail(store, null, '');
  return new WerewolfMail(store, async message => {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(8_000),
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': message.id },
      body: JSON.stringify({ from, to: [message.to], subject: message.subject, text: message.text }),
    });
    if (!response.ok) throw new Error('Mail delivery failed');
  }, url);
}

export class WerewolfMail {
  private sending = false;
  private nextPoll = 0;

  constructor(private store: Store, private deliver: Deliver | null, private url: string) {
    store.db.exec(`
      CREATE TABLE IF NOT EXISTS werewolf_email (
        user_id TEXT PRIMARY KEY, address TEXT NOT NULL, last_sent INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS werewolf_email_pending (
        user_id TEXT PRIMARY KEY, address TEXT NOT NULL, digest TEXT NOT NULL, expires INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS werewolf_email_throttle (key TEXT PRIMARY KEY, until INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS werewolf_email_queue (
        user_id TEXT PRIMARY KEY, id TEXT NOT NULL, due INTEGER NOT NULL, expires INTEGER NOT NULL
      );
    `);
  }

  status(userId: string, now = Date.now()) {
    const enabled = !!this.store.db.prepare('SELECT 1 FROM werewolf_email WHERE user_id = ?').get(userId);
    const pending = !!this.store.db.prepare('SELECT 1 FROM werewolf_email_pending WHERE user_id = ? AND expires > ?').get(userId, now);
    return { available: !!this.deliver, enabled, pending };
  }

  async begin(userId: string, input: string, now = Date.now()) {
    if (!this.deliver) throw new PostError('Email alerts are unavailable on this server.');
    const address = input.trim().toLowerCase();
    // One mailbox per verification, with no header syntax or display name.
    if (address.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(address)) {
      throw new PostError('Enter a single email address.');
    }
    const keys = [`user:${userId}`, `address:${hash(address)}`];
    const db = this.store.db;
    const throttled = db.prepare('SELECT 1 FROM werewolf_email_throttle WHERE key = ? AND until > ?');
    if (keys.some(key => throttled.get(key, now))) throw new PostError('Wait a few minutes before requesting another code.');
    const throttle = db.prepare('INSERT OR REPLACE INTO werewolf_email_throttle VALUES (?, ?)');
    for (const key of keys) throttle.run(key, now + 5 * MINUTE);
    const code = randomBytes(6).toString('hex');
    const digest = hash(`${userId}:${address}:${code}`);
    db.prepare('INSERT OR REPLACE INTO werewolf_email_pending VALUES (?, ?, ?, ?)').run(userId, address, digest, now + 20 * MINUTE);
    try {
      await this.deliver({
        to: address, id: randomUUID(), subject: 'Confirm Werewolf email alerts',
        text: `Enter this code in Pebble Court’s post panel: ${code}\n\nIf you did not ask for alerts, you can ignore this message.`,
      });
    } catch {
      db.prepare('DELETE FROM werewolf_email_pending WHERE user_id = ? AND digest = ?').run(userId, digest);
      throw new PostError('The code couldn’t be sent. Try again in a few minutes.');
    }
    return this.status(userId, now);
  }

  confirm(userId: string, input: string, now = Date.now()) {
    const db = this.store.db;
    const pending = db.prepare('SELECT address, digest FROM werewolf_email_pending WHERE user_id = ? AND expires > ?')
      .get(userId, now) as { address: string; digest: string } | undefined;
    const candidate = pending && hash(`${userId}:${pending.address}:${input.trim().toLowerCase()}`);
    if (!pending || !candidate || !timingSafeEqual(Buffer.from(pending.digest), Buffer.from(candidate))) {
      throw new PostError('That code didn’t match or has expired.');
    }
    db.prepare('INSERT OR REPLACE INTO werewolf_email VALUES (?, ?, ?)').run(userId, pending.address, now);
    db.prepare('DELETE FROM werewolf_email_pending WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM werewolf_email_queue WHERE user_id = ?').run(userId);
    return this.status(userId, now);
  }

  disable(userId: string) {
    for (const table of ['werewolf_email', 'werewolf_email_pending', 'werewolf_email_queue']) {
      this.store.db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId);
    }
    return this.status(userId);
  }

  /** Called within the same transaction as the Werewolf letters. */
  enqueue(ids: string[], now: number) {
    if (!this.deliver) return;
    const queue = this.store.db.prepare(`INSERT OR IGNORE INTO werewolf_email_queue
      SELECT user_id, ?, MAX(?, last_sent + ?), ? FROM werewolf_email WHERE user_id = ?`);
    for (const userId of ids) queue.run(randomUUID(), now, 15 * MINUTE, now + RETRY_LIMIT, userId);
  }

  async flush(now: number) {
    if (!this.deliver || this.sending || now < this.nextPoll) return;
    this.sending = true;
    this.nextPoll = now + 10_000;
    const db = this.store.db;
    try {
      db.prepare('DELETE FROM werewolf_email_throttle WHERE until <= ?').run(now);
      db.prepare('DELETE FROM werewolf_email_pending WHERE expires <= ?').run(now);
      db.prepare('DELETE FROM werewolf_email_queue WHERE expires <= ?').run(now);
      const due = db.prepare('SELECT user_id, id FROM werewolf_email_queue WHERE due <= ? ORDER BY due LIMIT 8').all(now) as { user_id: string; id: string }[];
      for (const job of due) {
        const destination = db.prepare('SELECT address FROM werewolf_email WHERE user_id = ?').get(job.user_id) as { address: string } | undefined;
        if (!destination) continue;
        try {
          await this.deliver({
            to: destination.address, id: job.id, subject: 'Werewolf post is waiting',
            text: `You have new Werewolf post in Pebble Court. Sign in and open Your post to read it.\n\n${this.url}\n\nTo stop these alerts, turn off email in Your post.`,
          });
          db.prepare('UPDATE werewolf_email SET last_sent = ? WHERE user_id = ? AND address = ?').run(now, job.user_id, destination.address);
          db.prepare('DELETE FROM werewolf_email_queue WHERE id = ?').run(job.id);
        } catch {
          db.prepare('UPDATE werewolf_email_queue SET due = ? WHERE id = ?').run(now + 5 * MINUTE, job.id);
        }
      }
    } finally {
      this.sending = false;
    }
  }
}
