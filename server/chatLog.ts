// Each location's chat log: what's been said there lately, kept in memory and sent with the
// room (RoomSnapshot.chat), so someone arriving sees the conversation they've walked into.
// It outlives the live room (rooms are dropped when empty) but not a server restart.

import { CHAT_LOG_HOURS, CHAT_LOG_KEEP } from '../shared/protocol';
import type { ChatMessage } from '../shared/types';

const MAX_AGE = CHAT_LOG_HOURS * 60 * 60 * 1000;

export class ChatLogs {
  private logs = new Map<string, ChatMessage[]>();

  add(roomId: string, message: ChatMessage) {
    const log = this.logs.get(roomId) ?? [];
    log.push(message);
    if (log.length > CHAT_LOG_KEEP) log.splice(0, log.length - CHAT_LOG_KEEP);
    this.logs.set(roomId, log);
  }

  /** The room's recent messages, oldest first, leaving out anyone `hide` says no to. */
  recent(roomId: string, now: number, hide: (userId: string) => boolean = () => false): ChatMessage[] {
    const log = this.logs.get(roomId);
    if (!log) return [];
    this.trim(roomId, log, now);
    return log.filter((m) => m.system || !hide(m.userId));
  }

  /** The room has become somewhere else (its owner moved house): forget what was said. */
  clear(roomId: string) { this.logs.delete(roomId); }

  /** Drop what's too old everywhere, and forget rooms nobody has spoken in lately. */
  sweep(now: number) {
    for (const [roomId, log] of this.logs) this.trim(roomId, log, now);
  }

  private trim(roomId: string, log: ChatMessage[], now: number) {
    const first = log.findIndex((m) => now - m.ts <= MAX_AGE);
    if (first === -1) this.logs.delete(roomId);
    else if (first > 0) log.splice(0, first);
  }
}
