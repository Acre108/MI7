import { discForSeat, otherDisc, type Disc } from '../../../shared/boardGame';
import {
  chessMaterial, chessMoves, CHESS_SIZE, inCheck, isPromotion, pieceColour, PIECE_NAMES, PROMOTIONS, squareName,
  type ChessPiece, type ChessTurnAction, type ChessView, type Promotion,
} from '../../../shared/chess';
import { CHESS_GAME } from '../../../shared/minigames';
import { net } from '../net';
import { btn, h } from '../ui/dom';
import { colourName, openBoardTable } from './boardTable';

/** Solid glyphs for both sides, coloured by CSS; the variation selector keeps them text, not emoji. */
const GLYPHS: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const glyph = (piece: ChessPiece) => `${GLYPHS[piece.toLowerCase()]}︎`;
const pieceName = (piece: ChessPiece) => `${pieceColour(piece)} ${PIECE_NAMES[piece.toLowerCase() as keyof typeof PIECE_NAMES]}`;

/** "1. e4 e5  2. Nf3 Nc6". */
function moveList(moves: readonly string[]) {
  const list = h('ol', { class: 'chess-moves' });
  for (let i = 0; i < moves.length; i += 2) list.append(h('li', null, [moves[i], moves[i + 1] ?? ''].join(' ')));
  return list;
}

export function openChess(tableId?: string) {
  let selected: number | null = null;
  let promoting: { from: number; to: number } | null = null;
  let revisionKey = '';
  return openBoardTable<ChessView, ChessTurnAction>({
    game: CHESS_GAME, size: CHESS_SIZE, event: 'chess.changed', gridClass: 'chess-grid', axes: true,
    name: squareName,
    flipped: (_, seat) => seat === 0,
    axisLabels(flipped) {
      const files = [...'abcdefgh'];
      const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];
      return flipped ? { files: files.reverse(), ranks: ranks.reverse() } : { files, ranks };
    },
    fetch: location => net.request('chess.table', location),
    action: (location, action) => net.request('chess.action', { ...location, action }),
    position(match, ui) {
      const { id, revision, board, turn, seats, phase, lastMove, lastFrom, lastSaid, drawOffer, moves } = match;
      const key = `${id}:${revision}`;
      if (revisionKey !== key) {
        selected = null;
        promoting = null;
        revisionKey = key;
      }
      const legal = ui.myTurn ? chessMoves(match) : [];
      const targets = new Set(legal.filter(move => move.from === selected).map(move => move.to));
      const checked = inCheck(match) ? board.indexOf(turn === 'white' ? 'K' : 'k') : -1;
      const mine = ui.seat >= 0 ? discForSeat(ui.seat) : null;
      const nameOf = (disc: Disc) => seats[disc === 'black' ? 0 : 1].name;
      const material = chessMaterial(board);

      const said = lastMove === null ? '' : `${nameOf(otherDisc(turn))} played ${lastSaid ?? squareName(lastMove)}. `;
      let status = `${said}${ui.myTurn ? checked >= 0 ? 'You’re in check. Your move.' : 'Your move.' : `${nameOf(turn)} to move.`}`;
      if (lastMove === null && phase === 'playing') status = `${nameOf('white')} has White and moves first. ${ui.myTurn ? 'Your move.' : ''}`.trim();

      if (phase === 'playing' && mine && !ui.paused) {
        if (promoting) {
          const { from, to } = promoting;
          status = 'Promote your pawn to…';
          ui.controls.append(...PROMOTIONS.map((promotion: Promotion) => btn(PIECE_NAMES[promotion].replace(/^./, c => c.toUpperCase()),
            () => ui.act({ kind: 'move', id, revision, from, to, promotion }), promotion === 'q' ? 'primary' : '')),
          btn('Cancel', () => { promoting = null; ui.render(); }, 'ghost'));
        } else if (drawOffer === otherDisc(mine)) {
          status = `${nameOf(drawOffer)} offers a draw. ${status}`;
          ui.controls.append(btn('Accept draw', () => ui.act({ kind: 'draw', id, revision }), 'primary'),
            btn('Decline', () => ui.act({ kind: 'decline', id, revision }), 'ghost'));
        } else if (drawOffer === mine) {
          ui.controls.append(btn('Draw offered', () => {}, 'ghost', { disabled: true }));
        } else {
          ui.controls.append(btn('Offer a draw', () => ui.act({ kind: 'draw', id, revision }), 'ghost'));
        }
      } else if (phase === 'playing' && drawOffer) {
        status = `${nameOf(drawOffer)} has offered a draw. ${status}`;
      }
      if (moves.length) {
        ui.controls.append(h('details', { class: 'chess-history' },
          h('summary', null, `Moves (${moves.length})`), moveList(moves)));
      }

      return {
        status,
        score(disc: Disc) {
          const ahead = material[disc] - material[otherDisc(disc)];
          return h('strong', { 'aria-label': ahead > 0 ? `${colourName(disc)} is ${ahead} ahead in material` : `${colourName(disc)}` },
            ahead > 0 ? `+${ahead}` : '');
        },
        cell(square) {
          const piece = board[square];
          const own = piece !== null && ui.myTurn && pieceColour(piece) === turn;
          const target = targets.has(square);
          const dark = (square % CHESS_SIZE + Math.floor(square / CHESS_SIZE)) % 2 === 1;
          const classes = [
            dark ? 'chess-dark' : '',
            square === lastMove || square === lastFrom ? 'chess-last' : '',
            square === selected ? 'chess-selected' : '',
            target ? piece ? 'chess-capture' : 'chess-target' : '',
            square === checked ? 'chess-check' : '',
          ].filter(Boolean).join(' ');
          const label = [
            piece ? pieceName(piece) : 'empty',
            square === checked ? 'in check' : '',
            target ? piece ? 'can be taken' : 'legal move' : '',
            square === selected ? 'selected' : '',
          ].filter(Boolean).join(', ');
          let action: (() => void) | undefined;
          if (target && selected !== null) {
            const from = selected;
            action = () => {
              if (isPromotion(match, from, square)) { promoting = { from, to: square }; ui.render(); } else ui.act({ kind: 'move', id, revision, from, to: square });
            };
          } else if (own && legal.some(move => move.from === square)) {
            action = () => { selected = selected === square ? null : square; promoting = null; ui.render(); };
          }
          return { disc: null, piece: piece ? { glyph: glyph(piece), colour: pieceColour(piece) } : undefined, label, classes, action };
        },
      };
    },
  }, tableId);
}
