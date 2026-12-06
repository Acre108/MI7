// Unit tests for the catalogue, placement rules, quizzes and the server-side economy.
// Rooms, weather and minigames have their own files.
// Run with: npm test

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FURNITURE, FURNITURE_LIST, FURNITURE_SECTIONS, furnitureInSection, inSeason, MATERIALS, MATERIALS_LIST, nextSeasonLabel, STARTER_INVENTORY, STARTER_MATERIALS, THEMES, THEME_BY_ID } from '../shared/catalogue';
import { filterText } from '../shared/filter';
import { prizeGarments } from '../shared/clothing';
import { findPath } from '../shared/pathfinding';
import { PERSONA_BY_ID, PERSONA_FIRST_REWARD, PERSONA_QUIZZES, PERSONA_RETAKE_DAYS, scorePersona, starSign } from '../shared/personality';
import { blockedTiles, cells, checkFloor, checkWall, localToWorld, relocateChildren, seatAt, worldToLocal } from '../shared/placement';
import { SHAPES, WALL_ROW_HEIGHT } from '../shared/rooms';
import { windowPane, WINDOW_VIEWS } from '../shared/windows';
import type { Rot } from '../shared/types';
import { answerQuiz, markPlaySeen, playerQuizResults, quizList, seedPlaySeen, startQuiz, stripKeepsakes, submitPersona } from '../server/activities';
import { personaStatus, playAlerts, sortPersonaIds } from '../shared/play';
import { QUIZZES, QUIZ_BY_ID } from '../server/data/quizzes';
import { combinationOutcome, QUIZ_COMBINATIONS } from '../shared/quizCombinations';
import { buy, checkSets, diminishing } from '../server/economy';
import type { Season } from '../shared/weather';
import { Store } from '../server/store';
import { addPlayer, assertUniqueIds, emptyLayout as empty, testUser as user } from './helpers';

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];

const WEEK = PERSONA_RETAKE_DAYS * 24 * 60 * 60 * 1000;

const shape = SHAPES.apartment;

// ---------------------------------------------------------------- catalogue

test('catalogue is complete and consistent', () => {
  assertUniqueIds('furniture', FURNITURE_LIST);
  assertUniqueIds('material', MATERIALS_LIST);
  assertUniqueIds('theme', THEMES);
  assertUniqueIds('furniture section', FURNITURE_SECTIONS);
  for (const id of Object.keys(STARTER_INVENTORY)) assert.ok(Object.hasOwn(FURNITURE, id), `Unknown starter item: ${id}`);
  for (const id of STARTER_MATERIALS) assert.ok(Object.hasOwn(MATERIALS, id), `Unknown starter material: ${id}`);
  for (const d of [...FURNITURE_LIST, ...MATERIALS_LIST]) {
    // Fixtures (benches, lamp posts, shopfronts) belong to no shop section on purpose.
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
    if (d.theme === 'fixtures') {
      // Fixtures furnish shared spaces: never sold, never on a shelf, so never owned.
      assert.equal(d.price, null, `${d.id}: fixtures are not for sale`);
      assert.ok(!FURNITURE_SECTIONS.some((s) => furnitureInSection(s.id).includes(d)), `${d.id}: fixtures are not on a shelf`);
    } else if (d.price === null) assert.ok(d.source, `${d.id} unpurchasable items say where they come from`);
  }
});

test('Werewolf interaction rewards have their own catalogue shelf', () => {
  const designs = furnitureInSection('werewolf');
  assert.equal(designs.length, 15);
  assert.equal(FURNITURE['bus-crash'].name, 'Bus Crash');
  for (const item of designs) {
    assert.equal(item.price, null, item.id);
    assert.deepEqual([item.source?.type, item.source?.id], ['interaction', 'werewolf']);
    assert.ok(item.source?.label, `${item.id}: has a planned unlock condition`);
    assert.ok(!furnitureInSection('keepsakes').includes(item), `${item.id}: only on its own shelf`);
  }
});

test('catalogue shelves and set membership are independent', () => {
  for (const t of THEMES) {
    const shelf = furnitureInSection(t.id);
    for (const id of t.items) assert.ok(shelf.includes(FURNITURE[id]), `${id} is on the ${t.id} shelf`);
  }
  // A shelf can carry pieces that aren't part of its set (so adding one never changes a set).
  assert.ok(THEMES.some((t) => furnitureInSection(t.id).some((d) => !t.items.includes(d.id) && d.id !== t.bonus)), 'some shelf has an extra piece');
  // Earned pieces also show on Keepsakes, which has no set to complete.
  const keepsakes = furnitureInSection('keepsakes');
  for (const d of FURNITURE_LIST) if (d.source?.type === 'quiz' || d.source?.type === 'minigame') assert.ok(keepsakes.includes(d), `${d.id} is a keepsake`);
  assert.equal(FURNITURE_SECTIONS.find((s) => s.id === 'keepsakes')?.set, undefined);
});

test('windows have glass the view can be painted on, inside their slot', () => {
  const windows = FURNITURE_LIST.filter((d) => d.window);
  assert.ok(windows.length > 0, 'some item is a window');
  for (const d of windows) {
    assert.equal(d.kind, 'wall', `${d.id} hangs on a wall`);
    assert.ok(d.light, `${d.id} lets light in`);
    assert.ok(WINDOW_VIEWS.includes(d.window!.view), `${d.id} has a known view`);
    for (const n of d.window!.panes) assert.ok(Number.isInteger(n) && n >= 1, `${d.id} has whole panes`);
    const pane = windowPane(d);
    assert.ok(pane, `${d.id}'s glowing part is a flat box or a disc facing the room`);
    assert.ok(Math.abs(pane.x) + pane.w / 2 <= d.size[0] / 2, `${d.id}'s glass fits its width`);
    assert.ok(pane.y - pane.h / 2 >= 0 && pane.y + pane.h / 2 <= d.size[1] * WALL_ROW_HEIGHT, `${d.id}'s glass fits its height`);
  }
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

// ---------------------------------------------------------------- placement and pathfinding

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
  assert.ok(checkWall(shape, l, { def: 'abstract-print', wall: 'n', u: 5, v: 2 }).ok);
  assert.equal(checkWall(shape, l, { def: 'abstract-print', wall: 'n', u: 9, v: 2 }).ok, false, 'off the end');
  assert.equal(checkWall(shape, l, { def: 'abstract-print', wall: 'n', u: 5, v: shape.wallRows - 1 }).ok, false, 'too high');
  for (const d of FURNITURE_LIST.filter((f) => f.window)) assert.equal(checkWall(shape, l, { def: d.id, wall: 'n', u: 5, v: 2 }).ok, false, `${d.id}: windows are part of the building`);
  assert.equal(checkWall(shape, l, { def: 'lifebuoy', wall: 'n', u: shape.door.u, v: 1 }).ok, false, 'door');
  l.wallItems.push({ uid: 'w', def: 'abstract-print', wall: 'n', u: 5, v: 2 });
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

// ---------------------------------------------------------------- economy

test('shop: prices, exclusives and owned materials', () => {
  const u = user(100);
  assert.equal(buy(u, 'log-stool', 'item', 'spring'), null);
  assert.equal(u.tokens, 100 - FURNITURE['log-stool'].price!);
  assert.equal(u.inventory['log-stool'], 1);
  assert.match(buy(u, 'wood-stove', 'item', 'spring')!, /not for sale/i);
  assert.match(buy(u, 'quilted-bed', 'item', 'spring')!, /not enough/i);
  assert.equal(buy(u, 'checker-lino', 'material', 'spring'), 'Not enough pebbles');
  u.tokens = 500;
  assert.equal(buy(u, 'checker-lino', 'material', 'spring'), null);
  assert.match(buy(u, 'checker-lino', 'material', 'spring')!, /already/);
});

test('shop: weather pieces sell only in their seasons, and say when they are back', () => {
  const seasonal = FURNITURE_LIST.filter((d) => d.seasons);
  assert.ok(seasonal.length > 0, 'some pieces are seasonal');
  for (const season of SEASONS) {
    for (const d of seasonal) {
      const u = user(1000);
      const problem = buy(u, d.id, 'item', season);
      if (d.seasons!.includes(season)) {
        assert.equal(problem, null, `${d.id} sells in ${season}`);
        assert.equal(u.inventory[d.id], 1);
      } else {
        assert.match(problem!, /not in season/i, `${d.id} is not sold in ${season}`);
        assert.equal(u.tokens, 1000, `${d.id}: nothing is charged out of season`);
        // The label names the next season it sells in, counting forward from now.
        const next = SEASONS.slice(SEASONS.indexOf(season) + 1).concat(SEASONS).find((s) => d.seasons!.includes(s));
        assert.equal(nextSeasonLabel(d, season), `Back in ${next}`);
      }
    }
    // Every season has something new on the Weather shelf.
    assert.ok(furnitureInSection('weather').some((d) => inSeason(d, season)), `the Weather shelf has a piece for ${season}`);
  }
  for (const d of seasonal) {
    assert.equal(d.theme, 'weather', `${d.id}: seasonal pieces live on the Weather shelf`);
    assert.notEqual(d.price, null, `${d.id}: seasonal pieces are for sale`);
  }
});

test('completing a set grants its bonus once', () => {
  const u = user();
  const cabin = THEME_BY_ID.cabin;
  u.collection = cabin.items.slice(0, -1);
  assert.deepEqual(checkSets(u), []);
  u.collection.push(cabin.items.at(-1)!);
  assert.deepEqual(checkSets(u), [cabin.bonus]);
  assert.equal(u.inventory[cabin.bonus], 1);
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

// ---------------------------------------------------------------- personality quizzes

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

test('every personality outcome is offered equally often', () => {
  for (const quiz of PERSONA_QUIZZES) {
    if (quiz.kind === 'birthday') continue;
    const keys = quiz.kind === 'axes' ? quiz.axes!.flat() : Object.keys(quiz.outcomes);
    const counts = keys.map(k => quiz.questions.filter(q => q.options.some(o => k in o.s)).length);
    assert.equal(new Set(counts).size, 1, `${quiz.id}: outcomes appear ${keys.map((k, i) => `${k}×${counts[i]}`).join(', ')}`);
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
  const quiz = QUIZ_BY_ID['bakers-dozen'];
  const menu = quizList().find(entry => entry.id === quiz.id)!;
  assert.equal(menu.questionCount, quiz.draw);
  assert.ok(!('questions' in menu));
  const u = user(0);
  const run = (missFirst = false) => {
    const session = startQuiz('baker', quiz.id);
    assert.equal(session.questions.length, menu.questionCount);
    let reward;
    for (const [i, q] of session.questions.entries()) {
      assert.deepEqual(Object.keys(q).sort(), ['options', 'q']);
      const key = quiz.questions.find(original => original.q === q.q)!;
      const correct = q.options.indexOf(key.options[key.answer]);
      assert.throws(() => answerQuiz(u, 'baker', session.sessionId, i, -1));
      const choice = missFirst && i === 0 ? (correct + 1) % q.options.length : correct;
      reward = answerQuiz(u, 'baker', session.sessionId, i, choice).reward;
    }
    assert.ok(reward);
    return reward;
  };
  assert.ok(quiz.rewardItem);
  const prizes = prizeGarments('quiz', quiz.id).map(g => g.id);
  const near = run(true);
  assert.deepEqual([near.items, near.garments], [[], []]);
  const perfect = run();
  assert.deepEqual([perfect.items, perfect.garments], [[quiz.rewardItem], prizes]);
  assert.equal(perfect.tokens, quiz.bands[0].tokens);
  const repeat = run();
  assert.deepEqual([repeat.items, repeat.garments], [[], []]);
  assert.equal(u.inventory[quiz.rewardItem], 1);
  assert.equal(submitPersona(u, 'market-day', [0, 2, 1], undefined, undefined, 0).outcome, 'host');
  assert.equal(submitPersona(u, 'market-day', [1, 0, 2], undefined, undefined, WEEK).outcome, 'maker');
  assert.equal(u.traits?.['market-day'], 'maker');
});

test('the database lists each player’s latest personality and completed trivia results', () => {
  const store = new Store(':memory:');
  try {
    const quiz = QUIZ_BY_ID['bakers-dozen'];
    const legacy = { ...user(0), traits: { 'star-sign': 'leo' }, traitsPublic: false };
    const player = user(0);
    store.createUser({ id: 'legacy', username: 'Legacy', passHash: '', salt: '', createdAt: 0, data: legacy });
    store.createUser({ id: 'player', username: 'Player', passHash: '', salt: '', createdAt: 0, data: player });
    const rows = () => (store.db.prepare(`SELECT user_id, username, kind, quiz_id, outcome, score, question_count, completed_at
      FROM quiz_results ORDER BY user_id, kind`).all() as Record<string, unknown>[]).map(row => ({ ...row }));
    assert.deepEqual(rows(), [{ user_id: 'legacy', username: 'Legacy', kind: 'personality', quiz_id: 'star-sign',
      outcome: 'leo', score: null, question_count: null, completed_at: null }]);

    submitPersona(player, 'star-sign', undefined, 8, 1, 0);
    const latest = submitPersona(player, 'star-sign', undefined, 4, 10, WEEK);
    const session = startQuiz('player', quiz.id);
    for (const [index, question] of session.questions.entries()) {
      const original = quiz.questions.find(q => q.q === question.q)!;
      const wrong = question.options.findIndex(option => option !== original.options[original.answer]);
      const progress = answerQuiz(player, 'player', session.sessionId, index, wrong);
      store.saveUserData('player', player);
      if (!progress.done) assert.ok(rows().every(row => row.kind !== 'trivia'));
    }
    const [, personality, trivia] = rows();
    assert.deepEqual(personality, { user_id: 'player', username: 'Player', kind: 'personality', quiz_id: 'star-sign',
      outcome: latest.outcome, score: null, question_count: null, completed_at: WEEK });
    assert.deepEqual(trivia, { user_id: 'player', username: 'Player', kind: 'trivia', quiz_id: quiz.id,
      outcome: null, score: 0, question_count: session.questions.length, completed_at: player.triviaResults?.[quiz.id].completedAt });
    assert.equal(typeof trivia.completed_at, 'number');
  } finally {
    store.db.close();
  }
});

test('quiz comparisons count each eligible peer once and keep private personality results out', () => {
  const store = new Store(':memory:');
  try {
    const trivia = QUIZ_BY_ID['bakers-dozen'];
    const total = Math.min(trivia.draw, trivia.questions.length);
    const add = (id: string, sign: string, score: number, questionCount: number, traitsPublic?: boolean) => {
      addPlayer(store, id, user(0, { traits: { 'star-sign': sign }, traitsPublic, triviaResults: { [trivia.id]: { score, questionCount, completedAt: 1 } } }));
    };
    add('viewer', 'leo', 1, total, false);
    assert.deepEqual(playerQuizResults(store, 'viewer').map(r => [r.comparedPlayers, r.matchingPlayers]), [[0, 0], [0, 0]]);
    add('match', 'leo', 1, total);
    add('different', 'aries', 0, total, true);
    add('hidden', 'leo', 1, total, false);
    add('different-length', 'aries', 1, total + 1);
    const results = playerQuizResults(store, 'viewer');
    assert.deepEqual(results.find(r => r.kind === 'personality'), {
      kind: 'personality', quizId: 'star-sign', title: PERSONA_BY_ID['star-sign'].title, outcome: 'leo', score: null,
      questionCount: null, comparedPlayers: 3, matchingPlayers: 1,
    });
    assert.deepEqual(results.find(r => r.kind === 'trivia'), {
      kind: 'trivia', quizId: trivia.id, title: trivia.title, outcome: null, score: 1,
      questionCount: total, comparedPlayers: 3, matchingPlayers: 2,
    });
    assert.deepEqual(playerQuizResults(store, 'missing-user'), []);
  } finally {
    store.db.close();
  }
});

test('combination labels unlock from three current results and compare only eligible public peers', () => {
  const store = new Store(':memory:');
  try {
    const traits = { 'four-letters': 'INFJ', 'work-compass': 'R', 'four-styles': 'I',
      element: 'fire', season: 'summer', houseplant: 'cactus' };
    const add = (id: string, saved: Record<string, string>, traitsPublic = true) =>
      addPlayer(store, id, user(0, { traits: saved, traitsPublic }));
    const labels = () => playerQuizResults(store, 'viewer').filter(r => r.kind === 'combination')
      .map(r => [r.outcome, r.matchingPlayers, r.comparedPlayers]);
    add('viewer', { element: 'fire', season: 'summer' }, false);
    assert.deepEqual(labels(), []);
    add('match', traits);
    add('private', traits, false);
    add('incomplete', { element: 'fire' });
    const other = { ...traits, 'four-styles': 'C', houseplant: 'fern' };
    add('other', other);
    const viewer = store.userById('viewer')!;
    store.saveUserData(viewer.id, { ...viewer.data, traits });
    assert.deepEqual(labels(), [['Wordcel', 1, 2], ['Kiki', 1, 2]]);
    store.saveUserData(viewer.id, { ...viewer.data, traits: other });
    assert.deepEqual(labels(), [['Shape Rotator', 1, 2], ['Bouba', 1, 2]]);
  } finally { store.db.close(); }
});

test('every combination whose vote can split names a tie-break that casts a whole vote', () => {
  for (const combo of QUIZ_COMBINATIONS) {
    const outcomes = (quiz: string) => Object.keys(PERSONA_BY_ID[quiz].outcomes);
    if (!combo.sources.some(s => outcomes(s.quiz).some(o => s.vote(o) % 1 !== 0))) continue;
    assert.ok(combo.tieBreak, `${combo.id} can split, so it needs a tie-break`);
    const tieBreak = combo.sources.find(s => s.quiz === combo.tieBreak)!;
    assert.ok(outcomes(tieBreak.quiz).every(o => [0, 1].includes(tieBreak.vote(o))), combo.id);
  }
});

test('Four Letters splits its Wordcel vote between S/N and T/F, and Work Compass settles a tie', () => {
  const combo = QUIZ_COMBINATIONS.find(c => c.id === 'wordcel-shape-rotator')!;
  const [wordcel, rotator] = combo.outcomes;
  const pick = (quiz: string, vote: number) => Object.keys(PERSONA_BY_ID[quiz].outcomes)
    .find(o => combo.sources.find(s => s.quiz === quiz)!.vote(o) === vote)!;
  const outcome = (letters: string, compass: number, styles: number) => combinationOutcome(combo,
    { 'four-letters': letters, 'work-compass': pick('work-compass', compass), 'four-styles': pick('four-styles', styles) });
  // A split Four Letters ties the other two when they disagree; Work Compass decides.
  for (const split of ['ENTP', 'ISFJ']) {
    assert.equal(outcome(split, 1, 0), wordcel, split);
    assert.equal(outcome(split, 0, 1), rotator, split);
  }
  // Four Letters counts as one quiz: it never outvotes the other two together.
  assert.equal(outcome('INFP', 0, 0), rotator);
  assert.equal(outcome('ESTJ', 1, 1), wordcel);
  // A whole NF or ST settles it when the other two disagree.
  assert.equal(outcome('INFP', 0, 1), wordcel);
  assert.equal(outcome('ESTJ', 1, 0), rotator);
});

test('combination furniture follows the current majority even when the old item is placed', () => {
  const u = user(0), quiz = PERSONA_BY_ID['four-letters'];
  const take = (letters: string, time: number) => submitPersona(u, quiz.id, quiz.questions.map(q =>
    q.options.findIndex(o => Object.keys(o.s).some(letter => letters.includes(letter)))), undefined, undefined, time);
  u.traits = { 'work-compass': 'R' };
  assert.ok(!take('INFJ', 0).reward.items.includes('wordcel-writing-desk'));
  u.traits['four-styles'] = 'I';
  assert.ok(take('INFJ', WEEK).reward.items.includes('wordcel-writing-desk'));
  delete u.inventory['wordcel-writing-desk']; // Placed in the flat, still in the collection.
  assert.deepEqual(take('INFJ', 2 * WEEK).reward.items, []);
  const changed = take('ISTJ', 3 * WEEK);
  assert.ok(changed.lost.items.includes('wordcel-writing-desk'));
  assert.ok(!u.collection.includes('wordcel-writing-desk'));
  assert.ok(changed.reward.items.includes('orbiting-solid'));
  assert.equal(u.inventory['orbiting-solid'], 1);
});

test('pebbles come with the first take; the keepsake follows the latest result; retakes are weekly', () => {
  const u = user(0), quiz = PERSONA_BY_ID['four-letters'];
  const answers = (letters: string) => quiz.questions.map(q =>
    q.options.findIndex(o => Object.keys(o.s).some(letter => letters.includes(letter))));
  const take = (letters: string, time: number) => submitPersona(u, quiz.id, answers(letters), undefined, undefined, time);
  const first = take('INFJ', 0);
  assert.deepEqual(first.reward.items, ['paper-lantern-lamp']);
  assert.equal(first.reward.tokens, PERSONA_FIRST_REWARD);
  assert.throws(() => take('ISTJ', WEEK - 1), /retake/);
  assert.equal(u.traits?.[quiz.id], 'INFJ', 'a refused retake leaves the card alone');
  const retake = take('ISTJ', WEEK);
  assert.deepEqual(retake.reward.items, ['card-index-cabinet']);
  assert.deepEqual(retake.lost.items, ['paper-lantern-lamp']);
  assert.equal(retake.reward.tokens, 0);
  assert.equal(u.traits?.[quiz.id], 'ISTJ');
  assert.equal(u.inventory['paper-lantern-lamp'], undefined);
  assert.ok(!u.collection.includes('paper-lantern-lamp'));
  assert.throws(() => take('INFJ', 2 * WEEK - 1), /retake/, 'the week runs from the latest take');
  const back = take('INFJ', 2 * WEEK);
  assert.deepEqual([back.reward.items, back.lost.items, back.reward.tokens], [['paper-lantern-lamp'], ['card-index-cabinet'], 0]);
  const same = take('INFJ', 3 * WEEK);
  assert.deepEqual([same.reward.items, same.lost.items], [[], []], 'the same result keeps the keepsake');
  assert.equal(u.inventory['paper-lantern-lamp'], 1);
});

test('lost keepsakes leave the apartment, and anything on them goes back to the inventory', () => {
  const layout = empty();
  layout.items.push(
    { uid: 'cab', def: 'card-index-cabinet', x: 1, z: 1, rot: 0 },
    { uid: 'vase', def: 'tulip-vase', x: 1, z: 1, rot: 0, parent: 'cab' },
    { uid: 'sofa', def: 'pill-sofa', x: 3, z: 1, rot: 0, finish: 'dip-dye' },
    { uid: 'lamp', def: 'globe-lamp', x: 5, z: 1, rot: 0 },
  );
  const { returned, changed } = stripKeepsakes(layout, { items: ['card-index-cabinet'], garments: [], finishes: ['dip-dye'] });
  assert.ok(changed);
  assert.deepEqual(returned, ['tulip-vase']);
  assert.deepEqual(layout.items.map(i => i.uid), ['sofa', 'lamp']);
  assert.equal(layout.items[0].finish, undefined);
  assert.ok(!stripKeepsakes(layout, { items: ['card-index-cabinet'], garments: [], finishes: ['dip-dye'] }).changed);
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

test('personality rewards: paid on the first take only, and only the outcome is stored', () => {
  const u = user(0);
  const first = submitPersona(u, 'star-sign', undefined, 8, 1, 0);
  assert.equal(first.outcome, 'leo');
  assert.equal(first.reward.tokens, PERSONA_FIRST_REWARD);
  assert.throws(() => submitPersona(u, 'star-sign', undefined, 8, 1, 1), /retake/);
  const again = submitPersona(u, 'star-sign', undefined, 8, 1, WEEK);
  assert.equal(again.reward.tokens, 0);
  assert.deepEqual(u.traits, { 'star-sign': 'leo' }, 'no birthday kept');
  assert.throws(() => submitPersona(u, 'nope', []));
});

test('play menu: seeding hides old content, new cards and reopened retakes are flagged, then cleared', () => {
  const u = user(0);
  assert.ok(seedPlaySeen(u, 0));
  assert.ok(!seedPlaySeen(u, 1), 'seeds only once');
  const profile = () => ({ traits: u.traits, traitsTakenAt: u.personaTakenAt, playSeen: u.playSeen });
  assert.equal(playAlerts(profile(), ['memory'], 0).total, 0, 'nothing is new straight after seeding');
  // A quiz added after seeding is new until seen.
  delete u.playSeen!['four-letters'];
  assert.deepEqual(playAlerts(profile(), [], 0).personality, ['four-letters']);
  markPlaySeen(u, ['four-letters', 'not-a-card'], 1);
  assert.ok(!('not-a-card' in u.playSeen!));
  assert.equal(playAlerts(profile(), [], 1).total, 0);
  // Taking a quiz locks it for a week; when it opens again it is flagged until looked at.
  const quiz = PERSONA_BY_ID['four-letters'];
  submitPersona(u, quiz.id, quiz.questions.map(() => 0), undefined, undefined, 2);
  assert.equal(playAlerts(profile(), [], WEEK).total, 0, 'still locked');
  assert.deepEqual(playAlerts(profile(), [], WEEK + 2).personality, ['four-letters']);
  markPlaySeen(u, ['four-letters'], WEEK + 3);
  assert.equal(playAlerts(profile(), [], WEEK + 3).total, 0);
  assert.throws(() => markPlaySeen(u, 'four-letters'));
});

test('personality cards sort new, then untaken, then retakes ready, then locked', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  const traits = { c: 'x', d: 'y' };
  const takenAt = { c: 0, d: WEEK };       // c is ready at 1.5 weeks, d is still locked
  const seen = { a: 0, b: 0, c: 0, d: 0 }; // e was added later
  assert.deepEqual(sortPersonaIds(ids, traits, takenAt, seen, WEEK * 1.5), ['e', 'a', 'b', 'c', 'd']);
  assert.equal(personaStatus('d', traits, takenAt, seen, WEEK * 1.5), 'locked');
  assert.equal(personaStatus('e', traits, takenAt, undefined, 0), 'untaken', 'no record means nothing is new');
});
