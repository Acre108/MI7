import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game';
import { Store } from '../server/store';
import { ART_DISPLAY, ART_SIZE, BRASS_COST, KUDOS_ALLOWANCE, kudosWeek, workUrl } from '../shared/creative';
import { HOUSES } from '../shared/houses';
import { checkWall, wallFixtures, workStandSlot } from '../shared/placement';
import { emptyLayout, requests, signIn, testUser } from './helpers';

test('work links resolve to canonical profiles, and every main home reserves a stand', () => {
  assert.equal(workUrl('twitter', 'https://twitter.com/Moss_Art'), 'https://x.com/moss_art');
  assert.equal(workUrl('substack', 'https://moss-art.substack.com'), 'https://moss-art.substack.com/');
  for (const url of ['https://x.com.evil.test/person', 'https://x.com/home', 'https://x.com/name?next=1', 'https://x.com/name/status/1']) {
    assert.equal(workUrl('twitter', url), null);
  }
  for (const url of ['https://support.substack.com', 'https://test.substack.com.evil.test/', 'https://test.substack.com/p/an-essay']) {
    assert.equal(workUrl('substack', url), null);
  }
  for (const house of Object.values(HOUSES)) for (const design of [house, house.back]) {
    if (!design) continue;
    const slot = workStandSlot(design.shape);
    assert.ok(slot, design.shape.id);
    const check = checkWall(design.shape, emptyLayout(), { ...slot, def: ART_DISPLAY.picture });
    assert.ok(wallFixtures(design.shape).some(fixture => fixture.what === 'stand' && fixture.wall === slot.wall && fixture.u === slot.u));
    assert.equal(check.ok, false);
  }
});

test('weekly gifts are idempotent, earned balances survive the reset, and redemption costs once', () => {
  const store = new Store(':memory:');
  try {
    const ledger = store.creative;
    const monday = Date.UTC(2026, 10, 30);
    assert.equal(kudosWeek(monday), monday);
    const card = { id: 'twitter', revision: 'first', caption: 'Paint', url: 'https://x.com/paint' } as const;
    ledger.setCard('maker', card.id, card);
    assert.match(ledger.give('maker', 'maker', card.id, card.revision, 'self', monday)!, /another maker/);
    for (let i = 0; i < BRASS_COST; i++) {
      assert.equal(ledger.give(`visitor-${i}`, 'maker', card.id, card.revision, 'same-request', monday - 1), null);
    }
    assert.equal(ledger.give('visitor-0', 'maker', card.id, card.revision, 'same-request', monday), null);
    assert.equal(ledger.stand('visitor-0', 'maker', 'Maker', false, monday).remaining, KUDOS_ALLOWANCE);
    assert.match(ledger.give('visitor-0', 'maker', card.id, card.revision, 'different-request', monday - 1)!, /already gave/);
    assert.equal(ledger.stand('maker', 'maker', 'Maker', false, monday).earned, BRASS_COST);
    assert.equal(ledger.redeem('maker'), true);
    assert.equal(ledger.redeem('maker'), true);
    assert.equal(ledger.stand('maker', 'maker', 'Maker', false, monday).earned, 0);
    for (let i = 0; i < KUDOS_ALLOWANCE; i++) {
      const maker = `extra-${i}`;
      ledger.setCard(maker, card.id, card);
      assert.equal(ledger.give('visitor-0', maker, card.id, card.revision, maker, monday), null);
    }
    assert.match(ledger.give('visitor-0', 'maker', card.id, card.revision, 'too-many', monday)!, /all your Kudos/);
    // The top bar's allowance agrees with the stand, and comes back the next Monday.
    const allowance = ledger.allowance('visitor-0', monday);
    const { remaining, resetAt } = ledger.stand('visitor-0', 'maker', 'Maker', false, monday);
    assert.deepEqual(allowance, { remaining, resetAt });
    assert.equal(allowance.remaining, 0);
    assert.equal(ledger.allowance('visitor-0', allowance.resetAt).remaining, KUDOS_ALLOWANCE);
  } finally { store.db.close(); }
});

test('visitors see published pixels, can thank an offline maker, and lose access when blocked', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  const roomId = 'apt-maker';
  try {
    store.saveRoom({ id: roomId, kind: 'apartment', ownerId: 'maker', ownerName: 'maker', name: 'Studio',
      shape: HOUSES.flat.shape.id, access: 'open', layout: emptyLayout(), createdAt: 0 });
    const connection = signIn(game, store, 'maker', testUser(0, { apartmentId: roomId }));
    const maker = requests(connection);
    await maker('room.enter', { roomId });
    for (let i = 0; i < 2; i++) assert.equal((await maker('paint.supplies', {})).inventory[ART_DISPLAY.picture], 1);
    const params = { kind: 'picture', title: 'First drawing', pixels: '1'.repeat(ART_SIZE.picture ** 2) } as const;
    const first = await maker('paint.save', params);
    await maker('work.feature', { roomId, id: first.id, revision: first.revision });
    const second = await maker('paint.save', { ...params, id: first.id, expected: first.revision, title: 'Private edit' });
    await assert.rejects(maker('paint.save', { ...params, id: first.id, expected: first.revision }), /changed elsewhere/);
    const layout = store.room(roomId)!.layout;
    const slots = HOUSES.flat.shape.walls.flatMap(wall =>
      Array.from({ length: wall.length }, (_, u) => ({ def: ART_DISPLAY.picture, wall: wall.id, u, v: 3 })));
    const position = slots.find(slot => checkWall(HOUSES.flat.shape, layout, slot).ok)!;
    await maker('edit.wallPlace', { ...position, art: second });
    connection.ws.emit('close');

    const visitor = requests(signIn(game, store, 'visitor', testUser()));
    const arrived = await visitor('room.enter', { roomId });
    assert.equal(arrived.room.layout.wallItems[0].art?.revision, second.revision);
    assert.deepEqual(await visitor('paint.list', {}), []);
    const stand = await visitor('work.read', { roomId });
    const card = stand.cards[0];
    assert.ok(card.id === 'art');
    assert.equal(card.art.title, first.title);
    assert.equal(stand.earned, undefined);
    const gift = { roomId, card: card.id, revision: card.revision, requestId: 'thank-you-request-01' };
    assert.equal((await visitor('work.give', gift)).remaining, KUDOS_ALLOWANCE - 1);
    assert.equal((await visitor('work.give', gift)).remaining, KUDOS_ALLOWANCE - 1);
    await visitor('safety.block', { userId: 'maker' });
    await assert.rejects(visitor('work.read', { roomId }), /Step into a room first/);
    await assert.rejects(visitor('room.enter', { roomId }), /visit this home/);
  } finally { game.stop(); store.db.close(); }
});

test('a moderated design stays off display after an edit or a copy', async () => {
  const store = new Store(':memory:');
  const game = new Game(store);
  const roomId = 'apt-maker';
  const moderators = process.env.CREATIVE_MODERATORS;
  process.env.CREATIVE_MODERATORS = 'moderator';
  try {
    store.saveRoom({ id: roomId, kind: 'apartment', ownerId: 'maker', ownerName: 'maker', name: 'Studio',
      shape: HOUSES.flat.shape.id, access: 'open', layout: emptyLayout(), createdAt: 0 });
    const maker = requests(signIn(game, store, 'maker', testUser(0, { apartmentId: roomId })));
    await maker('room.enter', { roomId });
    await maker('paint.supplies', {});
    const params = { kind: 'picture', title: 'Rude drawing', pixels: '4'.repeat(ART_SIZE.picture ** 2) } as const;
    const art = await maker('paint.save', params);
    const layout = store.room(roomId)!.layout;
    const slots = HOUSES.flat.shape.walls.flatMap(wall =>
      Array.from({ length: wall.length }, (_, u) => ({ def: ART_DISPLAY.picture, wall: wall.id, u, v: 3 })));
    await maker('edit.wallPlace', { ...slots.find(slot => checkWall(HOUSES.flat.shape, layout, slot).ok)!, art });
    const uid = store.room(roomId)!.layout.wallItems.find(item => item.art)!.uid;

    const moderator = requests(signIn(game, store, 'moderator', testUser(1)));
    await moderator('room.enter', { roomId });
    await moderator('paint.moderate', { roomId, uid, revision: art.revision });
    assert.equal(store.room(roomId)!.layout.wallItems.find(item => item.uid === uid)?.art, undefined);

    const retitled = await maker('paint.save', { ...params, id: art.id, expected: art.revision, title: 'Nice drawing' });
    await assert.rejects(maker('paint.display', { roomId, uid, id: retitled.id, revision: retitled.revision }), /moderator removed/);
    const copy = await maker('paint.save', { ...params, title: 'Another drawing' });
    await assert.rejects(maker('paint.display', { roomId, uid, id: copy.id, revision: copy.revision }), /moderator removed/);
    const fresh = await maker('paint.save', { ...params, pixels: '9'.repeat(ART_SIZE.picture ** 2) });
    await maker('paint.display', { roomId, uid, id: fresh.id, revision: fresh.revision });
    assert.equal(store.room(roomId)!.layout.wallItems.find(item => item.uid === uid)?.art?.revision, fresh.revision);
  } finally {
    if (moderators === undefined) delete process.env.CREATIVE_MODERATORS; else process.env.CREATIVE_MODERATORS = moderators;
    game.stop(); store.db.close();
  }
});
