import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canWear, GARMENTS } from '../shared/clothing';
import { ownsLook, randomLook, validLook } from '../shared/avatar';
import { PERSONA_BY_ID } from '../shared/personality';
import { submitPersona } from '../server/activities';
import { toProfile } from '../server/economy';
import { Store } from '../server/store';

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
    const other = submitPersona(row.data, 'temperaments', answers.map(() => 1));
    assert.deepEqual(other.reward.garments, []);
    const first = submitPersona(row.data, 'temperaments', answers);
    assert.deepEqual(first.reward.garments, [equipped.neck]);
    assert.deepEqual(submitPersona(row.data, 'temperaments', answers).reward.garments, []);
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
