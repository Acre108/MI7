export const TABLE_RECONNECT_SECONDS = 120;
export type Disc = 'black' | 'white';
export type Board = (Disc | null)[];
export type BoardGameId = 'reversi' | 'go';
export type BoardLocation = { roomId: string; tableId: string };
export type RoomBoards = { game: BoardGameId; tableId: string; board: Board; tile: [number, number]; phase: TableMatch['phase'] }[];
export type TableResult = { reason: 'score' | 'resignation' | 'abandoned'; winner: Disc | null };
export interface TableSeat { id: string; name: string; ready: boolean; awayUntil: number | null; chair: [number, number] }
export interface TableMatch extends BoardLocation {
  id: string;
  tile: [number, number];
  revision: number;
  seats: TableSeat[];
  board: Board;
  turn: Disc;
  phase: 'waiting' | 'playing' | 'finished';
  result: TableResult | null;
  lastMove: number | null;
}

export type TablePosition<M extends TableMatch> = Omit<M, 'id' | keyof BoardLocation | 'tile' | 'revision' | 'seats' | 'phase' | 'result'>;
export type TableAction =
  | { kind: 'open'; id?: string; revision?: number }
  | { kind: 'join' | 'ready' | 'leave' | 'rematch'; id: string; revision: number };
export type MoveAction = { kind: 'move'; id: string; revision: number; square: number };
export const otherDisc = (disc: Disc): Disc => disc === 'black' ? 'white' : 'black';
export const discForSeat = (seat: number): Disc => seat === 0 ? 'black' : 'white';
