// Unit tests for the shared rules and the server-side economy.
// Run with: npm test

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FURNITURE, FURNITURE_LIST, FURNITURE_SECTIONS, furnitureInSection, MATERIALS, MATERIALS_LIST, STARTER_INVENTORY, STARTER_MATERIALS, THEMES, THEME_BY_ID } from '../shared/catalogue';
import { filterText } from '../shared/filter';
import { findPath } from '../shared/pathfinding';
import { blockedTiles, cells, checkFloor, checkWall, localToWorld, relocateChildren, seatAt, worldToLocal } from '../shared/placement';
import { defaultApartmentLayout, SHAPES } from '../shared/rooms';
import { villageLayout, villageShape } from '../shared/village';
import type { RoomLayout, Rot } from '../shared/types';
import { answerQuiz, flipMemory, MEMORY, startMemory, startQuiz } from '../server/activities';
import { QUIZZES, QUIZ_BY_ID } from '../server/data/quizzes';
import { buy, checkSets, diminishing } from '../server/economy';
import type { UserData } from '../server/store';

const shape = SHAPES.apartment;
test('Willow Lane fixtures fit and its pavements, square and pond walk connect to the gate', () => {
  const layout = villageLayout();
  const placed: RoomLayout = { ...layout, items: [] };
  for (const item of layout.items) {
    const check = checkFloor(villageShape, placed, item);
    assert.ok(check.ok, `${item.uid}: ${!check.ok && check.reason}`);
    placed.items.push(item);
  }
  const blocked = blockedTiles(villageShape, layout);
  const gate: [number, number] = [villageShape.door.x, villageShape.door.z];
  for (const [z, row] of villageShape.mask!.entries()) {
    assert.equal(row.length, villageShape.width);
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '#' && !blocked.has(`${x},${z}`)) assert.ok(findPath(villageShape, blocked, gate, [x, z]), `unreachable ${x},${z}`);
    }
  }
  assert.equal(findPath(villageShape, blocked, gate, [38, 14]), null);
  assert.equal(findPath(villageShape, blocked, gate, [47, 8])?.length, 47);
});
const empty = (): RoomLayout => ({ floor: 'oak-planks', wall: 'buttermilk-plaster', items: [], wallItems: [] });

function assertUniqueIds(kind: string, definitions: { id: string }[]) {
  const seen = new Set<string>();
  for (const { id } of definitions) {
    assert.ok(!seen.has(id), `Duplicate ${kind} ID: ${id}`);
    seen.add(id);
  }
}

test('catalogue is complete and consistent', () => {
  assertUniqueIds('furniture', FURNITURE_LIST);
  assertUniqueIds('material', MATERIALS_LIST);
  assertUniqueIds('theme', THEMES);
  assertUniqueIds('furniture section', FURNITURE_SECTIONS);
  for (const id of Object.keys(STARTER_INVENTORY)) assert.ok(Object.hasOwn(FURNITURE, id), `Unknown starter item: ${id}`);
  for (const id of STARTER_MATERIALS) assert.ok(Object.hasOwn(MATERIALS, id), `Unknown starter material: ${id}`);
  for (const d of [...FURNITURE_LIST, ...MATERIALS_LIST]) {
    // Fixtures (the Court's benches and lamps) belong to no shop section on purpose.
    const known = 'parts' in d ? d.theme === 'fixtures' || FURNITURE_SECTIONS.some((section) => section.id === d.theme) : Object.hasOwn(THEME_BY_ID, d.theme);
    assert.ok(known, `${d.id}: unknown theme ${d.theme}`);
    if (d.source?.type === 'persona') {
      assert.ok(PERSONA_BY_ID[d.source.id]?.outcomes[d.source.outcome], d.id + ': unknown personality outcome');
      assert.equal(d.price, null, d.id);
    }
    if (d.source?.type === 'quiz') {
      const quiz = QUIZ_BY_ID[d.source.id];
      const prize = 'parts' in d ? quiz?.rewardItem : quiz?.rewardMaterial;
      assert.equal(prize, d.id, `${d.id}: missing prize from quiz ${d.source.id}`);
    }
  }
  for (const t of THEMES) {
    assert.ok(FURNITURE[t.bonus], `bonus ${t.bonus} exists`);
    for (const id of t.items) assert.equal(FURNITURE[id]?.theme, t.id, `${id} belongs to ${t.id}`);
  }
  for (const d of FURNITURE_LIST) {
    assert.ok(d.parts.length > 0, `${d.id} has parts`);
    if (d.small) assert.deepEqual(d.size, [1, 1], `${d.id} small items are 1x1`);
    if (d.price === null && d.theme !== 'fixtures') assert.ok(d.source, `${d.id} unpurchasable items say where they come from`);
  }
});

test('catalogue shelves and set membership are independent', () => {
  const cabin = furnitureInSection('cabin');
  assert.ok(cabin.includes(FURNITURE['spindle-chair']));
  assert.ok(!THEME_BY_ID.cabin.items.includes('spindle-chair'));
  assert.ok(cabin.includes(FURNITURE['wood-stove']));
  assert.ok(furnitureInSection('keepsakes').includes(FURNITURE['wood-stove']));
  assert.equal(FURNITURE_SECTIONS.find((s) => s.id === 'keepsakes')?.set, undefined);
});

test('trivia banks have playable questions and valid prize references', () => {
  assertUniqueIds('trivia quiz', QUIZZES);
  for (const quiz of QUIZZES) {
    assert.ok(Object.hasOwn(THEME_BY_ID, quiz.theme), `${quiz.id}: unknown theme ${quiz.theme}`);
    assert.ok(Number.isInteger(quiz.draw) && quiz.draw > 0 && quiz.draw <= quiz.questions.length, `${quiz.id}: invalid draw count`);
    if (quiz.rewardItem !== undefined) assert.ok(Object.hasOwn(FURNITURE, quiz.rewardItem), `${quiz.id}: unknown prize ${quiz.rewardItem}`);
    if (quiz.rewardMaterial !== undefined) assert.ok(Object.hasOwn(MATERIALS, quiz.rewardMaterial), `${quiz.id}: unknown prize ${quiz.rewardMaterial}`);
    assert.equal(quiz.bands.at(-1)?.min, 0, quiz.id + ': no minimum award');
    quiz.bands.forEach((band, i) => {
      assert.ok(Number.isFinite(band.min) && band.min >= 0 && band.min <= 1, quiz.id + ': invalid threshold');
      assert.ok(!i || band.min < quiz.bands[i-1].min, quiz.id + ': thresholds must descend');
      assert.ok(Number.isInteger(band.tokens) && band.tokens >= 0 && band.label.trim(), quiz.id + ': invalid award');
    });
    for (const { q, options, answer } of quiz.questions) {
      assert.ok(options.length >= 2, `${quiz.id}: too few options for "${q}"`);
      assert.ok(Number.isInteger(answer) && answer >= 0 && answer < options.length, `${quiz.id}: invalid answer for "${q}"`);
    }
  }
});

test('default apartment layout is valid', () => {
  const layout = defaultApartmentLayout();
  const check: RoomLayout = empty();
  for (const it of layout.items) {
    const r = checkFloor(shape, check, it);
    assert.ok(r.ok, `${it.def}: ${!r.ok && r.reason}`);
    check.items.push(it);
  }
  for (const w of layout.wallItems) assert.ok(checkWall(shape, check, w).ok);
});

test('footprints rotate and cells map back and forth', () => {
  const sofa = FURNITURE['pill-sofa']; // 2×1
  assert.deepEqual(cells(sofa, 3, 3, 0), [[3, 3], [4, 3]]);
  assert.deepEqual(cells(sofa, 3, 3, 1), [[3, 3], [3, 4]]);
  const bed = FURNITURE['quilted-bed']; // 2×3
  for (const rot of [0, 1, 2, 3] as Rot[]) {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
      const [wx, wz] = localToWorld(bed, 4, 4, rot, i, j);
      assert.ok(cells(bed, 4, 4, rot).some(([x, z]) => x === wx && z === wz), 'local cell lands inside footprint');
      assert.deepEqual(worldToLocal(bed, 4, 4, rot, wx, wz), [i, j]);
    }
  }
});

test('placement: bounds, collisions, door and rugs', () => {
  const l = empty();
  assert.ok(checkFloor(shape, l, { def: 'pill-sofa', x: 4, z: 4, rot: 0 }).ok);
  assert.equal(checkFloor(shape, l, { def: 'pill-sofa', x: 9, z: 4, rot: 0 }).ok, false, 'off the edge');
  assert.equal(checkFloor(shape, l, { def: 'log-stool', x: shape.door.x, z: shape.door.z, rot: 0 }).ok, false, 'door tile');
  l.items.push({ uid: 'a', def: 'pill-sofa', x: 4, z: 4, rot: 0 });
  assert.equal(checkFloor(shape, l, { def: 'log-stool', x: 5, z: 4, rot: 0 }).ok, false, 'overlap');
  assert.ok(checkFloor(shape, l, { def: 'knit-rug', x: 4, z: 3, rot: 0 }).ok, 'rugs go under furniture');
  l.items.push({ uid: 'r', def: 'knit-rug', x: 4, z: 3, rot: 0 });
  assert.equal(checkFloor(shape, l, { def: 'rope-rug', x: 5, z: 5, rot: 0 }).ok, false, 'rugs collide with rugs');
  assert.ok(checkFloor(shape, l, { def: 'pill-sofa', x: 4, z: 4, rot: 0 }, 'a').ok, 'moving an item ignores itself');
});

test('stacking: one level, small items only, one per tile', () => {
  const l = empty();
  l.items.push({ uid: 't', def: 'oval-table', x: 2, z: 5, rot: 0 });
  assert.ok(checkFloor(shape, l, { def: 'tulip-vase', x: 3, z: 5, rot: 0, parent: 't' }).ok);
  assert.equal(checkFloor(shape, l, { def: 'tulip-vase', x: 4, z: 5, rot: 0, parent: 't' }).ok, false, 'off the surface');
  assert.equal(checkFloor(shape, l, { def: 'log-stool', x: 2, z: 5, rot: 0, parent: 't' }).ok, false, 'not small');
  assert.equal(checkFloor(shape, l, { def: 'tulip-vase', x: 2, z: 5, rot: 0, parent: 'nope' }).ok, false, 'missing parent');
  l.items.push({ uid: 'v', def: 'tulip-vase', x: 2, z: 5, rot: 0, parent: 't' });
  assert.equal(checkFloor(shape, l, { def: 'succulent', x: 2, z: 5, rot: 0, parent: 't' }).ok, false, 'tile taken');
  assert.equal(checkFloor(shape, l, { def: 'succulent', x: 2, z: 5, rot: 0, parent: 'v' }).ok, false, 'no second level');
  // Moving and rotating the table carries the vase with it.
  const [moved] = relocateChildren(l, l.items[0], { x: 6, z: 6, rot: 1 });
  const table = FURNITURE['oval-table'];
  assert.ok(cells(table, 6, 6, 1).some(([x, z]) => x === moved.x && z === moved.z));
  assert.equal(moved.rot, 1);
});

test('wall items: bounds, overlap and the door opening', () => {
  const l = empty();
  assert.ok(checkWall(shape, l, { def: 'cabin-window', wall: 'n', u: 5, v: 2 }).ok);
  assert.equal(checkWall(shape, l, { def: 'cabin-window', wall: 'n', u: 9, v: 2 }).ok, false, 'off the end');
  assert.equal(checkWall(shape, l, { def: 'cabin-window', wall: 'n', u: 5, v: 4 }).ok, false, 'too high');
  assert.equal(checkWall(shape, l, { def: 'lifebuoy', wall: 'n', u: shape.door.u, v: 1 }).ok, false, 'door');
  l.wallItems.push({ uid: 'w', def: 'cabin-window', wall: 'n', u: 5, v: 2 });
  assert.equal(checkWall(shape, l, { def: 'lifebuoy', wall: 'n', u: 6, v: 3 }).ok, false, 'overlap');
  assert.ok(checkWall(shape, l, { def: 'lifebuoy', wall: 'w', u: 6, v: 3 }).ok, 'other wall is free');
  assert.equal(checkWall(shape, l, { def: 'pill-sofa', wall: 'w', u: 1, v: 0 }).ok, false, 'floor item on wall');
});

test('pathfinding avoids furniture, never cuts corners, and can end on a seat', () => {
  const l = empty();
  l.items.push({ uid: 'b', def: 'log-bookcase', x: 3, z: 3, rot: 0 }); // blocks (3,3),(4,3)
  const blocked = blockedTiles(shape, l);
  const path = findPath(shape, blocked, [3, 1], [3, 5])!;
  assert.ok(path.length >= 4);
  for (const [x, z] of path) assert.ok(!blocked.has(`${x},${z}`));
  let prev: [number, number] = [3, 1];
  for (const step of path) {
    const dx = step[0] - prev[0], dz = step[1] - prev[1];
    if (dx && dz) assert.ok(!blocked.has(`${prev[0] + dx},${prev[1]}`) && !blocked.has(`${prev[0]},${prev[1] + dz}`), 'no corner cutting');
    prev = step;
  }
  assert.equal(findPath(shape, blocked, [0, 0], [3, 3]), null, 'cannot walk into furniture');
  l.items.push({ uid: 's', def: 'log-stool', x: 7, z: 7, rot: 0 });
  assert.ok(seatAt(l, 7, 7));
  assert.ok(findPath(shape, blockedTiles(shape, l), [0, 0], [7, 7], true), 'can walk onto a seat');
});

test('word filter masks bad words but leaves innocent ones', () => {
  assert.equal(filterText('what the fuck').flagged, true);
  assert.equal(filterText('sh1t happens').flagged, true);
  assert.equal(filterText('f.u.c.k').flagged, true);
  assert.ok(!filterText('what the fuck').text.includes('fuck'));
  for (const ok of ['I live in Scunthorpe', 'a cocktail by the peacock', 'class assignment', 'grapes and drapes', 'hello there']) {
    assert.equal(filterText(ok).flagged, false, ok);
  }
});

function user(tokens = 100): UserData {
  return { avatar: {} as any, tokens, inventory: {}, materials: [], collection: [], bonuses: [], apartmentId: 'x', isNew: false, activity: {} };
}

test('shop: prices, exclusives and owned materials', () => {
  const u = user(100);
  assert.equal(buy(u, 'log-stool', 'item'), null);
  assert.equal(u.tokens, 60);
  assert.equal(u.inventory['log-stool'], 1);
  assert.match(buy(u, 'wood-stove', 'item')!, /not for sale/i);
  assert.match(buy(u, 'quilted-bed', 'item')!, /not enough/i);
  assert.equal(buy(u, 'checker-lino', 'material'), 'Not enough pebbles');
  u.tokens = 500;
  assert.equal(buy(u, 'checker-lino', 'material'), null);
  assert.match(buy(u, 'checker-lino', 'material')!, /already/);
});

test('completing a set grants its bonus once', () => {
  const u = user();
  const cabin = THEMES.find((t) => t.id === 'cabin')!;
  u.collection = cabin.items.slice(0, -1);
  assert.deepEqual(checkSets(u), []);
  u.collection.push(cabin.items.at(-1)!);
  assert.deepEqual(checkSets(u), ['long-clock']);
  assert.equal(u.inventory['long-clock'], 1);
  assert.deepEqual(checkSets(u), []);
});

test('repeated rewards diminish', () => {
  const u = user();
  const m = [1, 2, 3, 4, 5, 6, 7].map(() => diminishing(u, 'quiz:x'));
  assert.deepEqual(m, [1, 1, 1, 0.5, 0.5, 0.5, 0.25]);
});

test('quiz is scored on the server, in order, without leaking answers', () => {
  const u = user(0);
  const s = startQuiz('u1', 'general');
  assert.ok(s.questions.every((q) => !('answer' in q)), 'answers are not sent to the client');
  assert.throws(() => answerQuiz(u, 'u1', s.sessionId, 1, 0), /order/);
  assert.throws(() => answerQuiz(u, 'someone-else', s.sessionId, 0, 0));
  let last;
  for (let i = 0; i < s.questions.length; i++) last = answerQuiz(u, 'u1', s.sessionId, i, 0);
  assert.ok(last!.done && last!.reward, 'the last answer settles the reward');
  assert.ok(u.tokens > 0, 'every score band pays something');
  assert.throws(() => answerQuiz(u, 'u1', s.sessionId, 0, 0), /finished/, 'a finished quiz cannot be replayed for more');
});

test('memory game: server deals the cards and pays out on completion', () => {
  assert.ok(Object.hasOwn(FURNITURE, MEMORY.exclusive), `Unknown memory prize: ${MEMORY.exclusive}`);
  const u = user(0);
  const s = startMemory('u2');
  // Learn every face by flipping cards in pairs (each pair counts as a move).
  const faces: number[] = [];
  for (let i = 0; i < s.cards; i += 2) {
    const a = flipMemory(u, 'u2', s.sessionId, i);
    faces[i] = a.face;
    const b = flipMemory(u, 'u2', s.sessionId, i + 1);
    faces[i + 1] = b.face;
    if (b.done) break;
  }
  assert.equal(faces.filter((f) => f !== undefined).length, 16);
  // Now match the remaining pairs.
  const byFace = new Map<number, number[]>();
  faces.forEach((f, i) => byFace.set(f, [...(byFace.get(f) ?? []), i]));
  let reward;
  for (const [, [i, j]] of byFace) {
    try {
      flipMemory(u, 'u2', s.sessionId, i);
      const r = flipMemory(u, 'u2', s.sessionId, j);
      if (r.reward) reward = r.reward;
    } catch { /* pair already matched in the first sweep */ }
  }
  assert.ok(reward, 'finishing pays out');
  assert.ok(u.tokens >= 30);
  assert.throws(() => flipMemory(u, 'u2', s.sessionId, 0), /finished/);
});

// ---------------------------------------------------------------- personality quizzes
import { PERSONA_QUIZZES, PERSONA_BY_ID, scorePersona, starSign } from '../shared/personality';
import { canAwardPersonaPrize, quizList, submitPersona } from '../server/activities';

test('personality quizzes have unique IDs and reachable results', () => {
  assertUniqueIds('personality quiz', PERSONA_QUIZZES);
  for (const quiz of PERSONA_QUIZZES) {
    if (quiz.kind === 'birthday') {
      const signs = Array.from({ length: 12 }, (_, i) => starSign(i+1, 15));
      assert.deepEqual(Object.keys(quiz.outcomes).sort(), signs.sort(), quiz.id);
      continue;
    }
    const keys = new Set(quiz.kind === 'axes' ? quiz.axes!.flat() : Object.keys(quiz.outcomes));
    const reached = new Set<string>();
    for (const q of quiz.questions) {
      assert.ok(q.options.length >= 2 && q.options.length <= 5, `${quiz.id}: 2–5 options`);
      for (const o of q.options) for (const [k, v] of Object.entries(o.s)) {
        assert.ok(keys.has(k), `${quiz.id}: option scores unknown key ${k}`);
        assert.ok(Number.isFinite(v), quiz.id + ': invalid score for ' + k);
        if (v > 0) reached.add(k);
      }
    }
    for (const k of keys) assert.ok(reached.has(k), `${quiz.id}: ${k} can be scored`);
    if (quiz.kind === 'axes') {
      const combinations = quiz.axes!.reduce<string[]>((prefixes, pair) =>
        prefixes.flatMap(prefix => pair.map(letter => prefix + letter)), ['']);
      assert.deepEqual(Object.keys(quiz.outcomes).sort(), combinations.sort(), quiz.id);
      // Odd number of questions per axis means no ties.
      for (const [a, b] of quiz.axes!) {
        const n = quiz.questions.filter((q) => q.options.some((o) => a in o.s || b in o.s)).length;
        assert.equal(n % 2, 1, `${quiz.id}: ${a}/${b} has an odd question count`);
      }
    } else {
      // Picking "the first option that scores k" all the way through should land on k.
      for (const k of keys) {
        const answers = quiz.questions.map((q) => {
          const best = q.options.findIndex((o) => (o.s[k] ?? 0) > 0);
          return best >= 0 ? best : q.options.findIndex((o) => !(k in o.s) || o.s[k] >= 0);
        });
        assert.equal(scorePersona(quiz, answers).outcome, k, `${quiz.id}: all-in on ${k}`);
      }
    }
  }
});

test('four letters builds a type from each axis', () => {
  const quiz = PERSONA_BY_ID['four-letters'];
  assert.equal(scorePersona(quiz, quiz.questions.map(() => 0)).outcome, 'ESTJ');
  assert.equal(scorePersona(quiz, quiz.questions.map(() => 1)).outcome, 'INFP');
  assert.throws(() => scorePersona(quiz, [0, 1]), /every question/);
  assert.throws(() => scorePersona(quiz, quiz.questions.map(() => 7)), /options/);
});

test('new quiz definitions play through the shared menu, scorer and economy', () => {
  const u = user(0);
  const quiz = QUIZ_BY_ID['bakers-dozen'];
  const menu = quizList().find(entry => entry.id === quiz.id)!;
  assert.equal(menu.questionCount, 4);
  assert.ok(!('questions' in menu));
  const session = startQuiz('baker', quiz.id);
  session.questions.forEach((q, i) => {
    assert.deepEqual(Object.keys(q).sort(), ['options', 'q']);
    const key = quiz.questions.find(original => original.q === q.q)!;
    const correct = q.options.indexOf(key.options[key.answer]);
    assert.throws(() => answerQuiz(u, 'baker', session.sessionId, i, -1));
    const res = answerQuiz(u, 'baker', session.sessionId, i, correct);
    if (res.done) assert.equal(res.reward?.tokens, 45);
  });
  assert.equal(u.tokens, 45);
  assert.equal(submitPersona(u, 'market-day', [0, 2, 1]).outcome, 'host');
  assert.equal(submitPersona(u, 'market-day', [1, 0, 2]).outcome, 'maker');
  assert.equal(u.traits?.['market-day'], 'maker');
});

test('keepsakes survive retakes, with a seven-day interval between new prizes', () => {
  const u = user(0), quiz = PERSONA_BY_ID['four-letters'];
  const answers = (letters: string) => quiz.questions.map(q =>
    q.options.findIndex(o => Object.keys(o.s).some(letter => letters.includes(letter))));
  const week = 7 * 24 * 60 * 60 * 1000;
  const take = (letters: string, time: number) => submitPersona(u, quiz.id, answers(letters), undefined, undefined, time);
  assert.deepEqual(take('INFJ', 0).reward.items, ['paper-lantern-lamp']);
  assert.deepEqual(take('ISTJ', week - 1).reward.items, []);
  assert.equal(u.traits?.[quiz.id], 'ISTJ');
  assert.deepEqual(take('ISTJ', week).reward.items, ['card-index-cabinet']);
  assert.deepEqual(take('INFJ', 2 * week).reward.items, []);
  assert.equal(u.personaRewardAt?.[quiz.id], week);
  assert.equal(u.inventory['paper-lantern-lamp'], 1);
  assert.equal(u.inventory['card-index-cabinet'], 1);
  assert.ok(canAwardPersonaPrize(undefined, true, 0));
  assert.ok(!canAwardPersonaPrize(0, true, week * 100));
});

test('star signs, including the cusps', () => {
  const cases: [number, number, string][] = [
    [1, 1, 'capricorn'], [1, 19, 'capricorn'], [1, 20, 'aquarius'], [2, 29, 'pisces'], [3, 20, 'pisces'], [3, 21, 'aries'],
    [6, 21, 'cancer'], [7, 23, 'leo'], [10, 31, 'scorpio'], [12, 21, 'sagittarius'], [12, 22, 'capricorn'], [12, 31, 'capricorn'],
  ];
  for (const [m, d, sign] of cases) assert.equal(starSign(m, d), sign, `${m}/${d}`);
  assert.throws(() => starSign(2, 30));
  assert.throws(() => starSign(13, 1));
});

test('personality rewards: generous first time, small after, and only the outcome is stored', () => {
  const u = user(0);
  const first = submitPersona(u, 'star-sign', undefined, 8, 1);
  assert.equal(first.outcome, 'leo');
  assert.equal(first.reward.tokens, 30);
  const again = submitPersona(u, 'star-sign', undefined, 8, 1);
  assert.equal(again.reward.tokens, 5);
  assert.deepEqual(u.traits, { 'star-sign': 'leo' }, 'no birthday kept');
  assert.throws(() => submitPersona(u, 'nope', []));
});

// ---------------------------------------------------------------- weather and the Court
import { coveredTiles } from '../shared/placement';
import { COURT_ID, courtLayout } from '../shared/rooms';
import {
  blendFx, groundAt, kindForSlot, RAMP_MS, seasonAt, SEASON_ODDS, SLOT_MS, WEATHER_EDGES, WEATHER_KINDS,
  weatherAt, weatherIntensity, weatherMix, weatherSlotAt, type WeatherKind,
} from '../shared/weather';

const WX = { seed: 'test-sky' };
const JAN_1 = Date.UTC(2026, 0, 1);

test('weather is a pure function of the clock and the seed', () => {
  const t = JAN_1 + 123_456_789;
  assert.deepEqual(weatherAt(t, WX), weatherAt(t, WX));
  assert.deepEqual(weatherAt(t, WX), weatherAt(t, { seed: 'test-sky' }), 'a fresh options object gives the same sky');
  const a = weatherSlotAt(t, WX), b = weatherSlotAt(t, { seed: 'another-sky' });
  assert.equal(a.since, b.since);
  assert.ok(a.since <= t && t < a.until && a.until - a.since === SLOT_MS);
  // A different seed gives a different year.
  let same = 0;
  for (let s = 0; s < 500; s++) if (kindForSlot(JAN_1 / SLOT_MS + s, WX) === kindForSlot(JAN_1 / SLOT_MS + s, { seed: 'another-sky' })) same++;
  assert.ok(same < 450, `seeds should differ (${same}/500 slots matched)`);
});

test('weather only changes along the transition graph, and never snows outside winter', () => {
  const edges = new Set(WEATHER_EDGES.flatMap(([a, b]) => [`${a}>${b}`, `${b}>${a}`]));
  const start = JAN_1 / SLOT_MS;
  const epoch = 4 * 72;
  for (let s = start + 1; s < start + 365 * 72; s++) {
    const prev = kindForSlot(s - 1, WX), k = kindForSlot(s, WX);
    if (k === 'snow') assert.equal(seasonAt(s * SLOT_MS), 'winter', `snow at slot ${s}`);
    // The chain restarts every 4 days, and a season change can end snow abruptly.
    if (prev === k || s % epoch === 0 || SEASON_ODDS[seasonAt(s * SLOT_MS)][prev] === 0) continue;
    assert.ok(edges.has(`${prev}>${k}`), `${prev} jumped straight to ${k} at slot ${s}`);
  }
  assert.equal(seasonAt(Date.UTC(2026, 0, 10), 'south'), 'summer', 'the southern hemisphere flips the seasons');
});

test('a year of weather matches each season\'s odds', () => {
  // Weather is streaky, so one sky's year wanders a few points either way. Pool four
  // skies to check the chain itself has no bias.
  const counts: Record<string, Record<WeatherKind, number>> = {};
  const start = JAN_1 / SLOT_MS;
  for (const seed of ['sky-a', 'sky-b', 'sky-c', 'sky-d']) for (let s = start; s < start + 365 * 72; s++) {
    const season = seasonAt(s * SLOT_MS);
    counts[season] ??= Object.fromEntries(WEATHER_KINDS.map((k) => [k, 0])) as Record<WeatherKind, number>;
    counts[season][kindForSlot(s, { seed })]++;
  }
  for (const [season, c] of Object.entries(counts)) {
    const total = WEATHER_KINDS.reduce((n, k) => n + c[k], 0);
    for (const k of WEATHER_KINDS) {
      const got = (100 * c[k]) / total, want = SEASON_ODDS[season as keyof typeof SEASON_ODDS][k];
      assert.ok(Math.abs(got - want) <= 3, `${season} ${k}: ${got.toFixed(1)}% vs ${want}%`);
    }
  }
});

test('weather blends smoothly across slot boundaries', () => {
  const start = JAN_1 / SLOT_MS;
  // Find a slot where the weather changes.
  let s = start + 1;
  while (kindForSlot(s, WX) === kindForSlot(s - 1, WX)) s++;
  const edge = s * SLOT_MS;
  const before = weatherMix(weatherSlotAt(edge - 1, WX), edge - 1);
  const at = weatherMix(weatherSlotAt(edge, WX), edge);
  assert.deepEqual(blendFx(before), blendFx(at), 'no jump at the boundary');
  const w = weatherSlotAt(edge, WX);
  assert.equal(weatherIntensity(w, edge), 0);
  assert.equal(weatherIntensity(w, edge + RAMP_MS), 1);
  for (let t = edge; t <= edge + RAMP_MS; t += RAMP_MS / 10) {
    const mix = weatherMix(w, t);
    const sum = Object.values(mix).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, 'weights sum to 1');
    const i = weatherIntensity(w, t);
    assert.ok(i >= 0 && i <= 1);
  }
});

test('the ground soaks in the rain and dries out afterwards', () => {
  const start = JAN_1 / SLOT_MS;
  let s = start;
  while (!(kindForSlot(s, WX) === 'rain' && kindForSlot(s + 1, WX) === 'rain')) s++;
  const wet = groundAt((s + 1) * SLOT_MS + 5 * 60_000, WX);
  assert.ok(wet.wet > 0.9, `soaked after a long rain (${wet.wet})`);
  let d = start;
  while (![0, 1, 2].every((i) => kindForSlot(d + i, WX) === 'clear')) d++;
  assert.equal(groundAt((d + 2) * SLOT_MS + 60_000, WX).wet, 0, 'dry after 40 minutes of sun');
});

test('canopies and eaves keep the rain off', () => {
  const court = SHAPES.court;
  const layout = courtLayout();
  const covered = coveredTiles(court, layout);
  assert.ok(covered.has('5,0') && covered.has('0,9'), 'the first row along each facade is under the eaves');
  // The parasol at (8, 8) covers 3×3 around it; the bandstand covers its own 3×3.
  for (const t of ['7,7', '8,8', '9,9', '3,7', '5,9']) assert.ok(covered.has(t), `${t} is sheltered`);
  assert.ok(!covered.has('10,5') && !covered.has('6,12'), 'open lawn gets rained on');
  assert.equal(coveredTiles(court, { ...layout, items: [] }).has('8,8'), false, 'no parasol, no shelter');
});

test('the Court is a valid outdoor room: fixed pieces fit and every tile is reachable', () => {
  const court = SHAPES.court;
  assert.ok(court.outdoor && court.ground?.length === court.depth);
  for (const row of court.ground!) assert.equal(row.length, court.width);
  assert.equal(COURT_ID, 'court');
  const layout = courtLayout();
  const placed = { ...layout, items: [] as typeof layout.items };
  for (const it of layout.items) {
    const check = checkFloor(court, placed, it);
    assert.ok(check.ok, `${it.uid}: ${!check.ok && check.reason}`);
    placed.items.push(it);
  }
  for (const it of layout.wallItems) {
    const check = checkWall(court, layout, it, it.uid);
    assert.ok(check.ok, `${it.uid}: ${!check.ok && check.reason}`);
  }
  // Fixtures are never for sale or listed in the shop.
  for (const it of layout.items) {
    const def = FURNITURE[it.def];
    if (def.theme !== 'fixtures') continue;
    assert.equal(def.price, null);
    assert.ok(!FURNITURE_SECTIONS.some((s) => furnitureInSection(s.id).includes(def)), `${def.id} is not in the shop`);
  }
  const blocked = blockedTiles(court, layout);
  const door: [number, number] = [court.door.x, court.door.z];
  let reachable = 0;
  for (let z = 0; z < court.depth; z++) for (let x = 0; x < court.width; x++) {
    if (court.mask![z][x] !== '#' || blocked.has(`${x},${z}`) || (x === door[0] && z === door[1])) continue;
    assert.ok(findPath(court, blocked, door, [x, z]), `tile ${x},${z} is reachable from the door`);
    reachable++;
  }
  assert.ok(reachable > 150, `plenty of room to wander (${reachable} tiles)`);
  // The pond and the beds are not walkable.
  assert.equal(findPath(court, blocked, door, [13, 9]), null, 'nobody walks on the pond');
});

// ---------------------------------------------------------------- rotation (see AGENTS.md)
test('rooms have walls only where they can cut away', () => {
  // The renderer hides a wall facing the camera by its axis alone, assuming the room lies
  // on its +z (x-axis wall) or +x (z-axis wall) side. Anywhere else, a wall would block
  // the view in two of the four rotations instead of dropping to a stub.
  for (const shape of Object.values(SHAPES)) {
    for (const w of shape.walls) {
      if (w.axis === 'x') assert.equal(w.z, 0, `${shape.id}: wall ${w.id} must sit on the north edge (z = 0)`);
      else assert.equal(w.x, 0, `${shape.id}: wall ${w.id} must sit on the west edge (x = 0)`);
      const end = w.axis === 'x' ? w.x + w.length : w.z + w.length;
      assert.ok(end <= (w.axis === 'x' ? shape.width : shape.depth), `${shape.id}: wall ${w.id} runs off the room`);
    }
    assert.ok(shape.walls.some((w) => w.id === shape.door.wall), `${shape.id}: the door is on a real wall`);
    if (shape.outdoor) {
      assert.equal(shape.ground?.length, shape.depth, `${shape.id}: one ground row per tile row`);
      for (const row of shape.ground!) assert.equal(row.length, shape.width, `${shape.id}: ground rows span the width`);
    }
  }
});

// ---------------------------------------------------------------- the Lantern House (interior walls)
import { lanternHouseLayout, lanternHouseShape } from '../shared/lanternHouse';
import { areaAt, wallBetween } from '../shared/rooms';

test('interior walls block walking except at their doorways', () => {
  const house = lanternHouseShape;
  const none = new Set<string>();
  assert.ok(wallBetween(house, 7, 1, 8, 1), 'the middle wall separates hall from café');
  assert.ok(!wallBetween(house, 7, 3, 8, 3), 'except at its doorway');
  assert.ok(wallBetween(house, 1, 6, 1, 7) && !wallBetween(house, 4, 6, 4, 7), 'the cross wall, and its doorway');
  // Hall to café goes through the doorway at z = 3, never through the wall.
  const path = findPath(house, none, [1, 1], [10, 1])!;
  assert.ok(path, 'hall reaches café');
  let prev: [number, number] = [1, 1];
  for (const step of path) {
    const [x, z] = prev, [nx, nz] = step;
    assert.ok(!wallBetween(house, x, z, nx, z) && !wallBetween(house, nx, z, nx, nz) && !wallBetween(house, x, z, x, nz) && !wallBetween(house, x, nz, nx, nz), `step ${prev} → ${step} goes through a wall`);
    prev = step;
  }
  assert.ok(path.some(([x, z]) => z === 3 && (x === 7 || x === 8)), 'it uses the doorway');
  // Furniture can't straddle an interior wall.
  const empty = { floor: 'oak-planks', wall: 'sage-limewash', items: [], wallItems: [] };
  assert.equal(checkFloor(house, empty, { def: 'oval-table', x: 7, z: 1, rot: 0 }).ok, false);
  assert.equal(checkFloor(house, empty, { def: 'oval-table', x: 1, z: 6, rot: 1 }).ok, false);
  assert.ok(checkFloor(house, empty, { def: 'oval-table', x: 5, z: 1, rot: 0 }).ok, 'beside a wall is fine');
  assert.equal(areaAt(house, 10, 9)?.name, 'Music room');
});

test('the Lantern House layout fits and every tile can be reached from the front door', () => {
  const house = lanternHouseShape;
  const layout = lanternHouseLayout();
  const placed = { ...layout, items: [] as typeof layout.items };
  for (const it of layout.items) {
    const check = checkFloor(house, placed, it);
    assert.ok(check.ok, `${it.uid}: ${!check.ok && check.reason}`);
    placed.items.push(it);
  }
  for (const it of layout.wallItems) {
    const check = checkWall(house, layout, it, it.uid);
    assert.ok(check.ok, `${it.uid}: ${!check.ok && check.reason}`);
  }
  for (const a of house.areas!) assert.ok(MATERIALS[a.floor!], `${a.id}: floor ${a.floor} exists`);
  const blocked = blockedTiles(house, layout);
  const door: [number, number] = [house.door.x, house.door.z];
  for (let z = 0; z < house.depth; z++) for (let x = 0; x < house.width; x++) {
    if (blocked.has(`${x},${z}`) || (x === door[0] && z === door[1])) continue;
    assert.ok(findPath(house, blocked, door, [x, z]), `tile ${x},${z} is reachable from the front door`);
  }
});
