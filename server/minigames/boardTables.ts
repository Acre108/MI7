import { randomInt, randomUUID } from 'node:crypto';
import { countsAsWin, discForSeat, otherDisc, TABLE_RECONNECT_SECONDS, type BoardGameId, type BoardLocation, type TableAction, type TableMatch, type TablePosition, type TableResult } from '../../shared/boardGame';
import { GAME_TABLES, gameChairTile, gameTableUid } from '../../shared/commonRoom';
import { grant } from '../economy';
import type { Store, UserRow } from '../store';

const grace = TABLE_RECONNECT_SECONDS * 1000;
export class BoardGameError extends Error {}
export function reject(message: string): never { throw new BoardGameError(message); }

interface TableRules<M extends TableMatch<unknown>, A> {
  name: string;
  prize: string;
  initial(): TablePosition<M>;
  play(match: M, action: A, seat: number): void;
  mayApplyStale?(action: TableAction | A): boolean;
}

export class BoardTables<M extends TableMatch<unknown>, A extends { kind: string; id: string; revision: number }> {
  private readonly table: string;

  constructor(private store: Store, game: BoardGameId, private rules: TableRules<M, A>,
    private changed: (roomId: string, rewarded?: UserRow) => void, now = Date.now()) {
    this.table = `${game}_tables`;
    store.db.exec(`
      CREATE TABLE IF NOT EXISTS ${this.table} (room_id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS ${this.table}_room ON ${this.table}(json_extract(data, '$.roomId'));
      DELETE FROM ${this.table} WHERE json_extract(data, '$.phase') = 'waiting';
    `);
    const rows = this.store.db.prepare(`SELECT room_id, data FROM ${this.table}`).all() as { room_id: string; data: string }[];
    for (const row of rows) {
      const match = JSON.parse(row.data) as M;
      if (!match.tableId && game !== 'chess') {
        match.tableId = gameTableUid(game);
        match.tile = [GAME_TABLES[game].x, GAME_TABLES[game].z];
        match.seats.forEach((seat, index) => {
          const chair = seat.chair as unknown;
          seat.chair = gameChairTile(game, typeof chair === 'number' ? chair : index);
        });
        this.store.db.prepare(`UPDATE ${this.table} SET room_id = ?, data = ? WHERE room_id = ?`)
          .run(this.key(match), JSON.stringify(match), row.room_id);
      }
      if (match.phase === 'finished') continue;
      if (match.seats.some(seat => seat.awayUntil !== null && seat.awayUntil <= now)) {
        this.finish(match, { reason: 'abandoned', winner: null });
      } else {
        for (const seat of match.seats) seat.awayUntil ??= now + grace;
      }
      this.commit(match);
    }
  }

  private key({ roomId, tableId }: BoardLocation) { return JSON.stringify([roomId, tableId]); }

  get(location: BoardLocation): M | null {
    const row = this.store.db.prepare(`SELECT data FROM ${this.table} WHERE room_id = ?`).get(this.key(location)) as { data: string } | undefined;
    return row ? JSON.parse(row.data) : null;
  }

  inRoom(roomId: string): M[] {
    const rows = this.store.db.prepare(`SELECT data FROM ${this.table} WHERE json_extract(data, '$.roomId') = ?`).all(roomId) as { data: string }[];
    return rows.map(row => JSON.parse(row.data));
  }

  private active(): M[] {
    const rows = this.store.db.prepare(`SELECT data FROM ${this.table} WHERE json_extract(data, '$.phase') != 'finished'`)
      .all() as { data: string }[];
    return rows.map(row => JSON.parse(row.data));
  }

  private commit(match: M, winner?: UserRow) {
    const reward = winner && !winner.data.collection.includes(this.rules.prize) ? structuredClone(winner.data) : null;
    match.revision++;
    this.store.db.exec('BEGIN');
    try {
      this.store.db.prepare(`INSERT OR REPLACE INTO ${this.table} (room_id, data) VALUES (?, ?)`)
        .run(this.key(match), JSON.stringify(match));
      if (winner && reward) {
        grant(reward, { tokens: 0, items: [this.rules.prize], label: `Your first ${this.rules.name} win` });
        this.store.saveUserData(winner.id, reward);
      }
      this.store.db.exec('COMMIT');
    } catch (error) {
      this.store.db.exec('ROLLBACK');
      throw error;
    }
    if (winner && reward) winner.data = reward;
    this.changed(match.roomId, reward ? winner : undefined);
  }

  private clear(location: BoardLocation) {
    this.store.db.prepare(`DELETE FROM ${this.table} WHERE room_id = ?`).run(this.key(location));
    this.changed(location.roomId);
  }

  clearFinished(location: BoardLocation) {
    if (this.get(location)?.phase === 'finished') this.clear(location);
  }

  private finish(match: M, result: TableResult) {
    match.phase = 'finished';
    match.result = result;
    for (const seat of match.seats) { seat.ready = false; seat.awayUntil = null; }
  }

  private expire(match: M, now: number) {
    if (match.phase !== 'playing' || !match.seats.some(seat => seat.awayUntil !== null && seat.awayUntil <= now)) return false;
    this.finish(match, { reason: 'abandoned', winner: null });
    this.commit(match);
    return true;
  }

  sweep(now: number) {
    for (const match of this.active()) this.expire(match, now);
  }

  resumeRoom(userId: string, now = Date.now()) {
    this.sweep(now);
    const match = this.active().find(match => match.phase === 'playing' && match.seats.some(seat => seat.id === userId));
    return match ? { roomId: match.roomId, tableId: match.tableId } : null;
  }

  hasSeat(userId: string) {
    this.sweep(Date.now());
    return this.active().some(match => match.seats.some(seat => seat.id === userId));
  }

  arrive(location: BoardLocation, userId: string, now = Date.now()) {
    const match = this.get(location);
    if (!match || match.phase !== 'playing' || this.expire(match, now)) return;
    const seat = match.seats.find(seat => seat.id === userId);
    if (seat?.awayUntil != null) {
      seat.awayUntil = null;
      this.commit(match);
    }
  }

  depart(location: BoardLocation, userId: string, disconnected: boolean, now = Date.now()) {
    const match = this.get(location);
    if (!match) return;
    const index = match.seats.findIndex(seat => seat.id === userId);
    if (index === -1 || this.expire(match, now)) return;
    if (match.phase === 'waiting') {
      match.seats.splice(index, 1);
      if (!match.seats.length) return this.clear(location);
      match.seats[0].ready = false;
    } else if (match.phase === 'playing') {
      if (disconnected) match.seats[index].awayUntil ??= now + grace;
      else this.finish(match, { reason: 'abandoned', winner: null });
    } else {
      if (!match.seats[index].ready) return;
      match.seats[index].ready = false;
    }
    this.commit(match);
  }

  act(location: BoardLocation, user: UserRow, action: TableAction | A, chair: [number, number], tile: [number, number],
    present: (id: string, chair: [number, number]) => boolean,
    lookup: (id: string) => UserRow | null, busyElsewhere: (id: string) => boolean, now = Date.now()) {
    const match = this.get(location);
    if (match && this.expire(match, now)) return match;
    const seat = { id: user.id, name: user.username, ready: false, awayUntil: null, chair };
    if (action.kind === 'open' || action.kind === 'join') {
      if (busyElsewhere(user.id)) reject('You already have a board game seat');
      const occupied = this.active().find(table => table.seats.some(player => player.id === user.id));
      if (occupied) {
        if (occupied.roomId === location.roomId && occupied.tableId === location.tableId) return occupied;
        reject('You already have a board game seat');
      }
    }
    if (action.kind === 'open') {
      if (match && (match.phase !== 'finished' || action.id !== match.id || action.revision !== match.revision)) return match;
      const fresh = {
        ...this.rules.initial(),
        ...location, tile, id: randomUUID(), revision: 0, seats: [seat],
        phase: 'waiting', result: null,
      } as M;
      this.commit(fresh);
      return fresh;
    }
    if (!match || action.id !== match.id) return match;
    if (action.revision !== match.revision && action.kind !== 'ready' && action.kind !== 'rematch'
      && !this.rules.mayApplyStale?.(action)) return match;
    const index = match.seats.findIndex(player => player.id === user.id);
    if (action.kind === 'join') {
      if (match.phase !== 'waiting' || match.seats.length !== 1) reject('There is no open seat');
      if (match.seats[0].chair[0] === chair[0] && match.seats[0].chair[1] === chair[1]) reject('Sit in another chair to join');
      const host = match.seats[0].id;
      if (this.store.blocked(host).includes(user.id) || this.store.blocked(user.id).includes(host)) reject('This table is unavailable');
      match.seats.push(seat);
    } else {
      if (index === -1) reject('Take a seat to play');
      switch (action.kind) {
        case 'ready':
        case 'rematch': {
          const rematch = action.kind === 'rematch';
          if (match.phase !== (rematch ? 'finished' : 'waiting')) return match;
          if (match.seats.length !== 2 || !match.seats.every(player => present(player.id, player.chair))) {
            reject('Both players need to be at the table');
          }
          if (rematch && (match.seats.some(seat => busyElsewhere(seat.id))
            || this.active().some(table => table.seats.some(player => match.seats.some(old => old.id === player.id))))) {
            reject('A player already has a board game seat');
          }
          if (match.seats[index].ready) return match;
          match.seats[index].ready = true;
          if (match.seats.every(player => player.ready)) {
            if (rematch || randomInt(2)) match.seats.reverse();
            match.id = randomUUID();
            Object.assign(match, this.rules.initial(), { phase: 'playing', result: null });
          }
          break;
        }
        case 'leave':
          if (match.phase === 'finished') return match;
          if (match.phase === 'waiting') {
            this.depart(location, user.id, false, now);
            return this.get(location);
          }
          this.finish(match, { reason: 'resignation', winner: otherDisc(discForSeat(index)) });
          break;
        default: {
          if (match.phase === 'finished') return match;
          if (match.phase !== 'playing' || match.seats.some(player => player.awayUntil !== null)) reject('The game is paused or waiting for players');
          this.rules.play(match, action as A, index);
          if (match.result) this.finish(match, match.result);
          break;
        }
      }
    }
    const winner = countsAsWin(match.result) && match.result?.winner
      ? lookup(match.seats[match.result.winner === 'black' ? 0 : 1].id) ?? undefined : undefined;
    this.commit(match, winner);
    return match;
  }
}
