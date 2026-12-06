import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ChatLogs } from '../server/chatLog';
import { Game } from '../server/game';
import { Store } from '../server/store';
import { HOUSES } from '../shared/houses';
import { CHAT_LOG_HOURS, CHAT_LOG_KEEP } from '../shared/protocol';
import type { ChatMessage } from '../shared/types';
import { emptyLayout, requests, signIn, testUser } from './helpers';

const said = (i: number, ts: number, userId = 'ada'): ChatMessage => ({ id: `m${i}`, userId, name: userId, text: `line ${i}`, ts });

test('a location’s chat log keeps its latest lines, and only recent ones', () => {
  const logs = new ChatLogs();
  const hour = 60 * 60 * 1000;
  for (let i = 0; i < CHAT_LOG_KEEP + 5; i++) logs.add('court', said(i, i));
  const kept = logs.recent('court', CHAT_LOG_KEEP + 5);
  assert.equal(kept.length, CHAT_LOG_KEEP);
  assert.equal(kept.at(-1)!.id, `m${CHAT_LOG_KEEP + 4}`);
  assert.deepEqual(logs.recent('elsewhere', 0), []);

  logs.add('court', said(999, CHAT_LOG_HOURS * hour));
  assert.deepEqual(logs.recent('court', CHAT_LOG_HOURS * hour + 100).map((m) => m.id), ['m999']);
  logs.sweep(2 * CHAT_LOG_HOURS * hour + 1);
  assert.deepEqual(logs.recent('court', 0), []);

  logs.add('flat', said(1, 0, 'bo'));
  logs.add('flat', { ...said(2, 0), userId: '', name: '', system: true });
  assert.deepEqual(logs.recent('flat', 0, (id) => id === 'bo').map((m) => m.id), ['m2']);
  logs.clear('flat');
  assert.deepEqual(logs.recent('flat', 0), []);
});

test('arriving somewhere shows what’s been said there, less anyone blocked either way', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  const roomId = 'apt-ada';
  const other = 'apt-bo';
  try {
    for (const [id, owner] of [[roomId, 'ada'], [other, 'bo']]) {
      store.saveRoom({ id, kind: 'apartment', ownerId: owner, ownerName: owner, name: `${owner}'s flat`,
        shape: HOUSES.flat.shape.id, access: 'open', layout: emptyLayout(), createdAt: 0 });
    }
    const ada = requests(signIn(game, store, 'ada', testUser(0, { apartmentId: roomId })));
    const bo = requests(signIn(game, store, 'bo', testUser(0, { apartmentId: other })));
    await ada('room.enter', { roomId });
    await bo('room.enter', { roomId });
    await ada('chat', { text: 'Kettle’s on' });
    await bo('chat', { text: 'Lovely' });
    // Everyone leaves; the room is dropped, but its log stays.
    await ada('room.enter', { roomId: other });
    await bo('room.enter', { roomId: other });
    assert.ok(!game.rooms.has(roomId));
    assert.deepEqual((await bo('room.enter', { roomId: other })).chat, []);

    const cy = requests(signIn(game, store, 'cy', testUser()));
    const arrived = await cy('room.enter', { roomId });
    assert.deepEqual(arrived.chat?.map((m) => m.text), ['Kettle’s on', 'Lovely']);

    // Blocking works both ways: cy blocks bo, and bo blocks dee.
    await cy('safety.block', { userId: 'bo' });
    assert.deepEqual((await cy('room.enter', { roomId })).chat?.map((m) => m.name), ['ada']);
    const dee = requests(signIn(game, store, 'dee', testUser()));
    await bo('safety.block', { userId: 'dee' });
    assert.deepEqual((await dee('room.enter', { roomId })).chat?.map((m) => m.name), ['ada']);
  } finally { game.stop(); store.db.close(); }
});
