import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canWear, DEFAULT_OUTFIT, GARMENTS, personaSource, prizeGarments, prizeSource, shopSource, umbrellaOf, UMBRELLAS } from '../shared/clothing';
import { umbrellaShopLabel } from '../shared/umbrellas';
import { QUIZ_BY_ID } from '../server/data/quizzes';
import type { Season } from '../shared/weather';
import { FURNITURE_LIST } from '../shared/catalogue';
import { BODY_KINDS, BODY_SKINS, hasHair, ownsLook, randomLook, validLook } from '../shared/avatar';
import { PERSONA_BY_ID, PERSONA_FIRST_REWARD, PERSONA_QUIZZES, PERSONA_RETAKE_DAYS, starSign } from '../shared/personality';
import { answerQuiz, revokeKeepsakes, settleRewards, startQuiz, submitPersona } from '../server/activities';
import { validGarmentFinishes } from '../shared/finishes';
import { buy, toProfile } from '../server/economy';
import { Store } from '../server/store';
import { addPlayer, assertUniqueIds, legacySave, testUser } from './helpers';

test('garments have unique IDs and each reward refers to a real quiz outcome', () => {
  assertUniqueIds('garment', GARMENTS);
  for (const g of GARMENTS) {
    const persona = personaSource(g);
    if (persona) assert.ok(PERSONA_BY_ID[persona.quizId]?.outcomes[persona.outcome], g.id);
  }
  for (let i = 0; i < 100; i++) {
    const look = randomLook(i / 100);
    assert.ok(validLook(look) && ownsLook(look, []));
  }
});

test('every saved personality result earns its complete set of rewards once', () => {
  for (const quiz of PERSONA_QUIZZES) {
    for (const outcome of Object.keys(quiz.outcomes)) {
      const user = testUser(0, { traits: { [quiz.id]: outcome } });
      const { reward } = settleRewards(user);
      const garments = (reward.garments ?? []).map(id => GARMENTS.find(g => g.id === id)!);
      const count = reward.items.length + garments.length + (reward.finishes?.length ?? 0);
      const label = `${quiz.id}/${outcome}`;
      const expected = quiz.id === 'four-letters' || quiz.id === 'star-sign' ? 4 : quiz.id === 'season' ? 2 : 1;
      assert.equal(count, expected, label);
      if (quiz.id === 'season') assert.equal(garments.filter(g => g.slot === 'umbrella').length, 1, label);
      const again = settleRewards(user).reward;
      assert.deepEqual([again.items, again.garments, again.finishes, user.tokens], [[], [], [], 0], label);
    }
  }
});

test('earned outfits and shoes equip independently and are cleared on a changed result', () => {
  const user = testUser(0, { traits: { 'lark-owl': 'owl', temperaments: 'phlegmatic', conflict: 'compromise' } });
  const pyjamas = 'star-print-pyjamas', slippers = 'moss-fleece-slippers';
  settleRewards(user);
  const separates = { top: user.avatar.top, bottom: user.avatar.bottom };
  const look = { ...user.avatar, feet: slippers, outfit: pyjamas, feetFinish: 'dip-dye', outfitFinish: 'dip-dye' } as const;
  assert.ok(validLook(look) && ownsLook(look, user.wardrobe!));
  assert.ok(!ownsLook(look, [slippers]) && !ownsLook(look, [pyjamas]));
  assert.ok(!validLook({ ...look, feet: pyjamas }));
  assert.ok(validGarmentFinishes(look, user.finishes!));
  user.avatar = { ...look };
  user.traits = { ...user.traits, 'lark-owl': 'lark', temperaments: 'choleric' };
  assert.deepEqual(settleRewards(user).lost.garments.sort(), [slippers, pyjamas]);
  assert.deepEqual([user.avatar.feet, user.avatar.outfit, user.avatar.feetFinish, user.avatar.outfitFinish],
    [undefined, undefined, undefined, undefined]);
  assert.deepEqual([user.avatar.top, user.avatar.bottom], [separates.top, separates.bottom]);
  assert.ok(validLook(user.avatar));
});

test('turning the Reversible Jacket uses one unlocked top and clears when that top is lost', () => {
  const user = testUser(0, { traits: { 'social-battery': 'ambivert' } });
  settleRewards(user);
  const jacket = { ...user.avatar, top: 'reversible-jacket', topReversed: true } as const;
  assert.ok(validLook(jacket) && ownsLook(jacket, user.wardrobe!));
  assert.ok(!validLook({ ...jacket, top: DEFAULT_OUTFIT.top }));
  user.avatar = { ...jacket };
  user.traits!['social-battery'] = 'introvert';
  settleRewards(user);
  assert.equal(user.avatar.top, DEFAULT_OUTFIT.top);
  assert.equal(user.avatar.topReversed, undefined);
});

for (const id of ['four-letters', 'star-sign']) {
  const quiz = PERSONA_BY_ID[id];
  const birthdays = new Map(Array.from({ length: 12 }, (_, i) => [starSign(i + 1, 1), i + 1]));
  test(`every ${quiz.title} result grants one furniture piece and three independently wearable garments`, () => {
    const week = PERSONA_RETAKE_DAYS * 24 * 60 * 60 * 1000;
    const take = (user: ReturnType<typeof testUser>, outcome: string, time: number) => {
      if (quiz.kind === 'birthday') return submitPersona(user, quiz.id, [], birthdays.get(outcome), 1, time);
      const answers = quiz.questions.map(q => q.options.findIndex(o => Object.keys(o.s).some(letter => outcome.includes(letter))));
      return submitPersona(user, quiz.id, answers, undefined, undefined, time);
    };
    for (const outcome of Object.keys(quiz.outcomes)) {
      const user = testUser(0);
      const furniture = FURNITURE_LIST.filter(f => f.source?.type === 'persona' && f.source.id === quiz.id && f.source.outcome === outcome);
      assert.equal(furniture.length, 1, outcome);
      const garments = GARMENTS.filter(g => personaSource(g)?.quizId === quiz.id && personaSource(g)?.outcome === outcome);
      assert.deepEqual(garments.map(g => g.slot).sort(), ['bottom', 'hat', 'top'], outcome);

      assert.equal(furniture[0].theme, 'keepsakes', outcome);
      assert.equal(furniture[0].price, null, outcome);
      const first = take(user, outcome, 0);
      assert.equal(first.outcome, outcome);
      assert.deepEqual(first.reward.items, furniture.map(f => f.id));
      assert.deepEqual(first.reward.garments, garments.map(g => g.id));
      const original = { ...user.avatar };
      for (const { slot, id } of garments) {
        const singlePiece = { ...original, [slot]: id };
        assert.ok(validLook(singlePiece) && ownsLook(singlePiece, [id]));
        assert.ok(!ownsLook(singlePiece, []));
        Object.assign(user.avatar, { [slot]: id });
      }
      assert.throws(() => take(user, outcome, week - 1), /retake/);
      const same = take(user, outcome, week);
      assert.deepEqual(same.reward.items, []);
      assert.deepEqual(same.reward.garments, []);
      assert.deepEqual(same.lost.items, []);
      assert.deepEqual(same.lost.garments, []);
      const changed = Object.keys(quiz.outcomes).find(key => key !== outcome)!;
      const retake = take(user, changed, week * 2);
      assert.equal(retake.outcome, changed);
      assert.deepEqual(retake.lost.items, furniture.map(f => f.id));
      assert.deepEqual(retake.lost.garments, garments.map(g => g.id));
      assert.equal(retake.reward.items.length, 1);
      assert.equal(retake.reward.garments?.length, 3);
      assert.equal(user.tokens, PERSONA_FIRST_REWARD);
      assert.deepEqual([user.avatar.top, user.avatar.hat, user.avatar.bottom], [DEFAULT_OUTFIT.top, undefined, DEFAULT_OUTFIT.bottom]);
    }
  });
}

test('a legacy avatar can earn, equip and remove neckwear across a reload', () => {
  const store = new Store(':memory:');
  try {
    const avatar = legacySave().user.avatar;
    const row = addPlayer(store, 'owner', testUser(0, { avatar }));
    const equipped = { ...avatar, neck: 'rosy-neckerchief' } as const;
    assert.deepEqual(toProfile(row).wardrobe, []);
    assert.ok(validLook(avatar) && ownsLook(avatar, []));
    assert.ok(validLook(equipped));
    assert.ok(!ownsLook(equipped, []));
    assert.ok(!validLook({ ...avatar, top: equipped.neck }));
    assert.ok(!validLook({ ...avatar, neck: 'hoodie' }));
    const answers = PERSONA_BY_ID.temperaments.questions.map(() => 0);
    const week = PERSONA_RETAKE_DAYS * 24 * 60 * 60 * 1000;
    const first = submitPersona(row.data, 'temperaments', answers, undefined, undefined, 0);
    assert.deepEqual(first.reward.garments, [equipped.neck]);
    assert.deepEqual(submitPersona(row.data, 'temperaments', answers, undefined, undefined, week).reward.garments, []);
    assert.ok(ownsLook(equipped, toProfile(row).wardrobe));
    row.data.avatar = equipped;
    store.saveUserData(row.id, row.data);
    const restored = toProfile(store.userById(row.id)!);
    assert.deepEqual(restored.avatar, equipped);
    assert.deepEqual(restored.wardrobe, [equipped.neck]);
    assert.ok(canWear(GARMENTS.find(g => g.id === equipped.neck)!, restored.wardrobe));
    assert.ok(ownsLook(avatar, restored.wardrobe));
  } finally {
    store.db.close();
  }
});

test('a lost garment comes off and its slot falls back to the default outfit', () => {
  const user = testUser(0);
  const answers = PERSONA_BY_ID.temperaments.questions.map(() => 0);
  const week = PERSONA_RETAKE_DAYS * 24 * 60 * 60 * 1000;
  const won = submitPersona(user, 'temperaments', answers, undefined, undefined, 0).reward.garments![0];
  user.avatar = { ...user.avatar, neck: won as 'rosy-neckerchief' };
  const other = submitPersona(user, 'temperaments', answers.map(() => 1), undefined, undefined, week);
  assert.notEqual(other.outcome, 'sanguine');
  assert.deepEqual(other.lost.garments, [won]);
  assert.equal(user.avatar.neck, undefined);
  assert.ok(!user.wardrobe?.includes(won));
  assert.ok(validLook(user.avatar) && ownsLook(user.avatar, user.wardrobe ?? []));
  // Tops and bottoms fall back to the default outfit, and lose any finish they wore.
  user.avatar = { ...user.avatar, top: 'hoodie', bottom: 'skirt', topFinish: 'dip-dye' };
  revokeKeepsakes(user, { items: [], garments: ['hoodie', 'skirt'], finishes: [] });
  assert.deepEqual([user.avatar.top, user.avatar.bottom, user.avatar.topFinish], [DEFAULT_OUTFIT.top, DEFAULT_OUTFIT.bottom, undefined]);
});

test('alien and robot bodies validate against their own palettes, and old looks stay human', () => {
  const look = randomLook(0.3);
  assert.equal(look.body, undefined);
  assert.ok(validLook(look), 'a look saved before bodies existed is still valid');
  for (const body of BODY_KINDS) {
    assert.ok(BODY_SKINS[body].length > 0, body);
    for (const skin of BODY_SKINS[body]) assert.ok(validLook({ ...look, body, skin }), `${body} ${skin}`);
    for (const other of BODY_KINDS.filter(b => b !== body)) {
      for (const skin of BODY_SKINS[other].filter(s => !BODY_SKINS[body].includes(s))) {
        assert.ok(!validLook({ ...look, body, skin }), `${body} with ${other} skin ${skin}`);
      }
    }
  }
  assert.ok(!validLook({ ...look, body: 'ghost' as never }));
  assert.ok(!hasHair('robot') && hasHair('alien') && hasHair());
});

// ---------------------------------------------------------------- umbrellas

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];

test('the umbrella slot: one free default, a None choice, and every other umbrella unlockable one way', () => {
  const free = UMBRELLAS.filter(g => g.availability === 'free');
  assert.equal(free.length, 1, 'exactly one free umbrella, carried by default');
  const look = randomLook(0.2);
  assert.equal(umbrellaOf(look)?.id, free[0].id, 'an unset umbrella is the free one');
  assert.equal(umbrellaOf({ ...look, umbrella: 'none' }), null, '"none" carries nothing');
  assert.ok(validLook({ ...look, umbrella: 'none' }) && ownsLook({ ...look, umbrella: 'none' }, []));
  assert.ok(!validLook({ ...look, umbrella: 'parasol-of-doom' as never }), 'unknown umbrellas are refused');
  for (const g of UMBRELLAS) {
    assert.ok(validLook({ ...look, umbrella: g.id }), `${g.id} is a valid choice`);
    assert.equal(ownsLook({ ...look, umbrella: g.id }, []), g.availability === 'free', `${g.id}: locked until unlocked`);
    assert.ok(ownsLook({ ...look, umbrella: g.id }, [g.id]), `${g.id}: wearable once unlocked`);
    if (g.availability === 'free') continue;
    const routes = [personaSource(g), shopSource(g), prizeSource(g)].filter(Boolean);
    assert.equal(routes.length, 1, `${g.id} is unlocked exactly one way`);
  }
  // Each route the wardrobe offers has at least one umbrella.
  assert.ok(UMBRELLAS.some(g => personaSource(g)), 'some umbrella comes from a personality result');
  assert.ok(UMBRELLAS.some(g => shopSource(g)), 'some umbrella is sold');
  assert.ok(UMBRELLAS.some(g => prizeSource(g)?.prize === 'quiz'), 'some umbrella is a quiz prize');
  assert.ok(UMBRELLAS.some(g => prizeSource(g)?.prize === 'minigame'), 'some umbrella is a minigame prize');
  for (const g of UMBRELLAS) {
    const prize = prizeSource(g);
    if (prize?.prize === 'quiz') assert.ok(QUIZ_BY_ID[prize.id], `${g.id}: unknown quiz ${prize.id}`);
    assert.ok(g.canopy.length > 0, `${g.id} has a canopy`);
  }
});

test('umbrellas sell in the Weather shop only in their seasons, once each', () => {
  const sold = UMBRELLAS.flatMap(g => { const s = shopSource(g); return s ? [{ g, s }] : []; });
  for (const { g, s } of sold) assert.equal(s.label, umbrellaShopLabel(s.seasons), `${g.id}: the label names its seasons`);
  for (const season of SEASONS) {
    assert.ok(sold.some(({ s }) => s.seasons.includes(season)), `an umbrella is on sale in ${season}`);
    for (const { g, s } of sold) {
      const u = testUser(1000);
      const problem = buy(u, g.id, 'garment', season);
      if (!s.seasons.includes(season)) {
        assert.match(problem!, /not in season/i, `${g.id} is not sold in ${season}`);
        assert.equal(u.tokens, 1000, 'nothing is charged');
        continue;
      }
      assert.equal(problem, null, `${g.id} sells in ${season}`);
      assert.equal(u.tokens, 1000 - s.shop);
      assert.ok(ownsLook({ ...u.avatar, umbrella: g.id }, u.wardrobe ?? []), 'and can be carried straight away');
      assert.match(buy(u, g.id, 'garment', season)!, /already/, 'buying twice is refused');
      assert.equal(u.tokens, 1000 - s.shop);
    }
  }
  const poor = testUser(0);
  assert.match(buy(poor, sold[0].g.id, 'garment', sold[0].s.seasons[0])!, /not enough/i);
  for (const g of UMBRELLAS.filter(x => !shopSource(x) && x.availability !== 'free')) {
    assert.match(buy(testUser(1000), g.id, 'garment', 'spring')!, /not for sale/i, `${g.id} is earned, not bought`);
  }
});

test('Which Season? umbrellas follow the latest result, and a lost one goes back to the default', () => {
  const quiz = PERSONA_BY_ID.season;
  const answers = (outcome: string) => quiz.questions.map(q => q.options.findIndex(o => o.s[outcome]));
  const umbrellaFor = (outcome: string): string[] => UMBRELLAS.filter(g => personaSource(g)?.quizId === quiz.id && personaSource(g)?.outcome === outcome).map(g => g.id);
  const week = PERSONA_RETAKE_DAYS * 24 * 60 * 60 * 1000;
  const [a, b] = Object.keys(quiz.outcomes).filter(o => umbrellaFor(o).length);
  assert.ok(a && b, 'at least two results award umbrellas');
  const u = testUser(0);
  const first = submitPersona(u, quiz.id, answers(a), undefined, undefined, 0);
  assert.equal(first.outcome, a);
  for (const id of umbrellaFor(a)) assert.ok(first.reward.garments?.includes(id), `${a} awards ${id}`);
  u.avatar.umbrella = umbrellaFor(a)[0] as never;
  const retake = submitPersona(u, quiz.id, answers(b), undefined, undefined, week);
  assert.deepEqual(retake.lost.garments.filter(id => umbrellaFor(a).includes(id)), umbrellaFor(a), 'the old umbrella is taken back');
  assert.equal(u.avatar.umbrella, undefined, 'and the look falls back to the free umbrella');
  assert.ok(ownsLook(u.avatar, u.wardrobe ?? []));
  for (const id of umbrellaFor(b)) assert.ok(u.wardrobe?.includes(id), `${b} awards ${id}`);
});

test('a perfect trivia quiz wins its umbrella once, and a near miss does not', () => {
  for (const quizId of new Set(UMBRELLAS.flatMap(g => { const p = prizeSource(g); return p?.prize === 'quiz' ? [p.id] : []; }))) {
    const quiz = QUIZ_BY_ID[quizId];
    const play = (u: ReturnType<typeof testUser>, id: string, misses: number) => {
      const s = startQuiz(id, quizId);
      let last;
      s.questions.forEach((pq, i) => {
        const src = quiz.questions.find(q => q.q === pq.q)!;
        const right = pq.options.indexOf(src.options[src.answer]);
        last = answerQuiz(u, id, s.sessionId, i, i < misses ? (right + 1) % pq.options.length : right);
      });
      return last!.reward!;
    };
    const prizes = prizeGarments('quiz', quizId).map(g => g.id);
    const u = testUser(0);
    assert.deepEqual(play(u, 'nearly', 1).garments, [], 'one wrong answer wins no umbrella');
    assert.deepEqual(play(u, 'perfect', 0).garments, prizes, 'a perfect score wins it');
    assert.deepEqual(play(u, 'again', 0).garments, [], 'and only once');
    assert.deepEqual(u.wardrobe, prizes);
  }
});
