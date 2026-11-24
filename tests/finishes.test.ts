import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomLook } from '../shared/avatar';
import { FURNITURE, FURNITURE_LIST, MATERIALS_LIST } from '../shared/catalogue';
import { FINISH_LIST, FINISHES, fitsFurniture, MATERIAL_PALETTE_SIZE, validGarmentFinishes } from '../shared/finishes';
import { PERSONA_BY_ID } from '../shared/personality';
import { submitPersona } from '../server/activities';
import type { UserData } from '../server/store';

test('surface recipes have usable palettes and finish rewards point to compatible parts and real outcomes', () => {
  for (const material of MATERIALS_LIST) {
    const count = MATERIAL_PALETTE_SIZE[material.pattern];
    assert.ok(count, `${material.id}: missing recipe for ${material.pattern}`);
    if (material.pattern === 'terrazzo') assert.ok(material.colors.length >= count, material.id);
    else assert.equal(material.colors.length, count, material.id);
    for (const color of material.colors) assert.match(color, /^#[a-f\d]{6}$/i, material.id);
  }
  assert.equal(FINISHES.size, FINISH_LIST.length);
  for (const f of FINISH_LIST) {
    assert.ok(FURNITURE_LIST.some(d => fitsFurniture(f, d)), f.id);
    assert.ok(PERSONA_BY_ID[f.source.quizId]?.outcomes[f.source.outcome], f.id);
    for (const color of f.colors) assert.match(color, /^#[a-f\d]{6}$/i, f.id);
  }
});

test('Dip-Dye is earned once and fits fabric and hard parts on mixed-material pieces', () => {
  const avatar = randomLook();
  const user: UserData = { avatar, tokens: 0, inventory: {}, materials: [], bonuses: [], collection: [], apartmentId: 'apt', activity: {}, isNew: false };
  assert.ok(validGarmentFinishes(avatar, []));
  assert.ok(!validGarmentFinishes({ ...avatar, topFinish: 'dip-dye' }, []));
  const quiz = PERSONA_BY_ID.conflict;
  const answers = quiz.questions.map(q => q.options.findIndex(o => (o.s.compromise ?? 0) > 0));
  assert.deepEqual(submitPersona(user, quiz.id, answers).reward.finishes, ['dip-dye']);
  assert.deepEqual(submitPersona(user, quiz.id, answers).reward.finishes, []);
  assert.ok(validGarmentFinishes({ ...avatar, bottomFinish: 'dip-dye' }, user.finishes!));
  assert.ok(!validGarmentFinishes({ ...avatar, neckFinish: 'dip-dye' }, user.finishes!));
  const dye = FINISHES.get('dip-dye')!;
  for (const id of ['pill-sofa', 'shell-lamp', 'lifebuoy']) assert.ok(fitsFurniture(dye, FURNITURE[id]), id);
  assert.ok(!fitsFurniture(dye, FURNITURE['log-stool']));
  for (const id of ['shell-lamp', 'pill-sofa']) {
    assert.ok(FURNITURE[id].parts.some(p => p.role && !dye.roles.includes(p.role)));
  }
});
