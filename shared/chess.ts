// Chess rules for the table games (docs/plan-table-games.md). The server plays by
// these and the board screen previews with them, so both always agree.
//
// Squares run 0 = a8 to 63 = h1, row by row from Black's side, as a FEN board reads.
// White pieces are capital letters, Black's lower case. Checked against the standard
// perft counts in tests/chess.test.ts.

import { otherDisc, type Disc, type TableAction, type TableMatch } from './boardGame';

export const CHESS_SIZE = 8;
export const CHESS_WINS = 1;
export const CHESS_PRIZE = 'chess-set';
/** Half-moves without a pawn move or capture before the game is drawn (fifty each). */
export const CHESS_FIFTY_MOVES = 100;
/** Times a position may occur before the game is drawn. */
export const CHESS_REPETITIONS = 3;

export type ChessPiece = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K' | 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type ChessBoard = (ChessPiece | null)[];
export type Promotion = 'q' | 'r' | 'b' | 'n';
export const PROMOTIONS: readonly Promotion[] = ['q', 'r', 'b', 'n'];

export interface ChessPosition {
  board: ChessBoard;
  turn: Disc;
  /** Castling still allowed, as in FEN: any of KQkq, or '' for none. */
  castling: string;
  /** The square a pawn skipped on the last move, or null. */
  enPassant: number | null;
  /** Half-moves since the last pawn move or capture. */
  halfmove: number;
  fullmove: number;
}

export interface ChessMove { from: number; to: number; promotion?: Promotion }

export type ChessDraw = 'stalemate' | 'material' | 'repetition' | 'fifty' | 'agreement';

export interface ChessView extends TableMatch<ChessPiece>, Omit<ChessPosition, 'board' | 'turn'> {
  /** Where the last move started (`lastMove` is where it ended). */
  lastFrom: number | null;
  /** The last move in words, as `describeChessMove` says it: "knight to f3". */
  lastSaid: string | null;
  /** Every move so far, in algebraic notation. */
  moves: string[];
  /** The side whose draw offer is waiting for an answer. */
  drawOffer: Disc | null;
}
export interface ChessMatch extends ChessView {
  /** Every position so far, for repetition. */
  history: string[];
}

export type ChessTurnAction =
  | { kind: 'move'; id: string; revision: number; from: number; to: number; promotion?: Promotion }
  | { kind: 'draw' | 'decline'; id: string; revision: number };
export type ChessAction = TableAction | ChessTurnAction;

export const pieceColour = (piece: ChessPiece): Disc => piece === piece.toUpperCase() ? 'white' : 'black';
const kindOf = (piece: ChessPiece) => piece.toLowerCase() as Lowercase<ChessPiece>;
const pieceFor = (kind: string, colour: Disc) => (colour === 'white' ? kind.toUpperCase() : kind) as ChessPiece;
const file = (square: number) => square & 7;
const row = (square: number) => square >> 3;

/** "e4", "a8". */
export const squareName = (square: number) => `${'abcdefgh'[file(square)]}${8 - row(square)}`;
export const squareAt = (name: string) => {
  const f = 'abcdefgh'.indexOf(name[0]);
  const r = Number(name[1]);
  return f < 0 || !(r >= 1 && r <= 8) ? -1 : (8 - r) * 8 + f;
};

export const PIECE_NAMES: Record<Lowercase<ChessPiece>, string> = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king',
};

export const CHESS_START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function chessFromFen(fen: string): ChessPosition {
  const [placement, active, castling, passant, half, full] = fen.trim().split(/\s+/);
  const board: ChessBoard = [];
  for (const char of placement.replace(/\//g, '')) {
    if (/\d/.test(char)) board.push(...Array<null>(Number(char)).fill(null));
    else board.push(char as ChessPiece);
  }
  if (board.length !== 64) throw new Error(`Bad FEN board: ${fen}`);
  return {
    board,
    turn: active === 'b' ? 'black' : 'white',
    castling: castling === '-' || !castling ? '' : castling,
    enPassant: passant && passant !== '-' ? squareAt(passant) : null,
    halfmove: Number(half ?? 0),
    fullmove: Number(full ?? 1),
  };
}

export const initialChessPosition = () => chessFromFen(CHESS_START);

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

/** The square `dx` files and `dy` rows from `square`, or -1 off the board. */
function step(square: number, dx: number, dy: number) {
  const x = file(square) + dx, y = row(square) + dy;
  return x < 0 || x > 7 || y < 0 || y > 7 ? -1 : y * 8 + x;
}

/** Whether `by` attacks `square`. */
export function attacked(board: ChessBoard, square: number, by: Disc): boolean {
  const own = (kind: string) => pieceFor(kind, by);
  const pawnRow = by === 'white' ? 1 : -1;
  for (const dx of [-1, 1]) {
    const from = step(square, dx, pawnRow);
    if (from >= 0 && board[from] === own('p')) return true;
  }
  for (const [dx, dy] of KNIGHT) {
    const from = step(square, dx, dy);
    if (from >= 0 && board[from] === own('n')) return true;
  }
  for (const [dx, dy] of KING) {
    const from = step(square, dx, dy);
    if (from >= 0 && board[from] === own('k')) return true;
  }
  for (const [lines, sliders] of [[ROOK, ['r', 'q']], [BISHOP, ['b', 'q']]] as const) {
    for (const [dx, dy] of lines) {
      let from = step(square, dx, dy);
      while (from >= 0) {
        const piece = board[from];
        if (piece) {
          if (pieceColour(piece) === by && (sliders as readonly string[]).includes(kindOf(piece))) return true;
          break;
        }
        from = step(from, dx, dy);
      }
    }
  }
  return false;
}

export function inCheck(position: Pick<ChessPosition, 'board' | 'turn'>, colour: Disc = position.turn) {
  const king = position.board.indexOf(pieceFor('k', colour));
  return king >= 0 && attacked(position.board, king, otherDisc(colour));
}

function pseudoMoves(position: ChessPosition): ChessMove[] {
  const { board, turn } = position;
  const moves: ChessMove[] = [];
  const enemy = otherDisc(turn);
  const free = (square: number) => square >= 0 && !board[square];
  const takes = (square: number) => square >= 0 && board[square] !== null && pieceColour(board[square]!) === enemy;
  board.forEach((piece, from) => {
    if (!piece || pieceColour(piece) !== turn) return;
    const kind = kindOf(piece);
    if (kind === 'p') {
      const forward = turn === 'white' ? -1 : 1;
      const lastRow = turn === 'white' ? 0 : 7;
      const startRow = turn === 'white' ? 6 : 1;
      const push = (to: number) => {
        if (row(to) === lastRow) for (const promotion of PROMOTIONS) moves.push({ from, to, promotion });
        else moves.push({ from, to });
      };
      const one = step(from, 0, forward);
      if (free(one)) {
        push(one);
        const two = step(from, 0, 2 * forward);
        if (row(from) === startRow && free(two)) moves.push({ from, to: two });
      }
      for (const dx of [-1, 1]) {
        const to = step(from, dx, forward);
        if (takes(to) || (to >= 0 && to === position.enPassant)) push(to);
      }
      return;
    }
    if (kind === 'n' || kind === 'k') {
      for (const [dx, dy] of kind === 'n' ? KNIGHT : KING) {
        const to = step(from, dx, dy);
        if (free(to) || takes(to)) moves.push({ from, to });
      }
      if (kind === 'k') castles(position, from, moves);
      return;
    }
    const lines = kind === 'r' ? ROOK : kind === 'b' ? BISHOP : [...ROOK, ...BISHOP];
    for (const [dx, dy] of lines) {
      let to = step(from, dx, dy);
      while (free(to)) { moves.push({ from, to }); to = step(to, dx, dy); }
      if (takes(to)) moves.push({ from, to });
    }
  });
  return moves;
}

function castles(position: ChessPosition, king: number, moves: ChessMove[]) {
  const { board, turn, castling } = position;
  const home = turn === 'white' ? 60 : 4;
  if (king !== home) return;
  const enemy = otherDisc(turn);
  const sides = turn === 'white' ? [['K', 63, [61, 62], [61, 62]], ['Q', 56, [57, 58, 59], [59, 58]]] as const
    : [['k', 7, [5, 6], [5, 6]], ['q', 0, [1, 2, 3], [3, 2]]] as const;
  for (const [right, rook, between, crossed] of sides) {
    if (!castling.includes(right) || board[rook] !== pieceFor('r', turn)) continue;
    if (between.some(square => board[square])) continue;
    if ([home, ...crossed].some(square => attacked(board, square, enemy))) continue;
    moves.push({ from: home, to: crossed[1] });
  }
}

/** The position after `move`, which must come from `chessMoves`. */
export function applyChessMove(position: ChessPosition, move: ChessMove): ChessPosition {
  const board = position.board.slice();
  const piece = board[move.from]!;
  const kind = kindOf(piece);
  const captured = board[move.to];
  board[move.to] = move.promotion ? pieceFor(move.promotion, position.turn) : piece;
  board[move.from] = null;
  let enPassant: number | null = null;
  if (kind === 'p') {
    if (move.to === position.enPassant && !captured) board[move.to + (position.turn === 'white' ? 8 : -8)] = null;
    if (Math.abs(move.to - move.from) === 16) enPassant = (move.to + move.from) / 2;
  }
  if (kind === 'k' && Math.abs(move.to - move.from) === 2) {
    const kingside = move.to > move.from;
    const rookFrom = kingside ? move.from + 3 : move.from - 4;
    board[kingside ? move.from + 1 : move.from - 1] = board[rookFrom];
    board[rookFrom] = null;
  }
  let castling = position.castling;
  const drop = (rights: string) => { castling = [...castling].filter(right => !rights.includes(right)).join(''); };
  if (piece === 'K') drop('KQ');
  if (piece === 'k') drop('kq');
  for (const square of [move.from, move.to]) {
    if (square === 63) drop('K');
    if (square === 56) drop('Q');
    if (square === 7) drop('k');
    if (square === 0) drop('q');
  }
  return {
    board, castling, enPassant,
    turn: otherDisc(position.turn),
    halfmove: kind === 'p' || captured ? 0 : position.halfmove + 1,
    fullmove: position.fullmove + (position.turn === 'black' ? 1 : 0),
  };
}

/** Every legal move. */
export function chessMoves(position: ChessPosition): ChessMove[] {
  return pseudoMoves(position).filter(move => !inCheck(applyChessMove(position, move), position.turn));
}

/** The legal move from `from` to `to`, or null. A promotion without a piece named is a queen. */
export function findChessMove(position: ChessPosition, from: number, to: number, promotion?: Promotion) {
  return chessMoves(position).find(move => move.from === from && move.to === to
    && (move.promotion ?? null) === (move.promotion ? promotion ?? 'q' : null)) ?? null;
}

/** Whether `move` (from–to) needs a promotion piece chosen. */
export const isPromotion = (position: ChessPosition, from: number, to: number) => {
  const piece = position.board[from];
  return (piece === 'P' && row(to) === 0) || (piece === 'p' && row(to) === 7);
};

/** The same position for repetition: board, side to move, castling, and en passant only if it can be taken. */
export function positionKey(position: ChessPosition) {
  const passant = position.enPassant !== null && chessMoves(position)
    .some(move => move.to === position.enPassant && kindOf(position.board[move.from]!) === 'p') ? position.enPassant : '-';
  return `${position.board.map(piece => piece ?? '.').join('')} ${position.turn[0]} ${position.castling || '-'} ${passant}`;
}

/** Neither side can ever mate: kings alone, a single minor piece, or bishops all on one colour of square. */
export function insufficientMaterial(board: ChessBoard) {
  const rest = board.flatMap((piece, square) => piece && kindOf(piece) !== 'k' ? [{ kind: kindOf(piece), square }] : []);
  if (rest.length <= 1) return rest.every(({ kind }) => kind === 'n' || kind === 'b');
  return rest.every(({ kind }) => kind === 'b')
    && new Set(rest.map(({ square }) => (file(square) + row(square)) % 2)).size === 1;
}

/** Algebraic notation for a legal move: "Nf3", "exd5", "O-O", "e8=Q+", "Qh7#". */
export function chessSan(position: ChessPosition, move: ChessMove) {
  const piece = position.board[move.from]!;
  const kind = kindOf(piece);
  const after = applyChessMove(position, move);
  const suffix = inCheck(after) ? chessMoves(after).length ? '+' : '#' : '';
  if (kind === 'k' && Math.abs(move.to - move.from) === 2) return `${move.to > move.from ? 'O-O' : 'O-O-O'}${suffix}`;
  const capture = position.board[move.to] !== null || (kind === 'p' && move.to === position.enPassant);
  let text = '';
  if (kind === 'p') {
    if (capture) text = 'abcdefgh'[file(move.from)];
  } else {
    text = kind.toUpperCase();
    const rivals = chessMoves(position).filter(other => other.to === move.to && other.from !== move.from
      && position.board[other.from] === piece);
    if (rivals.length) {
      if (rivals.every(other => file(other.from) !== file(move.from))) text += 'abcdefgh'[file(move.from)];
      else if (rivals.every(other => row(other.from) !== row(move.from))) text += 8 - row(move.from);
      else text += squareName(move.from);
    }
  }
  return `${text}${capture ? 'x' : ''}${squareName(move.to)}${move.promotion ? `=${move.promotion.toUpperCase()}` : ''}${suffix}`;
}

/** "knight to f3", "pawn takes d5", "castles kingside", "pawn to e8, promoting to a queen". For players and screen readers. */
export function describeChessMove(position: ChessPosition, move: ChessMove) {
  const piece = position.board[move.from]!;
  const kind = kindOf(piece);
  const after = applyChessMove(position, move);
  const check = inCheck(after) ? chessMoves(after).length ? ', check' : ', checkmate' : '';
  if (kind === 'k' && Math.abs(move.to - move.from) === 2) return `castles ${move.to > move.from ? 'kingside' : 'queenside'}${check}`;
  const capture = position.board[move.to] !== null || (kind === 'p' && move.to === position.enPassant);
  const promote = move.promotion ? `, promoting to a ${PIECE_NAMES[move.promotion]}` : '';
  return `${PIECE_NAMES[kind]} ${capture ? 'takes' : 'to'} ${squareName(move.to)}${promote}${check}`;
}

/** How the game stands for the side to move: over, and why, or still going. */
export function chessOutcome(position: ChessPosition, history: readonly string[]):
  { winner: Disc } | { draw: ChessDraw } | null {
  if (!chessMoves(position).length) return inCheck(position) ? { winner: otherDisc(position.turn) } : { draw: 'stalemate' };
  if (insufficientMaterial(position.board)) return { draw: 'material' };
  const key = positionKey(position);
  if (history.filter(seen => seen === key).length >= CHESS_REPETITIONS) return { draw: 'repetition' };
  if (position.halfmove >= CHESS_FIFTY_MOVES) return { draw: 'fifty' };
  return null;
}

/** Each side's material on the board (pawn 1, minor piece 3, rook 5, queen 9). */
export function chessMaterial(board: ChessBoard) {
  const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const left = { white: 0, black: 0 };
  for (const piece of board) if (piece) left[pieceColour(piece)] += values[kindOf(piece)];
  return left;
}

/** Count leaf positions `depth` moves deep: the standard check on a move generator. */
export function perft(position: ChessPosition, depth: number): number {
  if (depth === 0) return 1;
  const moves = chessMoves(position);
  if (depth === 1) return moves.length;
  return moves.reduce((total, move) => total + perft(applyChessMove(position, move), depth - 1), 0);
}
