import { discForSeat, otherDisc } from '../../shared/boardGame';
import {
  applyChessMove, chessOutcome, chessSan, describeChessMove, CHESS_PRIZE, findChessMove, initialChessPosition, isPromotion, positionKey,
  PROMOTIONS, type ChessMatch, type ChessPosition, type ChessTurnAction, type ChessView,
} from '../../shared/chess';
import { BoardTables, reject } from './boardTables';
import type { Store, UserRow } from '../store';

export function chessView(match: ChessMatch | null): ChessView | null {
  if (!match) return null;
  const { history, ...view } = match;
  return view;
}

export function initialChessMatch() {
  const position = initialChessPosition();
  return { ...position, lastMove: null, lastFrom: null, lastSaid: null, moves: [], drawOffer: null, history: [positionKey(position)] };
}

export function chessTables(store: Store, changed: (roomId: string, winner?: UserRow) => void) {
  return new BoardTables<ChessMatch, ChessTurnAction>(store, 'chess', {
    name: 'Chess',
    prize: CHESS_PRIZE,
    initial: initialChessMatch,
    play(match, action, seat) {
      const colour = discForSeat(seat);
      switch (action.kind) {
        case 'draw':
          if (match.drawOffer === otherDisc(colour)) {
            match.result = { reason: 'draw', winner: null, draw: 'agreement' };
          } else {
            match.drawOffer = colour;
          }
          return;
        case 'decline':
          if (match.drawOffer !== otherDisc(colour)) reject('There’s no draw offer to decline');
          match.drawOffer = null;
          return;
        case 'move': {
          if (colour !== match.turn) reject('It’s the other player’s turn');
          const { from, to, promotion } = action;
          if (![from, to].every(square => Number.isInteger(square) && square >= 0 && square < 64)) reject('Choose a square on the board');
          if (promotion !== undefined && !PROMOTIONS.includes(promotion)) reject('Choose a queen, rook, bishop or knight');
          const position: ChessPosition = match;
          if (isPromotion(position, from, to) && promotion === undefined) reject('Choose a piece to promote to');
          const move = findChessMove(position, from, to, promotion);
          if (!move) reject('That move isn’t allowed');
          const notation = chessSan(position, move);
          const said = describeChessMove(position, move);
          const next = applyChessMove(position, move);
          const key = positionKey(next);
          match.history.push(key);
          match.moves.push(notation);
          if (match.drawOffer && match.drawOffer !== colour) match.drawOffer = null;
          Object.assign(match, next, { lastFrom: from, lastMove: to, lastSaid: said });
          const outcome = chessOutcome(next, match.history);
          if (outcome) {
            match.drawOffer = null;
            match.result = 'winner' in outcome ? { reason: 'checkmate', winner: outcome.winner }
              : { reason: 'draw', winner: null, draw: outcome.draw };
          }
          return;
        }
        default: reject('Unknown Chess action');
      }
    },
  }, changed);
}
