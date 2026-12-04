import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game';
import { Store } from '../server/store';
import { QUIZZES } from '../server/data/quizzes';
import { app } from '../client/src/app';
import { annexIdFor } from '../shared/balcony';
import { corridorIdFor } from '../shared/corridor';
import { HOUSES } from '../shared/houses';
import { PERSONA_BY_ID } from '../shared/personality';
import { checkWall } from '../shared/placement';
import type { RoomRecord } from '../shared/types';
import { emptyLayout, signIn, testUser } from './helpers';

function home(owner: string, shape = HOUSES.flat.shape.id): RoomRecord {
  return { id: `apt-${owner}`, kind: 'apartment', ownerId: owner, ownerName: owner,
    name: `${owner}'s home`, shape, access: 'open', layout: emptyLayout(), createdAt: 0 };
}

test('blocking the owner during a visit sends the visitor home without a kick ban', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const record = home('Alma');
    store.saveRoom(record);
    signIn(game, store, 'Alma', testUser(0, { apartmentId: record.id }));
    const { client, sent } = signIn(game, store, 'Bea', testUser());
    const h = game.handlers;
    await h['room.enter'](client, { roomId: record.id });
    await h['safety.block'](client, { userId: 'Alma' });
    assert.equal(client.roomId, null);
    assert.ok(sent.some(event => event.t === 'room.closed' && event.roomId === record.id));
    await assert.rejects(async () => h['room.enter'](client, { roomId: record.id }), /visit/);
    await h['safety.unblock'](client, { userId: 'Alma' });
    await h['room.enter'](client, { roomId: record.id });
    assert.equal(client.roomId, record.id);
  } finally { game.stop(); store.db.close(); }
});
test('a failed retake save leaves the result and stacked furniture intact', async t => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const record = home('Alma');
    record.layout.items.push(
      { uid: 'cabinet', def: 'card-index-cabinet', x: 2, z: 2, rot: 0 },
      { uid: 'plant', def: 'succulent', x: 2, z: 2, rot: 0, parent: 'cabinet' },
    );
    store.saveRoom(record);
    const { client, sent } = signIn(game, store, 'Alma', testUser(0, {
      apartmentId: record.id, traits: { 'four-letters': 'ISTJ' }, collection: ['card-index-cabinet', 'succulent'],
    }));
    await game.handlers['room.enter'](client, { roomId: record.id });
    const live = game.rooms.get(record.id)!;
    assert.equal(live.record.layout.items.length, 2);
    const before = structuredClone(client.user.data);
    const savedRoom = store.room(record.id);
    const sentCount = sent.length;
    const quiz = PERSONA_BY_ID['four-letters'];
    const answers = quiz.questions.map(q => q.options.findIndex(o => Object.keys(o.s).some(letter => 'INFJ'.includes(letter))));
    const saveRoom = store.saveRoom.bind(store);
    const failure = t.mock.method(store, 'saveRoom', (room: RoomRecord) => {
      saveRoom(room);
      throw new Error('Room write failed');
    });
    await assert.rejects(async () => game.handlers['persona.submit'](client, { quizId: quiz.id, answers }), /Room write failed/);
    failure.mock.restore();
    assert.deepEqual(store.userById('Alma')!.data, before);
    assert.deepEqual(client.user.data, before);
    assert.deepEqual(store.room(record.id), savedRoom);
    assert.deepEqual(live.record.layout, savedRoom!.layout);
    assert.equal(sent.length, sentCount);

    await game.handlers['persona.submit'](client, { quizId: quiz.id, answers });
    assert.equal(store.userById('Alma')!.data.traits?.[quiz.id], 'INFJ');
    assert.equal(store.userById('Alma')!.data.inventory.succulent, 1);
    assert.deepEqual(store.room(record.id)!.layout.items, []);
  } finally { game.stop(); store.db.close(); }
});

test('room restoration falls back to home if re-entry is refused', async (t) => {
  const goTo = t.mock.method(app, 'goTo', async (roomId: string) => roomId === 'apt-Alma');
  const goHome = t.mock.method(app, 'goHome', () => app.goTo('apt-Alma'));

  assert.equal(await app.goToOrHome('apt-Bea'), true);
  assert.deepEqual(goTo.mock.calls.map(call => call.arguments[0]), ['apt-Bea', 'apt-Alma']);
  assert.equal(await app.goToOrHome('apt-Alma'), true);
  assert.equal(goHome.mock.callCount(), 1);
});

test('furniture transfers roll back inventory and layout when the room write fails', async (t) => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const record = home('Alma');
    store.saveRoom(record);
    const { client, sent } = signIn(game, store, 'Alma', testUser(0, {
      apartmentId: record.id, inventory: { 'log-stool': 1, 'botanical-print': 1 },
    }));
    const h = game.handlers;
    await h['room.enter'](client, { roomId: record.id });
    const room = game.rooms.get(record.id)!;
    const floor = { def: 'log-stool', x: 2, z: 2, rot: 0 as const };
    const wall = room.shape.walls.flatMap(wall =>
      Array.from({ length: wall.length }, (_, u) => ({ def: 'botanical-print', wall: wall.id, u, v: 3 })),
    ).find(slot => checkWall(room.shape, room.record.layout, slot).ok)!;

    const failRoomWrite = t.mock.method(store, 'saveRoom', () => { throw new Error('Room write failed'); });
    const assertRollback = async (action: () => unknown) => {
      const data = structuredClone(client.user.data);
      const savedData = store.userById('Alma')!.data;
      const savedRoom = store.room(record.id);
      const liveRoom = structuredClone(room.record);
      const eventCount = sent.length;
      await assert.rejects(async () => action(), /Room write failed/);
      assert.deepEqual(store.userById('Alma')!.data, savedData);
      assert.deepEqual(client.user.data, data);
      assert.deepEqual(store.room(record.id), savedRoom);
      assert.deepEqual(room.record, liveRoom);
      assert.equal(sent.length, eventCount);
    };
    await assertRollback(() => h['edit.place'](client, floor));
    await assertRollback(() => h['edit.wallPlace'](client, wall));
    failRoomWrite.mock.restore();

    const stool = await h['edit.place'](client, floor);
    const print = await h['edit.wallPlace'](client, wall);
    const failPickup = t.mock.method(store, 'saveRoom', () => { throw new Error('Room write failed'); });
    await assertRollback(() => h['edit.pickup'](client, { uid: stool.uid }));
    await assertRollback(() => h['edit.wallPickup'](client, { uid: print.uid }));
    failPickup.mock.restore();

    await h['edit.pickup'](client, { uid: stool.uid });
    await h['edit.wallPickup'](client, { uid: print.uid });
    assert.deepEqual(store.userById('Alma')!.data.inventory, { 'log-stool': 1, 'botanical-print': 1 });
    assert.deepEqual(store.room(record.id)!.layout.items, []);
    assert.deepEqual(store.room(record.id)!.layout.wallItems, []);
  } finally { game.stop(); store.db.close(); }
});

test('an apartment insert conflict rolls back account creation', () => {
  const store = new Store(':memory:');
  try {
    const original = home('Alma');
    const resident = (id: string) => ({ id, username: id, passHash: '', salt: '', createdAt: 0,
      data: testUser(0, { apartmentId: original.id }) });
    store.createUserWithHome(resident('Alma'), original);
    assert.throws(() => store.createUserWithHome(resident('Bea'), { ...original, ownerId: 'Bea' }));
    assert.equal(store.userById('Bea'), null);
    assert.deepEqual(store.room(original.id), original);
  } finally { store.db.close(); }
});

test('home permissions cover annex visitors and guestbook visibility', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const record = home('Alma', HOUSES.cottage.shape.id);
    store.saveRoom(record);
    const { client: owner } = signIn(game, store, 'Alma', testUser(0, { apartmentId: record.id }));
    const { client: guest, sent } = signIn(game, store, 'Bea', testUser());
    const { client: author } = signIn(game, store, 'Cleo', testUser());
    const h = game.handlers;
    const roomId = record.id;
    const upstairs = annexIdFor(roomId, 'upstairs');
    await h['room.enter'](owner, { roomId });
    const note = await h['guestbook.post'](author, { roomId, text: 'Hello from Cleo', colour: '' });
    assert.deepEqual(await h['guestbook.list'](guest, { roomId }), [note]);
    await h['room.enter'](guest, { roomId });
    await h['safety.block'](author, { userId: 'Bea' });
    await h['guestbook.post'](author, { roomId, text: 'A second hello', colour: '' });
    assert.ok(!sent.some((event) => event.t === 'guestbook.new'));
    assert.deepEqual(await h['guestbook.list'](guest, { roomId }), []);
    await h['safety.unblock'](author, { userId: 'Bea' });
    await h['safety.block'](guest, { userId: 'Cleo' });
    assert.deepEqual(await h['guestbook.list'](guest, { roomId }), []);
    await h['room.settings'](owner, { access: 'friends' });
    await assert.rejects(async () => h['guestbook.list'](guest, { roomId }), /friends only/);
    store.addFriendship('Alma', 'Bea');
    assert.deepEqual(await h['guestbook.list'](guest, { roomId }), []);
    await h['room.settings'](owner, { access: 'locked' });
    await assert.rejects(async () => h['guestbook.list'](guest, { roomId }), /locked/);
    await h['room.settings'](owner, { access: 'open' });
    await h['room.enter'](guest, { roomId: upstairs });
    await h['safety.block'](owner, { userId: 'Bea' });
    assert.equal(guest.roomId, null);
    assert.ok(sent.some((event) => event.t === 'kicked'));
    await assert.rejects(async () => h['guestbook.list'](guest, { roomId: upstairs }), /can.t visit/);
  } finally { game.stop(); store.db.close(); }
});

test('moves remove unsupported annexes and invalidate stale corridor doors', async (t) => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const record = home('Alma', HOUSES.cottage.shape.id);
    store.saveRoom(record);
    const { client: owner } = signIn(game, store, 'Alma', testUser(0, { apartmentId: record.id, settlement: 'thistle-end', furnished: ['flat', 'cottage'] }));
    const { client: guest, sent } = signIn(game, store, 'Bea', testUser());
    const h = game.handlers;
    const garden = annexIdFor(record.id, 'garden');
    const upstairs = annexIdFor(record.id, 'upstairs');
    const upstairsRoom = (await h['room.enter'](owner, { roomId: upstairs })).room;
    await h['room.enter'](owner, { roomId: garden });
    upstairsRoom.layout.items.push({ uid: 'test-chair', def: 'log-stool', x: 2, z: 2, rot: 0 });
    store.saveRoom(upstairsRoom);
    await h['settle.choose'](owner, { id: 'marrowgate' });
    assert.equal(store.room(upstairs), null);
    assert.equal(store.room(garden), null);
    const flat = store.room(record.id)!;
    assert.equal((owner.user.data.inventory['log-stool'] ?? 0) + flat.layout.items.filter((item) => item.def === 'log-stool').length, 1);
    store.saveRoom(upstairsRoom); // An older save can still contain an unsupported room.
    await assert.rejects(async () => h['room.enter'](owner, { roomId: upstairs }), /does not exist/);
    await h['room.enter'](owner, { roomId: annexIdFor(record.id, 'balcony') });
    await h['room.enter'](owner, { roomId: record.id });
    await h['room.settings'](owner, { access: 'locked' });
    const from = corridorIdFor(flat.address!);
    const snap = await h['room.enter'](guest, { roomId: from });
    const link = snap.links!.find((entry) => entry.to === record.id)!;
    assert.equal(link.locked, true);
    const via = { from, wall: link.door!.wall, u: link.door!.u };
    const otherGuest = signIn(game, store, 'Cleo', testUser());
    await h['room.enter'](otherGuest.client, { roomId: from });
    store.addFriendship('Alma', 'Bea');
    await h['room.settings'](owner, { access: 'friends', name: 'Pebble flat' });
    const reads = t.mock.method(store, 'addressesIn');
    for (const tick of game.onTick) tick(Date.now(), game.rooms);
    assert.equal(reads.mock.callCount(), 1);
    reads.mock.restore();
    assert.ok(sent.some((event) => event.t === 'room.links' && event.links.some((entry) => entry.label === 'Pebble flat' && !entry.locked)));
    assert.ok(otherGuest.sent.some((event) => event.t === 'room.links' && event.links.some((entry) => entry.label === 'Pebble flat' && entry.locked)));
    await h['room.enter'](guest, { roomId: record.id, via });
    await h['room.enter'](guest, { roomId: from });
    await h['settle.choose'](owner, { id: 'thistle-end' });
    await assert.rejects(async () => h['room.enter'](guest, { roomId: record.id, via }), /no longer leads/);
  } finally { game.stop(); store.db.close(); }
});

test('the server releases trivia sessions on disconnect and expiry', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const first = signIn(game, store, 'Alma', testUser());
    const h = game.handlers;
    const quizId = QUIZZES[0].id;
    const abandoned = await h['quiz.start'](first.client, { quizId });
    first.ws.emit('close');
    const { client } = signIn(game, store, 'Alma');
    const answer = (sessionId: string) => h['quiz.answer'](client, { sessionId, index: 0, choice: 0 });
    await assert.rejects(async () => answer(abandoned.sessionId), /finished/);
    const expired = await h['quiz.start'](client, { quizId });
    for (const tick of game.onTick) tick(Date.now() + 16 * 60_000, game.rooms);
    await assert.rejects(async () => answer(expired.sessionId), /finished/);
  } finally { game.stop(); store.db.close(); }
});
