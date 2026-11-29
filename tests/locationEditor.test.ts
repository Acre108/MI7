import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Game } from '../server/game';
import { Store } from '../server/store';
import { SHOP_COUNTER } from '../shared/shops';
import { requests, signIn, testUser } from './helpers';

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
  const furniture = { def: 'log-stool', x: 5, z: 6, rot: 0 } as const;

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
