import { discForSeat, type MoveAction } from '../../shared/boardGame';
import { initialReversiBoard, playReversi, REVERSI_PRIZE, type ReversiMatch } from '../../shared/reversi';
import { BoardTables, reject } from './boardTables';
import type { Store, UserRow } from '../store';

export function reversiTables(store: Store, changed: (roomId: string, winner?: UserRow) => void) {
  return new BoardTables<ReversiMatch, MoveAction>(store, 'reversi', {
    name: 'Reversi',
    prize: REVERSI_PRIZE,
    initial: () => ({ board: initialReversiBoard(), turn: 'black', lastMove: null, passed: null }),
    play(match, action, seat) {
      if (action.kind !== 'move') reject('Unknown Reversi action');
      if (discForSeat(seat) !== match.turn) reject('It is the other player’s turn');
      const move = playReversi(match.board, action.square, match.turn);
      if (!move) reject('Choose a square that flips an opposing disc');
      Object.assign(match, move, { lastMove: action.square });
    },
  }, changed);
}
