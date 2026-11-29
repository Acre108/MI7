// Which screen opens for each game in the shared listing (shared/minigames.ts).
// A new game adds its listing there, its server module in server/minigames/, and a line here.

import { openChimes } from './chimes';
import { openMemory } from './memory';
import { openReversi } from './reversi';
import { openGo } from './go';
import { openWerewolf } from './werewolf';
import { FURNITURE } from '../../../shared/catalogue';
import { state } from '../state';
import { btn, h, modal, toast } from '../ui/dom';
import { seatedBoardTables } from './boardTable';

export const GAME_LAUNCHERS: Record<string, () => void> = {
  memory: openMemory,
  chimes: openChimes,
  reversi: openReversi,
  go: openGo,
  werewolf: () => void openWerewolf(),
};

export function openTableGames(tableId?: string) {
  const tables = seatedBoardTables().filter(table => !tableId || table.uid === tableId);
  if (!tables.length) { toast('Sit next to this table to play.', 'warn'); return; }
  if (tables.length > 1) {
    const menu = modal('Choose a table', h('div', { class: 'stack' }, tables.map(table =>
      btn(FURNITURE[table.def].name, () => { menu.close(); openTableGames(table.uid); }))));
    return;
  }
  const table = tables[0];
  const board = state.boardGames.find(board => board.tableId === table.uid);
  if (board?.phase === 'waiting' || board?.phase === 'playing') {
    void (board.game === 'go' ? openGo(table.uid) : openReversi(table.uid));
    return;
  }
  const menu = modal(FURNITURE[table.def].name, h('div', { class: 'row tight' },
    btn('Reversi', () => { menu.close(); void openReversi(table.uid); }, 'primary'),
    btn('Go', () => { menu.close(); void openGo(table.uid); }, 'primary')));
}
