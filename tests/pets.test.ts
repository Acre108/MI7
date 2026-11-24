import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import type { WebSocket } from 'ws';
import { Game } from '../server/game';
import { RoomPets, petObstacles } from '../server/pets';
import { Store, type UserRow } from '../server/store';
import { randomLook } from '../shared/avatar';
import { positionAlong } from '../shared/pathfinding';
import { PETS } from '../shared/pets';
import type { ServerEvent } from '../shared/protocol';
import { SHAPES, isFloorTile } from '../shared/rooms';
import type { RoomLayout } from '../shared/types';

const def = 'clover-rabbit';
const shape = SHAPES.apartment;
const empty = (): RoomLayout => ({ floor: 'oak-planks', wall: 'buttermilk-plaster', items: [], wallItems: [] });

test('a rabbit walks and idles for five simulated minutes, and yields its path to furniture', () => {
  let seed = 17;
  const pets = new RoomPets(() => ((seed = seed * 16807 % 2147483647) / 2147483647));
  const layout = empty();
  layout.pets = [{ uid: 'rabbit', def, x: 3, z: 3 }];
  let moves = 0, interrupted = false;
  for (let now = 0; now <= 300000; now += 1000) {
    pets.update(shape, layout, now, false, m => { if (m.path.length) moves++; });
    const motion = pets.motions.get('rabbit')!;
    if (!interrupted && motion.path.length > 1) {
      const [x,z] = motion.path[1];
      layout.items.push({ uid: 'stool', def: 'log-stool', rot: 0, x, z });
      pets.update(shape, layout, now, true, () => {});
      assert.equal(pets.motions.get('rabbit')!.path.length, 0);
      interrupted = true;
    }
    const m = pets.motions.get('rabbit')!;
    const blocked = petObstacles(shape, layout);
    for (const [x,z] of [m.from, ...m.path]) {
      assert.ok(isFloorTile(shape,x,z));
      assert.ok(!blocked.has([x,z].join(',')));
    }
    assert.ok(Number.isFinite(positionAlong(m.from,m.path,PETS.get(def)!.speed,now-m.start).x));
  }
  assert.ok(interrupted && moves > 8);
});

test('pet purchase, placement, visits, greeting, limits and pickup use persistent game handlers', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  const events = new Map<string, ServerEvent[]>();
  function connect(id: string) {
    const user: UserRow = { id, username: id, passHash: '', salt: '', createdAt: 0, data: {
      avatar: randomLook(), tokens: 300, inventory: {}, materials: [], collection: [], bonuses: [],
      apartmentId: 'apt', isNew: false, activity: {},
    } };
    store.createUser(user);
    const messages: ServerEvent[] = [];
    events.set(id, messages);
    const ws = Object.assign(new EventEmitter(), { OPEN: 1, readyState: 1, send: (s: string) => messages.push(JSON.parse(s)) });
    game.connect(ws as unknown as WebSocket, user);
    return game.clients.get(id)!;
  }
  try {
    const owner = connect('Owner'), guest = connect('Guest');
    store.saveRoom({ id: 'apt', name: 'Home', ownerId: 'Owner', ownerName: 'Owner', access: 'open', kind: 'apartment', shape: 'apartment', layout: empty(), createdAt: 0 });
    const h = game.handlers;
    assert.deepEqual((await h['room.enter'](owner,{roomId:'apt'})).pets, []);
    for (let i=0; i<4; i++) await h['shop.buy'](owner, { id: def, kind: 'pet' });
    assert.equal(owner.user.data.tokens, 300 - 4 * PETS.get(def)!.price);
    assert.throws(() => h['pet.place'](owner, { def, x: shape.door.x, z: shape.door.z }), /open floor/);
    const pet = await h['pet.place'](owner, { def, x: 2, z: 2 });
    await h['pet.place'](owner, { def, x: 3, z: 2 });
    await h['pet.place'](owner, { def, x: 4, z: 2 });
    assert.throws(() => h['pet.place'](owner,{def,x:5,z:2}), /Three pets/);
    assert.equal(owner.user.data.inventory[def], 1);
    const snapshot = await h['room.enter'](guest, {roomId:'apt'});
    assert.deepEqual(snapshot.pets, [...game.rooms.get('apt')!.pets.motions.values()]);
    assert.throws(() => h['pet.pickup'](guest, {uid:pet.uid}), /owner/);
    await h['pet.greet'](guest, {uid:pet.uid});
    for (const id of ['Guest','Owner']) assert.equal(events.get(id)!.at(-1)?.t,'pet.greet');
    for (const client of [guest,owner]) await h['room.enter'](client,{roomId:'court'});
    assert.equal(game.rooms.has('apt'), false);
    assert.throws(() => h['pet.place'](owner,{def,x:2,z:2}), /owner/);
    assert.equal((await h['room.enter'](owner,{roomId:'apt'})).pets.length,3);
    await h['pet.pickup'](owner,{uid:pet.uid});
    assert.equal(store.userById('Owner')!.data.inventory[def],2);
    assert.equal(store.room('apt')!.layout.pets?.length,2);
    assert.throws(() => h['pet.pickup'](owner,{uid:pet.uid}), /gone/);
  } finally { game.stop(); store.db.close(); }
});
