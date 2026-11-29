import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commonRoomIdFor, gameChairTile, gameTableUid } from '../shared/commonRoom';
import { SETTLEMENTS } from '../shared/settlements';
import {
  initialReversiBoard, playReversi, reversiFlips, REVERSI_PRIZE, REVERSI_RECONNECT_SECONDS,
  type ReversiAction, type ReversiBoard,
} from '../shared/reversi';
import { Game } from '../server/game';
import { Store } from '../server/store';
import { emptyLayout, requests, signIn, sitAtBoard, testUser } from './helpers';

test('Reversi brackets in every direction without wrapping and passes only when needed', () => {
  const initial = initialReversiBoard();
  assert.deepEqual(initial.flatMap((_, i) => reversiFlips(initial, i, 'black').length ? [i] : []), [19, 26, 37, 44]);
  for (const square of [-1, 64, 19.5, 27, 0]) assert.equal(playReversi(initial, square, 'black'), null);
  const cross: ReversiBoard = Array(64).fill(null);
  for (const delta of [-9, -8, -7, -1, 1, 7, 8, 9]) {
    cross[27 + delta] = 'white';
    cross[27 + delta * 2] = 'black';
  }
  assert.equal(reversiFlips(cross, 27, 'black').length, 8);
  const wrap: ReversiBoard = Array(64).fill(null);
  wrap[8] = 'white';
  wrap[9] = 'black';
  assert.equal(playReversi(wrap, 7, 'black'), null);

  const end: ReversiBoard = Array(64).fill('black');
  end[0] = end[7] = null;
  end[1] = end[6] = 'white';
  const pass = playReversi(end, 0, 'black')!;
  assert.equal(pass.passed, 'white');
  assert.equal(pass.turn, 'black');
  assert.deepEqual(playReversi(pass.board, 7, 'black')?.result, { reason: 'score', winner: 'black' });
});

test('Reversi seats, spectating, reconnect, scoring, prizes and rematch work over the game protocol', async t => {
  const store = new Store(':memory:');
  const game = new Game(store);
  t.after(() => { game.stop(); store.db.close(); });
  const roomId = commonRoomIdFor(SETTLEMENTS[0].id);
  const location = { roomId, tableId: gameTableUid('reversi') };
  const first = signIn(game, store, 'first', testUser());
  const second = signIn(game, store, 'second', testUser());
  const watcher = signIn(game, store, 'watcher', testUser());
  const a = requests(first), b = requests(second), watch = requests(watcher);
  await assert.rejects(watch('reversi.table', location), /unavailable/);
  for (const request of [a, b, watch]) {
    const room = await request('room.enter', { roomId });
    assert.deepEqual(room.boardGames, []);
    assert.ok(!room.room.layout.items.some(item => item.def === REVERSI_PRIZE));
  }
  const act = (request: typeof a, action: ReversiAction) => request('reversi.action', { ...location, action });
  await assert.rejects(act(a, { kind: 'open' }), /Sit next to this table/);
  const [x, z] = gameChairTile('reversi', 0);
  await a('move', { x, z, sit: true });
  await assert.rejects(act(a, { kind: 'open' }), /Sit next to this table/);
  await assert.rejects(b('move', { x, z, sit: true }), /already has that chair/);
  game.rooms.get(roomId)!.occupants.get('first')!.start = 0;
  let match = (await act(a, { kind: 'open' }))!;
  assert.ok(watcher.sent.some(event => event.t === 'boardGames' && event.boards.some(board =>
    board.tableId === location.tableId && board.board.length === match.board.length)));
  const onTable = () => ({ id: match.id, revision: match.revision });
  const openSeat = onTable();
  await assert.rejects(act(b, { kind: 'join', ...openSeat }), /Sit next to this table/);
  await sitAtBoard(game, roomId, 'second', b, gameChairTile('reversi', 1));
  match = (await act(b, { kind: 'join', ...openSeat }))!;
  await assert.rejects(act(watch, { kind: 'join', ...openSeat }), /Sit next to this table/);
  const ready = onTable();
  await act(a, { kind: 'ready', ...ready });
  match = (await act(b, { kind: 'ready', ...ready }))!;
  assert.equal(match.phase, 'playing');
  const players = new Map([['first', a], ['second', b]]);
  const black = players.get(match.seats[0].id)!;
  const white = players.get(match.seats[1].id)!;
  const firstMove = { kind: 'move', ...onTable(), square: 19 } as const;
  await assert.rejects(act(watch, firstMove), /Sit next to this table/);
  await assert.rejects(act(white, firstMove), /other player/);
  await assert.rejects(act(black, { ...firstMove, square: 0 }), /flips/);
  match = (await act(black, firstMove))!;
  assert.deepEqual(await act(black, firstMove), match);
  assert.deepEqual(await watch('reversi.table', location), match);
  const boardEvent = watcher.sent.filter(event => event.t === 'boardGames').at(-1);
  assert.deepEqual(boardEvent?.boards.find(board => board.tableId === location.tableId)?.board, match.board);
  assert.ok(watcher.sent.some(event => event.t === 'reversi.changed'));

  second.ws.emit('close');
  match = (await watch('reversi.table', location))!;
  assert.ok(match.seats.find(seat => seat.id === 'second')?.awayUntil);
  const [awayX, awayZ] = gameChairTile('reversi', 1);
  await assert.rejects(watch('move', { x: awayX, z: awayZ, sit: true }), /already has that chair/);
  await assert.rejects(act(a, { kind: 'move', ...onTable(), square: 18 }), /paused/);
  const back = requests(signIn(game, store, 'second'));
  assert.deepEqual(await back('reversi.resume', {}), location);
  const returned = await back('room.enter', { roomId });
  const seat = returned.occupants.find(o => o.userId === 'second')!;
  assert.deepEqual([seat.x, seat.z, seat.state], [awayX, awayZ, 'sit']);
  assert.deepEqual(returned.boardGames?.find(board => board.tableId === location.tableId)?.board, match.board);
  players.set('second', back);
  match = (await watch('reversi.table', location))!;
  assert.equal(match.lastMove, 19);
  assert.ok(match.seats.every(seat => seat.awayUntil === null));

  while (match.phase === 'playing') {
    const square = match.board.findIndex((_, i) => reversiFlips(match.board, i, match.turn).length);
    assert.ok(square >= 0);
    const actor = players.get(match.seats[match.turn === 'black' ? 0 : 1].id)!;
    const move = { kind: 'move', ...onTable(), square } as const;
    match = (await act(actor, move))!;
    if (match.phase === 'finished') assert.deepEqual(await act(actor, move), match);
  }
  assert.equal(match.result?.reason, 'score');
  assert.ok(match.result?.winner);
  const winner = match.seats[match.result.winner === 'black' ? 0 : 1].id;
  assert.equal(store.userById(winner)?.data.inventory[REVERSI_PRIZE], 1);
  const before = match.seats.map(seat => seat.id);
  const rematch = onTable();
  await act(a, { kind: 'rematch', ...rematch });
  match = (await act(back, { kind: 'rematch', ...rematch }))!;
  assert.deepEqual(match.seats.map(seat => seat.id), before.reverse());
  assert.deepEqual(match.board, initialReversiBoard());
  match = (await act(a, { kind: 'leave', ...onTable() }))!;
  assert.equal(match.result?.reason, 'resignation');
  assert.equal(store.userById('first')?.data.inventory[REVERSI_PRIZE] ?? 0, winner === 'first' ? 1 : 0);
  assert.equal(store.userById('second')?.data.inventory[REVERSI_PRIZE] ?? 0, winner === 'second' ? 1 : 0);
  await a('emote', { kind: 'stand' });
  await back('emote', { kind: 'stand' });
  assert.deepEqual(watcher.sent.filter(event => event.t === 'boardGames').at(-1)?.boards, []);
});

test('a server restart keeps an active board and expires seats that never return', async t => {
  const store = new Store(':memory:');
  const before = new Game(store);
  t.after(() => { before.stop(); store.db.close(); });
  const roomId = commonRoomIdFor(SETTLEMENTS[0].id);
  const location = { roomId, tableId: gameTableUid('reversi') };
  const a = requests(signIn(before, store, 'restart-a', testUser()));
  const b = requests(signIn(before, store, 'restart-b', testUser()));
  for (const request of [a, b]) await request('room.enter', { roomId });
  await sitAtBoard(before, roomId, 'restart-a', a, gameChairTile('reversi', 0));
  await sitAtBoard(before, roomId, 'restart-b', b, gameChairTile('reversi', 1));
  const opened = (await a('reversi.action', { ...location, action: { kind: 'open' } }))!;
  const joined = (await b('reversi.action', { ...location, action: { kind: 'join', id: opened.id, revision: opened.revision } }))!;
  const ready = { kind: 'ready', id: joined.id, revision: joined.revision } as const;
  await a('reversi.action', { ...location, action: ready });
  const started = (await b('reversi.action', { ...location, action: ready }))!;
  const black = started.seats[0].id === 'restart-a' ? a : b;
  const moved = (await black('reversi.action', { ...location, action: { kind: 'move', id: started.id, revision: started.revision, square: 19 } }))!;
  before.stop();
  const after = new Game(store);
  t.after(() => after.stop());
  const returning = requests(signIn(after, store, 'restart-a'));
  assert.deepEqual(await returning('reversi.resume', {}), location);
  await returning('room.enter', { roomId });
  const paused = await returning('reversi.table', location);
  assert.deepEqual(paused?.board, moved.board);
  assert.equal(paused?.seats.filter(seat => seat.awayUntil !== null).length, 1);
  for (const tick of after.onTick) tick(Date.now() + (REVERSI_RECONNECT_SECONDS + 1) * 1000, after.rooms);
  assert.equal((await returning('reversi.table', location))?.result?.reason, 'abandoned');
});

test('home tables host independent matches and use their rotated footprint', async t => {
  const store = new Store(':memory:');
  const game = new Game(store);
  t.after(() => { game.stop(); store.db.close(); });
  const roomId = 'table-home';
  store.saveRoom({
    id: roomId, kind: 'apartment', ownerId: 'table-owner', ownerName: 'table-owner', name: 'Table home',
    shape: 'home-flat', access: 'open', createdAt: 0,
    layout: { ...emptyLayout(), items: [
      { uid: 'oval', def: 'oval-table', x: 5, z: 3, rot: 1 },
      { uid: 'stump', def: 'stump-table', x: 6, z: 5, rot: 0 },
      { uid: 'chair-a', def: 'spindle-chair', x: 4, z: 4, rot: 1 },
      { uid: 'chair-b', def: 'spindle-chair', x: 7, z: 5, rot: 3 },
      { uid: 'chair-c', def: 'spindle-chair', x: 6, z: 3, rot: 3 },
      { uid: 'plinth', def: 'terrazzo-plinth', x: 4, z: 5, rot: 0 },
    ] },
  });
  const owner = requests(signIn(game, store, 'table-owner', testUser(0, { apartmentId: roomId })));
  const visitor = requests(signIn(game, store, 'table-visitor', testUser()));
  const guest = requests(signIn(game, store, 'table-guest', testUser()));
  for (const request of [owner, visitor, guest]) await request('room.enter', { roomId });
  await sitAtBoard(game, roomId, 'table-owner', owner, [4, 4]);
  await sitAtBoard(game, roomId, 'table-visitor', visitor, [7, 5]);
  await sitAtBoard(game, roomId, 'table-guest', guest, [6, 3]);
  const oval = { roomId, tableId: 'oval' }, stump = { roomId, tableId: 'stump' };
  const open = { kind: 'open' } as const;
  await assert.rejects(owner('go.action', { roomId, tableId: 'plinth', action: open }), /unavailable/);
  const first = (await owner('reversi.action', { ...oval, action: open }))!;
  const second = (await visitor('reversi.action', { ...stump, action: open }))!;
  assert.notEqual(first.id, second.id);
  assert.deepEqual(first.tile, [5, 4]);
  const join = { kind: 'join', id: first.id, revision: first.revision } as const;
  await assert.rejects(visitor('reversi.action', { ...oval, action: join }), /Sit next to this table/);
  const joined = (await guest('reversi.action', { ...oval, action: join }))!;
  assert.equal(joined.seats.length, 2);
  assert.deepEqual(await visitor('reversi.table', stump), second);
  const room = await guest('room.enter', { roomId });
  assert.deepEqual(room.boardGames?.map(board => board.tableId).sort(), ['oval', 'stump']);
  await owner('edit.pickup', { uid: 'oval' });
  assert.equal((await owner('reversi.table', stump))?.id, second.id);
  assert.deepEqual((await owner('room.enter', { roomId })).boardGames?.map(board => board.tableId), ['stump']);
});
