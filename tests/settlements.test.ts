// Settlements: the region's places, their resident caps, and the server's move-in rule.

import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import type { WebSocket } from 'ws';
import { Game } from '../server/game';
import { Store } from '../server/store';
import { FURNITURE, MATERIALS } from '../shared/catalogue';
import { HOUSES } from '../shared/houses';
import { defaultApartmentLayout, layoutItemCounts } from '../shared/rooms';
import { REGION_SIZE, SETTLEMENT_TIERS, SETTLEMENTS, settleError } from '../shared/settlements';
import { assertUniqueIds, testUser } from './helpers';

test('every settlement has a house, and houses start with things players can buy', () => {
  for (const s of SETTLEMENTS) {
    assert.ok(HOUSES[s.house], `${s.id} has a house design`);
    for (const [m, surface] of [[s.floor, 'floor'], [s.wall, 'wall']] as const) {
      assert.equal(MATERIALS[m]?.surface, surface, `${s.id}: ${m} is a ${surface} material`);
      assert.ok(MATERIALS[m].price !== null, `${s.id}: ${m} is on sale, so a free house gives away nothing rare`);
    }
  }
  for (const h of Object.values(HOUSES)) {
    for (const def of Object.keys(layoutItemCounts({ ...h.layout(), floor: '', wall: '' }))) {
      assert.ok(FURNITURE[def] && FURNITURE[def].price !== null, `${h.id}: ${def} is on sale, so a free house gives away nothing rare`);
    }
  }
});

test('moving house packs the old home away and furnishes the new one, as a gift only once per design', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const join = (id: string) => {
      const data = testUser(0, { apartmentId: `apt-${id}` });
      const layout = defaultApartmentLayout();
      // As at sign-up: the starter flat is furnished from the player's own things.
      store.createUser({ id, username: id, passHash: '', salt: '', createdAt: 0, data });
      store.saveRoom({ id: `apt-${id}`, kind: 'apartment', ownerId: id, ownerName: id, name: `${id}'s flat`, shape: 'apartment', access: 'open', layout, createdAt: 0 });
      const sent: any[] = [];
      const ws = Object.assign(new EventEmitter(), { OPEN: 1, readyState: 1, send: (m: string) => sent.push(JSON.parse(m)), close: () => {} });
      game.connect(ws as unknown as WebSocket, store.userById(id)!);
      return { c: game.clients.get(id)!, sent };
    };
    const owned = (id: string) => {
      const d = store.userById(id)!.data, room = store.room(d.apartmentId)!;
      const n: Record<string, number> = { ...d.inventory };
      for (const [def, k] of Object.entries(layoutItemCounts(room.layout))) n[def] = (n[def] ?? 0) + k;
      return n;
    };
    const total = (n: Record<string, number>) => Object.values(n).reduce((a, b) => a + b, 0);
    const { c: ada } = join('Ada');
    const { c: bea, sent: toBea } = join('Bea');
    const h = game.handlers;
    const farm = SETTLEMENTS.find((s) => s.house === 'farmhouse')!;
    const city = SETTLEMENTS.find((s) => s.house === 'flat')!;
    const before = total(owned('Ada'));

    await h['room.enter'](bea, { roomId: 'apt-Ada' });
    await h['settle.choose'](ada, { id: farm.id });
    let room = store.room('apt-Ada')!;
    assert.equal(room.shape, HOUSES.farmhouse.shape.id, 'the home is now a farmhouse');
    assert.equal(room.layout.floor, farm.floor);
    assert.equal(room.name, "Ada's farmhouse", 'the default name follows the house');
    const gift = layoutItemCounts({ ...HOUSES.farmhouse.layout(), floor: '', wall: '' });
    assert.deepEqual(layoutItemCounts(room.layout), gift, 'it comes fully furnished');
    assert.equal(total(owned('Ada')), before + total(gift), 'the starter things went back to the inventory, plus the gift');
    assert.ok(store.userById('Ada')!.data.materials.includes(farm.wall), "the settlement's materials are hers");
    assert.ok(toBea.some((m) => m.t === 'room.closed'), 'a visitor is told the home has gone');

    await h['settle.choose'](ada, { id: city.id });
    const afterCity = total(owned('Ada'));
    await h['settle.choose'](ada, { id: farm.id });
    room = store.room('apt-Ada')!;
    assert.equal(total(owned('Ada')), afterCity, 'moving back gives nothing new');
    assert.deepEqual(layoutItemCounts(room.layout), gift, 'and lays the farmhouse out again from what she owns');
  } finally { game.stop(); store.db.close(); }
});

test('settlements are well formed and spread across the map', () => {
  assertUniqueIds('settlement', SETTLEMENTS);
  for (const t of SETTLEMENT_TIERS) assert.ok(SETTLEMENTS.some((s) => s.tier === t.id), `${t.id} has a place to live`);
  for (const s of SETTLEMENTS) {
    assert.ok(SETTLEMENT_TIERS.some((t) => t.id === s.tier), `${s.id} has a known tier`);
    assert.ok(Number.isInteger(s.max) && s.max > 0, `${s.id} holds a whole number of residents`);
    const [x, z] = s.at;
    assert.ok(x > 2 && z > 2 && x < REGION_SIZE[0] - 2 && z < REGION_SIZE[1] - 2, `${s.id} sits inside the map`);
    for (const o of SETTLEMENTS) if (o !== s) {
      assert.ok(Math.hypot(o.at[0] - x, o.at[1] - z) >= 4, `${s.id} and ${o.id} are far enough apart to read on the map`);
    }
  }
  // Bigger places hold more people.
  const largest = (tier: string) => Math.max(...SETTLEMENTS.filter((s) => s.tier === tier).map((s) => s.max));
  const smallest = (tier: string) => Math.min(...SETTLEMENTS.filter((s) => s.tier === tier).map((s) => s.max));
  assert.ok(smallest('city') > largest('town') && smallest('town') > largest('rural'));
});

test('a place takes residents until it reaches its cap', () => {
  const place = SETTLEMENTS[0];
  assert.match(settleError('atlantis', {})!, /isn’t on the map/);
  assert.match(settleError('__proto__', {})!, /isn’t on the map/);
  assert.equal(settleError(place.id, { [place.id]: place.max - 1 }), null);
  assert.match(settleError(place.id, { [place.id]: place.max })!, /is full/);
  assert.match(settleError(place.id, {}, place.id)!, /already live/);
});

test('the server counts residents, enforces caps and frees a home when someone moves', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  try {
    const small = SETTLEMENTS.reduce((a, b) => (b.max < a.max ? b : a));
    const other = SETTLEMENTS.find((s) => s.id !== small.id)!;
    // Fill the smallest place to one short of its cap.
    for (let i = 0; i < small.max - 1; i++) {
      store.createUser({ id: `r${i}`, username: `Resident${i}`, passHash: '', salt: '', createdAt: 0, data: testUser(0, { settlement: small.id }) });
    }
    const join = (id: string) => {
      store.createUser({ id, username: id, passHash: '', salt: '', createdAt: 0, data: testUser(0) });
      const ws = Object.assign(new EventEmitter(), { OPEN: 1, readyState: 1, send: () => {}, close: () => {} });
      game.connect(ws as unknown as WebSocket, store.userById(id)!);
      return game.clients.get(id)!;
    };
    const a = join('Ada'), b = join('Bea');
    const h = game.handlers;
    assert.equal((await h['settle.list'](a, {}))[small.id], small.max - 1);

    const res = await h['settle.choose'](a, { id: small.id });
    assert.equal(res.profile.settlement, small.id);
    assert.equal(res.counts[small.id], small.max);
    assert.equal(store.userById('Ada')!.data.settlement, small.id, 'the choice was saved');
    await assert.rejects(async () => h['settle.choose'](b, { id: small.id }), /is full/, 'the last home went to the first player');

    await h['settle.choose'](a, { id: other.id });
    assert.equal(store.settlementCounts()[small.id], small.max - 1, 'moving away frees a home');
    await h['settle.choose'](b, { id: small.id });
    assert.equal(store.userById('Bea')!.data.settlement, small.id);
  } finally { game.stop(); store.db.close(); }
});
