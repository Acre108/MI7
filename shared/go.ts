import { otherDisc, type Board, type Disc, type MoveAction, type TableAction, type TableMatch } from './boardGame';

export const GO_SIZE = 9;
export const GO_KOMI = 6.5;
export const GO_WINS = 1;
export const GO_PRIZE = 'go-board';

export interface GoScoring {
  proposal: number;
  dead: number[];
  accepted: [boolean, boolean];
}

export interface GoView extends TableMatch {
  passes: number;
  captured: number[];
  scoring: GoScoring | null;
}

export interface GoMatch extends GoView { history: string[] }
export type GoTurnAction = MoveAction
  | { kind: 'pass' | 'mark' | 'resume'; id: string; revision: number; square?: number }
  | { kind: 'accept'; id: string; revision: number; proposal: number };
export type GoAction = TableAction | GoTurnAction;

export function encodeGoBoard(board: Board) {
  return board.map(stone => stone === 'black' ? 'b' : stone === 'white' ? 'w' : '.').join('');
}

export function initialGoPosition() {
  const board: Board = Array(GO_SIZE ** 2).fill(null);
  return { board, turn: 'black' as const, lastMove: null, captured: [], passes: 0, scoring: null, history: [encodeGoBoard(board)] };
}

function adjacent(i: number): number[] {
  const out: number[] = [];
  if (i % GO_SIZE > 0) out.push(i - 1);
  if (i % GO_SIZE < GO_SIZE - 1) out.push(i + 1);
  if (i >= GO_SIZE) out.push(i - GO_SIZE);
  if (i + GO_SIZE < GO_SIZE ** 2) out.push(i + GO_SIZE);
  return out;
}

export function goGroup(board: Board, start: number) {
  const colour = board[start];
  const points = new Set([start]);
  const liberties = new Set<number>();
  const borders = new Set<Disc>();
  for (const point of points) {
    for (const neighbour of adjacent(point)) {
      const cell = board[neighbour];
      if (cell === colour) points.add(neighbour);
      else if (cell === null) liberties.add(neighbour);
      else borders.add(cell);
    }
  }
  return { points: [...points], liberties: [...liberties], borders };
}

export function placeGoStone(board: Board, square: number, colour: Disc, history: readonly string[]) {
  if (!Number.isInteger(square) || square < 0 || square >= board.length || board[square] !== null) {
    return { error: 'Choose an empty intersection' } as const;
  }
  const next = board.slice();
  next[square] = colour;
  const captured: number[] = [];
  for (const index of adjacent(square)) {
    if (next[index] !== otherDisc(colour)) continue;
    const group = goGroup(next, index);
    if (group.liberties.length) continue;
    for (const point of group.points) next[point] = null;
    captured.push(...group.points);
  }
  if (!goGroup(next, square).liberties.length) return { error: 'That stone would have no liberties' } as const;
  const key = encodeGoBoard(next);
  if (history.includes(key)) return { error: 'That move repeats an earlier board position' } as const;
  return { board: next, captured, key };
}

export function scoreGo(board: Board, dead: readonly number[]) {
  const live = board.slice();
  for (const point of dead) live[point] = null;
  const owner: Board = Array(live.length).fill(null);
  const stones = { black: 0, white: 0 };
  const territory = { black: 0, white: 0 };
  const seen = new Set<number>();
  live.forEach((stone, point) => {
    if (stone) { stones[stone]++; return; }
    if (seen.has(point)) return;
    const region = goGroup(live, point);
    const colour = region.borders.size === 1 ? [...region.borders][0] : null;
    for (const index of region.points) { seen.add(index); owner[index] = colour; }
    if (colour) territory[colour] += region.points.length;
  });
  const totals = { black: stones.black + territory.black, white: stones.white + territory.white + GO_KOMI };
  return { owner, stones, territory, totals, neutral: seen.size - territory.black - territory.white };
}
