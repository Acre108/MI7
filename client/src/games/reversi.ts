import { REVERSI_GAME } from '../../../shared/minigames';
import { reversiFlips, reversiScore, REVERSI_SIZE, type ReversiMatch } from '../../../shared/reversi';
import type { MoveAction } from '../../../shared/boardGame';
import { net } from '../net';
import { h } from '../ui/dom';
import { colourName, coordinate, openBoardTable } from './boardTable';

export function openReversi(tableId?: string) {
  return openBoardTable<ReversiMatch, MoveAction>({
    game: REVERSI_GAME, size: REVERSI_SIZE, event: 'reversi.changed',
    fetch: location => net.request('reversi.table', location),
    action: (location, action) => net.request('reversi.action', { ...location, action }),
    position(match, ui) {
      const { board, turn, id, revision, lastMove, passed, seats } = match;
      const score = reversiScore(board);
      const status = passed ? `Last move ${coordinate(lastMove!, REVERSI_SIZE)}. ${colourName(passed)} has no legal move and passes. ${ui.myTurn ? 'Your turn.' : `${seats[turn === 'black' ? 0 : 1].name} to move.`}` : undefined;
      return {
        status,
        score: disc => h('strong', { 'aria-label': `${score[disc]} ${disc} discs` }, score[disc]),
        cell(square) {
          const disc = board[square];
          const legal = ui.myTurn && reversiFlips(board, square, turn).length > 0;
          return {
            disc, label: disc ?? (legal ? 'legal move' : 'empty'),
            classes: square === lastMove ? 'reversi-last' : legal ? 'reversi-legal' : '',
            action: legal ? () => ui.act({ kind: 'move', id, revision, square }) : undefined,
          };
        },
      };
    },
  }, tableId);
}
