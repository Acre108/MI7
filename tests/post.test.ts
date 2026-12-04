// The post between players: writing by name, blocks, the daily limits, and what arrives.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  letterText, PIN_LIMIT, PINBOARD, POST_LINES_MAX, POST_PER_DAY, POST_PER_PERSON_PER_DAY, POST_SUBJECT_MAX, POSTCARD_IDS, POSTCARD_TEXT_MAX, POSTCARDS,
} from '../shared/post';
import { checkWall } from '../shared/placement';
import { SHAPES } from '../shared/rooms';
import { Game } from '../server/game';
import { Store } from '../server/store';
import { emptyLayout, requests, signIn, testUser } from './helpers';

function town(names: string[]) {
  const store = new Store(':memory:');
  const game = new Game(store);
  const players = Object.fromEntries(names.map(name => {
    const session = signIn(game, store, name, testUser());
    return [name, { ...session, ask: requests(session) }];
  }));
  return { store, game, players };
}

test('a letter reaches the person it’s addressed to, from its writer', async () => {
  const { game, players: { ada, bo } } = town(['ada', 'bo']);
  try {
    const sent = await ada.ask('post.send', { to: 'BO', subject: 'Hello', text: 'Line one\n\n  Line two  ' });
    assert.equal(sent.to, 'bo', 'names match whatever their case');
    const arrived = bo.sent.filter(e => e.t === 'post' && e.arrived);
    assert.equal(arrived.length, 1, 'bo hears it arrive');
    assert.equal((arrived[0] as { from?: string }).from, 'ada');
    const [letter] = await bo.ask('post.list', {});
    assert.deepEqual([letter.from, letter.sender?.id, letter.subject, letter.lines], ['ada', 'ada', 'Hello', ['Line one', 'Line two']]);
    assert.equal(letter.readAt, null);
    assert.deepEqual(await ada.ask('post.list', {}), [], 'nothing lands in the writer’s own post');
  } finally { game.stop(); }
});

test('letters need someone real, not yourself, something written, and no block either way', async () => {
  const { store, game, players: { ada, bo } } = town(['ada', 'bo']);
  try {
    await assert.rejects(ada.ask('post.send', { to: 'nobody-here', subject: '', text: 'hi' }), /nobody here called/);
    await assert.rejects(ada.ask('post.send', { to: 'ada', subject: '', text: 'hi' }), /yourself/);
    await assert.rejects(ada.ask('post.send', { to: 'bo', subject: 'Empty', text: ' \n ' }), /Write something/);
    store.block('bo', 'ada');
    await assert.rejects(ada.ask('post.send', { to: 'bo', subject: '', text: 'hi' }), /can’t send post to bo/, 'bo blocked ada');
    store.unblock('bo', 'ada');
    await ada.ask('post.send', { to: 'bo', subject: '', text: 'before the block' });
    await bo.ask('safety.block', { userId: 'ada' });
    await assert.rejects(bo.ask('post.send', { to: 'ada', subject: '', text: 'hi' }), /can’t send post/, 'bo blocked ada, so bo can’t write either');
    assert.deepEqual(await bo.ask('post.list', {}), [], 'letters from someone you’ve blocked stay out of sight');
    assert.equal(game.werewolf.post.unread('bo'), 0);
    assert.ok(bo.sent.some(event => event.t === 'post' && event.unread === 0));
    await bo.ask('safety.unblock', { userId: 'ada' });
    assert.equal(game.werewolf.post.unread('bo'), 1);
  } finally { game.stop(); }
});

test('the daily limits: a few to the same person, and a cap on everyone', async () => {
  const names = ['ada', ...Array.from({ length: POST_PER_DAY + 1 }, (_, i) => `n${i}`)];
  const { game, players } = town(names);
  try {
    const { ada } = players;
    for (let i = 0; i < POST_PER_PERSON_PER_DAY; i++) await ada.ask('post.send', { to: 'n0', subject: '', text: `letter ${i}` });
    await assert.rejects(ada.ask('post.send', { to: 'n0', subject: '', text: 'one more' }), new RegExp(`${POST_PER_PERSON_PER_DAY} letters today`));
    for (let i = 1; i <= POST_PER_DAY - POST_PER_PERSON_PER_DAY; i++) await ada.ask('post.send', { to: `n${i}`, subject: '', text: 'hello' });
    await assert.rejects(ada.ask('post.send', { to: `n${POST_PER_DAY}`, subject: '', text: 'hello' }), new RegExp(`${POST_PER_DAY} letters today`));
    // The limits are the writer's: someone else can still write.
    await players.n5.ask('post.send', { to: 'n0', subject: '', text: 'hi' });
  } finally { game.stop(); }
});

test('a letter keeps its shape within the limits', () => {
  assert.deepEqual(letterText('a\n\n b \n'), ['a', 'b']);
  const long = letterText(Array.from({ length: POST_LINES_MAX + 5 }, (_, i) => `l${i}`).join('\n'));
  assert.equal(long.length, POST_LINES_MAX, 'extra lines run into the last');
  assert.ok(long.at(-1)!.includes(`l${POST_LINES_MAX + 4}`), 'nothing is lost within the length limit');
  assert.ok(POST_SUBJECT_MAX > 0);
});

// ---------------------------------------------------------------- postcards and pinboards

test('a postcard carries its picture, holds less than a letter, and is named for its picture', async () => {
  const { game, players: { ada, bo } } = town(['ada', 'bo']);
  try {
    const id = POSTCARD_IDS[0];
    await ada.ask('post.send', { to: 'bo', subject: '', text: 'x'.repeat(POSTCARD_TEXT_MAX + 50), card: id });
    const [card] = await bo.ask('post.list', {});
    assert.equal(card.card, id);
    assert.equal(card.subject, POSTCARDS[id].name);
    assert.equal(card.lines.join('').length, POSTCARD_TEXT_MAX, 'cut to a postcard’s length');
    await assert.rejects(ada.ask('post.send', { to: 'bo', subject: '', text: 'hi', card: 'not-a-card' as never }), /postcards/);
  } finally { game.stop(); }
});

test('owners pin letters to a pinboard at home; visitors read them but can’t pin', async () => {
  const { store, game, players: { ada, bo } } = town(['ada', 'bo']);
  try {
    store.saveRoom({ id: 'apt-ada', name: 'Ada’s flat', ownerId: 'ada', ownerName: 'ada', access: 'open', kind: 'apartment', shape: 'apartment', layout: emptyLayout(), createdAt: 0 });
    ada.client.user.data.inventory[PINBOARD] = 1;
    const snap = await ada.ask('room.enter', { roomId: 'apt-ada' });
    const shape = SHAPES[snap.room.shape];
    const slot = shape.walls.flatMap(w => Array.from({ length: w.length }, (_, u) => [0, 1, 2].map(v => ({ wall: w.id, u, v })))).flat()
      .find(s => checkWall(shape, snap.room.layout, { def: PINBOARD, ...s }).ok)!;
    const board = await ada.ask('edit.wallPlace', { def: PINBOARD, ...slot });
    for (let i = 0; i <= PIN_LIMIT; i++) await bo.ask('post.send', { to: 'ada', subject: `Note ${i}`, text: `hello ${i}`, card: i % 2 ? POSTCARD_IDS[1] : undefined }).catch(() => {});
    const letters = await ada.ask('post.list', {});
    assert.ok(letters.length >= 3, 'some letters to pin');
    await ada.ask('post.pin', { id: letters[0].id, uid: board.uid });
    await assert.rejects(ada.ask('post.pin', { id: letters[0].id, uid: board.uid }), /already on the board/);
    const pins = () => game.rooms.get('apt-ada')!.record.layout.wallItems.find(w => w.uid === board.uid)!.pins ?? [];
    assert.deepEqual([pins()[0].id, pins()[0].from, pins()[0].senderId], [letters[0].id, 'bo', 'bo'], 'a copy of the letter, with its writer');
    // Throwing the letter away leaves the copy on the board.
    await ada.ask('post.discard', { id: letters[0].id });
    assert.equal(pins().length, 1);
    // A visitor can see the board but can't pin to it.
    await bo.ask('room.enter', { roomId: 'apt-ada' });
    await assert.rejects(bo.ask('post.pin', { id: letters[1].id, uid: board.uid }), /owner/);
    await assert.rejects(bo.ask('post.unpin', { id: pins()[0].id, uid: board.uid }), /owner/);
    // The board holds PIN_LIMIT.
    store.saveRoom(game.rooms.get('apt-ada')!.record);
    const board2 = game.rooms.get('apt-ada')!.record.layout.wallItems.find(w => w.uid === board.uid)!;
    board2.pins = Array.from({ length: PIN_LIMIT }, (_, i) => ({ ...pins()[0], id: `fake-${i}` }));
    await assert.rejects(ada.ask('post.pin', { id: letters[1].id, uid: board.uid }), new RegExp(`holds ${PIN_LIMIT}`));
    await ada.ask('post.unpin', { id: 'fake-0', uid: board.uid });
    assert.equal(pins().length, PIN_LIMIT - 1);
  } finally { game.stop(); }
});
