import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game';
import { Store } from '../server/store';
import type { Board } from '../shared/boardGame';
import { commonRoomIdFor, gameChairTile } from '../shared/commonRoom';
import { encodeGoBoard, goGroup, GO_KOMI, GO_PRIZE, GO_SIZE, placeGoStone, scoreGo, type GoAction } from '../shared/go';
import { SETTLEMENTS } from '../shared/settlements';
import { requests, signIn, sitAtBoard, testUser } from './helpers';

test('Go removes captures before checking suicide and rejects any repeated position', () => {
  const board: Board = Array(GO_SIZE ** 2).fill(null);
  for (const point of [39, 41, 31]) board[point] = 'black';
  for (const point of [40, 48, 50, 58]) board[point] = 'white';
  const initial = encodeGoBoard(board);
  const capture = placeGoStone(board, 49, 'black', [initial]);
  if (!capture.board) assert.fail(capture.error);
  assert.deepEqual(capture.captured, [40]);
  assert.deepEqual(goGroup(capture.board, 49).liberties, [40]);
  assert.equal(encodeGoBoard(board), initial);
  assert.equal(placeGoStone(capture.board, 40, 'white', []).board?.[40], 'white');
  assert.match(placeGoStone(capture.board, 40, 'white', [initial, capture.key]).error ?? '', /repeats/);

  const surrounding: Board = Array(GO_SIZE ** 2).fill(null);
  for (const point of [39, 41, 31, 49]) surrounding[point] = 'black';
  assert.match(placeGoStone(surrounding, 40, 'white', []).error ?? '', /no liberties/);
  assert.match(placeGoStone(surrounding, 39, 'white', []).error ?? '', /empty intersection/);
});

test('Go area scoring handles dead groups, mixed borders, and empty boards', () => {
  const board: Board = Array(GO_SIZE ** 2).fill(null);
  assert.equal(scoreGo(board, []).neutral, board.length);
  board[1] = board[GO_SIZE] = 'black';
  board[board.length - 1] = 'white';
  const mixed = scoreGo(board, []);
  assert.deepEqual(mixed.territory, { black: 1, white: 0 });
  assert.deepEqual(mixed.totals, { black: 3, white: 1 + GO_KOMI });
  assert.equal(mixed.neutral, board.length - 4);
  const scored = scoreGo(board, [board.length - 1]);
  assert.deepEqual(scored.totals, { black: board.length, white: GO_KOMI });
  assert.equal(board.at(-1), 'white');
});

test('Go scores only the agreed proposal and can resume play or reconnect during scoring', async t => {
  const store = new Store(':memory:');
  const game = new Game(store);
  t.after(() => { game.stop(); store.db.close(); });
  const roomId = commonRoomIdFor(SETTLEMENTS[0].id);
  const location = { roomId, tableId: 'cr-oval-table-9-4' };
  const first = signIn(game, store, 'go-first', testUser());
  const second = signIn(game, store, 'go-second', testUser());
  const watcher = signIn(game, store, 'go-watcher', testUser());
  const a = requests(first), b = requests(second), watch = requests(watcher);
  for (const request of [a, b, watch]) {
    const { room } = await request('room.enter', { roomId });
    assert.ok(!room.layout.items.some(item => item.def === GO_PRIZE));
  }
  const act = (request: typeof a, action: GoAction) => request('go.action', { ...location, action });
  await sitAtBoard(game, roomId, 'go-first', a, [9, 3]);
  await sitAtBoard(game, roomId, 'go-second', b, gameChairTile('reversi', 1));
  let match = (await act(a, { kind: 'open' }))!;
  const at = () => ({ id: match.id, revision: match.revision });
  await assert.rejects(a('reversi.action', { ...location, action: { kind: 'open' } }), /table is playing Go/);
  await assert.rejects(act(b, { kind: 'join', ...at() }), /Sit next to this table/);
  await sitAtBoard(game, roomId, 'go-second', b, [9, 5]);
  match = (await act(b, { kind: 'join', ...at() }))!;
  const ready = { kind: 'ready', ...at() } as const;
  await act(a, ready);
  match = (await act(b, ready))!;
  const black = match.seats[0].id === 'go-first' ? a : b;
  const white = black === a ? b : a;
  for (const [request, square] of [[black, 0], [white, 80], [black, 1], [white, 79]] as const) {
    match = (await act(request, { kind: 'move', square, ...at() }))!;
  }
  const board = match.board;
  await assert.rejects(act(watch, { kind: 'pass', ...at() }), /Sit next to this table/);
  const passBoth = async () => {
    match = (await act(black, { kind: 'pass', ...at() }))!;
    match = (await act(white, { kind: 'pass', ...at() }))!;
    assert.ok(match.scoring);
  };
  await passBoth();
  const firstProposal = { kind: 'accept', proposal: match.scoring!.proposal, ...at() } as const;
  match = (await act(black, firstProposal))!;
  match = (await act(white, { kind: 'mark', square: 0, ...at() }))!;
  assert.deepEqual(match.scoring?.dead, [0, 1]);
  assert.deepEqual(match.scoring?.accepted, [false, false]);
  await assert.rejects(act(white, firstProposal), /proposal changed/);
  await assert.rejects(act(watch, { kind: 'resume', ...at() }), /Sit next to this table/);
  match = (await act(white, { kind: 'resume', ...at() }))!;
  assert.equal(match.scoring, null);
  assert.equal(match.passes, 0);
  assert.equal(match.turn, 'black');
  assert.deepEqual(match.board, board);

  await passBoth();
  match = (await act(black, { kind: 'mark', square: 80, ...at() }))!;
  const finalProposal = { kind: 'accept', proposal: match.scoring!.proposal, ...at() } as const;
  match = (await act(black, finalProposal))!;
  assert.deepEqual(match, await watch('go.table', location));
  assert.ok(!('history' in match));
  const whiteId = match.seats[1].id;
  (white === a ? first : second).ws.emit('close');
  const returning = requests(signIn(game, store, whiteId));
  assert.deepEqual(await returning('go.resume', {}), location);
  await returning('room.enter', { roomId });
  match = (await act(returning, finalProposal))!;
  assert.deepEqual(match.result, { winner: 'black', reason: 'score' });
  assert.equal(store.userById(match.seats[0].id)?.data.inventory[GO_PRIZE], 1);
  assert.equal(store.userById(whiteId)?.data.inventory[GO_PRIZE], undefined);
  assert.deepEqual(await act(returning, finalProposal), match);
  assert.equal(store.userById(match.seats[0].id)?.data.inventory[GO_PRIZE], 1);

  const rematch = { kind: 'rematch', ...at() } as const;
  await act(black, rematch);
  match = (await act(returning, rematch))!;
  assert.equal(match.phase, 'playing');
  await returning('emote', { kind: 'stand' });
  assert.equal((await watch('go.table', location))?.result?.reason, 'abandoned');
});
