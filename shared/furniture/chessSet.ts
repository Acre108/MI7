// The Chess Set keepsake, and the board and pieces the room draws on a table while a
// game of Chess is out (client/src/render/world.ts). Both come from the same parts, so a
// live game looks like the keepsake mid-game.

import type { FurnitureDef, Part } from '../types';
import { CHESS_PRIZE, CHESS_SIZE, CHESS_WINS, initialChessPosition, pieceColour, type ChessBoard, type ChessPiece } from '../chess';
import { B, C, PAL, S, game } from './parts';

/** Width of one square. */
export const CHESS_SQUARE = 0.084;
const BASE = 0.05;
const INLAY = 0.008;
/** Height of the playing surface, where pieces stand. */
export const CHESS_TOP = BASE + INLAY;
const INK = '#302e34';

const centre = (square: number) => [
  (square % CHESS_SIZE - (CHESS_SIZE - 1) / 2) * CHESS_SQUARE,
  (Math.floor(square / CHESS_SIZE) - (CHESS_SIZE - 1) / 2) * CHESS_SQUARE,
] as const;

/** The board alone: a walnut frame with a pale inlay and the dark squares on it. */
export function chessBoardParts(): Part[] {
  const span = CHESS_SIZE * CHESS_SQUARE;
  return [
    B([span + 0.07, BASE, span + 0.07], [0, 0, 0], PAL.walnut, { role: 'wood' }),
    B([span, INLAY, span], [0, BASE, 0], PAL.pine, { role: 'wood', r: 0 }),
    ...Array.from({ length: CHESS_SIZE ** 2 }, (_, square) => square).filter(square =>
      (square % CHESS_SIZE + Math.floor(square / CHESS_SIZE)) % 2 === 1).map(square => {
      const [x, z] = centre(square);
      return B([CHESS_SQUARE, 0.002, CHESS_SQUARE], [x, CHESS_TOP - 0.001, z], PAL.bark, { role: 'wood', r: 0 });
    }),
  ];
}

/** One piece on `square`, turned in the round so it reads from every side. Knights face the other player. */
export function chessPieceParts(piece: ChessPiece, square: number): Part[] {
  const [x, z] = centre(square);
  const u = CHESS_SQUARE;
  const c = pieceColour(piece) === 'white' ? PAL.cream : INK;
  const y = CHESS_TOP;
  const foot = C([0.62 * u, 0.12 * u, 0.62 * u], [x, y, z], c);
  switch (piece.toLowerCase()) {
    case 'p': return [foot, C([0.36 * u, 0.4 * u, 0.36 * u], [x, y, z], c), S([0.34 * u, 0.34 * u, 0.34 * u], [x, y + 0.38 * u, z], c)];
    case 'r': return [foot, C([0.46 * u, 0.62 * u, 0.46 * u], [x, y, z], c), C([0.58 * u, 0.2 * u, 0.58 * u], [x, y + 0.6 * u, z], c)];
    case 'n': {
      const ahead = pieceColour(piece) === 'white' ? -1 : 1;
      return [foot, C([0.42 * u, 0.5 * u, 0.42 * u], [x, y, z], c),
        B([0.26 * u, 0.3 * u, 0.5 * u], [x, y + 0.46 * u, z + ahead * 0.1 * u], c, { r: 0.02 })];
    }
    case 'b': return [foot, C([0.36 * u, 0.66 * u, 0.36 * u], [x, y, z], c), S([0.32 * u, 0.42 * u, 0.32 * u], [x, y + 0.6 * u, z], c),
      S([0.12 * u, 0.12 * u, 0.12 * u], [x, y + 0.98 * u, z], c)];
    case 'q': return [foot, C([0.42 * u, 0.82 * u, 0.42 * u], [x, y, z], c), C([0.5 * u, 0.12 * u, 0.5 * u], [x, y + 0.8 * u, z], c),
      S([0.2 * u, 0.2 * u, 0.2 * u], [x, y + 0.9 * u, z], c)];
    default: return [foot, C([0.44 * u, 0.92 * u, 0.44 * u], [x, y, z], c), C([0.5 * u, 0.1 * u, 0.5 * u], [x, y + 0.9 * u, z], c),
      B([0.08 * u, 0.32 * u, 0.08 * u], [x, y + 1.0 * u, z], c, { r: 0 }), B([0.24 * u, 0.08 * u, 0.08 * u], [x, y + 1.14 * u, z], c, { r: 0 })];
  }
}

export const chessPositionParts = (board: ChessBoard) =>
  board.flatMap((piece, square) => piece ? chessPieceParts(piece, square) : []);

export const chessSetFurniture: FurnitureDef[] = [{
  id: CHESS_PRIZE, name: 'Chess Set', theme: 'keepsakes',
  desc: 'A walnut board with a pale inlay and both armies lined up, ready for the next game.',
  source: game('chess', `Win ${CHESS_WINS} completed game of Chess`),
  kind: 'floor', size: [1, 1], height: CHESS_TOP + 1.22 * CHESS_SQUARE, small: true, price: null,
  parts: [...chessBoardParts(), ...chessPositionParts(initialChessPosition().board)],
}];
