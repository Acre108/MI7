// Saved players and rooms: old saves keep loading, and signing in settles a player's rewards.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FURNITURE, MATERIALS, THEME_BY_ID } from '../shared/catalogue';
import { keepsakeFurniture } from '../shared/furniture/keepsakes';
import { GARMENTS, personaSource, prizeGarments } from '../shared/clothing';
import { FINISH_LIST } from '../shared/finishes';
import { ownsLook, randomLook, validLook } from '../shared/avatar';
import { checkFloor, checkWall } from '../shared/placement';
import { SHAPES } from '../shared/rooms';
import { rewardChanges } from '../server/activities';
import { QUIZZES } from '../server/data/quizzes';
import { toProfile } from '../server/economy';
import { Game } from '../server/game';
import { Store } from '../server/store';
import { emptyLayout, legacySave, signIn, testUser } from './helpers';

/** Every keepsake the given results earn, worked out from the definitions. */
function keepsakesFor(traits: Record<string, string>) {
  return {
    items: keepsakeFurniture.filter(f => f.source?.type === 'persona' && traits[f.source.id] === f.source.outcome).map(f => f.id),
    garments: GARMENTS.filter(g => { const s = personaSource(g); return s && traits[s.quizId] === s.outcome; }).map(g => g.id),
    finishes: FINISH_LIST.filter(f => traits[f.source.quizId] === f.source.outcome).map(f => f.id),
  };
}

function withGame(fn: (store: Store, game: Game) => Promise<void> | void) {
  return async () => {
    const store = new Store(':memory:');
    const game = new Game(store);
    try { await fn(store, game); } finally { game.stop(); store.db.close(); }
  };
}

test('every ID and look in a save from before the content expansion still exists', () => {
  const { user, room, looks } = legacySave();
  for (const id of [...Object.keys(user.inventory), ...user.collection]) assert.ok(FURNITURE[id], `furniture ${id}`);
  for (const id of user.materials) assert.ok(MATERIALS[id], `material ${id}`);
  for (const id of user.bonuses) assert.ok(Object.hasOwn(THEME_BY_ID, id), `set ${id}`);
  const shape = SHAPES[room.shape];
  assert.ok(shape, `shape ${room.shape}`);
  assert.ok(MATERIALS[room.layout.floor] && MATERIALS[room.layout.wall]);
  for (const it of room.layout.items) {
    const check = checkFloor(shape, room.layout, { ...it }, it.uid);
    assert.ok(check.ok, `${it.def} at ${it.x},${it.z}: ${!check.ok && check.reason}`);
  }
  for (const it of room.layout.wallItems) {
    const check = checkWall(shape, room.layout, it, it.uid);
    assert.ok(check.ok, `${it.def} on ${it.wall}: ${!check.ok && check.reason}`);
  }
  for (const look of [user.avatar, ...looks]) assert.ok(validLook(look) && ownsLook(look, []), JSON.stringify(look));
});

test('an old save signs in with everything it had, plus the keepsakes its results earn', withGame(async (store, game) => {
  const { user, room } = legacySave();
  store.saveRoom(room);
  const { client: c } = signIn(game, store, 'old', { ...user, apartmentId: room.id });
  const d = c.user.data;
  for (const id of user.collection) assert.ok(d.collection.includes(id), `kept ${id}`);
  for (const [id, n] of Object.entries(user.inventory)) assert.ok(d.inventory[id] >= n, `kept ${n} ${id}`);
  assert.deepEqual([d.tokens, d.materials, d.bonuses], [user.tokens, user.materials, user.bonuses]);
  const due = keepsakesFor(user.traits!);
  for (const id of due.items) assert.ok(d.collection.includes(id) && d.inventory[id] === 1, `earned ${id}`);
  for (const id of due.garments) assert.ok(d.wardrobe?.includes(id), `earned ${id}`);
  for (const id of due.finishes) assert.ok(d.finishes?.includes(id), `earned ${id}`);
  assert.deepEqual(rewardChanges(d), { earned: { items: [], garments: [], finishes: [] }, lost: { items: [], garments: [], finishes: [] } },
    'nothing is left to settle');
  assert.deepEqual(store.userById('old')!.data, d, 'and it was saved');

  const h = game.handlers;
  const snap = await h['room.enter'](c, { roomId: room.id });
  assert.deepEqual(snap.room.layout.items.map(i => i.uid), room.layout.items.map(i => i.uid));
  assert.deepEqual(snap.room.layout.wallItems.map(i => i.uid), room.layout.wallItems.map(i => i.uid));
  assert.deepEqual(toProfile(c.user).avatar, user.avatar);
  await h['avatar.update'](c, { avatar: randomLook(0.11) });
  assert.throws(() => h['avatar.update'](c, { avatar: { ...user.avatar, neck: 'rosy-neckerchief' } }), /Earn/);
}));

test('signing in hands out rewards added since a result, and takes back ones it no longer earns', withGame((store, game) => {
  const infj = keepsakesFor({ 'four-letters': 'INFJ' }), istj = keepsakesFor({ 'four-letters': 'ISTJ' });
  const trivia = QUIZZES.find(q => prizeGarments('quiz', q.id).length || q.rewardItem)!;
  const prizes = prizeGarments('quiz', trivia.id).map(g => g.id);
  const placed = istj.items[0];
  store.saveRoom({ id: 'apt', kind: 'apartment', ownerId: 'p', ownerName: 'p', name: 'Flat', shape: 'apartment', access: 'open', createdAt: 0,
    layout: { ...emptyLayout(), items: [{ uid: 'a', def: placed, x: 3, z: 3, rot: 0 }] } });
  const { client: c } = signIn(game, store, 'p', testUser(0, {
    traits: { 'four-letters': 'INFJ' }, collection: [placed], wardrobe: istj.garments,
    triviaResults: { [trivia.id]: { score: 4, questionCount: 4, completedAt: 0 } },
  }));
  const d = c.user.data;
  for (const id of infj.items) assert.ok(d.collection.includes(id), `earned ${id}`);
  for (const id of infj.garments) assert.ok(d.wardrobe?.includes(id), `earned ${id}`);
  if (trivia.rewardItem) assert.ok(d.collection.includes(trivia.rewardItem), 'perfect trivia prize');
  for (const id of prizes) assert.ok(d.wardrobe?.includes(id), `perfect trivia prize ${id}`);
  assert.ok(!d.collection.includes(placed), 'the ISTJ keepsake went');
  for (const id of istj.garments) assert.ok(!d.wardrobe?.includes(id), `${id} went`);
  assert.deepEqual(store.room('apt')!.layout.items, [], 'and left the flat');

  // A trivia run that wasn't perfect earns no prize.
  const near = testUser(0, { triviaResults: { [trivia.id]: { score: 3, questionCount: 4, completedAt: 0 } } });
  assert.deepEqual(rewardChanges(near).earned, { items: [], garments: [], finishes: [] });
}));
