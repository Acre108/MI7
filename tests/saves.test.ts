// Saved players and rooms: old saves keep loading, and signing in settles a player's rewards.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FURNITURE, MATERIALS, THEME_BY_ID } from '../shared/catalogue';
import { keepsakeFurniture } from '../shared/furniture/keepsakes';
import { GARMENTS, personaSource, prizeGarments } from '../shared/clothing';
import { FINISH_LIST } from '../shared/finishes';
import { ownsLook, randomLook, validLook } from '../shared/avatar';
import { checkFloor, checkWall } from '../shared/placement';
import { layoutItemCounts, SHAPES } from '../shared/rooms';
import { shapeForSide } from '../shared/houses';
import { rewardChanges } from '../server/activities';
import { QUIZ_BY_ID } from '../server/data/quizzes';
import { toProfile } from '../server/economy';
import { Game } from '../server/game';
import { Store } from '../server/store';
import { addressAt, STARTER_PLACE } from '../shared/backdrops';
import { BALCONY_SHAPE_ID, balconyIdFor, balconyLayout } from '../shared/balcony';
import { SETTLEMENTS } from '../shared/settlements';
import { PERSONA_BY_ID } from '../shared/personality';
import { addPlayer, emptyLayout, legacySave, signIn, testUser } from './helpers';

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

test('other players receive the avatar silhouette on join and after a retake, including for private cards', withGame(async (store, game) => {
  const { client: viewer, sent } = signIn(game, store, 'viewer', testUser());
  const { client: subject } = signIn(game, store, 'subject', testUser(0, {
    traits: { element: 'fire', season: 'winter', houseplant: 'ivy' }, traitsPublic: false,
  }));
  const enter = (c: typeof viewer) => game.handlers['room.enter'](c, { roomId: 'court' });
  await enter(viewer);
  await enter(subject);
  const joined = sent.findLast(ev => ev.t === 'presence.join' && ev.occupant.userId === 'subject');
  assert.ok(joined?.t === 'presence.join');
  assert.equal(joined.occupant.avatarShape, 'kiki');
  assert.deepEqual(joined.occupant.traits, {});

  const answers = PERSONA_BY_ID.season.questions.map(q => q.options.findIndex(o => o.s.summer));
  const result = await game.handlers['persona.submit'](subject, { quizId: 'season', answers });
  assert.equal(result.outcome, 'summer');
  assert.deepEqual(sent.findLast(ev => ev.t === 'avatar.traits'), {
    t: 'avatar.traits', userId: 'subject', traits: {}, avatarShape: 'bouba',
  });
  const occupant = (await enter(viewer)).occupants.find(o => o.userId === 'subject');
  assert.equal(occupant?.avatarShape, 'bouba');
  assert.deepEqual(occupant?.traits, {});
}));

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
    // Windows it placed when they were furniture are bought back when the home loads.
    if (FURNITURE[it.def].window) continue;
    const check = checkWall(shape, room.layout, it, it.uid);
    assert.ok(check.ok, `${it.def} on ${it.wall}: ${!check.ok && check.reason}`);
  }
  for (const look of [user.avatar, ...looks]) assert.ok(validLook(look) && ownsLook(look, []), JSON.stringify(look));
});

test('a personality retake previews keepsakes and only changes the save on adoption', withGame(async (store, game) => {
  const { client, sent } = signIn(game, store, 'subject', testUser(0, { traits: { season: 'winter' } }));
  const before = structuredClone(client.user.data);
  const savedBefore = store.userById('subject')!.data;
  const eventsBefore = sent.length;
  const attempt = { quizId: 'season', answers: PERSONA_BY_ID.season.questions.map(q => q.options.findIndex(o => o.s.summer)) };
  const preview = await game.handlers['persona.preview'](client, attempt);
  assert.equal(preview.outcome, 'summer');
  assert.deepEqual(preview.lost.items, keepsakesFor({ season: 'winter' }).items);
  assert.deepEqual(preview.reward.items, keepsakesFor({ season: 'summer' }).items);
  assert.ok(preview.lost.garments.length);
  assert.deepEqual(preview.lost.garments, keepsakesFor({ season: 'winter' }).garments);
  assert.deepEqual(preview.reward.garments, keepsakesFor({ season: 'summer' }).garments);
  assert.deepEqual(client.user.data, before);
  assert.deepEqual(store.userById('subject')!.data, savedBefore);
  assert.equal(sent.length, eventsBefore);
  await assert.rejects(async () => game.handlers['persona.submit'](client, { ...attempt, expected: '{}' }), /preview your result again/i);
  assert.deepEqual(client.user.data, before);
  assert.deepEqual(await game.handlers['persona.submit'](client, { ...attempt, expected: JSON.stringify(preview) }), preview);
  assert.equal(store.userById('subject')!.data.traits?.season, 'summer');
  await assert.rejects(async () => game.handlers['persona.preview'](client, attempt), /retake/i);
}));

test('an old save signs in with everything it had, plus the keepsakes its results earn', withGame(async (store, game) => {
  const { user, room } = legacySave();
  store.saveRoom({ ...room, ownerId: 'old' });
  const { client: c } = signIn(game, store, 'old', { ...user, apartmentId: room.id });
  const d = c.user.data;
  for (const id of user.collection) assert.ok(d.collection.includes(id), `kept ${id}`);
  // Everything it had, except pieces no longer sold (windows), which are bought back.
  const refund = (ids: [string, number][]) => ids.reduce((sum, [id, n]) => sum + (FURNITURE[id].boughtBack ?? 0) * n, 0);
  for (const [id, n] of Object.entries(user.inventory)) {
    if (FURNITURE[id].boughtBack !== undefined) assert.ok(!d.inventory[id], `bought back ${id}`);
    else assert.ok(d.inventory[id] >= n, `kept ${n} ${id}`);
  }
  assert.deepEqual([d.tokens, d.materials], [user.tokens + refund(Object.entries(user.inventory)), user.materials]);
  for (const id of user.bonuses) assert.ok(d.bonuses.includes(id), `kept the ${id} set`);
  const due = keepsakesFor(user.traits!);
  for (const id of due.items) assert.ok(d.collection.includes(id) && d.inventory[id] === 1, `earned ${id}`);
  for (const id of due.garments) assert.ok(d.wardrobe?.includes(id), `earned ${id}`);
  for (const id of due.finishes) assert.ok(d.finishes?.includes(id), `earned ${id}`);
  assert.deepEqual(rewardChanges(d), { earned: { items: [], garments: [], finishes: [], materials: [] }, lost: { items: [], garments: [], finishes: [] } },
    'nothing is left to settle');
  assert.deepEqual(store.userById('old')!.data, d, 'and it was saved');

  const h = game.handlers;
  const snap = await h['room.enter'](c, { roomId: room.id });
  // The starter studio is a city flat now. What fits stays where it was; the rest is back in
  // the inventory, and windows are bought back. Nothing is lost.
  assert.equal(snap.room.shape, shapeForSide(room.shape, snap.room.address?.side), 'the studio is a city flat now');
  assert.ok(snap.room.address, 'with an address in the starter block');
  const after = store.userById('old')!.data;
  const windows = [...room.layout.items, ...room.layout.wallItems].filter(i => FURNITURE[i.def].window);
  const had = layoutItemCounts(room.layout), kept = layoutItemCounts(snap.room.layout);
  for (const [def, n] of Object.entries(had)) {
    if (FURNITURE[def].window) continue;
    assert.equal((kept[def] ?? 0) + (after.inventory[def] ?? 0), n + (d.inventory[def] ?? 0), `every ${def} is in the flat or the inventory`);
  }
  assert.ok(snap.room.layout.items.length > 0, 'some of it still fits');
  for (const it of snap.room.layout.items) {
    const was = room.layout.items.find(i => i.uid === it.uid)!;
    assert.deepEqual([it.x, it.z, it.rot], [was.x, was.z, was.rot], `${it.def} stays where it was`);
  }
  assert.equal(after.tokens, user.tokens + refund([...Object.entries(user.inventory), ...windows.map(w => [w.def, 1] as [string, number])]), 'placed windows are bought back too');
  assert.deepEqual(toProfile(c.user).avatar, user.avatar);
  await h['avatar.update'](c, { avatar: randomLook(0.11) });
  assert.throws(() => h['avatar.update'](c, { avatar: { ...user.avatar, neck: 'rosy-neckerchief' } }), /Earn/);
}));

test('signing in hands out rewards added since a result, and takes back ones it no longer earns', withGame((store, game) => {
  const infj = keepsakesFor({ 'four-letters': 'INFJ' }), istj = keepsakesFor({ 'four-letters': 'ISTJ' });
  const trivia = QUIZ_BY_ID['bakers-dozen'];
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
  assert.deepEqual(rewardChanges(near).earned, { items: [], garments: [], finishes: [], materials: [] });
}));

test('a perfect Design Eye save restores Terrazzo and persists it across sign-ins', withGame((store, game) => {
  const first = signIn(game, store, 'designer', testUser(0, {
    playSeen: {},
    triviaResults: { design: { score: 8, questionCount: 8, completedAt: 1 } },
  }));
  assert.deepEqual(first.client.user.data.materials, ['terrazzo']);
  assert.deepEqual(store.userById('designer')!.data.materials, ['terrazzo']);
  first.ws.emit('close');
  assert.deepEqual(signIn(game, store, 'designer').client.user.data.materials, ['terrazzo']);
}));

test('homes saved before addresses get their own, oldest first, and balconies take their home\'s', async () => {
  const store = new Store(':memory:');
  const legacy = legacySave();
  const city = SETTLEMENTS.find((s) => s.house === 'flat')!;
  // Three old homes with no address: two in the starter block, one in the city, saved out of order.
  const homes: [string, number, string | null][] = [['late', 30, null], ['early', 10, null], ['towner', 20, city.id]];
  for (const [id, createdAt, settlement] of homes) {
    addPlayer(store, id, testUser(0, { apartmentId: `apt-${id}`, ...(settlement ? { settlement } : {}) }));

    store.saveRoom({ ...legacy.room, id: `apt-${id}`, ownerId: id, ownerName: id, createdAt });
  }
  // An old balcony with no address either.
  store.saveRoom({ id: balconyIdFor('apt-early'), kind: 'balcony', ownerId: 'early', ownerName: 'early', name: "early's balcony", shape: BALCONY_SHAPE_ID, access: 'open', layout: balconyLayout(), createdAt: 15 });
  const game = new Game(store);
  try {
    const at = (id: string) => store.room(`apt-${id}`)!.address!;
    assert.deepEqual(at('early'), addressAt(STARTER_PLACE, 0), 'the oldest starter home takes the first address');
    assert.deepEqual(at('late'), addressAt(STARTER_PLACE, 1), 'the next takes the next');
    assert.deepEqual(at('towner'), addressAt(city.id, 0), "a resident's home is on their place's street");
    const { client } = signIn(game, store, 'early');
    await game.handlers['room.enter'](client, { roomId: balconyIdFor('apt-early') });
    assert.deepEqual(store.room(balconyIdFor('apt-early'))!.address, at('early'), "an old balcony picks up its home's address");
  } finally { game.stop(); store.db.close(); }
});
