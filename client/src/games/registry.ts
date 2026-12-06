// Which screen opens for each game in the shared listing (shared/minigames.ts).
// A new game adds its listing there, its server module in server/minigames/, and a line here.

import { FURNITURE } from '../../../shared/catalogue';
import { state } from '../state';
import { btn, h, modal, toast } from '../ui/dom';
import { seatedBoardTables } from './boardTable';

export const GAME_LAUNCHERS: Record<string, (id?: string) => void> = {
  memory: () => void import('./memory').then(game => game.openMemory()).catch(gameLoadFailed),
  chimes: () => void import('./chimes').then(game => game.openChimes()).catch(gameLoadFailed),
  reversi: id => void import('./reversi').then(game => game.openReversi(id)).catch(gameLoadFailed),
  go: id => void import('./go').then(game => game.openGo(id)).catch(gameLoadFailed),
  chess: id => void import('./chess').then(game => game.openChess(id)).catch(gameLoadFailed),
  werewolf: id => void import('./werewolf').then(game => game.openWerewolf(id)).catch(gameLoadFailed),
};

function gameLoadFailed(error: unknown) {
  console.error(error);
  toast('Couldn’t open the game. Try again in a moment.', 'warn');
}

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
    GAME_LAUNCHERS[board.game](table.uid);
    return;
  }
  const menu = modal(FURNITURE[table.def].name, h('div', { class: 'row tight' },
    btn('Reversi', () => { menu.close(); GAME_LAUNCHERS.reversi(table.uid); }, 'primary'),
    btn('Go', () => { menu.close(); GAME_LAUNCHERS.go(table.uid); }, 'primary'),
    btn('Chess', () => { menu.close(); GAME_LAUNCHERS.chess(table.uid); }, 'primary')));
}
