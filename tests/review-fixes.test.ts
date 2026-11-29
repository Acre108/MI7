import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game';
import { Store } from '../server/store';
import { QUIZZES } from '../server/data/quizzes';
import { annexIdFor } from '../shared/balcony';
import { corridorIdFor } from '../shared/corridor';
import { HOUSES } from '../shared/houses';
import type { RoomRecord } from '../shared/types';
import { emptyLayout, signIn, testUser } from './helpers';

function home(owner: string, shape = HOUSES.flat.shape.id): RoomRecord {
  return { id: `apt-${owner}`, kind: 'apartment', ownerId: owner, ownerName: owner,
    name: `${owner}'s home`, shape, access: 'open', layout: emptyLayout(), createdAt: 0 };
}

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

test('moves remove unsupported annexes and invalidate stale corridor doors', async () => {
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
    await h['room.settings'](owner, { access: 'open', name: 'Pebble flat' });
    for (const tick of game.onTick) tick(Date.now(), game.rooms);
    assert.ok(sent.some((event) => event.t === 'room.links' && event.links.some((entry) => entry.label === 'Pebble flat' && !entry.locked)));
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
