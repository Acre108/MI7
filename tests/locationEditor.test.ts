import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Game } from '../server/game';
import { Store } from '../server/store';
import { SHOP_COUNTER } from '../shared/shops';
import { requests, signIn, testUser } from './helpers';

test('bad location overrides keep saved layouts or use seeded defaults on a fresh database', t => {
  const folder = mkdtempSync(join(tmpdir(), 'pebble-locations-'));
  const store = new Store(':memory:');
  const fresh = new Store(':memory:');
  t.after(() => { store.db.close(); fresh.db.close(); rmSync(folder, { recursive: true, force: true }); });
  const seed = new Game(store, undefined, folder);
  seed.stop();
  const common = store.room('common:marrowgate')!;
  const original = structuredClone(common.layout);
  common.layout.wall = 'sage-limewash';
  store.saveRoom(common);
  writeFileSync(join(folder, 'common--marrowgate.json'), '{');
  writeFileSync(join(folder, 'willow-lane--building-2.json'), JSON.stringify({ floor: 'not-a-material', items: [], wallItems: [] }));
  const logs = t.mock.method(console, 'error', () => {});
  new Game(store, undefined, folder).stop();
  new Game(fresh, undefined, folder).stop();
  assert.equal(store.room(common.id)!.layout.wall, 'sage-limewash');
  assert.deepEqual(fresh.room(common.id)!.layout, original);
  assert.ok(fresh.room('willow-lane:building-2')!.layout.items.some(item => item.uid === SHOP_COUNTER));
  assert.ok(logs.mock.calls.some(call => String(call.arguments[0]).includes('common--marrowgate.json')));
});

test('only Acre can draft a public location and publish its design to the project', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'pebble-locations-'));
  const store = new Store(':memory:');
  const game = new Game(store, undefined, folder);
  t.after(() => { game.stop(); store.db.close(); rmSync(folder, { recursive: true, force: true }); });
  const visitor = signIn(game, store, 'visitor', testUser());
  const acre = signIn(game, store, 'Acre', testUser());
  const edit = requests(acre);
  const visit = requests(visitor);
  const roomId = 'willow-lane:building-2';
  const furniture = { def: 'log-stool', x: 4, z: 1, rot: 0 } as const;

  assert.equal(await visit('debug.locations', {}), null);
  await assert.rejects(visit('debug.editLocation', { roomId }), /Only Acre/);
  await assert.rejects(visit('debug.saveLocation', { roomId }), /Only Acre/);
  const locations = await edit('debug.locations', {});
  assert.ok(locations?.some(room => room.id === roomId + ':upstairs'));
  assert.ok(locations?.some(room => room.id.startsWith('common:')));
  await assert.rejects(edit('debug.editLocation', { roomId: '../some-file' }), /shared location/);

  await visit('room.enter', { roomId });
  await edit('room.enter', { roomId });
  await assert.rejects(edit('edit.place', furniture), /Only the owner/);
  await edit('debug.editLocation', { roomId });
  await assert.rejects(edit('edit.pickup', { uid: SHOP_COUNTER }), /part of the location/);
  const discarded = await edit('edit.place', furniture);
  const moves = visitor.sent.filter(message => message.t === 'avatar.move').length;
  await edit('move', { x: furniture.x, z: furniture.z, sit: true });
  assert.ok(acre.sent.some(message => message.t === 'avatar.move' && message.sit));
  assert.equal(visitor.sent.filter(message => message.t === 'avatar.move').length, moves);
  assert.ok(!store.room(roomId)!.layout.items.some(item => item.uid === discarded.uid));
  assert.deepEqual(readdirSync(folder), []);
  assert.ok(!visitor.sent.some(message => message.t === 'room.layout'));
  await edit('room.enter', { roomId });
  await assert.rejects(edit('debug.saveLocation', { roomId }), /Open this location/);

  await edit('debug.editLocation', { roomId });
  const saved = await edit('edit.place', furniture);
  await edit('edit.material', { surface: 'wall', material: 'sage-limewash' });
  const result = await edit('debug.saveLocation', { roomId });
  const written = JSON.parse(readFileSync(join(folder, 'willow-lane--building-2.json'), 'utf8'));
  assert.equal(result.path, 'server/data/location-layouts/willow-lane--building-2.json');
  assert.ok(written.items.some((item: { uid: string }) => item.uid === saved.uid));
  assert.equal(written.wall, 'sage-limewash');
  assert.deepEqual(acre.client.user.data.inventory, {});
  assert.ok(visitor.sent.some(message => message.t === 'room.layout' && message.layout.items.some(item => item.uid === saved.uid)));
  await assert.rejects(edit('edit.pickup', { uid: saved.uid }), /Only the owner/);

  const freshStore = new Store(':memory:');
  const restarted = new Game(freshStore, undefined, folder);
  t.after(() => { restarted.stop(); freshStore.db.close(); });
  assert.deepEqual(freshStore.room(roomId)!.layout, written);
});

test('publishing rejects an isolated open tile and retains the draft', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'pebble-locations-'));
  const store = new Store(':memory:');
  const game = new Game(store, undefined, folder);
  t.after(() => { game.stop(); store.db.close(); rmSync(folder, { recursive: true, force: true }); });
  const edit = requests(signIn(game, store, 'Acre', testUser()));
  const roomId = 'common:marrowgate';
  await edit('debug.editLocation', { roomId });
  await edit('edit.place', { def: 'log-stool', x: 1, z: 8, rot: 0 });
  const stool = await edit('edit.place', { def: 'log-stool', x: 0, z: 7, rot: 0 });
  await assert.rejects(edit('debug.saveLocation', { roomId }), /clear route to tile \(0, 8\)/);
  assert.deepEqual(readdirSync(folder), []);
  await edit('edit.pickup', { uid: stool.uid });
  await edit('debug.saveLocation', { roomId });
});

test('a committed project layout stays published while SQLite catches up', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'pebble-locations-'));
  const store = new Store(':memory:');
  const game = new Game(store, undefined, folder);
  t.after(() => { game.stop(); store.db.close(); rmSync(folder, { recursive: true, force: true }); });
  const acre = signIn(game, store, 'Acre', testUser());
  const edit = requests(acre);
  const roomId = 'common:marrowgate';
  await edit('debug.editLocation', { roomId });
  await edit('edit.material', { surface: 'wall', material: 'sage-limewash' });
  const failure = t.mock.method(store, 'saveRoom', () => { throw new Error('Database temporarily unavailable'); });
  await edit('debug.saveLocation', { roomId });
  assert.equal(game.rooms.get(roomId)!.record.layout.wall, 'sage-limewash');
  assert.notEqual(store.room(roomId)!.layout.wall, 'sage-limewash');
  assert.equal(JSON.parse(readFileSync(join(folder, 'common--marrowgate.json'), 'utf8')).wall, 'sage-limewash');
  acre.ws.emit('close');
  assert.ok(!game.rooms.has(roomId));
  const visit = requests(signIn(game, store, 'visitor', testUser()));
  assert.equal((await visit('room.enter', { roomId })).room.layout.wall, 'sage-limewash');
  failure.mock.restore();
  for (const tick of game.onTick) tick(Date.now(), game.rooms);
  assert.equal(store.room(roomId)!.layout.wall, 'sage-limewash');
});

test('consecutive arrivals reserve distinct reachable destinations', async t => {
  const store = new Store(':memory:');
  const game = new Game(store);
  t.after(() => { game.stop(); store.db.close(); });
  const arrive = (name: string) => requests(signIn(game, store, name, testUser()))('room.enter', { roomId: 'common:marrowgate' });
  await arrive('first');
  const snapshot = await arrive('second');
  const destinations = snapshot.occupants.map(o => (o.path.at(-1) ?? [o.x, o.z]).join(','));
  assert.equal(destinations.length, 2);
  assert.equal(new Set(destinations).size, 2);
  assert.ok(destinations.every(tile => tile !== '0,4'));
});
