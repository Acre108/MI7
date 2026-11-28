// Snowmen: built together outdoors in settled snow, dressed with unlocked clothes, gone when
// the snow melts (shared/snowman.ts and the snowman handlers in server/game.ts).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validLook } from '../shared/avatar';
import { GARMENTS } from '../shared/clothing';
import { SNOWMAN, snowballs, snowmanLook } from '../shared/snowman';
import { NO_GROUND } from '../shared/weather';
import { BALCONY_SHAPE_ID, balconyIdFor } from '../shared/balcony';
import { SHAPES } from '../shared/rooms';
import { Game } from '../server/game';
import { Store } from '../server/store';
import { emptyLayout, signIn, testUser } from './helpers';

const COURT = 'court';

function setup() {
  const store = new Store(':memory:');
  const game = new Game(store);
  let snow = 1;
  game.groundNow = () => ({ ...NO_GROUND, snow });
  /** Clear the "catch your breath" pause between rolls, so a test can roll quickly. */
  const rested = () => (game as unknown as { lastRoll: Map<string, number> }).lastRoll.clear();
  const tick = (times: number) => { for (let i = 0; i < times; i++) (game as unknown as { snowmanTick(now: number): void }).snowmanTick(Date.now()); };
  return { store, game, setSnow: (v: number) => { snow = v; }, rested, tick, done: () => { game.stop(); store.db.close(); } };
}

test('a snowman is built outdoors in settled snow, by everyone together, a roll at a time', async () => {
  const { store, game, setSnow, rested, done } = setup();
  try {
    const ann = signIn(game, store, 'Ann', testUser(0, { apartmentId: 'apt-Ann' })).client;
    const bo = signIn(game, store, 'Bo', testUser(0)).client;
    store.saveRoom({ id: 'apt-Ann', name: "Ann's flat", ownerId: 'Ann', ownerName: 'Ann', access: 'open', kind: 'apartment', shape: 'apartment', layout: emptyLayout(), createdAt: 0 });
    const h = game.handlers;
    await h['room.enter'](ann, { roomId: 'apt-Ann' });
    assert.throws(() => h['snowman.roll'](ann, {}), /outside/, 'not indoors');
    await h['room.enter'](ann, { roomId: COURT });
    await h['room.enter'](bo, { roomId: COURT });
    setSnow(SNOWMAN.snowToBuild - 0.1);
    assert.throws(() => h['snowman.roll'](ann, {}), /enough snow/, 'not before the snow settles');
    setSnow(1);
    // Ann starts it; Ann and Bo take turns rolling until it's done.
    let s = await h['snowman.roll'](ann, {});
    assert.equal(s.rolls, 1);
    assert.throws(() => h['snowman.roll'](ann, {}), /breath/, 'one roll at a time each');
    for (let i = 1; i < SNOWMAN.rolls; i++) { rested(); s = await h['snowman.roll'](i % 2 ? bo : ann, {}); }
    assert.equal(s.rolls, SNOWMAN.rolls);
    assert.deepEqual(s.builders, ['Ann', 'Bo'], 'both builders are credited, once each');
    rested();
    assert.throws(() => h['snowman.roll'](bo, {}), /finished/, 'a finished snowman takes no more snow');
    // It blocks its tile, and someone arriving later sees it.
    assert.throws(() => h['move'](bo, { x: s.x, z: s.z }), /get there/, 'nobody walks through a snowman');
    const cy = signIn(game, store, 'Cy', testUser(0)).client;
    assert.deepEqual((await h['room.enter'](cy, { roomId: COURT })).snowman, s, 'arrivals see it');
  } finally { done(); }
});

test('a snowman wears what its dressers have unlocked, in their colours', async () => {
  const { store, game, rested, done } = setup();
  try {
    // A bought umbrella: kept for good (personality rewards are re-checked at sign-in).
    const reward = GARMENTS.find((g) => g.slot === 'umbrella' && typeof g.availability === 'object' && 'shop' in g.availability)!;
    const freeTop = GARMENTS.find((g) => g.slot === 'top' && g.availability === 'free')!;
    const dee = signIn(game, store, 'Dee', testUser(0, { wardrobe: [reward.id] })).client;
    const eli = signIn(game, store, 'Eli', testUser(0)).client;
    const h = game.handlers;
    await h['room.enter'](dee, { roomId: COURT });
    await h['room.enter'](eli, { roomId: COURT });
    await h['snowman.roll'](dee, {});
    assert.throws(() => h['snowman.dress'](dee, { slot: 'hat', garment: null }), /Finish/, 'build it first');
    for (let i = 1; i < SNOWMAN.rolls; i++) { rested(); await h['snowman.roll'](dee, {}); }
    // Free clothes go on in the dresser's own colours.
    let s = await h['snowman.dress'](eli, { slot: 'top', garment: freeTop.id });
    assert.equal(s.outfit.top, freeTop.id);
    assert.equal(s.outfit.topColor, eli.user.data.avatar.topColor);
    // Only someone who has unlocked a piece can lend it.
    assert.throws(() => h['snowman.dress'](eli, { slot: 'umbrella', garment: reward.id }), /Unlock/);
    s = await h['snowman.dress'](dee, { slot: 'umbrella', garment: reward.id });
    assert.equal(s.outfit.umbrella, reward.id);
    assert.throws(() => h['snowman.dress'](dee, { slot: 'hat', garment: freeTop.id }), /doesn’t go/, 'each piece in its own slot');
    // Anyone can take a piece off again.
    s = await h['snowman.dress'](eli, { slot: 'top', garment: null });
    assert.equal(s.outfit.top, undefined);
    assert.equal(s.outfit.topColor, undefined);
  } finally { done(); }
});

test('a snowman melts away once the snow thaws, and the room sees it go', async () => {
  const { store, game, setSnow, rested, tick, done } = setup();
  try {
    const { client: fi, sent } = signIn(game, store, 'Fi', testUser(0));
    const h = game.handlers;
    await h['room.enter'](fi, { roomId: COURT });
    for (let i = 0; i < SNOWMAN.rolls; i++) { rested(); await h['snowman.roll'](fi, {}); }
    tick(10);
    assert.equal((await h['room.enter'](fi, { roomId: COURT })).snowman?.melt, 0, 'it keeps while the snow lasts');
    setSnow(SNOWMAN.meltBelow - 0.05);
    tick(Math.ceil(SNOWMAN.meltSeconds / 2));
    const half = (await h['room.enter'](fi, { roomId: COURT })).snowman;
    assert.ok(half && half.melt > 0.4 && half.melt < 0.6, 'half melted halfway through');
    tick(SNOWMAN.meltSeconds);
    assert.equal((await h['room.enter'](fi, { roomId: COURT })).snowman, null, 'gone');
    assert.ok(sent.some((e) => e.t === 'snowman' && e.snowman === null), 'the room is told it melted');
  } finally { done(); }
});

test('a snowman stands on the avatar skeleton, but no player can pick its body', () => {
  const look = snowmanLook({});
  assert.equal(look.body, 'snowman');
  assert.equal(validLook(look), false, 'a snowman look is not a valid player look');
  assert.equal(look.umbrella, 'none', 'no free brolly unless someone lends one');
  // The three snowballs grow in order: base, then body, then head.
  assert.deepEqual(snowballs(0), [0, 0, 0]);
  assert.deepEqual(snowballs(SNOWMAN.rolls), [1, 1, 1]);
  const third = snowballs(SNOWMAN.rolls / 3);
  assert.deepEqual(third, [1, 0, 0]);
});

test('nothing can be placed or moved onto a snowman while it stands', async () => {
  const { store, game, setSnow, rested, tick, done } = setup();
  try {
    // A balcony is somewhere outdoors that its owner can decorate.
    const gus = signIn(game, store, 'Gus', testUser(0, { apartmentId: 'apt-Gus', inventory: { 'potted-fern': 2 } })).client;
    store.saveRoom({ id: 'apt-Gus', name: "Gus's flat", ownerId: 'Gus', ownerName: 'Gus', access: 'open', kind: 'apartment', shape: 'apartment', layout: emptyLayout(), createdAt: 0 });
    const h = game.handlers;
    const balcony = balconyIdFor('apt-Gus');
    await h['room.enter'](gus, { roomId: balcony });
    let s = await h['snowman.roll'](gus, {});
    for (let i = 1; i < SNOWMAN.rolls; i++) { rested(); s = await h['snowman.roll'](gus, {}); }
    assert.throws(() => h['edit.place'](gus, { def: 'potted-fern', x: s.x, z: s.z, rot: 0 }), /snowman is standing there/);
    // Somewhere else on the balcony is fine, but it can't then be moved onto the snowman.
    const shape = SHAPES[BALCONY_SHAPE_ID];
    const spot = [...Array(shape.width * shape.depth).keys()].map((i): [number, number] => [i % shape.width, Math.floor(i / shape.width)])
      .find(([x, z]) => z > 0 && !(x === s.x && z === s.z) && Math.abs(x - s.x) + Math.abs(z - s.z) > 1)!;
    const fern = await h['edit.place'](gus, { def: 'potted-fern', x: spot[0], z: spot[1], rot: 0 });
    assert.throws(() => h['edit.move'](gus, { uid: fern.uid, x: s.x, z: s.z, rot: 0 }), /snowman is standing there/);
    // Once it melts, the patch is free again.
    setSnow(0);
    tick(SNOWMAN.meltSeconds + 1);
    assert.ok(await h['edit.place'](gus, { def: 'potted-fern', x: s.x, z: s.z, rot: 0 }), 'free once it has melted');
  } finally { done(); }
});
