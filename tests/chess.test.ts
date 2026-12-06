import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game';
import { Store } from '../server/store';
import { commonRoomIdFor } from '../shared/commonRoom';
import { SETTLEMENTS } from '../shared/settlements';
import { requests, signIn, sitAtBoard, testUser } from './helpers';
import {
  applyChessMove, chessFromFen, chessMoves, chessOutcome, chessSan, describeChessMove, findChessMove,
  initialChessPosition, insufficientMaterial, perft, positionKey, squareAt, CHESS_FIFTY_MOVES, CHESS_PRIZE, CHESS_REPETITIONS,
  type ChessAction, type ChessPosition, type Promotion,
} from '../shared/chess';

const KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';

test('chess moves match the standard perft counts', () => {
  assert.deepEqual([1, 2, 3].map(depth => perft(initialChessPosition(), depth)), [20, 400, 8902]);
  assert.deepEqual([1, 2].map(depth => perft(chessFromFen(KIWIPETE), depth)), [48, 2039]);
  assert.equal(perft(chessFromFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 3), 2812);
  assert.equal(perft(chessFromFen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), 3), 9467);
  assert.equal(perft(chessFromFen('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8'), 2), 1486);
});

const find = (position: ChessPosition, text: string) =>
  findChessMove(position, squareAt(text.slice(0, 2)), squareAt(text.slice(2, 4)), (text[4] as Promotion) || undefined);

const play = (position: ChessPosition, ...moves: string[]) => moves.reduce((pos, text) => {
  const move = find(pos, text);
  assert.ok(move, `${text} should be legal`);
  return applyChessMove(pos, move);
}, position);

const san = (position: ChessPosition, text: string) => chessSan(position, find(position, text)!);

test('notation and descriptions name the move the way players say it', () => {
  const start = initialChessPosition();
  assert.equal(san(start, 'g1f3'), 'Nf3');
  assert.equal(describeChessMove(start, find(start, 'g1f3')!), 'knight to f3');
  const scholar = play(start, 'e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6');
  assert.equal(san(scholar, 'h5f7'), 'Qxf7#');
  assert.equal(describeChessMove(scholar, find(scholar, 'h5f7')!), 'queen takes f7, checkmate');
  const mated = play(scholar, 'h5f7');
  assert.deepEqual(chessOutcome(mated, [positionKey(mated)]), { winner: 'white' });
  const castle = chessFromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert.equal(san(castle, 'e1g1'), 'O-O');
  assert.equal(san(castle, 'e1c1'), 'O-O-O');
  assert.equal(san(chessFromFen('4k3/8/8/8/8/8/4K3/R6R w - - 0 1'), 'a1d1'), 'Rad1');
  const promote = chessFromFen('8/P7/8/8/8/8/8/k6K w - - 0 1');
  assert.equal(san(promote, 'a7a8n'), 'a8=N');
  assert.equal(find(promote, 'a7a8')?.promotion, 'q', 'a promotion with no piece named is a queen');
});

test('castling, en passant and pins follow the rules', () => {
  const through = chessFromFen('r3k2r/8/8/8/8/8/5r2/R3K2R w KQkq - 0 1');
  assert.equal(find(through, 'e1g1'), null, 'no castling through an attacked square');
  assert.ok(find(through, 'e1c1'));
  const rookGone = play(chessFromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'h1h8');
  assert.equal(rookGone.castling, 'Qq', 'moving a rook and losing one both end castling on that side');
  const passant = play(initialChessPosition(), 'e2e4', 'a7a6', 'e4e5', 'd7d5');
  const taken = play(passant, 'e5d6');
  assert.equal(taken.board[squareAt('d5')], null);
  assert.equal(taken.halfmove, 0);
  assert.equal(find(play(passant, 'h2h3', 'h7h6'), 'e5d6'), null, 'en passant only straight away');
  const pinned = chessFromFen('4k3/4r3/8/8/8/8/4N3/4K3 w - - 0 1');
  assert.ok(!chessMoves(pinned).some(move => move.from === squareAt('e2')));
});

test('stalemate, bare kings, repetition and fifty moves draw automatically', () => {
  assert.deepEqual(chessOutcome(chessFromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), []), { draw: 'stalemate' });
  assert.ok(insufficientMaterial(chessFromFen('4k3/8/8/8/8/8/8/4KB2 w - - 0 1').board));
  assert.ok(insufficientMaterial(chessFromFen('2b1k3/8/8/8/8/8/8/4KB2 w - - 0 1').board), 'bishops on one colour');
  assert.ok(!insufficientMaterial(chessFromFen('1b2k3/8/8/8/8/8/8/4KB2 w - - 0 1').board), 'bishops on both colours');
  assert.ok(!insufficientMaterial(chessFromFen('4k3/8/8/8/8/8/8/3NKN2 w - - 0 1').board));
  assert.ok(!insufficientMaterial(chessFromFen('4k3/8/8/8/8/8/8/4K2P w - - 0 1').board));
  assert.deepEqual(chessOutcome(chessFromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1'), []), { draw: 'material' });

  let position = initialChessPosition();
  const history = [positionKey(position)];
  for (let round = 1; round < CHESS_REPETITIONS; round++) {
    for (const move of ['g1f3', 'g8f6', 'f3g1', 'f6g8']) {
      assert.equal(chessOutcome(position, history), null);
      position = play(position, move);
      history.push(positionKey(position));
    }
  }
  assert.deepEqual(chessOutcome(position, history), { draw: 'repetition' });

  const late = chessFromFen(`4k3/8/8/8/8/8/8/R3K3 w - - ${CHESS_FIFTY_MOVES - 1} 80`);
  assert.equal(chessOutcome(late, []), null);
  assert.deepEqual(chessOutcome(play(late, 'a1a2'), []), { draw: 'fifty' });
});

test('Chess plays over the game protocol: turns, draw offers, checkmate, the prize and a drawn rematch', async t => {
  const store = new Store(':memory:');
  const game = new Game(store);
  t.after(() => { game.stop(); store.db.close(); });
  const roomId = commonRoomIdFor(SETTLEMENTS[0].id);
  const location = { roomId, tableId: 'cr-oval-table-9-4' };
  const first = signIn(game, store, 'chess-first', testUser());
  const second = signIn(game, store, 'chess-second', testUser());
  const watcher = signIn(game, store, 'chess-watcher', testUser());
  const a = requests(first), b = requests(second), watch = requests(watcher);
  for (const request of [a, b, watch]) await request('room.enter', { roomId });
  const act = (request: typeof a, action: ChessAction) => request('chess.action', { ...location, action });
  await sitAtBoard(game, roomId, 'chess-first', a, [9, 3]);
  await sitAtBoard(game, roomId, 'chess-second', b, [9, 5]);
  let match = (await act(a, { kind: 'open' }))!;
  const at = () => ({ id: match.id, revision: match.revision });
  await assert.rejects(a('go.action', { ...location, action: { kind: 'open' } }), /table is playing Chess/);
  match = (await act(b, { kind: 'join', ...at() }))!;
  await act(a, { kind: 'ready', ...at() });
  match = (await act(b, { kind: 'ready', ...at() }))!;
  assert.equal(match.phase, 'playing');
  assert.equal(match.turn, 'white');
  assert.ok(!('history' in match));
  const white = match.seats[1].id === 'chess-first' ? a : b;
  const black = white === a ? b : a;
  const blackId = match.seats[0].id;
  const move = (request: typeof a, text: string) =>
    act(request, { kind: 'move', from: squareAt(text.slice(0, 2)), to: squareAt(text.slice(2, 4)), ...at() });

  await assert.rejects(move(black, 'e7e5'), /other player’s turn/);
  await assert.rejects(move(white, 'e2e5'), /isn’t allowed/);
  match = (await move(white, 'f2f3'))!;
  assert.equal(match.lastSaid, 'pawn to f3');
  match = (await act(white, { kind: 'draw', ...at() }))!;
  assert.equal(match.drawOffer, 'white');
  match = (await move(black, 'e7e5'))!;
  assert.equal(match.drawOffer, null, 'an offer lapses once its recipient moves');
  match = (await act(black, { kind: 'draw', ...at() }))!;
  match = (await act(white, { kind: 'decline', ...at() }))!;
  assert.equal(match.drawOffer, null);
  match = (await move(white, 'g2g4'))!;
  match = (await move(black, 'd8h4'))!;
  assert.deepEqual(match.result, { reason: 'checkmate', winner: 'black' });
  assert.deepEqual(match.moves, ['f3', 'e5', 'g4', 'Qh4#']);
  assert.deepEqual(match, await watch('chess.table', location));
  assert.equal(store.userById(blackId)?.data.inventory[CHESS_PRIZE], 1);
  assert.equal(store.userById(match.seats[1].id)?.data.inventory[CHESS_PRIZE], undefined);
  const boards = watcher.sent.filter(event => event.t === 'boardGames').at(-1);
  assert.ok(boards?.t === 'boardGames' && boards.boards.some(board => board.game === 'chess' && board.chairs?.length === 2));

  await act(a, { kind: 'rematch', ...at() });
  match = (await act(b, { kind: 'rematch', ...at() }))!;
  assert.equal(match.phase, 'playing');
  const nowWhite = match.seats[1].id === 'chess-first' ? a : b;
  const nowBlack = nowWhite === a ? b : a;
  match = (await act(nowWhite, { kind: 'draw', ...at() }))!;
  match = (await act(nowBlack, { kind: 'draw', ...at() }))!;
  assert.deepEqual(match.result, { reason: 'draw', winner: null, draw: 'agreement' });
});
