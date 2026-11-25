import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canWear, DEFAULT_OUTFIT, GARMENTS } from '../shared/clothing';
import { FURNITURE_LIST } from '../shared/catalogue';
import { BODY_KINDS, BODY_SKINS, hasHair, ownsLook, randomLook, validLook } from '../shared/avatar';
import { PERSONA_BY_ID, PERSONA_RETAKE_DAYS } from '../shared/personality';
import { revokeKeepsakes, submitPersona } from '../server/activities';
import { toProfile } from '../server/economy';
import { Store } from '../server/store';
import { testUser } from './helpers';

test('garments have unique IDs and each reward refers to a real quiz outcome', () => {
  assert.equal(new Set(GARMENTS.map(g => g.id)).size, GARMENTS.length);
  for (const { id, availability } of GARMENTS) {
    if (availability !== 'free') {
      assert.ok(PERSONA_BY_ID[availability.quizId]?.outcomes[availability.outcome], id);
    }
  }
  for (let i = 0; i < 100; i++) {
    const look = randomLook(i / 100);
    assert.ok(validLook(look) && ownsLook(look, []));
  }
});

test('every Four Letters result grants one furniture piece and three independently wearable garments', () => {
  const quiz = PERSONA_BY_ID['four-letters'];
  const answers = (outcome: string) => quiz.questions.map(q =>
    q.options.findIndex(o => Object.keys(o.s).some(letter => outcome.includes(letter))));
  const week = PERSONA_RETAKE_DAYS * 24 * 60 * 60 * 1000;
  for (const outcome of Object.keys(quiz.outcomes)) {
    const user = testUser(0);
    const furniture = FURNITURE_LIST.filter(f => f.source?.type === 'persona' && f.source.id === quiz.id && f.source.outcome === outcome);
    assert.equal(furniture.length, 1, outcome);
    const garments = GARMENTS.filter(g => g.availability !== 'free' && g.availability.quizId === quiz.id && g.availability.outcome === outcome);
    assert.deepEqual(garments.map(g => g.slot).sort(), ['bottom', 'hat', 'top'], outcome);

    const first = submitPersona(user, quiz.id, answers(outcome), undefined, undefined, 0);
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
    const same = submitPersona(user, quiz.id, answers(outcome), undefined, undefined, week);
    assert.deepEqual(same.reward.garments, []);
    assert.deepEqual(same.lost.garments, []);
    const changed = Object.keys(quiz.outcomes).find(key => key !== outcome)!;
    const retake = submitPersona(user, quiz.id, answers(changed), undefined, undefined, week * 2);
    assert.deepEqual(retake.lost.garments, garments.map(g => g.id));
    assert.deepEqual([user.avatar.top, user.avatar.hat, user.avatar.bottom], [DEFAULT_OUTFIT.top, undefined, DEFAULT_OUTFIT.bottom]);
  }
});

test('a legacy avatar can earn, equip and remove neckwear across a reload', () => {
  const store = new Store(':memory:');
  try {
    const avatar = randomLook(0.2);
    store.createUser({
      id: 'owner', username: 'Owner', passHash: '', salt: '', createdAt: 0,
      data: { avatar, tokens: 0, inventory: {}, collection: [], materials: [], bonuses: [], activity: {}, apartmentId: 'apt', isNew: false },
    });
    const row = store.userById('owner')!;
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
