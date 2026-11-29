import { otherDisc, TABLE_RECONNECT_SECONDS, type Board, type Disc, type MoveAction, type TableAction, type TableMatch, type TableResult } from './boardGame';
export { discForSeat, otherDisc, type Disc } from './boardGame';

export const REVERSI_SIZE = 8;
export const REVERSI_RECONNECT_SECONDS = TABLE_RECONNECT_SECONDS;
export const REVERSI_PRIZE = 'reversi-board';
export const REVERSI_WINS = 1;

export type ReversiBoard = Board;
export interface ReversiMatch extends TableMatch {
  passed: Disc | null;
}

export type ReversiAction = TableAction | MoveAction;

export function initialReversiBoard(): ReversiBoard {
  const board: ReversiBoard = Array(REVERSI_SIZE ** 2).fill(null);
  const middle = REVERSI_SIZE / 2 - 1;
  board[middle * REVERSI_SIZE + middle] = board[(middle + 1) * REVERSI_SIZE + middle + 1] = 'white';
  board[middle * REVERSI_SIZE + middle + 1] = board[(middle + 1) * REVERSI_SIZE + middle] = 'black';
  return board;
}

const directions = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

export function reversiFlips(board: ReversiBoard, square: number, disc: Disc): number[] {
  if (!Number.isInteger(square) || square < 0 || square >= board.length || board[square] !== null) return [];
  return directions.flatMap(([dx, dy]) => {
    const run: number[] = [];
    let x = square % REVERSI_SIZE + dx;
    let y = Math.floor(square / REVERSI_SIZE) + dy;
    while (x >= 0 && x < REVERSI_SIZE && y >= 0 && y < REVERSI_SIZE) {
      const index = y * REVERSI_SIZE + x;
      if (board[index] === disc) return run;
      if (board[index] === null) break;
      run.push(index);
      x += dx;
      y += dy;
    }
    return [];
  });
}

export function reversiScore(board: ReversiBoard) {
  const score = { black: 0, white: 0 };
  for (const disc of board) if (disc) score[disc]++;
  return score;
}

export function playReversi(board: ReversiBoard, square: number, disc: Disc) {
  const flips = reversiFlips(board, square, disc);
  if (!flips.length) return null;
  const next = board.slice();
  for (const index of [square, ...flips]) next[index] = disc;
  const opponent = otherDisc(disc);
  if (next.some((_, index) => reversiFlips(next, index, opponent).length)) {
    return { board: next, turn: opponent, passed: null, result: null };
  }
  if (next.some((_, index) => reversiFlips(next, index, disc).length)) {
    return { board: next, turn: disc, passed: opponent, result: null };
  }
  const { black, white } = reversiScore(next);
  const result: TableResult = { reason: 'score', winner: black === white ? null : black > white ? 'black' : 'white' };
  return { board: next, turn: opponent, passed: null, result };
}
