import { discForSeat, otherDisc } from '../../shared/boardGame';
import { goGroup, GO_PRIZE, initialGoPosition, placeGoStone, scoreGo, type GoMatch, type GoTurnAction, type GoView } from '../../shared/go';
import { BoardTables, reject } from './boardTables';
import type { Store, UserRow } from '../store';

export function goView(match: GoMatch | null): GoView | null {
  if (!match) return null;
  const { history, ...view } = match;
  return view;
}

export function goTables(store: Store, changed: (roomId: string, winner?: UserRow) => void) {
  return new BoardTables<GoMatch, GoTurnAction>(store, 'go', {
    name: 'Go',
    prize: GO_PRIZE,
    initial: initialGoPosition,
    mayApplyStale: action => action.kind === 'accept',
    play(match, action, seat) {
      const proposal = match.scoring;
      if (proposal) {
        switch (action.kind) {
          case 'mark': {
            const square = action.square;
            if (square === undefined || !Number.isInteger(square) || !match.board[square]) reject('Choose a group of stones to mark');
            const group = goGroup(match.board, square).points;
            const dead = new Set(proposal.dead);
            for (const point of group) {
              if (proposal.dead.includes(square)) dead.delete(point);
              else dead.add(point);
            }
            match.scoring = { proposal: match.revision + 1, dead: [...dead], accepted: [false, false] };
            return;
          }
          case 'accept': {
            if (action.proposal !== proposal.proposal) reject('The scoring proposal changed. Review it before accepting.');
            proposal.accepted[seat] = true;
            if (proposal.accepted.every(Boolean)) {
              const { totals } = scoreGo(match.board, proposal.dead);
              match.result = { reason: 'score', winner: totals.black > totals.white ? 'black' : 'white' };
            }
            return;
          }
          case 'resume':
            match.scoring = null;
            match.passes = 0;
            return;
          default: reject('Finish scoring or resume play');
        }
      }
      if (discForSeat(seat) !== match.turn) reject('It is the other player’s turn');
      if (action.kind === 'pass') {
        match.passes++;
        match.turn = otherDisc(match.turn);
        match.lastMove = null;
        match.captured = [];
        if (match.passes === 2) match.scoring = { proposal: match.revision + 1, dead: [], accepted: [false, false] };
        return;
      }
      if (action.kind !== 'move') reject('Choose an intersection or pass');
      const move = placeGoStone(match.board, action.square, match.turn, match.history);
      if (move.error !== undefined) reject(move.error);
      match.history.push(move.key);
      Object.assign(match, { board: move.board, captured: move.captured, lastMove: action.square, turn: otherDisc(match.turn), passes: 0 });
    },
  }, changed);
}
