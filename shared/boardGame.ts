import type { ChessDraw, ChessPiece } from './chess';

export const TABLE_RECONNECT_SECONDS = 120;
export type Disc = 'black' | 'white';
export type Board = (Disc | null)[];
export type BoardGameId = 'reversi' | 'go' | 'chess';
export type BoardLocation = { roomId: string; tableId: string };
export type RoomBoards = { game: BoardGameId; tableId: string; board: (Disc | ChessPiece | null)[]; tile: [number, number]; phase: TableMatch['phase'];
  /** Each seat's chair, Black's first: Chess turns the board so White's side faces White. */
  chairs?: [number, number][] }[];
/** How a match ended. Only `score` and `checkmate` wins count towards a prize. */
export type TableResult = { reason: 'score' | 'checkmate' | 'resignation' | 'abandoned' | 'draw'; winner: Disc | null; draw?: ChessDraw };
export interface TableSeat { id: string; name: string; ready: boolean; awayUntil: number | null; chair: [number, number] }
/** A match at a table. `C` is what stands on a square: a disc or stone, or a chess piece. */
export interface TableMatch<C = Disc> extends BoardLocation {
  id: string;
  tile: [number, number];
  revision: number;
  seats: TableSeat[];
  board: (C | null)[];
  turn: Disc;
  phase: 'waiting' | 'playing' | 'finished';
  result: TableResult | null;
  lastMove: number | null;
}

export type TablePosition<M extends TableMatch<unknown>> = Omit<M, 'id' | keyof BoardLocation | 'tile' | 'revision' | 'seats' | 'phase' | 'result'>;
export type TableAction =
  | { kind: 'open'; id?: string; revision?: number }
  | { kind: 'join' | 'ready' | 'leave' | 'rematch'; id: string; revision: number };
export type MoveAction = { kind: 'move'; id: string; revision: number; square: number };
export const otherDisc = (disc: Disc): Disc => disc === 'black' ? 'white' : 'black';
export const discForSeat = (seat: number): Disc => seat === 0 ? 'black' : 'white';
/** Whether a result earns the winner the game's prize: a game played out, not resigned or left. */
export const countsAsWin = (result: TableResult | null) =>
  Boolean(result?.winner && (result.reason === 'score' || result.reason === 'checkmate'));
